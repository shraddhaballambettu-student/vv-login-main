import { createHash } from "node:crypto";

export interface OfficialOpportunitySource {
  id: string;
  name: string;
  url: string;
  hosts: string[];
  category: OpportunitySourceCategory;
  mode: "automatic" | "manual-verification";
  manualReason?: string;
  enabled?: boolean;
  applicationUrl?: string;
  applicationHosts?: string[];
  parser?: (html: string, now: Date) => DiscoveredOpportunity[];
  jsonParser?: (data: unknown, now: Date) => DiscoveredOpportunity[];
}

export type OpportunitySourceCategory =
  | "government-jobs"
  | "private-jobs"
  | "internships"
  | "apprenticeships"
  | "company-careers";

export interface DiscoveredOpportunity {
  sourceKey: string;
  sourceName: string;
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
  fresherFriendly: boolean;
  location?: string;
  applicationDeadline?: Date;
  publishedAt?: Date;
  status: "open" | "closed" | "verification-required";
  eligibilitySummary: string;
}

const isroHosts = ["www.isro.gov.in"];
const upscHosts = ["upsc.gov.in", "www.upsc.gov.in"];
const upscApplicationHosts = ["upsconline.nic.in", "www.upsconline.nic.in"];

function manualPortal(
  id: string,
  name: string,
  url: string,
  category: OpportunitySourceCategory,
  manualReason = "No source-specific vacancy parser has been validated; listings require manual verification.",
  additionalHosts: string[] = []
): OfficialOpportunitySource {
  const host = new URL(url).hostname.toLowerCase();
  return {
    id,
    name,
    url,
    category,
    hosts: [...new Set([host, ...additionalHosts])],
    mode: "manual-verification",
    manualReason,
  };
}

function stripMarkup(value: string): string {
  return value
    .replace(/<script\b[^>]*>[\s\S]*?<\/script>/gi, " ")
    .replace(/<style\b[^>]*>[\s\S]*?<\/style>/gi, " ")
    .replace(/<[^>]*>/g, " ")
    .replace(/&nbsp;|&#160;/gi, " ")
    .replace(/&amp;/gi, "&")
    .replace(/&quot;/gi, "\"")
    .replace(/&#39;|&apos;/gi, "'")
    .replace(/&lt;/gi, "<")
    .replace(/&gt;/gi, ">")
    .replace(/&#(\d+);/g, (_match, code: string) => String.fromCodePoint(Number(code)))
    .replace(/&#x([\da-f]+);/gi, (_match, code: string) => String.fromCodePoint(parseInt(code, 16)))
    .replace(/\s+/g, " ")
    .trim();
}

function officialUrl(href: string, base: string, hosts: string[]): string | undefined {
  try {
    const url = new URL(href, base);
    if (url.protocol !== "https:" || !hosts.includes(url.hostname.toLowerCase())) return undefined;
    return url.toString();
  } catch {
    return undefined;
  }
}

function sourceKey(prefix: string, value: string): string {
  const key = `${prefix}:${value}`;
  if (key.length <= 128) return key;
  return `${prefix}:${createHash("sha256").update(value).digest("hex")}`;
}

function getCellByClass(row: string, className: string): string {
  const escapedClass = className.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
  const expression = new RegExp(
    `<td\\b[^>]*class\\s*=\\s*["'][^"']*\\b${escapedClass}\\b[^"']*["'][^>]*>([\\s\\S]*?)<\\/td>`,
    "i"
  );
  return stripMarkup(row.match(expression)?.[1] ?? "");
}

function tableRows(html: string): string[] {
  return [...html.matchAll(/<tr\b[^>]*>([\s\S]*?)<\/tr>/gi)].map((match) => match[1]);
}

function tableCells(row: string): string[] {
  return [...row.matchAll(/<td\b[^>]*>([\s\S]*?)<\/td>/gi)]
    .map((match) => stripMarkup(match[1]))
    .filter(Boolean);
}

function firstLink(row: string, base: string, hosts: string[]): string | undefined {
  const match = row.match(/<a\b[^>]*href\s*=\s*["']([^"']+)["']/i);
  return match ? officialUrl(match[1], base, hosts) : undefined;
}

function parseOfficialDate(value: string, endOfDay = false): Date | undefined {
  const text = value.replace(/,/g, " ").replace(/\s+/g, " ").trim();
  if (!text || /^(?:na|n\/a|—|-|not applicable)$/i.test(text)) return undefined;
  const numericDate = text.match(/^(\d{1,2})\/(\d{1,2})\/(\d{4})$/);
  if (numericDate) {
    const day = Number(numericDate[1]);
    const monthName = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"][Number(numericDate[2]) - 1];
    if (!monthName) return undefined;
    return parseOfficialDate(`${day} ${monthName} ${numericDate[3]}`, endOfDay);
  }
  const match = text.match(/^(?:(\d{1,2})\s+([a-z]+)\s+(\d{4})|([a-z]+)\s+(\d{1,2})\s+(\d{4}))(?:\s+(\d{1,2}):(\d{2})\s*(am|pm))?$/i);
  if (!match) return undefined;

  const day = Number(match[1] ?? match[5]);
  const monthName = (match[2] ?? match[4]).toLowerCase();
  const year = Number(match[3] ?? match[6]);
  const month = ["jan", "feb", "mar", "apr", "may", "jun", "jul", "aug", "sep", "oct", "nov", "dec"]
    .findIndex((name) => monthName.startsWith(name));
  if (month < 0 || day < 1 || day > 31) return undefined;
  const calendarDate = new Date(Date.UTC(year, month, day));
  if (calendarDate.getUTCFullYear() !== year || calendarDate.getUTCMonth() !== month || calendarDate.getUTCDate() !== day) return undefined;

  let hour = match[7] ? Number(match[7]) : endOfDay ? 23 : 12;
  const minute = match[8] ? Number(match[8]) : endOfDay ? 59 : 0;
  const period = match[9]?.toLowerCase();
  if (period === "pm" && hour < 12) hour += 12;
  if (period === "am" && hour === 12) hour = 0;
  const seconds = endOfDay && !match[7] ? 59 : 0;
  const date = new Date(`${year}-${String(month + 1).padStart(2, "0")}-${String(day).padStart(2, "0")}T${String(hour).padStart(2, "0")}:${String(minute).padStart(2, "0")}:${String(seconds).padStart(2, "0")}+05:30`);
  return Number.isNaN(date.getTime()) ? undefined : date;
}

function applicationStatus(deadline: Date | undefined, now: Date): DiscoveredOpportunity["status"] {
  if (!deadline) return "verification-required";
  return deadline.getTime() >= now.getTime() ? "open" : "closed";
}

function parseAicteIsoDate(value: unknown, endOfDay = false): Date | undefined {
  if (typeof value !== "string") return undefined;

  const match = value.match(/^(\d{4})-(\d{2})-(\d{2})$/);
  if (!match) return undefined;

  const year = Number(match[1]);
  const month = Number(match[2]);
  const day = Number(match[3]);

  const check = new Date(Date.UTC(year, month - 1, day));
  if (
    check.getUTCFullYear() !== year ||
    check.getUTCMonth() !== month - 1 ||
    check.getUTCDate() !== day
  ) {
    return undefined;
  }

  const time = endOfDay ? "23:59:59" : "00:00:00";
  return new Date(`${value}T${time}+05:30`);
}

export function parseIsroOpportunities(html: string, now: Date): DiscoveredOpportunity[] {
  const results: DiscoveredOpportunity[] = [];
  for (const row of tableRows(html)) {
    const title = getCellByClass(row, "post");
    const organization = getCellByClass(row, "location");
    const advertisement = getCellByClass(row, "advNo");
    const openingDate = getCellByClass(row, "openDate");
    const deadlineText = getCellByClass(row, "closeDate");
    const detailHref = row.match(/location\.href\s*=\s*['"]([^'"]+)['"]/i)?.[1];
    const notificationUrl = detailHref ? officialUrl(detailHref, "https://www.isro.gov.in/", isroHosts) : undefined;
    if (!title || !organization || !notificationUrl) continue;

    const deadline = parseOfficialDate(deadlineText, true);
    results.push({
      sourceKey: `isro:${notificationUrl}`,
      sourceName: "ISRO Current Opportunities",
      title,
      organization,
      type: "job",
      category: "Recruitment",
      officialNotificationUrl: notificationUrl,
      degrees: [],
      branches: [],
      graduationYears: [],
      requiredSkills: [],
      fresherFriendly: false,
      location: organization,
      applicationDeadline: deadline,
      publishedAt: parseOfficialDate(openingDate),
      status: applicationStatus(deadline, now),
      eligibilitySummary: "The official listing does not expose eligibility in its table. Review the official notice before applying.",
    });
  }
  return results;
}

export function parseUpscExaminations(html: string, now: Date): DiscoveredOpportunity[] {
  const results: DiscoveredOpportunity[] = [];
  for (const row of tableRows(html)) {
    const cells = tableCells(row);
    if (cells.length < 4 || /examination name/i.test(cells[0])) continue;
    const notificationUrl = firstLink(row, "https://upsc.gov.in/active-examinations/", upscHosts);
    if (!notificationUrl) continue;
    const deadline = parseOfficialDate(cells[3], true);
    results.push({
      sourceKey: sourceKey("upsc-exam", notificationUrl),
      sourceName: "UPSC Active Examinations",
      title: cells[0],
      organization: "Union Public Service Commission",
      type: "government-exam",
      category: "Government examination",
      officialNotificationUrl: notificationUrl,
      officialApplicationUrl: "https://upsconline.nic.in/",
      degrees: [],
      branches: [],
      graduationYears: [],
      requiredSkills: [],
      fresherFriendly: false,
      location: "India",
      applicationDeadline: deadline,
      status: applicationStatus(deadline, now),
      eligibilitySummary: "The listing does not provide candidate qualifications. Check the official examination notice; eligibility is not inferred from degree names.",
    });
  }
  return results;
}

export function parseUpscRecruitment(html: string, now: Date): DiscoveredOpportunity[] {
  const results: DiscoveredOpportunity[] = [];
  for (const row of tableRows(html)) {
    const cells = tableCells(row);
    if (cells.length < 5 || !/advertisement no\./i.test(cells[0]) || /advertisement number/i.test(cells[0])) continue;
    const applyUrl = firstLink(row, "https://upsc.gov.in/advertisements/", upscApplicationHosts);
    if (!applyUrl) continue;
    results.push({
      sourceKey: `upsc-recruitment:${cells[0]}`,
      sourceName: "UPSC Recruitment Advertisements",
      title: `UPSC Recruitment — ${cells[0]}`,
      organization: "Union Public Service Commission",
      type: "job",
      category: "Government recruitment",
      officialNotificationUrl: "https://upsc.gov.in/advertisements/",
      officialApplicationUrl: applyUrl,
      degrees: [],
      branches: [],
      graduationYears: [],
      requiredSkills: [],
      fresherFriendly: false,
      location: "India",
      publishedAt: parseOfficialDate(cells[1]),
      status: "verification-required",
      eligibilitySummary: "The advertisement is listed by UPSC, but its closing date and detailed eligibility are not present in the listing. Verify the official PDF before applying.",
    });
  }
  void now;
  return results;
}

export function parseAicteInternships(data: unknown, now: Date): DiscoveredOpportunity[] {
  if (!data || typeof data !== "object") return [];

  const payload = data as { items?: unknown };
  if (!Array.isArray(payload.items)) return [];

  const results: DiscoveredOpportunity[] = [];

  for (const raw of payload.items) {
    if (!raw || typeof raw !== "object") continue;

    const item = raw as Record<string, unknown>;
    const id = typeof item.id === "string" ? item.id.trim() : "";
    const title = typeof item.title === "string" ? item.title.trim() : "";
    const organization = typeof item.organization === "string" ? item.organization.trim() : "";

    if (
      !id ||
      !title ||
      !organization ||
      item.verified !== true ||
      typeof item.isOpen !== "boolean"
    ) continue;

    const detailUrl = officialUrl(
      `/internships/${encodeURIComponent(id)}`,
      "https://internship.aicte-india.org/",
      ["internship.aicte-india.org"]
    );
    if (!detailUrl) continue;

    const deadline = parseAicteIsoDate(item.deadline, true);
    const postedAt = parseAicteIsoDate(item.postedDate);

    const stringArray = (value: unknown): string[] =>
      Array.isArray(value)
        ? value.filter((entry): entry is string => typeof entry === "string" && entry.trim().length > 0)
        : [];

    const numberArray = (value: unknown): number[] =>
      Array.isArray(value)
        ? value.filter((entry): entry is number => Number.isInteger(entry))
        : [];

    results.push({
      sourceKey: sourceKey("aicte-internship", id),
      sourceName: "AICTE National Internship Portal",
      title,
      organization,
      type: "internship",
      category: typeof item.category === "string" && item.category.trim()
        ? item.category.trim()
        : "Internship",
      officialNotificationUrl: detailUrl,
      degrees: stringArray(item.qualification),
      branches: stringArray(item.specialisation),
      graduationYears: numberArray(item.graduationYears),
      requiredSkills: stringArray(item.requiredSkills),
      fresherFriendly: false,
      location: typeof item.location === "string" && item.location.trim()
        ? item.location.trim()
        : undefined,
      applicationDeadline: deadline,
      publishedAt: postedAt,
      status: item.isOpen ? applicationStatus(deadline, now) : "closed",
      eligibilitySummary:
        "The AICTE portal marks this listing as verified. Review the official detail page for qualifications, terms, and application instructions; eligibility is not independently inferred.",
    });
  }

  return results;
}

export const officialOpportunitySources: OfficialOpportunitySource[] = [
  {
    id: "isro-current-opportunities",
    name: "ISRO Current Opportunities",
    url: "https://www.isro.gov.in/ViewAllOpportunities.html",
    hosts: isroHosts,
    category: "government-jobs",
    mode: "automatic",
    parser: parseIsroOpportunities,
  },
  {
    id: "upsc-active-examinations",
    name: "UPSC Active Examinations",
    url: "https://upsc.gov.in/active-examinations/",
    hosts: upscHosts,
    category: "government-jobs",
    mode: "automatic",
    applicationUrl: "https://upsconline.nic.in/",
    applicationHosts: upscApplicationHosts,
    parser: parseUpscExaminations,
  },
  {
    id: "upsc-recruitment-advertisements",
    name: "UPSC Recruitment Advertisements",
    url: "https://upsc.gov.in/advertisements/",
    hosts: upscHosts,
    category: "government-jobs",
    mode: "automatic",
    applicationUrl: "https://upsconline.nic.in/",
    applicationHosts: upscApplicationHosts,
    parser: parseUpscRecruitment,
  },
  manualPortal("portal-ncs", "National Career Service", "https://www.ncs.gov.in/", "government-jobs", "The reachable page does not expose a validated vacancy listing to the monitor.", ["ncs.gov.in"]),
  manualPortal("portal-employment-news", "Employment News", "https://employmentnews.gov.in/", "government-jobs", "The official TLS certificate failed validation during the source check."),
  manualPortal("portal-upsc-home", "UPSC", "https://upsc.gov.in/", "government-jobs", "The dedicated UPSC examination and recruitment pages are checked separately.", ["www.upsc.gov.in"]),
  manualPortal("portal-ssc", "Staff Selection Commission", "https://ssc.gov.in/", "government-jobs"),
  manualPortal("portal-ibps", "Institute of Banking Personnel Selection", "https://www.ibps.in/", "government-jobs"),
  manualPortal("portal-sbi-careers", "SBI Careers", "https://sbi.co.in/web/careers", "government-jobs", "The careers page redirects to a newer SBI domain; a vacancy parser is not yet validated.", ["sbi.bank.in"]),
  manualPortal("portal-indian-railways", "Indian Railways", "https://indianrailways.gov.in/", "government-jobs"),
  manualPortal("portal-isro-careers", "ISRO Careers", "https://www.isro.gov.in/Careers.html", "government-jobs", "The separate ISRO opportunities listing is parsed by the existing ISRO source."),
  manualPortal("portal-drdo", "Defence Research and Development Organisation", "https://www.drdo.gov.in/", "government-jobs", "The portal redirects to a localized host and needs a verified listing parser.", ["xn--m1b0a2bb8esed.xn--11b7cb3a6a.xn--h2brj9c"]),
  manualPortal("portal-india-post", "India Post", "https://www.indiapost.gov.in/", "government-jobs"),
  {
    id: "aicte-internship-catalogue",
    name: "AICTE National Internship Portal",
    url: "https://internship.aicte-india.org/api/v1/catalogue/internships?page=1&pageSize=60",
    hosts: ["internship.aicte-india.org"],
    category: "internships",
    mode: "automatic",
    jsonParser: parseAicteInternships,
  },
  manualPortal("portal-pm-internship", "Prime Minister Internship Scheme", "https://pminternship.mca.gov.in/", "internships", "The public page is accessible, but matching and application details require a verified public listings parser."),
  manualPortal("portal-nats", "National Apprenticeship Training Scheme", "https://nats.education.gov.in/", "apprenticeships"),
  manualPortal("portal-apprenticeship-india", "Apprenticeship India", "https://www.apprenticeshipindia.gov.in/", "apprenticeships"),
  manualPortal("portal-meity-internship", "MeitY Internship", "https://intern.meity.gov.in/", "internships", "The portal redirects to sign-in; vacancy data is not publicly available to the monitor."),
  manualPortal("portal-niti-internship", "NITI Aayog Internship", "https://workforindia.niti.gov.in/intern/InternshipEntry/", "internships", "The supplied endpoint failed TLS certificate validation."),
  manualPortal("portal-dpiit-internship", "DPIIT Internship Scheme", "https://apps.dpiit.gov.in/internship/", "internships"),
  manualPortal("portal-moef-internship", "MoEFCC Internship", "https://www.portals.moef.gov.in/internship/", "internships", "The supplied host failed TLS certificate validation."),
  manualPortal("portal-swayamplus", "SWAYAM Plus", "https://swayamplus.education.gov.in/", "internships", "This is a learning portal, not a verified vacancy feed; no jobs or internships are inferred from courses."),
  manualPortal("company-tcs", "TCS Careers", "https://www.tcs.com/careers", "company-careers", "The careers page returned HTTP 403 to the monitor; manual source verification is required."),
  manualPortal("company-infosys", "Infosys Careers", "https://www.infosys.com/careers/", "company-careers", "The careers page returned HTTP 403 to the monitor; manual source verification is required."),
  manualPortal("company-wipro", "Wipro Careers", "https://careers.wipro.com/", "company-careers"),
  manualPortal("company-accenture", "Accenture Careers India", "https://www.accenture.com/in-en/careers", "company-careers"),
  manualPortal("company-amazon", "Amazon Jobs", "https://www.amazon.jobs/", "company-careers"),
  manualPortal("company-google", "Google Careers", "https://www.google.com/about/careers/applications/", "company-careers"),
  manualPortal("company-microsoft", "Microsoft Careers", "https://careers.microsoft.com/", "company-careers"),
  manualPortal("company-ibm", "IBM Careers", "https://www.ibm.com/careers", "company-careers"),
];

export { parseOfficialDate };
