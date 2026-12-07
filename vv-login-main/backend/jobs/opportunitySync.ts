import { Resolver } from "node:dns/promises";
import { BlockList, isIP } from "node:net";
import { request as httpsRequest, type RequestOptions } from "node:https";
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
const allowedJsonTypes = ["application/json"];
const maximumResponseBytes = 5 * 1024 * 1024;
const maximumRedirects = 5;
let syncInProgress = false;

const nonPublicIpv4 = new BlockList();
for (const subnet of [
  ["0.0.0.0", 8],
  ["10.0.0.0", 8],
  ["100.64.0.0", 10],
  ["127.0.0.0", 8],
  ["169.254.0.0", 16],
  ["172.16.0.0", 12],
  ["192.0.0.0", 24],
  ["192.0.2.0", 24],
  ["192.31.196.0", 24],
  ["192.52.193.0", 24],
  ["192.88.99.0", 24],
  ["192.168.0.0", 16],
  ["192.175.48.0", 24],
  ["198.18.0.0", 15],
  ["198.51.100.0", 24],
  ["203.0.113.0", 24],
  ["224.0.0.0", 4],
  ["240.0.0.0", 4],
] as const) {
  nonPublicIpv4.addSubnet(subnet[0], subnet[1], "ipv4");
}

const globalUnicastIpv6 = new BlockList();
globalUnicastIpv6.addSubnet("2000::", 3, "ipv6");
const nonPublicIpv6 = new BlockList();
for (const subnet of [
  ["2001::", 23],
  ["2002::", 16],
  ["2001:db8::", 32],
  ["3fff::", 20],
] as const) {
  nonPublicIpv6.addSubnet(subnet[0], subnet[1], "ipv6");
}

export function isPubliclyRoutableAddress(address: string): boolean {
  const family = isIP(address);
  if (family === 4) return !nonPublicIpv4.check(address, "ipv4");
  if (family === 6) {
    return globalUnicastIpv6.check(address, "ipv6") && !nonPublicIpv6.check(address, "ipv6");
  }
  return false;
}

export function isAllowedOfficialUrl(value: string, hosts: string[]): boolean {
  try {
    const url = new URL(value);
    const hostname = url.hostname.toLowerCase().replace(/^\[|\]$/g, "");
    return url.protocol === "https:" &&
      !url.username &&
      !url.password &&
      !url.port &&
      isIP(hostname) === 0 &&
      hosts.some((host) => host.toLowerCase() === hostname);
  } catch {
    return false;
  }
}

function isDuplicateKeyError(error: unknown): boolean {
  return typeof error === "object" && error !== null && "code" in error && error.code === 11000;
}

function errorCode(error: unknown): string | undefined {
  return typeof error === "object" && error !== null && "code" in error && typeof error.code === "string"
    ? error.code
    : undefined;
}

async function resolvePublicAddress(hostname: string, timeoutMs: number): Promise<{ address: string; family: 4 | 6 }> {
  const resolver = new Resolver();
  const timeout = setTimeout(() => resolver.cancel(), timeoutMs);
  try {
    const results = await Promise.allSettled([
      resolver.resolve4(hostname),
      resolver.resolve6(hostname),
    ]);
    const errors = results
      .filter((result): result is PromiseRejectedResult => result.status === "rejected")
      .map((result) => result.reason as unknown);
    if (errors.some((error) => !["ENODATA", "ENOTFOUND"].includes(errorCode(error) ?? ""))) {
      throw new Error("Official source DNS lookup failed.");
    }

    const addresses = results.flatMap((result, index) =>
      result.status === "fulfilled"
        ? result.value.map((address) => ({ address, family: index === 0 ? 4 as const : 6 as const }))
        : []
    );
    if (!addresses.length) throw new Error("Official source did not resolve to a public address.");
    if (addresses.some(({ address }) => !isPubliclyRoutableAddress(address))) {
      throw new Error("Official source resolved to a non-public IP address.");
    }
    return addresses[0];
  } finally {
    clearTimeout(timeout);
  }
}

interface OfficialResponse {
  status: number;
  headers: import("node:http").IncomingHttpHeaders;
  body: Buffer;
}

function requestPinnedAddress(
  url: URL,
  address: { address: string; family: 4 | 6 },
  timeoutMs: number
): Promise<OfficialResponse> {
  return new Promise((resolve, reject) => {
    let settled = false;
    const fail = (error: Error) => {
      if (settled) return;
      settled = true;
      request.destroy(error);
      reject(error);
    };
    const options: RequestOptions = {
      headers: {
       Accept: "text/html,application/xhtml+xml,application/pdf,application/json",
        "User-Agent": "VVPortal-OpportunityMonitor/1.0 (+official-source monitoring)",
      },
      timeout: timeoutMs,
      lookup: (_hostname, _options, callback) => callback(null, address.address, address.family),
    };
    const request = httpsRequest(url, options, (response) => {
      if (settled) {
        response.destroy();
        return;
      }
      response.once("aborted", () => fail(new Error("Official source response was interrupted.")));
      response.once("error", fail);
      const contentLength = response.headers["content-length"];
      if (typeof contentLength === "string" && /^\d+$/.test(contentLength) &&
          Number(contentLength) > maximumResponseBytes) {
        fail(new Error("Official listing exceeded the 5 MB limit."));
        return;
      }

      const chunks: Buffer[] = [];
      let totalBytes = 0;
      response.on("data", (chunk: Buffer | string) => {
        const buffer = Buffer.isBuffer(chunk) ? chunk : Buffer.from(chunk);
        totalBytes += buffer.length;
        if (totalBytes > maximumResponseBytes) {
          fail(new Error("Official listing exceeded the 5 MB limit."));
          return;
        }
        chunks.push(buffer);
      });
      response.once("end", () => {
        if (settled) return;
        settled = true;
        resolve({
          status: response.statusCode ?? 0,
          headers: response.headers,
          body: Buffer.concat(chunks),
        });
      });
    });
    request.once("error", fail);
    request.once("timeout", () => fail(new Error("Official source request timed out.")));
    request.end();
  });
}

async function requestOfficialUrlOnce(urlValue: string, hosts: string[], timeoutMs: number): Promise<OfficialResponse> {
  const deadline = Date.now() + timeoutMs;
  let url = new URL(urlValue);
  for (let redirects = 0; ; redirects += 1) {
    if (!isAllowedOfficialUrl(url.toString(), hosts)) {
      throw new Error("Source URL is not on its HTTPS official-host allowlist.");
    }
    const remainingMs = deadline - Date.now();
    if (remainingMs <= 0) throw new Error("Official source request timed out.");
    const address = await resolvePublicAddress(url.hostname, remainingMs);
    const requestTimeRemaining = deadline - Date.now();
    if (requestTimeRemaining <= 0) throw new Error("Official source request timed out.");
    const response = await requestPinnedAddress(url, address, requestTimeRemaining);
    if (![301, 302, 303, 307, 308].includes(response.status)) return response;
    if (redirects >= maximumRedirects) throw new Error("Official source exceeded the redirect limit.");
    const location = response.headers.location;
    if (!location) throw new Error("Official source redirect did not include a destination.");
    try {
      url = new URL(location, url);
    } catch {
      throw new Error("Official source returned an invalid redirect destination.");
    }
  }
}

export function isRetryableSourceError(error: unknown): boolean {
  const code = typeof error === "object" && error !== null && "code" in error
    ? error.code
    : undefined;
  if (typeof code === "string" && [
    "ECONNREFUSED",
    "ECONNRESET",
    "ETIMEDOUT",
    "EHOSTUNREACH",
    "ENETUNREACH",
    "EPIPE",
    "EAI_AGAIN",
    "SERVFAIL",
    "ESOCKETTIMEDOUT",
  ].includes(code)) return true;
  return error instanceof Error && /timed out|response was interrupted|DNS lookup failed/i.test(error.message);
}

export function isRetryableHttpStatus(status: number): boolean {
  return status === 408 || status === 425 || status === 429 || status >= 500;
}

async function requestOfficialUrl(urlValue: string, hosts: string[], timeoutMs: number): Promise<OfficialResponse> {
  for (let attempt = 0; ; attempt += 1) {
    try {
      const response = await requestOfficialUrlOnce(urlValue, hosts, timeoutMs);
      if (!isRetryableHttpStatus(response.status) || attempt >= 2) return response;
    } catch (error) {
      if (!isRetryableSourceError(error) || attempt >= 2) throw error;
    }
    await new Promise((resolve) => setTimeout(resolve, 250 * 2 ** attempt));
  }
}

async function fetchOfficialPage(
  url: string,
  hosts: string[],
  timeoutMs = requestTimeoutMs
): Promise<{ html: string; httpStatus: number }> {
  const response = await requestOfficialUrl(url, hosts, timeoutMs);
  if (response.status < 200 || response.status >= 300) {
    throw new Error(`Official source returned HTTP ${response.status}.`);
  }
  const contentType = String(response.headers["content-type"] ?? "").toLowerCase();
  if (!allowedHtmlTypes.some((type) => contentType.includes(type))) {
    throw new Error("Official source did not return an HTML listing.");
  }
  return { html: response.body.toString("utf8"), httpStatus: response.status };
}

async function fetchOfficialJson(
  url: string,
  hosts: string[],
  timeoutMs = requestTimeoutMs
): Promise<{ data: unknown; httpStatus: number }> {
  const response = await requestOfficialUrl(url, hosts, timeoutMs);

  if (response.status < 200 || response.status >= 300) {
    throw new Error(`Official source returned HTTP ${response.status}.`);
  }

  const contentType = String(response.headers["content-type"] ?? "").toLowerCase();
  if (!allowedJsonTypes.some((type) => contentType.includes(type))) {
    throw new Error("Official source did not return a JSON listing.");
  }

  let data: unknown;
  try {
    data = JSON.parse(response.body.toString("utf8"));
  } catch {
    throw new Error("Official source returned invalid JSON.");
  }

  return { data, httpStatus: response.status };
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
  try {
    const response = await requestOfficialUrl(url, hosts, requestTimeoutMs);
    return response.status >= 200 && response.status < 300;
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
  if (existing && ["open", "upcoming"].includes(existing.status) && candidate.status === "verification-required") {
    return { opportunity: existing, isNew: false, changed: false };
  }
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
        const now = new Date();
let httpStatus: number;
let candidates: DiscoveredOpportunity[];

if (source.jsonParser) {
  const checked = await fetchOfficialJson(source.url, source.hosts);
  httpStatus = checked.httpStatus;

  candidates = source.jsonParser(checked.data, now);

  if (source.id === "aicte-internship-catalogue") {
    const payload = checked.data as { totalPages?: unknown };
    const totalPages = payload.totalPages;

    if (
      typeof totalPages !== "number" ||
      !Number.isInteger(totalPages) ||
      totalPages < 1 ||
      totalPages > 50
    ) {
      throw new Error("AICTE returned an invalid pagination count.");
    }

    for (let page = 2; page <= totalPages; page += 1) {
      const pageUrl = new URL(source.url);
      pageUrl.searchParams.set("page", String(page));

      const nextPage = await fetchOfficialJson(pageUrl.toString(), source.hosts);
      httpStatus = nextPage.httpStatus;
      candidates.push(...source.jsonParser(nextPage.data, now));
    }
  }
} else if (source.parser) {
  const checked = await fetchOfficialPage(source.url, source.hosts);
  httpStatus = checked.httpStatus;
  candidates = source.parser(checked.html, now);
} else {
  throw new Error("Automatic source has no validated listing parser.");
}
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
          httpStatus,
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
