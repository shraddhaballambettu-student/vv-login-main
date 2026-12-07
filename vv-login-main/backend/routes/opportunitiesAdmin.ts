import { createHash } from "node:crypto";
import { isIP } from "node:net";
import { Router, type Request, type Response } from "express";
import User from "../models/User";
import { OpportunitySourceConfig, OpportunitySyncRun } from "../models/Ecosystem";
import { getSessionUserId } from "../auth/session";
import {
  officialOpportunitySources,
  type OpportunitySourceCategory,
} from "../jobs/opportunitySources";
import { runOpportunitySync } from "../jobs/opportunitySync";

const router = Router();

const sourceCategories: OpportunitySourceCategory[] = [
  "government-jobs",
  "private-jobs",
  "internships",
  "apprenticeships",
  "company-careers",
];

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

function validOfficialPortalUrl(value: unknown): URL | null {
  if (typeof value !== "string" || value.length > 2048) return null;
  try {
    const url = new URL(value);
    const hostname = url.hostname.toLowerCase().replace(/^\[|\]$/g, "");
    if (
      url.protocol !== "https:" ||
      url.username ||
      url.password ||
      (url.port && url.port !== "443") ||
      isIP(hostname) ||
      hostname === "localhost" ||
      hostname.endsWith(".localhost") ||
      hostname.endsWith(".local") ||
      !hostname.includes(".")
    ) return null;
    return url;
  } catch {
    return null;
  }
}

async function sourceList() {
  const configs = await OpportunitySourceConfig.find().lean();
  const configById = new Map(configs.map((config) => [config.sourceId, config]));
  const recentRun = await OpportunitySyncRun.findOne().sort({ startedAt: -1 }).select("sourceResults").lean();
  const checkById = new Map((recentRun?.sourceResults ?? []).map((check) => [check.sourceId, check]));
  const successfulChecks = await OpportunitySyncRun.aggregate<{ _id: string; checkedAt: Date }>([
    { $unwind: "$sourceResults" },
    {
      $match: {
        "sourceResults.status": { $in: ["success", "manual-verification"] },
        "sourceResults.checkedAt": { $exists: true },
      },
    },
    { $sort: { "sourceResults.checkedAt": -1 } },
    { $group: { _id: "$sourceResults.sourceId", checkedAt: { $first: "$sourceResults.checkedAt" } } },
  ]);
  const successfulCheckById = new Map(successfulChecks.map((check) => [check._id, check.checkedAt]));
  const builtInIds = new Set(officialOpportunitySources.map((source) => source.id));
  const builtIn = officialOpportunitySources.map((source) => {
    const config = configById.get(source.id);
    const check = checkById.get(source.id);
    return {
      id: source.id,
      name: source.name,
      url: source.url,
      category: source.category,
      mode: source.mode,
      manualReason: source.manualReason ?? null,
      enabled: config?.enabled ?? true,
      lastCheck: check ?? null,
      lastSuccessfulCheckAt: successfulCheckById.get(source.id) ?? null,
    };
  });
  const custom = configs
    .filter((config) => config.custom && !builtInIds.has(config.sourceId))
    .map((config) => ({
      id: config.sourceId,
      name: config.name,
      url: config.url,
      category: config.category,
      mode: "manual-verification" as const,
      manualReason: config.manualReason ?? "A source-specific parser must be validated before listings can be imported.",
      enabled: config.enabled,
      lastCheck: checkById.get(config.sourceId) ?? null,
      lastSuccessfulCheckAt: successfulCheckById.get(config.sourceId) ?? null,
    }));
  return [...builtIn, ...custom];
}

router.get("/admin/opportunities/status", async (req, res) => {
  if (!await requireOpportunityAdmin(req, res)) return;
  const [recentRuns, latestSuccessful] = await Promise.all([
    OpportunitySyncRun.find().sort({ startedAt: -1 }).limit(20).lean(),
    OpportunitySyncRun.findOne({ successfulSources: { $gt: 0 } }).sort({ finishedAt: -1 }).select("finishedAt").lean(),
  ]);
  res.json({
    message: "Opportunity sync monitoring loaded.",
    status: {
      sources: await sourceList(),
      lastSuccessfulUpdateAt: latestSuccessful?.finishedAt ?? null,
      nextScheduledAt: nextScheduledRun(),
      recentRuns,
    },
  });
});

router.post("/admin/opportunities/sources", async (req, res) => {
  if (!await requireOpportunityAdmin(req, res)) return;
  const adminUserId = getSessionUserId(req);
  if (!adminUserId) return;
  const name = typeof req.body.name === "string" ? req.body.name.trim() : "";
  const url = validOfficialPortalUrl(req.body.url);
  const category = req.body.category as OpportunitySourceCategory;
  if (!name || name.length > 160 || !url || !sourceCategories.includes(category)) {
    res.status(400).json({ message: "Provide a portal name, public HTTPS URL and valid source category." });
    return;
  }
  const canonicalUrl = url.toString();
  if (officialOpportunitySources.some((source) => source.url === canonicalUrl)) {
    res.status(409).json({ message: "This official portal is already in the source registry." });
    return;
  }
  const sourceId = `custom-${createHash("sha256").update(canonicalUrl).digest("hex").slice(0, 24)}`;
  try {
    await OpportunitySourceConfig.create({
      sourceId,
      name,
      url: canonicalUrl,
      category,
      enabled: false,
      custom: true,
      manualReason: "New custom portals require manual review and a validated source-specific parser before automatic listing ingestion.",
      createdBy: adminUserId,
    });
  } catch (error) {
    if (typeof error === "object" && error !== null && "code" in error && error.code === 11000) {
      res.status(409).json({ message: "This portal has already been added." });
      return;
    }
    throw error;
  }
  res.status(201).json({ message: "Portal added disabled. Verify that it is an official public source, then enable monitoring.", sources: await sourceList() });
});

router.patch("/admin/opportunities/sources/:sourceId", async (req, res) => {
  if (!await requireOpportunityAdmin(req, res)) return;
  if (typeof req.body.enabled !== "boolean") {
    res.status(400).json({ message: "Choose whether this source should be monitored." });
    return;
  }
  const source = officialOpportunitySources.find((item) => item.id === req.params.sourceId);
  const existing = await OpportunitySourceConfig.findOne({ sourceId: req.params.sourceId });
  if (!source && !existing?.custom) {
    res.status(404).json({ message: "Opportunity source not found." });
    return;
  }
  if (existing) {
    existing.enabled = req.body.enabled;
    await existing.save();
  } else if (source) {
    await OpportunitySourceConfig.create({
      sourceId: source.id,
      name: source.name,
      url: source.url,
      category: source.category,
      enabled: req.body.enabled,
      custom: false,
      manualReason: source.manualReason,
    });
  }
  res.json({ message: "Opportunity source availability updated.", sources: await sourceList() });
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
