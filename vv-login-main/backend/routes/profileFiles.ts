import { Router, type NextFunction, type Request, type Response } from "express";
import multer from "multer";
import { Types } from "mongoose";
import ProfileFile from "../models/ProfileFile";
import {
  maxFileSize,
  privateFilePath,
  removePrivateFile,
  storePrivateFile,
  validateProfileFile,
  type ValidatedPrivateFile,
} from "../services/privateProfileStorage";
import { getSessionUserId } from "../auth/session";

const router = Router();
const upload = multer({
  storage: multer.memoryStorage(),
  limits: {
    fileSize: maxFileSize,
    files: 6,
    fields: 4,
    fieldSize: 16_384,
  },
});

interface CertificateMetadata {
  title: string;
  replaceId?: string;
}

function requireOwner(req: Request, res: Response): string | null {
  const ownerId = getSessionUserId(req);
  if (!ownerId) {
    res.status(401).json({ message: "Your session has expired. Please login again." });
    return null;
  }
  return ownerId;
}

function requireOwnerMiddleware(req: Request, res: Response, next: NextFunction): void {
  if (requireOwner(req, res)) next();
}

function parseIdList(value: unknown): string[] {
  if (typeof value !== "string") return [];
  const parsed: unknown = JSON.parse(value);
  if (!Array.isArray(parsed) || parsed.some((id) => typeof id !== "string" || !Types.ObjectId.isValid(id))) {
    throw new Error("Invalid certificate removal list.");
  }
  return parsed;
}

function parseCertificateMetadata(value: unknown, fileCount: number): CertificateMetadata[] {
  if (fileCount === 0) return [];
  if (typeof value !== "string") throw new Error("Certificate details are missing.");
  const parsed: unknown = JSON.parse(value);
  if (
    !Array.isArray(parsed) ||
    parsed.length !== fileCount ||
    parsed.some((item) =>
      typeof item !== "object" ||
      item === null ||
      !("title" in item) ||
      typeof item.title !== "string" ||
      item.title.trim().length > 120 ||
      ("replaceId" in item && item.replaceId !== undefined &&
        (typeof item.replaceId !== "string" || !Types.ObjectId.isValid(item.replaceId)))
    )
  ) {
    throw new Error("Certificate titles are invalid.");
  }
  return parsed.map((item) => ({
    title: item.title.trim(),
    replaceId: typeof item.replaceId === "string" ? item.replaceId : undefined,
  }));
}

function receiveProfileFiles(req: Request, res: Response, next: NextFunction): void {
  upload.fields([{ name: "resume", maxCount: 1 }, { name: "certificates", maxCount: 5 }])(
    req,
    res,
    (error: unknown) => {
      if (error) {
        const message = error instanceof multer.MulterError && error.code === "LIMIT_FILE_SIZE"
          ? "Each file must be smaller than 6 MB."
          : error instanceof Error
            ? error.message
            : "Could not receive the uploaded files.";
        res.status(400).json({ message });
        return;
      }
      next();
    }
  );
}

function uploadedFiles(req: Request): { resume?: Express.Multer.File; certificates: Express.Multer.File[] } {
  const files = req.files as Record<string, Express.Multer.File[]> | undefined;
  return {
    resume: files?.resume?.[0],
    certificates: files?.certificates ?? [],
  };
}

function fileSummary(file: InstanceType<typeof ProfileFile>) {
  return {
    id: file._id.toString(),
    kind: file.kind,
    filename: file.filename,
    mimeType: file.mimeType,
    size: file.size,
    title: file.title,
    createdAt: file.createdAt,
  };
}

router.post("/profile/files", requireOwnerMiddleware, receiveProfileFiles, async (req, res) => {
  const ownerId = requireOwner(req, res);
  if (!ownerId) return;
  const { resume, certificates } = uploadedFiles(req);
  let metadata: CertificateMetadata[];
  let removeCertificateIds: string[];
  try {
    metadata = parseCertificateMetadata(req.body.certificateMetadata, certificates.length);
    removeCertificateIds = parseIdList(req.body.removeCertificates);
  } catch (error) {
    res.status(400).json({ message: error instanceof Error ? error.message : "Invalid file metadata." });
    return;
  }

  const replacementIds = metadata.flatMap((item) => item.replaceId ? [item.replaceId] : []);
  const allRemovalIds = [...new Set([...removeCertificateIds, ...replacementIds])];
  if (allRemovalIds.length) {
    const owned = await ProfileFile.countDocuments({
      _id: { $in: allRemovalIds },
      owner: ownerId,
      kind: "certificate",
    });
    if (owned !== allRemovalIds.length) {
      res.status(404).json({ message: "One or more certificates could not be found." });
      return;
    }
  }

  let validatedResume: ValidatedPrivateFile | undefined;
  let validatedCertificates: ValidatedPrivateFile[];
  try {
    if (resume) validatedResume = await validateProfileFile(resume, "resume");
    validatedCertificates = await Promise.all(certificates.map((file) => validateProfileFile(file, "certificate")));
  } catch (error) {
    res.status(400).json({ message: error instanceof Error ? error.message : "A file did not pass validation." });
    return;
  }

  const removeResume = req.body.removeResume === "true";
  if (!validatedResume && !removeResume && !validatedCertificates.length && !allRemovalIds.length) {
    res.status(400).json({ message: "Choose a file or a removal action before saving." });
    return;
  }

  const stored: ValidatedPrivateFile[] = [];
  try {
    for (const file of [...(validatedResume ? [validatedResume] : []), ...validatedCertificates]) {
      stored.push(file);
      await storePrivateFile(file);
    }
  } catch (error) {
    await Promise.all(stored.map((file) => removePrivateFile(file.storageName)));
    console.error("Store private profile file error:", error);
    res.status(500).json({ message: "Files could not be saved securely. Please try again." });
    return;
  }

  let created: InstanceType<typeof ProfileFile>[] = [];
  let oldFiles: InstanceType<typeof ProfileFile>[] = [];
  try {
    const newDocuments = [
      ...(validatedResume ? [{
        owner: ownerId,
        kind: "resume" as const,
        ...validatedResume,
      }] : []),
      ...validatedCertificates.map((file, index) => ({
        owner: ownerId,
        kind: "certificate" as const,
        ...file,
        title: metadata[index].title || pathTitle(file.filename),
      })),
    ];
    if (newDocuments.length) created = await ProfileFile.create(newDocuments);
    const removeQueries: Array<Record<string, unknown>> = [];
    if (validatedResume || removeResume) {
      removeQueries.push({ owner: ownerId, kind: "resume" });
    }
    if (allRemovalIds.length) {
      removeQueries.push({ owner: ownerId, kind: "certificate", _id: { $in: allRemovalIds } });
    }
    if (removeQueries.length) {
      oldFiles = await ProfileFile.find({ $or: removeQueries });
      await ProfileFile.deleteMany({ _id: { $in: oldFiles.map((file) => file._id) }, owner: ownerId });
    }
  } catch (error) {
    await ProfileFile.deleteMany({
      owner: ownerId,
      storageName: { $in: stored.map((file) => file.storageName) },
    });
    if (created.length) await ProfileFile.deleteMany({ _id: { $in: created.map((file) => file._id) }, owner: ownerId });
    await Promise.all(stored.map((file) => removePrivateFile(file.storageName)));
    console.error("Save private profile metadata error:", error);
    res.status(500).json({ message: "Files could not be saved. Your previous uploads were kept." });
    return;
  }

  for (const file of oldFiles) {
    try {
      await removePrivateFile(file.storageName);
    } catch (error) {
      console.error("Remove replaced private profile file error:", error);
      res.status(500).json({ message: "Profile files were updated, but an old private file could not be removed. Contact support." });
      return;
    }
  }

  const files = await ProfileFile.find({ owner: ownerId }).sort({ createdAt: -1 });
  const resumeFile = files.find((file) => file.kind === "resume");
  res.json({
    message: "Profile files saved.",
    files: {
      resume: resumeFile ? fileSummary(resumeFile) : null,
      certificates: files.filter((file) => file.kind === "certificate").map(fileSummary),
    },
  });
});

function pathTitle(filename: string): string {
  return filename.replace(/\.[^.]+$/, "");
}

router.get("/profile/files/:id", async (req, res) => {
  const ownerId = requireOwner(req, res);
  if (!ownerId) return;
  if (!Types.ObjectId.isValid(req.params.id)) {
    res.status(400).json({ message: "Invalid file identifier." });
    return;
  }
  const file = await ProfileFile.findOne({ _id: req.params.id, owner: ownerId });
  if (!file) {
    res.status(404).json({ message: "File not found." });
    return;
  }
  res.setHeader("Content-Type", file.mimeType);
  res.setHeader("Content-Disposition", `attachment; filename*=UTF-8''${encodeURIComponent(file.filename)}`);
  res.setHeader("Cache-Control", "private, no-store");
  res.setHeader("X-Content-Type-Options", "nosniff");
  res.setHeader("Content-Security-Policy", "default-src 'none'; sandbox");
  res.sendFile(privateFilePath(file.storageName), (error) => {
    if (error && !res.headersSent) {
      console.error("Download private profile file error:", error);
      res.status(500).json({ message: "Could not retrieve this private file." });
    }
  });
});

export default router;
