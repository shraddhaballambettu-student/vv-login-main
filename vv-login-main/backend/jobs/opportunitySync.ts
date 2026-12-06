import mongoose from "mongoose";
import nodemailer from "nodemailer";
import User from "../models/User";
import {
  Opportunity,
  OpportunityNotification,
  OpportunitySourceConfig,
  OpportunitySyncRun,
} from "../models/Ecosystem";
import {
  officialOpportunitySources,
  type DiscoveredOpportunity,
  type OfficialOpportunitySource,
} from "./opportunitySources";

const requestTimeoutMs = 20_000;
const allowedHtmlTypes = ["text/html", "application/xhtml+xml"];
let syncInProgress = false;

function isDuplicateKeyError(error: unknown): boolean {
  return typeof error === "object" && error !== null && "code" in error && error.code === 11000;
}

function hostIsAllowed(url: string, hosts: string[]): boolean {
  try {
    const parsed = new URL(url);
    return parsed.protocol === "https:" && hosts.includes(parsed.hostname.toLowerCase());
  } catch {
    return false;
  }
}

async function fetchOfficialPage(
  url: string,
  hosts: string[],
  timeoutMs = requestTimeoutMs
): Promise<{ html: string; httpStatus: number }> {
  if (!hostIsAllowed(url, hosts)) throw new Error("Source URL is not on its HTTPS official-host allowlist.");
  const response = await fetch(url, {
    headers: {
      Accept: "text/html,application/xhtml+xml",
      "User-Agent": "VVPortal-OpportunityMonitor/1.0 (+official-source monitoring)",
    },
    redirect: "follow",
    signal: AbortSignal.timeout(timeoutMs),
  });
  if (!response.ok) throw new Error(`Official source returned HTTP ${response.status}.`);
  if (!hostIsAllowed(response.url, hosts)) throw new Error("Official source redirected outside its allowlist.");
  const contentType = response.headers.get("content-type")?.toLowerCase() ?? "";
  if (!allowedHtmlTypes.some((type) => contentType.includes(type))) {
    throw new Error("Official source did not return an HTML listing.");
  }
  const contentLength = Number(response.headers.get("content-length") ?? 0);
  if (contentLength > 5 * 1024 * 1024) throw new Error("Official listing exceeded the 5 MB limit.");
  const html = await response.text();
  if (html.length > 5 * 1024 * 1024) throw new Error("Official listing exceeded the 5 MB limit.");
  return { html, httpStatus: response.status };
}

async function configuredSources(): Promise<OfficialOpportunitySource[]> {
  const configs = await OpportunitySourceConfig.find().lean();
  const configById = new Map(configs.map((config) => [config.sourceId, config]));
  const builtInIds = new Set(officialOpportunitySources.map((source) => source.id));
  const builtIn = officialOpportunitySources.map((source) => ({
    ...source,
    enabled: configById.get(source.id)?.enabled ?? true,
  }));
  const custom = configs
    .filter((config) => config.custom && !builtInIds.has(config.sourceId))
    .map((config): OfficialOpportunitySource => ({
      id: config.sourceId,
      name: config.name,
      url: config.url,
      hosts: [new URL(config.url).hostname.toLowerCase()],
      category: config.category,
      mode: "manual-verification",
      manualReason: config.manualReason ?? "Custom sources require an approved source-specific parser before automatic listing ingestion.",
      enabled: config.enabled,
    }));
  return [...builtIn, ...custom];
}

async function checkManualSource(source: OfficialOpportunitySource) {
  const checkedAt = new Date();
  try {
    const checked = await fetchOfficialPage(source.url, source.hosts, 8_000);
    return {
      result: {
        sourceId: source.id,
        sourceName: source.name,
        url: source.url,
        category: source.category,
        mode: source.mode,
        status: "manual-verification" as const,
        checkedAt,
        httpStatus: checked.httpStatus,
        opportunitiesDiscovered: 0,
        message: source.manualReason ?? "Portal reachable; listings still require manual verification.",
      },
    };
  } catch (error) {
    const message = error instanceof Error ? error.message : "Source check failed.";
    return {
      result: {
        sourceId: source.id,
        sourceName: source.name,
        url: source.url,
        category: source.category,
        mode: source.mode,
        status: "failed" as const,
        checkedAt,
        opportunitiesDiscovered: 0,
        message: message.slice(0, 500),
      },
      error: message.slice(0, 500),
    };
  }
}

async function verifyOfficialLink(url: string, hosts: string[]): Promise<boolean> {
  if (!hostIsAllowed(url, hosts)) return false;
  try {
    const response = await fetch(url, {
      headers: { Accept: "text/html,application/xhtml+xml,application/pdf" },
      redirect: "follow",
      signal: AbortSignal.timeout(requestTimeoutMs),
    });
    const valid = response.ok && hostIsAllowed(response.url, hosts);
    await response.body?.cancel();
    return valid;
  } catch {
    return false;
  }
}

function normalized(value: string): string {
  return value.toLocaleLowerCase().replace(/[^a-z\d]+/g, "");
}

type EligibilityResult = "eligible" | "potentially-eligible" | "not-eligible";

export function determineEligibility(
  opportunity: Pick<DiscoveredOpportunity, "degrees" | "branches" | "graduationYears" | "requiredSkills"> & { experienceYears?: number },
  user: Pick<InstanceType<typeof User>, "degree" | "dept" | "graduationYear" | "experienceYears" | "skills">
): EligibilityResult {
  let knownCriteria = 0;
  let hasUnknownCriteria = false;

  if (opportunity.degrees.length) {
    if (!user.degree) hasUnknownCriteria = true;
    else if (!opportunity.degrees.some((degree) => normalized(degree) === normalized(user.degree ?? ""))) return "not-eligible";
    else knownCriteria += 1;
  }
  if (opportunity.branches.length) {
    if (!user.dept) hasUnknownCriteria = true;
    else if (!opportunity.branches.some((department) => normalized(department) === normalized(user.dept))) return "not-eligible";
    else knownCriteria += 1;
  }
  if (opportunity.graduationYears.length) {
    if (!user.graduationYear) hasUnknownCriteria = true;
    else if (!opportunity.graduationYears.includes(user.graduationYear)) return "not-eligible";
    else knownCriteria += 1;
  }
  if (opportunity.requiredSkills.length) {
    const skills = (user.skills ?? []).map(normalized);
    if (!skills.length) hasUnknownCriteria = true;
    else if (!opportunity.requiredSkills.every((skill) => skills.includes(normalized(skill)))) return "not-eligible";
    else knownCriteria += 1;
  }
  if (typeof opportunity.experienceYears === "number") {
    if (typeof user.experienceYears !== "number") hasUnknownCriteria = true;
    else if (user.experienceYears < opportunity.experienceYears) return "not-eligible";
    else knownCriteria += 1;
  }

  return knownCriteria > 0 && !hasUnknownCriteria ? "eligible" : "potentially-eligible";
}

function createMailer() {
  const host = process.env.SMTP_HOST?.trim();
  const from = process.env.SMTP_FROM?.trim();
  const port = Number(process.env.SMTP_PORT || 587);
  if (!host || !from || !Number.isInteger(port) || port < 1 || port > 65535) return null;
  const username = process.env.SMTP_USER?.trim();
  const password = process.env.SMTP_PASSWORD;
  return {
    from,
    transport: nodemailer.createTransport({
      host,
      port,
      secure: port === 465,
      auth: username && password ? { user: username, pass: password } : undefined,
      connectionTimeout: requestTimeoutMs,
      greetingTimeout: requestTimeoutMs,
      socketTimeout: requestTimeoutMs,
    }),
  };
}

async function notifyMatchingStudents(
  opportunity: InstanceType<typeof Opportunity>
): Promise<{ inApp: number; emailsSent: number; emailFailures: number }> {
  const stats = { inApp: 0, emailsSent: 0, emailFailures: 0 };
  if (!["open", "upcoming"].includes(opportunity.status) || !opportunity.sourceVerifiedAt) return stats;
  if (opportunity.applicationDeadline && opportunity.applicationDeadline.getTime() < Date.now()) return stats;

  const users = await User.find({
    $or: [
      { opportunityInAppNotifications: { $ne: false } },
      { opportunityEmailNotifications: true },
    ],
  }).select("_id email name degree dept graduationYear experienceYears skills opportunityInAppNotifications opportunityEmailNotifications");
  const mailer = createMailer();

  for (const user of users) {
    const eligibility = determineEligibility(opportunity, user);
    if (eligibility === "not-eligible") continue;
    const inAppVisible = user.opportunityInAppNotifications ?? true;
    const emailRequested = user.opportunityEmailNotifications ?? false;
    if (!inAppVisible && !emailRequested) continue;

    let notification: InstanceType<typeof OpportunityNotification>;
    try {
      notification = await OpportunityNotification.create({
        user: user._id,
        opportunity: opportunity._id,
        eligibility,
        inAppVisible,
        emailStatus: emailRequested ? "pending" : "not-requested",
      });
    } catch (error) {
      if (isDuplicateKeyError(error)) continue;
      throw error;
    }

    if (inAppVisible) stats.inApp += 1;
    if (!emailRequested) continue;
    if (!mailer) {
      await OpportunityNotification.updateOne(
        { _id: notification._id },
        { $set: { emailStatus: "failed", emailError: "SMTP email settings are not configured." } }
      );
      stats.emailFailures += 1;
      continue;
    }
    try {
      await mailer.transport.sendMail({
        from: mailer.from,
        to: user.email,
        subject: `VV Portal opportunity: ${opportunity.title}`,
        text: [
          `Hello ${user.name},`,
          ``,
          `${opportunity.title} at ${opportunity.organization} may match your profile (${eligibility.replace("-", " ")}).`,
          opportunity.applicationDeadline ? `Application deadline: ${opportunity.applicationDeadline.toISOString()}` : "",
          `Review the official details: ${opportunity.officialNotificationUrl}`,
          ``,
          `Eligibility may need verification against the official notice.`,
        ].filter(Boolean).join("\n"),
      });
      await OpportunityNotification.updateOne({ _id: notification._id }, { $set: { emailStatus: "sent" } });
      stats.emailsSent += 1;
    } catch (error) {
      const emailError = error instanceof Error ? error.message.slice(0, 500) : "SMTP delivery failed.";
      await OpportunityNotification.updateOne(
        { _id: notification._id },
        { $set: { emailStatus: "failed", emailError } }
      );
      stats.emailFailures += 1;
    }
  }
  return stats;
}

async function upsertOpportunity(candidate: DiscoveredOpportunity, now: Date): Promise<{
  opportunity: InstanceType<typeof Opportunity>;
  isNew: boolean;
  changed: boolean;
}> {
  const values = {
    ...candidate,
    lastVerifiedAt: now,
    sourceVerifiedAt: now,
  };
  const existing = await Opportunity.findOne({ sourceKey: candidate.sourceKey });
  if (!existing) {
    try {
      const opportunity = await Opportunity.create({
        ...values,
        updateHistory: [{ checkedAt: now, note: "Discovered from an official source." }],
      });
      return { opportunity, isNew: true, changed: true };
    } catch (error) {
      if (!isDuplicateKeyError(error)) throw error;
    }
  }

  const opportunity = existing ?? await Opportunity.findOne({ sourceKey: candidate.sourceKey });
  if (!opportunity) throw new Error("Opportunity was not found after a duplicate source key.");
  const wasOpen = ["open", "upcoming"].includes(opportunity.status);
  const changed = [
    "title", "organization", "type", "category", "officialNotificationUrl",
    "officialApplicationUrl", "applicationDeadline", "publishedAt", "status",
    "degrees", "branches", "graduationYears", "requiredSkills", "experienceYears",
    "fresherFriendly", "cgpa", "location", "workMode", "salaryOrStipend", "eligibilitySummary",
  ].some((key) => {
    const oldValue = opportunity.get(key);
    const newValue = values[key as keyof typeof values];
    if (oldValue instanceof Date && newValue instanceof Date) return oldValue.getTime() !== newValue.getTime();
    if (Array.isArray(oldValue) && Array.isArray(newValue)) return JSON.stringify(oldValue) !== JSON.stringify(newValue);
    return String(oldValue ?? "") !== String(newValue ?? "");
  });
  opportunity.set(values);
  if (changed) {
    opportunity.updateHistory.push({
      checkedAt: now,
      note: "Official source details changed.",
    });
    if (opportunity.updateHistory.length > 20) opportunity.updateHistory.splice(0, opportunity.updateHistory.length - 20);
  }
  await opportunity.save();
  return { opportunity, isNew: false, changed: changed || !wasOpen && ["open", "upcoming"].includes(opportunity.status) };
}

export async function runOpportunitySync(): Promise<InstanceType<typeof OpportunitySyncRun>> {
  if (syncInProgress) throw new Error("An opportunity sync is already running on this server.");
  syncInProgress = true;
  const startedAt = new Date();
  let run: InstanceType<typeof OpportunitySyncRun>;
  try {
    await Promise.all([
      Opportunity.init(),
      OpportunityNotification.init(),
      OpportunitySourceConfig.init(),
      OpportunitySyncRun.init(),
    ]);
    run = new OpportunitySyncRun({
      startedAt,
      status: "failed",
      sourcesChecked: 0,
      successfulSources: 0,
      opportunitiesDiscovered: 0,
      newOpportunities: 0,
      updatedOpportunities: 0,
      verificationFailures: 0,
      expiredOpportunities: 0,
      inAppNotifications: 0,
      emailsSent: 0,
      emailFailures: 0,
      manualVerificationSources: 0,
      sourceResults: [],
      failedSources: [],
    });
    await run.save();
  } catch (error) {
    syncInProgress = false;
    throw error;
  }

  try {
    const sources = await configuredSources();
    const enabledSources = sources.filter((source) => source.enabled !== false);
    run.sourcesChecked = enabledSources.length;
    for (const source of sources.filter((item) => item.enabled === false)) {
      run.sourceResults.push({
          sourceId: source.id,
          sourceName: source.name,
          url: source.url,
          category: source.category,
          mode: source.mode,
          status: "disabled",
          opportunitiesDiscovered: 0,
          message: "Source monitoring is disabled by an administrator.",
        });
    }

    const manualSources = enabledSources.filter((source) => source.mode === "manual-verification");
    run.manualVerificationSources = manualSources.length;
    let manualSourceIndex = 0;
    await Promise.all(Array.from({ length: Math.min(5, manualSources.length) }, async () => {
      while (manualSourceIndex < manualSources.length) {
        const source = manualSources[manualSourceIndex++];
        if (!source) return;
        const check = await checkManualSource(source);
        run.sourceResults.push(check.result);
        if (check.error) {
          run.failedSources.push({ sourceName: source.name, url: source.url, error: check.error });
        }
      }
    }));

    for (const source of enabledSources.filter((item) => item.mode === "automatic")) {
      try {
        if (!source.parser) throw new Error("Automatic source has no validated listing parser.");
        const checked = await fetchOfficialPage(source.url, source.hosts);
        const candidates = source.parser(checked.html, new Date());
        run.successfulSources += 1;
        run.opportunitiesDiscovered += candidates.length;
        run.sourceResults.push({
          sourceId: source.id,
          sourceName: source.name,
          url: source.url,
          category: source.category,
          mode: source.mode,
          status: "success",
          checkedAt: new Date(),
          httpStatus: checked.httpStatus,
          opportunitiesDiscovered: candidates.length,
        });
        for (const candidate of candidates) {
          try {
            if (candidate.status === "verification-required") run.verificationFailures += 1;
            let publishStatus = candidate.status;
            if (candidate.status === "open") {
              const notificationHosts = source.hosts;
              const applicationHosts = source.applicationHosts ?? source.hosts;
              const notificationVerified = await verifyOfficialLink(candidate.officialNotificationUrl, notificationHosts);
              const applicationVerified = !candidate.officialApplicationUrl ||
                await verifyOfficialLink(candidate.officialApplicationUrl, applicationHosts);
              if (!notificationVerified || !applicationVerified) {
                publishStatus = "verification-required";
                run.verificationFailures += 1;
              }
            }
            const item = { ...candidate, status: publishStatus } as DiscoveredOpportunity;
            const result = await upsertOpportunity(item, new Date());
            if (result.isNew) run.newOpportunities += 1;
            else if (result.changed) run.updatedOpportunities += 1;
            if (result.isNew && publishStatus === "open") {
              const notificationStats = await notifyMatchingStudents(result.opportunity);
              run.inAppNotifications += notificationStats.inApp;
              run.emailsSent += notificationStats.emailsSent;
              run.emailFailures += notificationStats.emailFailures;
            }
          } catch (error) {
            const message = error instanceof Error ? error.message : "Opportunity processing failed.";
            run.failedSources.push({
              sourceName: `${source.name}: ${candidate.title}`,
              url: source.url,
              error: message.slice(0, 500),
            });
          }
        }
      } catch (error) {
        const message = error instanceof Error ? error.message : "Source check failed.";
        run.sourceResults.push({
          sourceId: source.id,
          sourceName: source.name,
          url: source.url,
          category: source.category,
          mode: source.mode,
          status: "failed",
          checkedAt: new Date(),
          opportunitiesDiscovered: 0,
          message: message.slice(0, 500),
        });
        run.failedSources.push({ sourceName: source.name, url: source.url, error: message.slice(0, 500) });
      }
    }

    const now = new Date();
    const expired = await Opportunity.updateMany(
      {
        status: { $in: ["open", "upcoming"] },
        sourceKey: { $exists: true, $ne: "" },
        applicationDeadline: { $lt: now },
      },
      {
        $set: { status: "closed" },
        $push: { updateHistory: { $each: [{ checkedAt: now, note: "Application deadline has passed." }], $slice: -20 } },
      }
    );
    run.expiredOpportunities = expired.modifiedCount;
    run.finishedAt = now;
    const manualChecksSucceeded = run.sourceResults.some((result) => result.status === "manual-verification");
    run.status = run.successfulSources > 0
      ? run.failedSources.length || run.manualVerificationSources ? "partial" : "success"
      : manualChecksSucceeded ? "partial" : "failed";
    await run.save();
    return run;
  } catch (error) {
    run.finishedAt = new Date();
    run.status = run.successfulSources ? "partial" : "failed";
    run.failedSources.push({
      sourceName: "Opportunity sync",
      url: "internal",
      error: error instanceof Error ? error.message.slice(0, 500) : "Unexpected opportunity sync error.",
    });
    await run.save();
    throw error;
  } finally {
    syncInProgress = false;
  }
}

export async function runOpportunitySyncCli(): Promise<void> {
  const mongoUri = process.env.MONGODB_URI;
  if (!mongoUri) throw new Error("MONGODB_URI is required to synchronize opportunities.");
  await mongoose.connect(mongoUri);
  try {
    const run = await runOpportunitySync();
    console.log(JSON.stringify({
      runId: String(run._id),
      status: run.status,
      sourcesChecked: run.sourcesChecked,
      successfulSources: run.successfulSources,
      manualVerificationSources: run.manualVerificationSources,
      opportunitiesDiscovered: run.opportunitiesDiscovered,
      newOpportunities: run.newOpportunities,
      updatedOpportunities: run.updatedOpportunities,
      verificationFailures: run.verificationFailures,
      expiredOpportunities: run.expiredOpportunities,
      inAppNotifications: run.inAppNotifications,
      emailsSent: run.emailsSent,
      emailFailures: run.emailFailures,
      failedSources: run.failedSources,
    }));
    if (run.successfulSources === 0) process.exitCode = 1;
  } finally {
    await mongoose.disconnect();
  }
}

if (import.meta.main) {
  await runOpportunitySyncCli().catch((error: unknown) => {
    console.error("Opportunity sync failed:", error instanceof Error ? error.message : error);
    process.exitCode = 1;
  });
}
