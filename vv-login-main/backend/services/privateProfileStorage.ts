import { mkdir, unlink, writeFile } from "node:fs/promises";
import path from "node:path";
import { randomUUID } from "node:crypto";
import yauzl from "yauzl";

const storageDirectory = path.resolve(
  process.env.PRIVATE_UPLOAD_DIR || path.join(import.meta.dir, "..", "..", "private-uploads")
);
const maxFileSize = 6 * 1024 * 1024;
const allowedCertificateMimes = new Set(["application/pdf", "image/jpeg", "image/png"]);

export interface ValidatedPrivateFile {
  storageName: string;
  filename: string;
  mimeType: string;
  size: number;
  buffer: Buffer;
}

function safeFilename(filename: string): string {
  return path.basename(filename.replace(/\\/g, "/"))
    .replace(/[\u0000-\u001f\u007f]/g, "")
    .replace(/[<>:"/\\|?*]/g, "_")
    .trim()
    .slice(0, 180) || "upload";
}

function hasBytes(buffer: Buffer, expected: number[], offset = 0): boolean {
  return expected.every((byte, index) => buffer[offset + index] === byte);
}

function isDocx(buffer: Buffer): Promise<boolean> {
  if (!hasBytes(buffer, [0x50, 0x4b, 0x03, 0x04])) return Promise.resolve(false);
  return new Promise((resolve) => {
    yauzl.fromBuffer(buffer, { lazyEntries: true, autoClose: true }, (error, zipFile) => {
      if (error || !zipFile) {
        resolve(false);
        return;
      }
      let hasContentTypes = false;
      let hasDocument = false;
      let entriesRead = 0;
      zipFile.on("entry", (entry) => {
        entriesRead += 1;
        if (entriesRead > 10_000) {
          zipFile.close();
          resolve(false);
          return;
        }
        if (entry.fileName === "[Content_Types].xml") hasContentTypes = true;
        if (entry.fileName === "word/document.xml") hasDocument = true;
        zipFile.readEntry();
      });
      zipFile.on("end", () => resolve(hasContentTypes && hasDocument));
      zipFile.on("error", () => resolve(false));
      zipFile.readEntry();
    });
  });
}

export async function validateProfileFile(
  file: Express.Multer.File,
  kind: "resume" | "certificate"
): Promise<ValidatedPrivateFile> {
  if (!file.buffer.length || file.size > maxFileSize) {
    throw new Error("Files must be smaller than 6 MB.");
  }
  const extension = path.extname(file.originalname).toLowerCase();
  let mimeType = "";
  if (hasBytes(file.buffer, [0x25, 0x50, 0x44, 0x46, 0x2d])) mimeType = "application/pdf";
  else if (hasBytes(file.buffer, [0xff, 0xd8, 0xff])) mimeType = "image/jpeg";
  else if (hasBytes(file.buffer, [0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a])) mimeType = "image/png";
  else if (await isDocx(file.buffer)) {
    mimeType = "application/vnd.openxmlformats-officedocument.wordprocessingml.document";
  }

  const extensionMatches = {
    "application/pdf": extension === ".pdf",
    "image/jpeg": extension === ".jpg" || extension === ".jpeg",
    "image/png": extension === ".png",
    "application/vnd.openxmlformats-officedocument.wordprocessingml.document": extension === ".docx",
  }[mimeType] === true;

  const allowedMimeTypes = kind === "resume"
    ? new Set(["application/pdf", "application/vnd.openxmlformats-officedocument.wordprocessingml.document"])
    : allowedCertificateMimes;
  if (!allowedMimeTypes.has(mimeType) || !extensionMatches) {
    throw new Error(kind === "resume"
      ? "Upload a valid PDF or DOCX resume."
      : "Upload a valid PDF, JPG, JPEG or PNG certificate.");
  }

  return {
    storageName: randomUUID(),
    filename: safeFilename(file.originalname),
    mimeType,
    size: file.size,
    buffer: file.buffer,
  };
}

export async function storePrivateFile(file: ValidatedPrivateFile): Promise<void> {
  await mkdir(storageDirectory, { recursive: true, mode: 0o700 });
  await writeFile(path.join(storageDirectory, file.storageName), file.buffer, { flag: "wx", mode: 0o600 });
}

export async function removePrivateFile(storageName: string): Promise<void> {
  if (!/^[\da-f-]{36}$/i.test(storageName)) {
    throw new Error("Invalid private file identifier.");
  }
  try {
    await unlink(path.join(storageDirectory, storageName));
  } catch (error) {
    if (typeof error === "object" && error !== null && "code" in error && error.code === "ENOENT") return;
    throw error;
  }
}

export function privateFilePath(storageName: string): string {
  if (!/^[\da-f-]{36}$/i.test(storageName)) {
    throw new Error("Invalid private file identifier.");
  }
  return path.join(storageDirectory, storageName);
}

export { maxFileSize };
