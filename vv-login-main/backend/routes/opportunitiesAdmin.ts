import { Router, type Request, type Response } from "express";
import User from "../models/User";
import { OpportunitySyncRun } from "../models/Ecosystem";
import { getSessionUserId } from "../auth/session";
import { officialOpportunitySources } from "../jobs/opportunitySources";
import { runOpportunitySync } from "../jobs/opportunitySync";

const router = Router();

async function requireOpportunityAdmin(req: Request, res: Response): Promise<boolean> {
  const userId = getSessionUserId(req);
  if (!userId) {
    res.status(401).json({ message: "Please sign in to access opportunity monitoring." });
    return false;
  }
  const user = await User.findById(userId).select("email");
  if (!user) {
    res.status(401).json({ message: "Your account could not be verified." });
    return false;
  }
  const allowedEmails = new Set(
    (process.env.OPPORTUNITY_ADMIN_EMAILS ?? "")
      .split(",")
      .map((email) => email.trim().toLowerCase())
      .filter(Boolean)
  );
  if (!allowedEmails.has(user.email.toLowerCase())) {
    res.status(403).json({ message: "You are not authorized to manage opportunity updates." });
    return false;
  }
  return true;
}

function nextScheduledRun(from = new Date()): Date {
  const next = new Date(from);
  next.setUTCHours(2, 15, 0, 0);
  if (next.getTime() <= from.getTime()) next.setUTCDate(next.getUTCDate() + 1);
  return next;
}

router.get("/admin/opportunities/status", async (req, res) => {
  if (!await requireOpportunityAdmin(req, res)) return;
  const recentRuns = await OpportunitySyncRun.find().sort({ startedAt: -1 }).limit(20).lean();
  const latestSuccessful = recentRuns.find((run) => run.successfulSources > 0);
  res.json({
    message: "Opportunity sync monitoring loaded.",
    status: {
      sources: officialOpportunitySources.map(({ id, name, url }) => ({ id, name, url })),
      lastSuccessfulUpdateAt: latestSuccessful?.finishedAt ?? null,
      nextScheduledAt: nextScheduledRun(),
      recentRuns,
    },
  });
});

router.post("/admin/opportunities/refresh", async (req, res) => {
  if (!await requireOpportunityAdmin(req, res)) return;
  try {
    const run = await runOpportunitySync();
    res.json({ message: "Official opportunity source check completed.", run });
  } catch (error) {
    console.error("Manual opportunity refresh failed:", error);
    res.status(500).json({ message: error instanceof Error ? error.message : "Opportunity refresh failed." });
  }
});

export default router;
