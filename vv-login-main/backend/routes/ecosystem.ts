import { Router, type Request, type Response } from "express";
import type { Server as SocketIOServer } from "socket.io";
import User from "../models/User";
import {
  CampusPost,
  Community,
  Connection,
  Message,
  Opportunity,
  OpportunitySyncRun,
} from "../models/Ecosystem";
import { getSessionUserId } from "../auth/session";
import { determineEligibility } from "../jobs/opportunitySync";

const router = Router();

export type StudentConnectionStatus = "pending" | "accepted" | "blocked";
export type ConnectionDirection = "incoming" | "outgoing";

export interface StudentConnectionRecord {
  id: string;
  status: StudentConnectionStatus;
  requester: string;
  recipient: string;
  updatedAt: number;
}

export interface EffectiveStudentConnection {
  id: string;
  status: StudentConnectionStatus;
  direction: ConnectionDirection;
}

export interface ConnectionParticipant {
  _id: { toString(): string };
  name: string;
  profileVisibility: string;
  [field: string]: unknown;
}

export function effectiveConnectionsByStudent(
  records: StudentConnectionRecord[],
  viewerId: string
): Map<string, EffectiveStudentConnection> {
  const effective = new Map<string, EffectiveStudentConnection & { updatedAt: number }>();
  for (const record of records) {
    const direction = record.requester === viewerId
      ? "outgoing"
      : record.recipient === viewerId
        ? "incoming"
        : null;
    if (!direction) continue;

    const studentId = direction === "outgoing" ? record.recipient : record.requester;
    const previous = effective.get(studentId);
    if (
      !previous ||
      (record.status === "blocked" && previous.status !== "blocked") ||
      (record.status === previous.status && record.updatedAt > previous.updatedAt) ||
      (record.status !== "blocked" && previous.status !== "blocked" &&
        record.status !== previous.status && record.updatedAt > previous.updatedAt)
    ) {
      effective.set(studentId, { id: record.id, status: record.status, direction, updatedAt: record.updatedAt });
    }
  }
  return new Map([...effective].map(([studentId, connection]) => [
    studentId,
    { id: connection.id, status: connection.status, direction: connection.direction },
  ]));
}

export function canDiscoverStudent(
  profileVisibility: string,
  relationship?: EffectiveStudentConnection
): boolean {
  if (profileVisibility === "private") return false;
  if (profileVisibility === "connections") {
    return relationship?.status === "accepted";
  }
  return profileVisibility === "public";
}

export function connectionParticipantForViewer<T extends ConnectionParticipant>(
  participant: T,
  _viewerId: string,
  relationship?: EffectiveStudentConnection
): T | Pick<T, "_id" | "name"> {
  if (canDiscoverStudent(participant.profileVisibility, relationship)) return participant;
  return { _id: participant._id, name: "Student" };
}

export function incomingRequestForViewer(
  id: string,
  createdAt: Date,
  requester: ConnectionParticipant,
  relationship?: EffectiveStudentConnection
): { id: string; createdAt: Date; requester: { id: string; name: string } } {
  const visible = canDiscoverStudent(requester.profileVisibility, relationship);
  return {
    id,
    createdAt,
    requester: {
      id: requester._id.toString(),
      name: visible ? requester.name : "Student",
    },
  };
}

function userId(req: Request, res: Response): string | null {
  const id = getSessionUserId(req);
  if (!id) {
    res.status(401).json({ message: "Your session has expired. Please login again." });
    return null;
  }
  return id;
}

function publicStudent(user: InstanceType<typeof User>) {
  return {
    id: user._id.toString(),
    name: user.name,
    dept: user.dept,
    email: user.profileVisibility === "public" ? user.email : undefined,
    college: user.college,
    degree: user.degree,
    branch: user.branch,
    graduationYear: user.graduationYear,
    skills: user.skills,
    interests: user.interests,
    profilePicture: user.profilePicture,
    collegeVerification: user.collegeVerification,
  };
}

router.get("/students", async (req, res) => {
  const id = userId(req, res);
  if (!id) return;
  const search = typeof req.query.search === "string" ? req.query.search.trim() : "";
  const degree = typeof req.query.degree === "string" ? req.query.degree.trim() : "";
  const department = typeof req.query.department === "string"
    ? req.query.department.trim()
    : typeof req.query.dept === "string"
      ? req.query.dept.trim()
      : typeof req.query.branch === "string"
        ? req.query.branch.trim()
        : "";
  const skills = typeof req.query.skills === "string" ? req.query.skills.trim() : "";
  const storedConnections = await Connection.find({
    $or: [{ requester: id }, { recipient: id }],
  }).select("_id requester recipient status updatedAt").lean();
  const relationships = effectiveConnectionsByStudent(
    storedConnections.map((connection): StudentConnectionRecord => ({
      id: connection._id.toString(),
      status: connection.status,
      requester: connection.requester.toString(),
      recipient: connection.recipient.toString(),
      updatedAt: connection.updatedAt.getTime(),
    })),
    id
  );
  const acceptedStudentIds = [...relationships]
    .filter(([, relationship]) => relationship.status === "accepted")
    .map(([studentId]) => studentId);
  const filters: Record<string, unknown>[] = [
    { _id: { $ne: id } },
    {
      $or: [
        { profileVisibility: "public" },
        { profileVisibility: { $exists: false } },
        { profileVisibility: null },
        { profileVisibility: "connections", _id: { $in: acceptedStudentIds } },
      ],
    },
  ];
  if (search) filters.push({
    $or: [
      { name: { $regex: search, $options: "i" } },
      { college: { $regex: search, $options: "i" } },
    ],
  });
  if (degree) filters.push({ degree });
  if (department) filters.push({ dept: department });
  if (skills) filters.push({ skills: { $in: skills.split(",").map((value) => value.trim()).filter(Boolean) } });
  const users = await User.find({ $and: filters }).limit(50).sort({ updatedAt: -1 });
  res.json({ message: "Students loaded.", users: users.map(publicStudent) });
});

router.post("/connections", async (req, res) => {
  const requester = userId(req, res);
  if (!requester) return;
  const recipient = typeof req.body.recipient === "string" ? req.body.recipient : "";
  if (!/^[a-f\d]{24}$/i.test(recipient) || recipient === requester) {
    res.status(400).json({ message: "Choose a valid student to connect with." });
    return;
  }
  try {
    const connection = await Connection.findOneAndUpdate(
      { requester, recipient },
      { $set: { status: "pending" } },
      { upsert: true, new: true, setDefaultsOnInsert: true }
    );
    res.status(201).json({ message: "Connection request sent.", connection });
  } catch (err) {
    res.status(409).json({ message: "A connection request already exists." });
  }
});

router.patch("/connections/:id", async (req, res) => {
  const recipient = userId(req, res);
  if (!recipient) return;
  const status = req.body.status;
  if (status !== "accepted" && status !== "blocked") {
    res.status(400).json({ message: "Invalid connection status." });
    return;
  }
  const connection = await Connection.findOneAndUpdate(
    { _id: req.params.id, recipient },
    { $set: { status } },
    { new: true }
  );
  if (!connection) {
    res.status(404).json({ message: "Connection request not found." });
    return;
  }
  res.json({ message: status === "accepted" ? "Connection accepted." : "Connection blocked.", connection });
});

router.get("/connections", async (req, res) => {
  const id = userId(req, res);
  if (!id) return;
  const connections = await Connection.find({ $or: [{ requester: id }, { recipient: id }] })
    .populate("requester", "name dept college degree branch profilePicture")
    .populate("recipient", "name dept college degree branch profilePicture")
    .sort({ updatedAt: -1 });
  res.json({ message: "Connections loaded.", connections });
});

router.post("/messages", async (req, res) => {
  const sender = userId(req, res);
  if (!sender) return;
  const { recipient, ciphertext, senderDeviceId, recipientDeviceId, attachment } = req.body;
  if (
    typeof recipient !== "string" ||
    typeof ciphertext !== "string" ||
    typeof senderDeviceId !== "string" ||
    typeof recipientDeviceId !== "string" ||
    !ciphertext ||
    ciphertext.length > 100_000
  ) {
    res.status(400).json({ message: "A valid encrypted message payload is required." });
    return;
  }
  const ids = [sender, recipient].sort();
  const conversationId = ids.join(":");
  const message = await Message.create({
    conversationId,
    sender,
    recipient,
    ciphertext,
    senderDeviceId,
    recipientDeviceId,
    protocol: "Signal-Protocol",
    attachment,
  });
  res.status(201).json({ message: "Encrypted message queued.", encryptedMessage: message });
});

router.get("/conversations/:otherId/messages", async (req, res) => {
  const id = userId(req, res);
  if (!id) return;
  const ids = [id, req.params.otherId].sort();
  const conversationId = ids.join(":");
  const messages = await Message.find({ conversationId }).sort({ createdAt: 1 }).limit(200);
  res.json({ message: "Encrypted messages loaded.", messages });
});

router.get("/communities", async (_req, res) => {
  const communities = await Community.find().populate("owner", "name").sort({ updatedAt: -1 }).limit(100);
  res.json({ message: "Communities loaded.", communities });
});

router.post("/communities", async (req, res) => {
  const owner = userId(req, res);
  if (!owner) return;
  const { name, description, category, college } = req.body;
  if (typeof name !== "string" || typeof description !== "string" || typeof category !== "string") {
    res.status(400).json({ message: "Name, description and category are required." });
    return;
  }
  const community = await Community.create({
    name: name.trim(),
    description: description.trim(),
    category: category.trim(),
    college: typeof college === "string" ? college.trim() : "",
    owner,
    members: [owner],
    moderators: [owner],
  });
  res.status(201).json({ message: "Community created.", community });
});

router.post("/communities/:id/join", async (req, res) => {
  const id = userId(req, res);
  if (!id) return;
  const community = await Community.findByIdAndUpdate(
    req.params.id,
    { $addToSet: { members: id } },
    { new: true }
  );
  if (!community) {
    res.status(404).json({ message: "Community not found." });
    return;
  }
  res.json({ message: "Joined community.", community });
});

router.get("/campus-feed", async (_req, res) => {
  const posts = await CampusPost.find({ status: "approved" }).sort({ createdAt: -1 }).limit(100);
  res.json({ message: "Campus feed loaded.", posts });
});

router.post("/campus-feed", async (req, res) => {
  const submittedBy = userId(req, res);
  if (!submittedBy) return;
  const { title, summary, category, sourceUrl, embedUrl, thumbnailUrl, creatorName } = req.body;
  if (
    typeof title !== "string" ||
    typeof summary !== "string" ||
    typeof category !== "string" ||
    typeof sourceUrl !== "string"
  ) {
    res.status(400).json({ message: "Title, summary, category and source URL are required." });
    return;
  }
  const post = await CampusPost.create({
    title: title.trim(),
    summary: summary.trim(),
    category: category.trim(),
    sourceUrl: sourceUrl.trim(),
    embedUrl: typeof embedUrl === "string" ? embedUrl.trim() : undefined,
    thumbnailUrl: typeof thumbnailUrl === "string" ? thumbnailUrl.trim() : undefined,
    creatorName: typeof creatorName === "string" ? creatorName.trim() : undefined,
    submittedBy,
    status: "pending",
  });
  res.status(201).json({ message: "Content submitted for review.", post });
});

router.post("/campus-feed/:id/save", async (req, res) => {
  const id = userId(req, res);
  if (!id) return;
  const post = await CampusPost.findByIdAndUpdate(req.params.id, { $addToSet: { savedBy: id } }, { new: true });
  if (!post) {
    res.status(404).json({ message: "Post not found." });
    return;
  }
  res.json({ message: "Saved to your collection.", post });
});

router.get("/opportunities", async (req, res) => {
  const type = typeof req.query.type === "string" ? req.query.type : "";
  const filter: Record<string, unknown> = {
    status: { $in: ["open", "upcoming"] },
    sourceKey: { $exists: true, $ne: "" },
    sourceVerifiedAt: { $exists: true },
    $or: [
      { applicationDeadline: { $gte: new Date() } },
      { applicationDeadline: { $exists: false } },
    ],
  };
  if (["job", "internship", "government-exam"].includes(type)) filter.type = type;
  const search = typeof req.query.search === "string" ? req.query.search.trim().slice(0, 100) : "";
  if (search) {
    const safeSearch = search.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
    filter.$and = [{
      $or: [
        { title: { $regex: safeSearch, $options: "i" } },
        { organization: { $regex: safeSearch, $options: "i" } },
        { category: { $regex: safeSearch, $options: "i" } },
        { location: { $regex: safeSearch, $options: "i" } },
      ],
    }];
  }
  const location = typeof req.query.location === "string" ? req.query.location.trim().slice(0, 100) : "";
  if (location) filter.location = { $regex: location.replace(/[.*+?^${}()|[\]\\]/g, "\\$&"), $options: "i" };
  const workMode = typeof req.query.workMode === "string" ? req.query.workMode : "";
  if (["onsite", "hybrid", "remote"].includes(workMode)) filter.workMode = workMode;
  if (req.query.fresherOnly === "true") filter.fresherFriendly = true;

  const userId = getSessionUserId(req);
  const user = userId ? await User.findById(userId).select("degree dept graduationYear experienceYears skills") : null;
  const sortBy: Record<string, 1 | -1> = req.query.sort === "deadline"
    ? { applicationDeadline: 1 as const, publishedAt: -1 as const }
    : { publishedAt: -1 as const, updatedAt: -1 as const };
  const records = await Opportunity.find(filter).sort(sortBy).limit(100).lean();
  const eligibilityFilter = typeof req.query.eligibility === "string" ? req.query.eligibility : "";
  const opportunities = records.map((opportunity) => ({
    ...opportunity,
    eligibility: user ? determineEligibility(opportunity, user) : "potentially-eligible",
  })).filter((opportunity) =>
    !["eligible", "potentially-eligible", "not-eligible"].includes(eligibilityFilter) ||
    opportunity.eligibility === eligibilityFilter
  );
  const latestRun = await OpportunitySyncRun.findOne({ successfulSources: { $gt: 0 } })
    .sort({ finishedAt: -1 })
    .select("finishedAt");
  res.json({
    message: "Verified opportunities loaded.",
    opportunities,
    lastSuccessfulUpdateAt: latestRun?.finishedAt ?? null,
  });
});

router.post("/opportunities", async (req, res) => {
  const id = userId(req, res);
  if (!id) return;
  const body = req.body;
  if (
    typeof body.title !== "string" ||
    typeof body.organization !== "string" ||
    typeof body.category !== "string" ||
    typeof body.officialNotificationUrl !== "string"
  ) {
    res.status(400).json({ message: "Official opportunity details are incomplete." });
    return;
  }
  const opportunity = await Opportunity.create({
    ...body,
    lastVerifiedAt: new Date(),
    status: "verification-required",
    updateHistory: [{ checkedAt: new Date(), note: "Created; official source verification required." }],
  });
  res.status(201).json({ message: "Opportunity submitted for verification.", opportunity });
});

export function registerRealtimeMessaging(io: SocketIOServer): void {
  io.use((socket, next) => {
    const userId = getSessionUserId({ headers: socket.handshake.headers });
    if (!userId) {
      next(new Error("Unauthorized"));
      return;
    }
    socket.data.userId = userId;
    next();
  });

  io.on("connection", (socket) => {
    socket.join(`user:${socket.data.userId}`);

    socket.on("typing", (recipientId: string) => {
      if (/^[a-f\d]{24}$/i.test(recipientId)) {
        socket.to(`user:${recipientId}`).emit("typing", {
          senderId: socket.data.userId,
        });
      }
    });

    socket.on("encrypted-message", (payload: Record<string, unknown>) => {
      if (
        typeof payload.recipient !== "string" ||
        typeof payload.ciphertext !== "string" ||
        typeof payload.senderDeviceId !== "string" ||
        typeof payload.recipientDeviceId !== "string"
      ) return;
      let attachment: { ciphertextUrl: string; mediaType: string; size: number } | undefined;
      if (typeof payload.attachment === "object" && payload.attachment !== null) {
        const candidate = payload.attachment as Record<string, unknown>;
        if (
          typeof candidate.ciphertextUrl === "string" &&
          typeof candidate.mediaType === "string" &&
          typeof candidate.size === "number"
        ) {
          attachment = {
            ciphertextUrl: candidate.ciphertextUrl,
            mediaType: candidate.mediaType,
            size: candidate.size,
          };
        }
      }
      const ids = [socket.data.userId as string, payload.recipient].sort();
      void Message.create({
        conversationId: ids.join(":"),
        sender: socket.data.userId,
        recipient: payload.recipient,
        ciphertext: payload.ciphertext,
        senderDeviceId: payload.senderDeviceId,
        recipientDeviceId: payload.recipientDeviceId,
        protocol: "Signal-Protocol",
        attachment,
      }).then((message) => {
        if (!message) return;
        socket.to(`user:${payload.recipient}`).emit("encrypted-message", message);
        socket.emit("message-status", { id: message._id, status: "sent" });
      }).catch(() => {
        socket.emit("message-status", { status: "failed" });
      });
    });
  });
}

export default router;
