import { Router } from "express";
import { CareerRoadmap, type ICareerGoalPlan } from "../models/CareerRoadmap";
import ProfileFile from "../models/ProfileFile";
import User from "../models/User";
import { getSessionUserId } from "../auth/session";

const router = Router();

type ActivityRange = "week" | "month" | "year";

router.get("/student-progress", async (req, res) => {
  const userId = getSessionUserId(req);
  if (!userId) {
    res.status(401).json({ message: "Your session has expired. Please login again." });
    return;
  }
  const range = (typeof req.query.range === "string" ? req.query.range : "week") as ActivityRange;
  if (!["week", "month", "year"].includes(range)) {
    res.status(400).json({ message: "Choose a weekly, monthly or yearly progress range." });
    return;
  }
  const user = await User.findById(userId).select("name dept college degree graduationYear skills interests projects certifications resumeUrl");
  if (!user) {
    res.status(401).json({ message: "Your account could not be verified." });
    return;
  }
  const [roadmap, resume, certificates] = await Promise.all([
    CareerRoadmap.findOne({ user: userId }).select("activeGoalId plans updatedAt").lean(),
    ProfileFile.findOne({ owner: userId, kind: "resume" }).select("_id").lean(),
    ProfileFile.find({ owner: userId, kind: "certificate" }).select("_id").lean(),
  ]);
  const profileFields = [
    Boolean(user.name.trim()),
    typeof user.dept === "string" && Boolean(user.dept.trim()),
    Boolean(user.college?.trim()),
    Boolean(user.degree?.trim()),
    Boolean(user.graduationYear),
    (user.skills ?? []).length > 0,
    Boolean(resume || user.resumeUrl),
    (user.interests ?? []).length > 0,
  ];
  const profileCompletion = Math.round(profileFields.filter(Boolean).length / profileFields.length * 100);
  const profileProjects = user.projects ?? [];
  const plans = roadmap?.plans ?? [];
  const activePlan = plans.find((plan) => plan.goalId === roadmap?.activeGoalId);
  const analyzedPlans = plans.map((plan: ICareerGoalPlan) => {
    const completedMilestones = plan.completedMilestones ?? [];
    const completedMilestoneCount = new Set(completedMilestones).size;
    const completedResources = plan.completedResources ?? [];
    const savedResources = plan.savedResources ?? [];
    const projects = plan.projects ?? [];
    const completedProjects = projects.filter((project) => project.status === "completed").length;
    return {
      goalId: plan.goalId,
      progressAvailable: completedResources.length > 0,
      completedActivities: completedMilestoneCount + completedResources.length + completedProjects,
      totalActivities: null,
      progressPercent: null,
      completedMilestones: completedMilestoneCount,
      totalMilestones: 5,
      completedLearningTasks: completedResources.length,
      savedResources: savedResources.length,
      inProgressLearningTasks: null,
      remainingLearningTasks: null,
      completedProjects,
      totalProjects: projects.length,
    };
  });
  const activeStats = analyzedPlans.find((plan) => plan.goalId === roadmap?.activeGoalId);
  const readiness = [
    Boolean(resume || user.resumeUrl),
    (user.skills ?? []).length > 0,
    profileProjects.length > 0 || plans.some((plan) => (plan.projects ?? []).length > 0),
    certificates.length > 0 || (user.certifications ?? []).length > 0,
  ];
  res.json({
    message: "Student progress loaded.",
    progress: {
      profile: {
        completionPercent: profileCompletion,
        completedFields: profileFields.filter(Boolean).length,
        totalFields: profileFields.length,
      },
      roadmap: {
        activeGoalId: roadmap?.activeGoalId ?? "",
        plans: analyzedPlans,
        activityUpdatedAt: roadmap?.updatedAt ?? null,
      },
      learning: {
        range,
        activityAvailable: false,
        completedTasksInRange: null,
        buckets: [],
        activeGoal: {
          completedTasks: activeStats?.completedLearningTasks ?? null,
          inProgressTasks: null,
          remainingTasks: null,
          progressAvailable: activeStats?.progressAvailable ?? false,
        },
        coursesCompleted: null,
        learningHours: null,
      },
      projects: {
        completed: plans.reduce((total, plan) =>
          total + (plan.projects ?? []).filter((project) => project.status === "completed").length, 0),
        tracked: plans.reduce((total, plan) => total + (plan.projects ?? []).length, 0),
      },
      certificates: {
        count: certificates.length + (user.certifications ?? []).length,
      },
      careerReadiness: {
        percent: Math.round(readiness.filter(Boolean).length / readiness.length * 100),
        signals: [
          { id: "resume", label: "Resume", complete: readiness[0] },
          { id: "skills", label: "Skills on profile", complete: readiness[1] },
          { id: "projects", label: "Projects", complete: readiness[2] },
          { id: "certificates", label: "Certificates", complete: readiness[3] },
          { id: "interview-preparation", label: "Interview preparation", complete: null },
        ],
      },
      applications: { trackingAvailable: false },
    },
  });
});

export default router;
