import mongoose, { Schema, type Types } from "mongoose";

export interface IConnection {
  requester: Types.ObjectId;
  recipient: Types.ObjectId;
  status: "pending" | "accepted" | "blocked";
  createdAt: Date;
  updatedAt: Date;
}

export interface IMessage {
  conversationId: string;
  sender: Types.ObjectId;
  recipient: Types.ObjectId;
  ciphertext: string;
  senderDeviceId: string;
  recipientDeviceId: string;
  protocol: "Signal-Protocol";
  attachment?: {
    ciphertextUrl: string;
    mediaType: string;
    size: number;
  };
  deliveredAt?: Date;
  readAt?: Date;
  createdAt: Date;
  updatedAt: Date;
}

export interface ICommunity {
  name: string;
  description: string;
  category: string;
  college?: string;
  owner: Types.ObjectId;
  members: Types.ObjectId[];
  moderators: Types.ObjectId[];
  createdAt: Date;
  updatedAt: Date;
}

export interface ICampusPost {
  title: string;
  summary: string;
  category: string;
  sourceUrl: string;
  embedUrl?: string;
  thumbnailUrl?: string;
  creatorName?: string;
  submittedBy: Types.ObjectId;
  status: "discovered" | "validation" | "pending" | "approved" | "rejected";
  reportCount: number;
  savedBy: Types.ObjectId[];
  createdAt: Date;
  updatedAt: Date;
}

export interface IOpportunity {
  title: string;
  organization: string;
  type: "job" | "internship" | "government-exam";
  category: string;
  officialNotificationUrl: string;
  officialApplicationUrl?: string;
  degrees: string[];
  branches: string[];
  graduationYears: number[];
  requiredSkills: string[];
  experienceYears?: number;
  fresherFriendly: boolean;
  cgpa?: string;
  location?: string;
  workMode?: "onsite" | "hybrid" | "remote";
  salaryOrStipend?: string;
  applicationDeadline?: Date;
  publishedAt?: Date;
  sourceKey?: string;
  sourceName?: string;
  sourceVerifiedAt?: Date;
  eligibilitySummary?: string;
  lastVerifiedAt: Date;
  status: "open" | "upcoming" | "closed" | "postponed" | "cancelled" | "verification-required";
  updateHistory: Array<{ checkedAt: Date; note: string }>;
  createdAt: Date;
  updatedAt: Date;
}

export interface IOpportunitySyncRun {
  startedAt: Date;
  finishedAt?: Date;
  status: "success" | "partial" | "failed";
  sourcesChecked: number;
  successfulSources: number;
  opportunitiesDiscovered: number;
  newOpportunities: number;
  updatedOpportunities: number;
  verificationFailures: number;
  expiredOpportunities: number;
  inAppNotifications: number;
  emailsSent: number;
  emailFailures: number;
  manualVerificationSources: number;
  sourceResults: Array<{
    sourceId: string;
    sourceName: string;
    url: string;
    category: "government-jobs" | "private-jobs" | "internships" | "apprenticeships" | "company-careers";
    mode: "automatic" | "manual-verification";
    status: "success" | "manual-verification" | "failed" | "disabled";
    checkedAt?: Date;
    httpStatus?: number;
    opportunitiesDiscovered: number;
    message?: string;
  }>;
  failedSources: Array<{ sourceName: string; url: string; error: string }>;
  createdAt: Date;
  updatedAt: Date;
}

export interface IOpportunitySourceConfig {
  sourceId: string;
  name: string;
  url: string;
  category: "government-jobs" | "private-jobs" | "internships" | "apprenticeships" | "company-careers";
  enabled: boolean;
  custom: boolean;
  manualReason?: string;
  createdBy?: Types.ObjectId;
  createdAt: Date;
  updatedAt: Date;
}

export interface IOpportunityNotification {
  user: Types.ObjectId;
  opportunity: Types.ObjectId;
  eligibility: "eligible" | "potentially-eligible";
  inAppVisible: boolean;
  emailStatus: "not-requested" | "pending" | "sent" | "failed";
  emailError?: string;
  readAt?: Date;
  createdAt: Date;
  updatedAt: Date;
}

const connectionSchema = new Schema<IConnection>({
  requester: { type: Schema.Types.ObjectId, ref: "User", required: true, index: true },
  recipient: { type: Schema.Types.ObjectId, ref: "User", required: true, index: true },
  status: { type: String, enum: ["pending", "accepted", "blocked"], default: "pending", index: true },
}, { timestamps: true });

connectionSchema.index({ requester: 1, recipient: 1 }, { unique: true });

const messageSchema = new Schema<IMessage>({
  conversationId: { type: String, required: true, index: true },
  sender: { type: Schema.Types.ObjectId, ref: "User", required: true, index: true },
  recipient: { type: Schema.Types.ObjectId, ref: "User", required: true, index: true },
  ciphertext: { type: String, required: true },
  senderDeviceId: { type: String, required: true },
  recipientDeviceId: { type: String, required: true },
  protocol: { type: String, enum: ["Signal-Protocol"], default: "Signal-Protocol", required: true },
  attachment: {
    ciphertextUrl: String,
    mediaType: String,
    size: Number,
  },
  deliveredAt: Date,
  readAt: Date,
}, { timestamps: true });

const communitySchema = new Schema<ICommunity>({
  name: { type: String, required: true, trim: true, maxlength: 120 },
  description: { type: String, required: true, trim: true, maxlength: 1000 },
  category: { type: String, required: true, trim: true, maxlength: 80 },
  college: { type: String, trim: true, maxlength: 150 },
  owner: { type: Schema.Types.ObjectId, ref: "User", required: true },
  members: { type: [{ type: Schema.Types.ObjectId, ref: "User" }], default: [] },
  moderators: { type: [{ type: Schema.Types.ObjectId, ref: "User" }], default: [] },
}, { timestamps: true });

const campusPostSchema = new Schema<ICampusPost>({
  title: { type: String, required: true, trim: true, maxlength: 180 },
  summary: { type: String, required: true, trim: true, maxlength: 2000 },
  category: { type: String, required: true, trim: true, maxlength: 80 },
  sourceUrl: { type: String, required: true, trim: true, maxlength: 2048 },
  embedUrl: { type: String, trim: true, maxlength: 2048 },
  thumbnailUrl: { type: String, trim: true, maxlength: 2048 },
  creatorName: { type: String, trim: true, maxlength: 120 },
  submittedBy: { type: Schema.Types.ObjectId, ref: "User", required: true },
  status: {
    type: String,
    enum: ["discovered", "validation", "pending", "approved", "rejected"],
    default: "pending",
    index: true,
  },
  reportCount: { type: Number, default: 0 },
  savedBy: { type: [{ type: Schema.Types.ObjectId, ref: "User" }], default: [] },
}, { timestamps: true });

const opportunitySchema = new Schema<IOpportunity>({
  title: { type: String, required: true, trim: true, maxlength: 300 },
  organization: { type: String, required: true, trim: true, maxlength: 180 },
  type: { type: String, enum: ["job", "internship", "government-exam"], required: true, index: true },
  category: { type: String, required: true, trim: true, maxlength: 100 },
  officialNotificationUrl: { type: String, required: true, trim: true, maxlength: 2048 },
  officialApplicationUrl: { type: String, trim: true, maxlength: 2048 },
  degrees: { type: [String], default: [] },
  branches: { type: [String], default: [] },
  graduationYears: { type: [Number], default: [] },
  requiredSkills: { type: [String], default: [] },
  experienceYears: { type: Number, min: 0 },
  fresherFriendly: { type: Boolean, default: false },
  cgpa: { type: String, trim: true, maxlength: 80 },
  location: { type: String, trim: true, maxlength: 150 },
  workMode: { type: String, enum: ["onsite", "hybrid", "remote"] },
  salaryOrStipend: { type: String, trim: true, maxlength: 150 },
  applicationDeadline: Date,
  publishedAt: Date,
  sourceKey: { type: String, trim: true, maxlength: 128 },
  sourceName: { type: String, trim: true, maxlength: 160 },
  sourceVerifiedAt: Date,
  eligibilitySummary: { type: String, trim: true, maxlength: 1000 },
  lastVerifiedAt: { type: Date, required: true, default: Date.now },
  status: {
    type: String,
    enum: ["open", "upcoming", "closed", "postponed", "cancelled", "verification-required"],
    default: "verification-required",
  },
  updateHistory: { type: [{ checkedAt: Date, note: String }], default: [] },
}, { timestamps: true });

opportunitySchema.index({ sourceKey: 1 }, { unique: true, sparse: true });
opportunitySchema.index({ status: 1, type: 1, applicationDeadline: 1 });
opportunitySchema.index({ publishedAt: -1, updatedAt: -1 });

const opportunitySyncRunSchema = new Schema<IOpportunitySyncRun>({
  startedAt: { type: Date, required: true, index: true },
  finishedAt: Date,
  status: { type: String, enum: ["success", "partial", "failed"], required: true, index: true },
  sourcesChecked: { type: Number, default: 0 },
  successfulSources: { type: Number, default: 0 },
  opportunitiesDiscovered: { type: Number, default: 0 },
  newOpportunities: { type: Number, default: 0 },
  updatedOpportunities: { type: Number, default: 0 },
  verificationFailures: { type: Number, default: 0 },
  expiredOpportunities: { type: Number, default: 0 },
  inAppNotifications: { type: Number, default: 0 },
  emailsSent: { type: Number, default: 0 },
  emailFailures: { type: Number, default: 0 },
  manualVerificationSources: { type: Number, default: 0 },
  sourceResults: {
    type: [{
      sourceId: { type: String, required: true },
      sourceName: { type: String, required: true },
      url: { type: String, required: true },
      category: {
        type: String,
        enum: ["government-jobs", "private-jobs", "internships", "apprenticeships", "company-careers"],
        required: true,
      },
      mode: { type: String, enum: ["automatic", "manual-verification"], required: true },
      status: { type: String, enum: ["success", "manual-verification", "failed", "disabled"], required: true },
      checkedAt: Date,
      httpStatus: Number,
      opportunitiesDiscovered: { type: Number, default: 0 },
      message: { type: String, maxlength: 500 },
    }],
    default: [],
  },
  failedSources: {
    type: [{
      sourceName: { type: String, required: true },
      url: { type: String, required: true },
      error: { type: String, required: true },
    }],
    default: [],
  },
}, { timestamps: true });

const opportunitySourceConfigSchema = new Schema<IOpportunitySourceConfig>({
  sourceId: { type: String, required: true, trim: true, maxlength: 100 },
  name: { type: String, required: true, trim: true, maxlength: 160 },
  url: { type: String, required: true, trim: true, maxlength: 2048 },
  category: {
    type: String,
    enum: ["government-jobs", "private-jobs", "internships", "apprenticeships", "company-careers"],
    required: true,
  },
  enabled: { type: Boolean, default: true },
  custom: { type: Boolean, default: true },
  manualReason: { type: String, trim: true, maxlength: 500 },
  createdBy: { type: Schema.Types.ObjectId, ref: "User" },
}, { timestamps: true });

opportunitySourceConfigSchema.index({ sourceId: 1 }, { unique: true });

const opportunityNotificationSchema = new Schema<IOpportunityNotification>({
  user: { type: Schema.Types.ObjectId, ref: "User", required: true },
  opportunity: { type: Schema.Types.ObjectId, ref: "Opportunity", required: true },
  eligibility: { type: String, enum: ["eligible", "potentially-eligible"], required: true },
  inAppVisible: { type: Boolean, default: true },
  emailStatus: {
    type: String,
    enum: ["not-requested", "pending", "sent", "failed"],
    default: "not-requested",
  },
  emailError: { type: String, maxlength: 500 },
  readAt: Date,
}, { timestamps: true });

opportunityNotificationSchema.index({ user: 1, opportunity: 1 }, { unique: true });
opportunityNotificationSchema.index({ user: 1, createdAt: -1 });

export const Connection = mongoose.model<IConnection>("Connection", connectionSchema);
export const Message = mongoose.model<IMessage>("Message", messageSchema);
export const Community = mongoose.model<ICommunity>("Community", communitySchema);
export const CampusPost = mongoose.model<ICampusPost>("CampusPost", campusPostSchema);
export const Opportunity = mongoose.model<IOpportunity>("Opportunity", opportunitySchema);
export const OpportunitySyncRun = mongoose.model<IOpportunitySyncRun>("OpportunitySyncRun", opportunitySyncRunSchema);
export const OpportunitySourceConfig = mongoose.model<IOpportunitySourceConfig>("OpportunitySourceConfig", opportunitySourceConfigSchema);
export const OpportunityNotification = mongoose.model<IOpportunityNotification>("OpportunityNotification", opportunityNotificationSchema);
