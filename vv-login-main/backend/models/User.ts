// ------------------------------------------------------------
// models/User.ts
// A "model" describes what a User looks like in the database.
// Mongoose will create a collection called "users" in MongoDB.
// ------------------------------------------------------------

import mongoose, { Schema } from "mongoose";

// 1. A TypeScript interface: the shape of a user in our code
export interface IUser {
  name: string;
  dept:string;
  email: string;
  password?: string; // this is the HASH, never the real password
  profilePicture?: string;
  college?: string;
  degree?: string;
  experienceYears?: number;
  branch?: string;
  graduationYear?: number;
  skills: string[];
  interests: string[];
  projects: string[];
  certifications: string[];
  careerPreferences: string[];
  resumeUrl?: string;
  collegeVerification: "none" | "pending" | "verified" | "rejected";
  profileVisibility: "public" | "connections" | "private";
  theme: "light" | "dark" | "system";
  opportunityInAppNotifications?: boolean;
  opportunityEmailNotifications?: boolean;
  createdAt: Date;
  updatedAt: Date;
}

// 2. A Mongoose schema: the rules for a user in the database
//    <IUser> links the two, so TypeScript knows what fields a user has
const userSchema = new Schema<IUser>(
  {
    name: {
      type: String,
      required: true,
      trim: true,
    },
    dept: {
      type: String,
      required: true,
      trim: true,
    },
    email: {
      type: String,
      required: true,
      unique: true, // two users cannot have the same email
      lowercase: true, // "Ravi@Mail.com" is saved as "ravi@mail.com"
      trim: true,
    },
    password: {
      type: String,
      required: false,
      // NOTE: we never save the real password.
      // We save a "hash" (scrambled version) made by Bun.password.
    },
    profilePicture: { type: String, trim: true, maxlength: 2048 },
    college: { type: String, trim: true, maxlength: 150, default: "" },
    degree: { type: String, trim: true, maxlength: 80, default: "" },
    experienceYears: { type: Number, min: 0, max: 80 },
    branch: { type: String, trim: true, maxlength: 120, default: "" },
    graduationYear: { type: Number, min: 1950, max: 2100 },
    skills: { type: [String], default: [] },
    interests: { type: [String], default: [] },
    projects: { type: [String], default: [] },
    certifications: { type: [String], default: [] },
    careerPreferences: { type: [String], default: [] },
    resumeUrl: { type: String, trim: true, maxlength: 2048 },
    collegeVerification: {
      type: String,
      enum: ["none", "pending", "verified", "rejected"],
      default: "none",
    },
    profileVisibility: {
      type: String,
      enum: ["public", "connections", "private"],
      default: "public",
    },
    theme: {
      type: String,
      enum: ["light", "dark", "system"],
      default: "system",
    },
    opportunityInAppNotifications: { type: Boolean, default: true },
    opportunityEmailNotifications: { type: Boolean, default: false },
  },
  {
    timestamps: true, // automatically adds createdAt and updatedAt
  }
);

// 3. The model: what we use to find, create and update users
const User = mongoose.model<IUser>("User", userSchema);

export default User;
