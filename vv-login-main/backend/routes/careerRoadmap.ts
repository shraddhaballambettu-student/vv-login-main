import { Router } from "express";
import {
  CareerRoadmap,
  type ICareerGoalPlan,
  type ICareerRoadmapProject,
  type RoadmapProjectStatus,
} from "../models/CareerRoadmap";
import { getSessionUserId } from "../auth/session";

const router = Router();

const goalIds = new Set([
  "software-developer",
  "full-stack-developer",
  "data-analyst",
  "data-scientist",
  "ai-ml-engineer",
  "cybersecurity-engineer",
  "cloud-engineer",
  "ui-ux-designer",
  "core-engineering",
  "government-jobs",
  "higher-studies",
  "other",
]);
const milestoneIds = new Set([
  "profile-foundation",
  "review-skills",
  "build-project",
  "review-opportunities",
]);

function currentUserId(req: Parameters<typeof getSessionUserId>[0]): string | null {
  return getSessionUserId(req);
}

function parseStringList(value: unknown, maximum: number): string[] | null {
  if (!Array.isArray(value) || value.length > maximum) return null;
  if (!value.every((item) => typeof item === "string" && /^[a-z\d][a-z\d:_-]{0,79}$/i.test(item))) return null;
  return [...new Set(value)];
}

function parseProjects(value: unknown): ICareerRoadmapProject[] | null {
  if (!Array.isArray(value) || value.length > 30) return null;
  const projects: ICareerRoadmapProject[] = [];
  for (const project of value) {
    if (typeof project !== "object" || project === null) return null;
    const item = project as Record<string, unknown>;
    if (
      typeof item.id !== "string" || !/^[a-z\d][a-z\d-]{0,79}$/i.test(item.id) ||
      typeof item.title !== "string" || !item.title.trim() || item.title.length > 120 ||
      typeof item.description !== "string" || item.description.length > 1000 ||
      !["planned", "in-progress", "completed"].includes(String(item.status))
    ) return null;
    let link: string | undefined;
    if (item.link !== undefined && item.link !== "") {
      if (typeof item.link !== "string" || item.link.length > 2048) return null;
      try {
        const parsed = new URL(item.link);
        if (parsed.protocol !== "https:") return null;
        link = parsed.toString();
      } catch {
        return null;
      }
    }
    projects.push({
      id: item.id,
      title: item.title.trim(),
      description: item.description.trim(),
      status: item.status as RoadmapProjectStatus,
      link,
    });
  }
  return projects;
}

router.get("/career-roadmap", async (req, res) => {
  const userId = currentUserId(req);
  if (!userId) {
    res.status(401).json({ message: "Your session has expired. Please login again." });
    return;
  }
  const roadmap = await CareerRoadmap.findOne({ user: userId }).select("activeGoalId plans updatedAt").lean();
  res.json({ message: "Career roadmap loaded.", roadmap });
});

router.put("/career-roadmap", async (req, res) => {
  const userId = currentUserId(req);
  if (!userId) {
    res.status(401).json({ message: "Your session has expired. Please login again." });
    return;
  }

  const body = typeof req.body === "object" && req.body !== null
    ? req.body as Record<string, unknown>
    : {};
  const goalId = typeof body.goalId === "string" ? body.goalId : "";
  const customGoal = typeof body.customGoal === "string" ? body.customGoal.trim() : "";
  if (!goalIds.has(goalId)) {
    res.status(400).json({ message: "Choose one of the available career goals." });
    return;
  }
  if (goalId === "other" && (!customGoal || customGoal.length > 80)) {
    res.status(400).json({ message: "Enter a custom career goal up to 80 characters." });
    return;
  }
  const completedMilestones = parseStringList(body.completedMilestones, 20);
  const completedResources = parseStringList(body.completedResources, 100);
  const savedResources = parseStringList(body.savedResources, 100);
  const projects = parseProjects(body.projects);
  if (!completedMilestones || completedMilestones.some((id) => !milestoneIds.has(id))) {
    res.status(400).json({ message: "The completed milestones are invalid." });
    return;
  }
  if (!completedResources || !savedResources || !projects) {
    res.status(400).json({ message: "Check the saved learning progress and project details." });
    return;
  }

  const plan: ICareerGoalPlan = {
    goalId,
    customGoal: goalId === "other" ? customGoal : "",
    completedMilestones,
    completedResources,
    savedResources,
    projects,
  };
  let roadmap = await CareerRoadmap.findOne({ user: userId });
  if (!roadmap) roadmap = new CareerRoadmap({ user: userId, activeGoalId: goalId, plans: [] });
  const existingPlanIndex = roadmap.plans.findIndex((entry) => entry.goalId === goalId);
  if (existingPlanIndex >= 0) roadmap.plans.splice(existingPlanIndex, 1, plan);
  else roadmap.plans.push(plan);
  roadmap.activeGoalId = goalId;
  await roadmap.save();

  res.json({
    message: "Roadmap progress saved.",
    roadmap: {
      activeGoalId: roadmap.activeGoalId,
      plans: roadmap.plans,
      updatedAt: roadmap.updatedAt,
    },
  });
});

export default router;
