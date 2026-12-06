import mongoose, { Schema, type Types } from "mongoose";

export type RoadmapProjectStatus = "planned" | "in-progress" | "completed";

export interface ICareerRoadmapProject {
  id: string;
  title: string;
  description: string;
  status: RoadmapProjectStatus;
  link?: string;
}

export interface ICareerGoalPlan {
  goalId: string;
  customGoal: string;
  completedMilestones: string[];
  completedResources: string[];
  savedResources: string[];
  projects: ICareerRoadmapProject[];
}

export interface ICareerRoadmap {
  user: Types.ObjectId;
  activeGoalId: string;
  plans: ICareerGoalPlan[];
  createdAt: Date;
  updatedAt: Date;
}

const roadmapProjectSchema = new Schema<ICareerRoadmapProject>({
  id: { type: String, required: true, trim: true, maxlength: 80 },
  title: { type: String, required: true, trim: true, maxlength: 120 },
  description: { type: String, trim: true, maxlength: 1000, default: "" },
  status: { type: String, enum: ["planned", "in-progress", "completed"], default: "planned" },
  link: { type: String, trim: true, maxlength: 2048 },
}, { _id: false });

const careerGoalPlanSchema = new Schema<ICareerGoalPlan>({
  goalId: { type: String, required: true, trim: true, maxlength: 60 },
  customGoal: { type: String, trim: true, maxlength: 80, default: "" },
  completedMilestones: { type: [String], default: [] },
  completedResources: { type: [String], default: [] },
  savedResources: { type: [String], default: [] },
  projects: { type: [roadmapProjectSchema], default: [] },
}, { _id: false });

const careerRoadmapSchema = new Schema<ICareerRoadmap>({
  user: { type: Schema.Types.ObjectId, ref: "User", required: true, unique: true, index: true },
  activeGoalId: { type: String, trim: true, maxlength: 60, default: "" },
  plans: { type: [careerGoalPlanSchema], default: [] },
}, { timestamps: true });

export const CareerRoadmap = mongoose.model<ICareerRoadmap>("CareerRoadmap", careerRoadmapSchema);
