import mongoose, { Schema, type Types } from "mongoose";

export interface IProfileFile {
  owner: Types.ObjectId;
  kind: "resume" | "certificate";
  storageName: string;
  filename: string;
  mimeType: string;
  size: number;
  title?: string;
  createdAt: Date;
  updatedAt: Date;
}

const profileFileSchema = new Schema<IProfileFile>({
  owner: { type: Schema.Types.ObjectId, ref: "User", required: true, index: true },
  kind: { type: String, enum: ["resume", "certificate"], required: true, index: true },
  storageName: { type: String, required: true, unique: true },
  filename: { type: String, required: true, maxlength: 180 },
  mimeType: { type: String, required: true },
  size: { type: Number, required: true, min: 1 },
  title: { type: String, trim: true, maxlength: 120 },
}, { timestamps: true });

profileFileSchema.index({ owner: 1, kind: 1 });

const ProfileFile = mongoose.model<IProfileFile>("ProfileFile", profileFileSchema);

export default ProfileFile;
