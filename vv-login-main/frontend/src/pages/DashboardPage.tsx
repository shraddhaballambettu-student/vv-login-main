import { useEffect, useRef, useState, type CSSProperties, type FormEvent, type ReactNode } from "react";
import type { ApiResponse, PublicUser } from "../types";
import CareerRoadmap from "../components/CareerRoadmap";

type ModuleName =
  | "Home"
  | "Connect"
  | "Campus Feed"
  | "Career Hub"
  | "My Roadmap"
  | "Messages"
  | "Communities"
  | "Profile"
  | "Notifications";

type DashboardItem = Record<string, unknown>;
type PrivateCertificate = NonNullable<PublicUser["certificateFiles"]>[number];

interface CareerOpportunity extends DashboardItem {
  _id: string;
  title: string;
  organization: string;
  type: "job" | "internship" | "government-exam";
  category: string;
  status: string;
  officialNotificationUrl: string;
  officialApplicationUrl?: string;
  applicationDeadline?: string;
  publishedAt?: string;
  eligibility?: "eligible" | "potentially-eligible" | "not-eligible";
  eligibilitySummary?: string;
  sourceName?: string;
  location?: string;
  workMode?: string;
  salaryOrStipend?: string;
  fresherFriendly?: boolean;
}

interface OpportunityNotificationItem {
  _id: string;
  eligibility: "eligible" | "potentially-eligible";
  emailStatus: string;
  readAt?: string;
  createdAt: string;
  opportunity?: CareerOpportunity | null;
}

interface OpportunitySyncRunSummary {
  _id: string;
  startedAt: string;
  status: string;
  sourcesChecked: number;
  successfulSources: number;
  manualVerificationSources: number;
  opportunitiesDiscovered: number;
  newOpportunities: number;
  verificationFailures: number;
  expiredOpportunities: number;
  inAppNotifications: number;
  emailsSent: number;
  emailFailures: number;
  failedSources: Array<{ sourceName: string; url: string; error: string }>;
}

interface OpportunityMonitorStatus {
  lastSuccessfulUpdateAt?: string | null;
  nextScheduledAt?: string;
  sources?: Array<{
    id: string;
    name: string;
    url: string;
    category: string;
    mode: "automatic" | "manual-verification";
    manualReason?: string | null;
    enabled: boolean;
    lastSuccessfulCheckAt?: string | null;
    lastCheck?: {
      status: string;
      checkedAt?: string;
      httpStatus?: number;
      opportunitiesDiscovered: number;
      message?: string;
    } | null;
  }>;
  recentRuns?: OpportunitySyncRunSummary[];
}

type OpportunitySourceCategory =
  | "government-jobs"
  | "private-jobs"
  | "internships"
  | "apprenticeships"
  | "company-careers";

interface PendingCertificate {
  key: string;
  file: File;
  title: string;
  replaceId?: string;
}

const departments = [
  "CSE", "Computer Science", "Computer Engineering", "IT", "ISE",
  "AI and Machine Learning", "AI and Data Science", "Data Science", "Cybersecurity",
  "CSBS", "Computer Science and Design", "Electronics and Computer Engineering",
  "ECE", "EEE", "Electrical Engineering", "Electronics Engineering",
  "Instrumentation", "Electronics and Telecommunication", "VLSI", "Embedded Systems",
  "Mechanical Engineering", "Automobile Engineering", "Mechatronics", "Robotics",
  "Manufacturing", "Industrial Engineering", "Aerospace", "Aeronautical Engineering",
  "Civil Engineering", "Structural Engineering", "Construction Engineering",
  "Environmental Engineering", "Transportation Engineering", "Geotechnical Engineering",
  "Chemical Engineering", "Biotechnology", "Biomedical Engineering", "Food Technology",
  "Pharmaceutical Technology", "Petroleum Engineering", "Polymer Engineering",
  "Agricultural Engineering", "Mining Engineering", "Metallurgical Engineering",
  "Materials Science", "Textile Engineering", "Production Engineering",
  "Renewable Energy", "Electric Vehicle Engineering", "Marine Engineering",
  "BCA", "Computer Applications", "Other",
];
const degrees = ["B.Tech", "B.E", "M.Tech", "BCA", "B.Sc", "M.Sc", "B.Com", "BBA", "Other"];

const navigation: ModuleName[] = [
  "Home",
  "Connect",
  "Campus Feed",
  "Career Hub",
  "My Roadmap",
  "Messages",
  "Communities",
  "Profile",
  "Notifications",
];

const primaryNavigation: ModuleName[] = [
  "Home",
  "Connect",
  "Campus Feed",
  "Career Hub",
  "My Roadmap",
  "Communities",
];

const mobileNavigation: ModuleName[] = [
  "Home",
  "Connect",
  "Campus Feed",
  "Career Hub",
  "Messages",
];

const featureCards: Array<{ title: ModuleName; description: string; icon: string; tone: string }> = [
  { title: "Connect", description: "Meet students who share your interests and goals.", icon: "people", tone: "blue" },
  { title: "Campus Feed", description: "Catch up on useful learning content from students.", icon: "play", tone: "violet" },
  { title: "Career Hub", description: "Explore verified jobs, internships and exam updates.", icon: "briefcase", tone: "amber" },
  { title: "My Roadmap", description: "Keep your career goals and next steps in view.", icon: "route", tone: "green" },
  { title: "Messages", description: "Continue private conversations with your network.", icon: "message", tone: "rose" },
  { title: "Communities", description: "Find your people and learn together.", icon: "community", tone: "teal" },
];

function initials(name: string): string {
  return name.trim().split(/\s+/).slice(0, 2).map((part) => part.charAt(0)).join("").toUpperCase() || "VV";
}

function csv(value: unknown): string[] {
  return Array.isArray(value) ? value.map((item) => String(item)).filter(Boolean) : [];
}

function formatOpportunityDate(value: unknown): string {
  if (typeof value !== "string" && !(value instanceof Date)) return "Not stated";
  const date = value instanceof Date ? value : new Date(value);
  return Number.isNaN(date.getTime())
    ? "Not stated"
    : date.toLocaleString(undefined, { dateStyle: "medium", timeStyle: "short" });
}

function DashboardIcon({ name, size = 20 }: { name: string; size?: number }) {
  const paths: Record<string, ReactNode> = {
    people: <><path d="M16 21v-2a4 4 0 0 0-4-4H8a4 4 0 0 0-4 4v2" /><circle cx="10" cy="7" r="4" /><path d="M20 21v-2a4 4 0 0 0-3-3.87M16 3.13a4 4 0 0 1 0 7.75" /></>,
    play: <><rect x="3" y="4" width="18" height="16" rx="4" /><path d="m10 9 5 3-5 3z" /></>,
    briefcase: <><rect x="3" y="7" width="18" height="14" rx="2" /><path d="M8 7V5a2 2 0 0 1 2-2h4a2 2 0 0 1 2 2v2M3 12h18M10 12v2h4v-2" /></>,
    route: <><circle cx="6" cy="6" r="3" /><circle cx="18" cy="18" r="3" /><path d="M9 6h2a4 4 0 0 1 4 4v4a4 4 0 0 0 4 4M6 9v2a4 4 0 0 0 4 4h1" /></>,
    message: <><path d="M21 11.5a8.4 8.4 0 0 1-.9 3.8 8.5 8.5 0 0 1-7.6 4.7 8.4 8.4 0 0 1-3.8-.9L3 21l1.9-5.7a8.4 8.4 0 0 1-.9-3.8A8.5 8.5 0 0 1 8.7 4a8.4 8.4 0 0 1 3.8-.9h.5a8.5 8.5 0 0 1 8 8z" /></>,
    community: <><path d="M16 21v-2a4 4 0 0 0-4-4H6a4 4 0 0 0-4 4v2" /><circle cx="9" cy="7" r="4" /><path d="M22 21v-2a4 4 0 0 0-3-3.87M16 3.13a4 4 0 0 1 0 7.75" /></>,
    bell: <><path d="M18 8a6 6 0 0 0-12 0c0 7-3 7-3 9h18c0-2-3-2-3-9M10 21h4" /></>,
    moon: <><path d="M20.9 13A9 9 0 0 1 11 3.1 9 9 0 1 0 20.9 13Z" /></>,
    sun: <><circle cx="12" cy="12" r="4" /><path d="M12 2v2m0 16v2M4.93 4.93l1.42 1.42m11.3 11.3 1.42 1.42M2 12h2m16 0h2M4.93 19.07l1.42-1.42m11.3-11.3 1.42-1.42" /></>,
    search: <><circle cx="11" cy="11" r="7" /><path d="m20 20-4-4" /></>,
    arrow: <><path d="M5 12h14m-7-7 7 7-7 7" /></>,
    menu: <><path d="M4 6h16M4 12h16M4 18h16" /></>,
    graduation: <><path d="m2 10 10-5 10 5-10 5-10-5Z" /><path d="M6 12v5c3 2 9 2 12 0v-5m4-2v6" /></>,
  };
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      {paths[name] ?? paths.arrow}
    </svg>
  );
}

export default function DashboardPage({ initialUser }: { initialUser: PublicUser }) {
  const [user, setUser] = useState(initialUser);
  const [active, setActive] = useState<ModuleName>("Home");
  const [menuOpen, setMenuOpen] = useState(false);
  const [mobileNavOpen, setMobileNavOpen] = useState(false);
  const [message, setMessage] = useState("");
  const [deleteMessage, setDeleteMessage] = useState("");
  const [students, setStudents] = useState<Array<Record<string, unknown>>>([]);
  const [communities, setCommunities] = useState<Array<Record<string, unknown>>>([]);
  const [feed, setFeed] = useState<Array<Record<string, unknown>>>([]);
  const [opportunities, setOpportunities] = useState<CareerOpportunity[]>([]);
  const [opportunityType, setOpportunityType] = useState("");
  const [opportunitySearch, setOpportunitySearch] = useState("");
  const [opportunityLocation, setOpportunityLocation] = useState("");
  const [opportunityWorkMode, setOpportunityWorkMode] = useState("");
  const [fresherOnly, setFresherOnly] = useState(false);
  const [opportunitySort, setOpportunitySort] = useState("newest");
  const [eligibilityFilter, setEligibilityFilter] = useState("");
  const [opportunitiesLoading, setOpportunitiesLoading] = useState(false);
  const [opportunitiesError, setOpportunitiesError] = useState("");
  const [lastOpportunityUpdate, setLastOpportunityUpdate] = useState<string | null>(null);
  const [opportunityMonitor, setOpportunityMonitor] = useState<OpportunityMonitorStatus | null>(null);
  const [refreshingOpportunities, setRefreshingOpportunities] = useState(false);
  const [sourceFormSaving, setSourceFormSaving] = useState(false);
  const [newSourceName, setNewSourceName] = useState("");
  const [newSourceUrl, setNewSourceUrl] = useState("");
  const [newSourceCategory, setNewSourceCategory] = useState<OpportunitySourceCategory>("government-jobs");
  const [opportunityNotifications, setOpportunityNotifications] = useState<OpportunityNotificationItem[]>([]);
  const [notificationsLoading, setNotificationsLoading] = useState(false);
  const [notificationsError, setNotificationsError] = useState("");
  const [notificationPreferenceSaving, setNotificationPreferenceSaving] = useState(false);
  const [homeJobs, setHomeJobs] = useState<DashboardItem[]>([]);
  const [homeInternships, setHomeInternships] = useState<DashboardItem[]>([]);
  const [homeExams, setHomeExams] = useState<DashboardItem[]>([]);
  const [homeStudents, setHomeStudents] = useState<DashboardItem[]>([]);
  const [homeFeed, setHomeFeed] = useState<DashboardItem[]>([]);
  const [homeLoaded, setHomeLoaded] = useState(false);
  const [studentSearch, setStudentSearch] = useState("");
  const [theme, setTheme] = useState<"light" | "dark" | "system">(initialUser.theme ?? "system");
  const [resumeFile, setResumeFile] = useState<PublicUser["resumeFile"]>(initialUser.resumeFile ?? null);
  const [certificateFiles, setCertificateFiles] = useState<PrivateCertificate[]>(initialUser.certificateFiles ?? []);
  const [selectedResume, setSelectedResume] = useState<File | null>(null);
  const [removeResume, setRemoveResume] = useState(false);
  const [pendingCertificates, setPendingCertificates] = useState<PendingCertificate[]>([]);
  const [removeCertificates, setRemoveCertificates] = useState<string[]>([]);
  const [departmentChoice, setDepartmentChoice] = useState(
    departments.includes(initialUser.dept) ? initialUser.dept : "Other"
  );
  const [customDepartment, setCustomDepartment] = useState(
    departments.includes(initialUser.dept) ? "" : initialUser.dept
  );
  const [degreeChoice, setDegreeChoice] = useState(
    initialUser.degree && degrees.includes(initialUser.degree) ? initialUser.degree : initialUser.degree ? "Other" : ""
  );
  const [customDegree, setCustomDegree] = useState(
    initialUser.degree && !degrees.includes(initialUser.degree) ? initialUser.degree : ""
  );
  const [profileSaving, setProfileSaving] = useState(false);
  const [uploadProgress, setUploadProgress] = useState(0);
  const [uploadError, setUploadError] = useState("");
  const [successToast, setSuccessToast] = useState("");
  const toastTimer = useRef<number | null>(null);
  const resumeInput = useRef<HTMLInputElement>(null);
  const certificateInput = useRef<HTMLInputElement>(null);
  const profileDialog = useRef<HTMLDialogElement>(null);
  const deleteDialog = useRef<HTMLDialogElement>(null);

  function redirectToLogin() {
    localStorage.removeItem("vvUser");
    window.location.replace("/");
  }

  async function readResponse(response: Response): Promise<ApiResponse | null> {
    try {
      return await response.json() as ApiResponse;
    } catch {
      return null;
    }
  }

  useEffect(() => {
    void fetch("/api/profile")
      .then(async (response) => {
        const result = await readResponse(response);
        if (response.status === 401) {
          redirectToLogin();
          return;
        }
        if (response.ok && result?.user) {
          setUser(result.user);
          setTheme(result.user.theme ?? "system");
          setResumeFile(result.user.resumeFile ?? null);
          setCertificateFiles(result.user.certificateFiles ?? []);
          localStorage.setItem("vvUser", JSON.stringify(result.user));
        }
      })
      .catch(() => setMessage("Cannot reach the server. Please try again."));
  }, []);

  useEffect(() => {
    const resolved = theme === "system"
      ? (window.matchMedia("(prefers-color-scheme: dark)").matches ? "dark" : "light")
      : theme;
    document.documentElement.dataset.theme = resolved;
  }, [theme]);

  useEffect(() => () => {
    if (toastTimer.current !== null) window.clearTimeout(toastTimer.current);
  }, []);

  useEffect(() => {
    if (active === "Home") void loadHomeOverview();
    if (active === "Connect") void loadStudents(studentSearch);
    if (active === "Communities") void loadCommunities();
    if (active === "Campus Feed") void loadFeed();
    if (active === "Career Hub") void loadOpportunities();
    if (active === "Career Hub" && user.isOpportunityAdmin) void loadOpportunityMonitor();
    if (active === "Notifications") void loadOpportunityNotifications();
  }, [active]);

  async function loadHomeOverview() {
    try {
      const [jobsResponse, internshipsResponse, examsResponse, studentsResponse, feedResponse] = await Promise.all([
        fetch("/api/opportunities?type=job"),
        fetch("/api/opportunities?type=internship"),
        fetch("/api/opportunities?type=government-exam"),
        fetch("/api/students"),
        fetch("/api/campus-feed"),
      ]);
      if ([jobsResponse, internshipsResponse, examsResponse, studentsResponse, feedResponse].some((response) => response.status === 401)) {
        redirectToLogin();
        return;
      }
      const [jobs, internships, exams, studentResult, feedResult] = await Promise.all([
        jobsResponse.json() as Promise<{ opportunities?: DashboardItem[] }>,
        internshipsResponse.json() as Promise<{ opportunities?: DashboardItem[] }>,
        examsResponse.json() as Promise<{ opportunities?: DashboardItem[] }>,
        studentsResponse.json() as Promise<{ users?: DashboardItem[] }>,
        feedResponse.json() as Promise<{ posts?: DashboardItem[] }>,
      ]);
      if (jobsResponse.ok) setHomeJobs(jobs.opportunities ?? []);
      if (internshipsResponse.ok) setHomeInternships(internships.opportunities ?? []);
      if (examsResponse.ok) setHomeExams(exams.opportunities ?? []);
      if (studentsResponse.ok) setHomeStudents(studentResult.users ?? []);
      if (feedResponse.ok) setHomeFeed(feedResult.posts ?? []);
    } catch {
      setMessage("Some dashboard sections could not be loaded. Please try again.");
    } finally {
      setHomeLoaded(true);
    }
  }

  async function loadStudents(search = "") {
    const response = await fetch(`/api/students${search ? `?search=${encodeURIComponent(search)}` : ""}`);
    const result = await response.json() as { users?: Array<Record<string, unknown>> };
    if (response.ok) setStudents(result.users ?? []);
  }

  async function loadCommunities() {
    const response = await fetch("/api/communities");
    const result = await response.json() as { communities?: Array<Record<string, unknown>> };
    if (response.ok) setCommunities(result.communities ?? []);
  }

  async function loadFeed() {
    const response = await fetch("/api/campus-feed");
    const result = await response.json() as { posts?: Array<Record<string, unknown>> };
    if (response.ok) setFeed(result.posts ?? []);
  }

  async function loadOpportunities(type = opportunityType) {
    setOpportunitiesLoading(true);
    setOpportunitiesError("");
    const params = new URLSearchParams();
    if (type) params.set("type", type);
    if (opportunitySearch.trim()) params.set("search", opportunitySearch.trim());
    if (opportunityLocation.trim()) params.set("location", opportunityLocation.trim());
    if (opportunityWorkMode) params.set("workMode", opportunityWorkMode);
    if (fresherOnly) params.set("fresherOnly", "true");
    params.set("sort", opportunitySort);
    if (eligibilityFilter) params.set("eligibility", eligibilityFilter);
    try {
      const response = await fetch(`/api/opportunities?${params.toString()}`);
      if (response.status === 401) {
        redirectToLogin();
        return;
      }
      const result = await response.json() as {
        message?: string;
        opportunities?: CareerOpportunity[];
        lastSuccessfulUpdateAt?: string | null;
      };
      if (!response.ok) throw new Error(result.message ?? "Opportunities could not be loaded.");
      setOpportunities(result.opportunities ?? []);
      setLastOpportunityUpdate(result.lastSuccessfulUpdateAt ?? null);
    } catch (error) {
      setOpportunitiesError(error instanceof Error ? error.message : "Could not reach the opportunity service.");
    } finally {
      setOpportunitiesLoading(false);
    }
  }

  async function loadOpportunityMonitor() {
    try {
      const response = await fetch("/api/admin/opportunities/status");
      if (response.status === 401) {
        redirectToLogin();
        return;
      }
      const result = await response.json() as { message?: string; status?: OpportunityMonitorStatus };
      if (!response.ok) throw new Error(result.message ?? "Opportunity monitoring could not be loaded.");
      setOpportunityMonitor(result.status ?? null);
    } catch (error) {
      setOpportunitiesError(error instanceof Error ? error.message : "Could not load opportunity monitoring.");
    }
  }

  async function refreshOpportunitySources() {
    if (refreshingOpportunities) return;
    setRefreshingOpportunities(true);
    setOpportunitiesError("");
    try {
      const response = await fetch("/api/admin/opportunities/refresh", { method: "POST" });
      if (response.status === 401) {
        redirectToLogin();
        return;
      }
      const result = await response.json() as { message?: string; run?: Record<string, unknown> };
      if (!response.ok) throw new Error(result.message ?? "Official source refresh failed.");
      await Promise.all([loadOpportunities(), loadOpportunityMonitor()]);
    } catch (error) {
      setOpportunitiesError(error instanceof Error ? error.message : "Could not refresh official sources.");
    } finally {
      setRefreshingOpportunities(false);
    }
  }

  async function addOpportunitySource(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (sourceFormSaving) return;
    setSourceFormSaving(true);
    setOpportunitiesError("");
    try {
      const response = await fetch("/api/admin/opportunities/sources", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ name: newSourceName, url: newSourceUrl, category: newSourceCategory }),
      });
      if (response.status === 401) {
        redirectToLogin();
        return;
      }
      const result = await response.json() as { message?: string };
      if (!response.ok) throw new Error(result.message ?? "Could not add the official source.");
      setNewSourceName("");
      setNewSourceUrl("");
      await loadOpportunityMonitor();
    } catch (error) {
      setOpportunitiesError(error instanceof Error ? error.message : "Could not add the official source.");
    } finally {
      setSourceFormSaving(false);
    }
  }

  async function setOpportunitySourceEnabled(sourceId: string, enabled: boolean) {
    setOpportunitiesError("");
    try {
      const response = await fetch(`/api/admin/opportunities/sources/${encodeURIComponent(sourceId)}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ enabled }),
      });
      if (response.status === 401) {
        redirectToLogin();
        return;
      }
      const result = await response.json() as { message?: string };
      if (!response.ok) throw new Error(result.message ?? "Could not update source availability.");
      await loadOpportunityMonitor();
    } catch (error) {
      setOpportunitiesError(error instanceof Error ? error.message : "Could not update source availability.");
    }
  }

  async function loadOpportunityNotifications() {
    setNotificationsLoading(true);
    setNotificationsError("");
    try {
      const response = await fetch("/api/opportunity-notifications");
      if (response.status === 401) {
        redirectToLogin();
        return;
      }
      const result = await response.json() as { message?: string; notifications?: OpportunityNotificationItem[] };
      if (!response.ok) throw new Error(result.message ?? "Notifications could not be loaded.");
      setOpportunityNotifications(result.notifications ?? []);
    } catch (error) {
      setNotificationsError(error instanceof Error ? error.message : "Could not reach notifications.");
    } finally {
      setNotificationsLoading(false);
    }
  }

  async function updateOpportunityNotificationPreference(kind: "inApp" | "email", enabled: boolean) {
    if (notificationPreferenceSaving) return;
    setNotificationPreferenceSaving(true);
    setNotificationsError("");
    try {
      const response = await fetch("/api/opportunity-notifications/preferences", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ [kind]: enabled }),
      });
      const result = await response.json() as {
        message?: string;
        preferences?: { inApp: boolean; email: boolean };
      };
      if (!response.ok || !result.preferences) {
        throw new Error(result.message ?? "Notification preferences could not be saved.");
      }
      setUser((current) => ({
        ...current,
        opportunityInAppNotifications: result.preferences?.inApp,
        opportunityEmailNotifications: result.preferences?.email,
      }));
      const storedUser = JSON.parse(localStorage.getItem("vvUser") ?? "{}") as PublicUser;
      localStorage.setItem("vvUser", JSON.stringify({
        ...storedUser,
        opportunityInAppNotifications: result.preferences.inApp,
        opportunityEmailNotifications: result.preferences.email,
      }));
    } catch (error) {
      setNotificationsError(error instanceof Error ? error.message : "Notification preferences could not be saved.");
    } finally {
      setNotificationPreferenceSaving(false);
    }
  }

  async function markOpportunityNotificationRead(id: string) {
    const response = await fetch(`/api/opportunity-notifications/${encodeURIComponent(id)}/read`, { method: "PATCH" });
    if (response.status === 401) {
      redirectToLogin();
      return;
    }
    if (!response.ok) {
      setNotificationsError("The notification could not be marked as read.");
      return;
    }
    setOpportunityNotifications((current) => current.map((item) =>
      item._id === id ? { ...item, readAt: new Date().toISOString() } : item
    ));
  }

  function showSuccessToast() {
    setSuccessToast("Changes saved successfully!");
    if (toastTimer.current !== null) window.clearTimeout(toastTimer.current);
    toastTimer.current = window.setTimeout(() => setSuccessToast(""), 3800);
  }

  function uploadProfileFiles(
    formData: FormData,
    onProgress: (progress: number) => void
  ): Promise<{ files: { resume: PublicUser["resumeFile"]; certificates: PrivateCertificate[] } }> {
    return new Promise((resolve, reject) => {
      const request = new XMLHttpRequest();
      request.open("POST", "/api/profile/files");
      request.upload.onprogress = (event) => {
        if (event.lengthComputable) onProgress(Math.round((event.loaded / event.total) * 100));
      };
      request.onerror = () => reject(new Error("Upload failed. Check your connection and try again."));
      request.onload = () => {
        let response: { message?: string; files?: { resume: PublicUser["resumeFile"]; certificates: PrivateCertificate[] } };
        try {
          response = JSON.parse(request.responseText) as typeof response;
        } catch {
          reject(new Error("The server returned an invalid upload response."));
          return;
        }
        if (request.status === 401) {
          redirectToLogin();
          reject(new Error("Your session has expired."));
          return;
        }
        if (request.status < 200 || request.status >= 300 || !response.files) {
          reject(new Error(response.message ?? "Files could not be uploaded."));
          return;
        }
        onProgress(100);
        resolve({ files: response.files });
      };
      request.send(formData);
    });
  }

  function stageResume(file: File | undefined) {
    if (!file) return;
    const extension = file.name.split(".").pop()?.toLowerCase();
    const validMime = !file.type || file.type === "application/pdf" ||
      file.type === "application/vnd.openxmlformats-officedocument.wordprocessingml.document";
    const validExtension = extension === "pdf" || extension === "docx";
    if (!validMime || !validExtension) {
      setUploadError("Choose a valid PDF or DOCX resume.");
      return;
    }
    if (file.size > 6 * 1024 * 1024) {
      setUploadError("Resume must be smaller than 6 MB.");
      return;
    }
    setUploadError("");
    setSelectedResume(file);
    setRemoveResume(false);
  }

  function stageCertificates(files: FileList | File[], replacesId?: string) {
    const incoming = Array.from(files);
    if (!incoming.length) return;
    if (!replacesId && pendingCertificates.length + incoming.length > 5) {
      setUploadError("Upload up to 5 certificates at a time.");
      return;
    }
    const validTypes: Record<string, string[]> = {
      pdf: ["application/pdf"],
      jpg: ["image/jpeg"],
      jpeg: ["image/jpeg"],
      png: ["image/png"],
    };
    for (const file of incoming) {
      const extension = file.name.split(".").pop()?.toLowerCase() ?? "";
      if (file.type && !validTypes[extension]?.includes(file.type)) {
        setUploadError("Certificates must be valid PDF, JPG, JPEG or PNG files.");
        return;
      }
      if (file.size > 6 * 1024 * 1024) {
        setUploadError("Each certificate must be smaller than 6 MB.");
        return;
      }
    }
    setUploadError("");
    setPendingCertificates((current) => {
      const filtered = replacesId
        ? current.filter((entry) => entry.replaceId !== replacesId)
        : current;
      const remaining = replacesId ? incoming.slice(0, 1) : incoming;
      return [...filtered, ...remaining.map((file) => ({
        key: `${file.name}-${file.lastModified}-${Math.random().toString(36).slice(2)}`,
        file,
        title: file.name.replace(/\.[^.]+$/, ""),
        replaceId: replacesId,
      }))];
    });
    if (replacesId) setRemoveCertificates((current) => current.filter((id) => id !== replacesId));
  }

  async function updateProfile(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (profileSaving) return;
    setProfileSaving(true);
    setUploadError("");
    setMessage("");
    setUploadProgress(0);
    const form = new FormData(event.currentTarget);
    const list = (name: string) => String(form.get(name) ?? "").split(",").map((value) => value.trim()).filter(Boolean);
    const department = departmentChoice === "Other" ? customDepartment.trim() : departmentChoice;
    const degree = degreeChoice === "Other" ? customDegree.trim() : degreeChoice;
    if (!department) {
      setUploadError("Enter your department or specialization.");
      setProfileSaving(false);
      return;
    }
    if (degreeChoice === "Other" && !degree) {
      setUploadError("Enter your degree or qualification.");
      setProfileSaving(false);
      return;
    }

    try {
      const response = await fetch("/api/profile", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          name: form.get("name"),
          dept: department,
          email: form.get("email"),
          college: form.get("college"),
          degree,
          experienceYears: form.get("experienceYears") !== "" ? Number(form.get("experienceYears")) : undefined,
          graduationYear: form.get("graduationYear") ? Number(form.get("graduationYear")) : undefined,
          skills: list("skills"),
          interests: list("interests"),
          projects: list("projects"),
          careerPreferences: list("careerPreferences"),
          profileVisibility: form.get("profileVisibility"),
        }),
      });
      const result = await readResponse(response);
      if (response.status === 401) {
        redirectToLogin();
        return;
      }
      if (!response.ok || !result?.user) {
        setUploadError(result?.message ?? "Could not update your profile.");
        return;
      }

      let updatedUser = result.user;
      setUser(updatedUser);
      localStorage.setItem("vvUser", JSON.stringify(updatedUser));

      const hasFileChanges = Boolean(selectedResume || removeResume || pendingCertificates.length || removeCertificates.length);
      if (hasFileChanges) {
        const uploadData = new FormData();
        if (selectedResume) uploadData.append("resume", selectedResume);
        uploadData.append("removeResume", String(removeResume));
        uploadData.append("certificateMetadata", JSON.stringify(pendingCertificates.map((item) => ({
          title: item.title,
          replaceId: item.replaceId,
        }))));
        uploadData.append("removeCertificates", JSON.stringify(removeCertificates));
        for (const item of pendingCertificates) uploadData.append("certificates", item.file);
        const uploadResult = await uploadProfileFiles(uploadData, setUploadProgress);
        updatedUser = {
          ...updatedUser,
          resumeFile: uploadResult.files.resume,
          certificateFiles: uploadResult.files.certificates,
        };
        setUser(updatedUser);
        setResumeFile(uploadResult.files.resume);
        setCertificateFiles(uploadResult.files.certificates);
        setSelectedResume(null);
        setRemoveResume(false);
        setPendingCertificates([]);
        setRemoveCertificates([]);
        localStorage.setItem("vvUser", JSON.stringify(updatedUser));
      }
      setDepartmentChoice(departments.includes(updatedUser.dept) ? updatedUser.dept : "Other");
      setCustomDepartment(departments.includes(updatedUser.dept) ? "" : updatedUser.dept);
      setDegreeChoice(updatedUser.degree && degrees.includes(updatedUser.degree) ? updatedUser.degree : updatedUser.degree ? "Other" : "");
      setCustomDegree(updatedUser.degree && !degrees.includes(updatedUser.degree) ? updatedUser.degree : "");
      profileDialog.current?.close();
      showSuccessToast();
    } catch (error) {
      setUploadError(error instanceof Error ? error.message : "Could not save your profile. Please try again.");
    } finally {
      setProfileSaving(false);
    }
  }

  async function logout() {
    setMenuOpen(false);
    await fetch("/api/logout", { method: "POST" }).catch(() => null);
    redirectToLogin();
  }

  async function deleteAccount() {
    setDeleteMessage("");
    try {
      const response = await fetch("/api/delete-account", { method: "DELETE" });
      const result = await readResponse(response);
      if (!response.ok) {
        setDeleteMessage(result?.message ?? "Could not delete your account.");
        return;
      }
      redirectToLogin();
    } catch {
      setDeleteMessage("Cannot reach the server. Please try again.");
    }
  }

  async function connect(recipient: string) {
    await fetch("/api/connections", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ recipient }),
    });
    setMessage("Connection request sent.");
  }

  async function createCommunity(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const form = new FormData(event.currentTarget);
    const response = await fetch("/api/communities", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        name: form.get("name"),
        description: form.get("description"),
        category: form.get("category"),
        college: form.get("college"),
      }),
    });
    if (response.ok) {
      event.currentTarget.reset();
      await loadCommunities();
      setMessage("Community created.");
    }
  }

  async function joinCommunity(id: string) {
    await fetch(`/api/communities/${id}/join`, { method: "POST" });
    await loadCommunities();
  }

  async function submitCampusPost(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const form = new FormData(event.currentTarget);
    const response = await fetch("/api/campus-feed", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        title: form.get("title"),
        summary: form.get("summary"),
        category: form.get("category"),
        sourceUrl: form.get("sourceUrl"),
        creatorName: form.get("creatorName"),
      }),
    });
    if (response.ok) {
      event.currentTarget.reset();
      setMessage("Content submitted for moderation.");
    }
  }

  async function savePost(id: string) {
    await fetch(`/api/campus-feed/${id}/save`, { method: "POST" });
    setMessage("Post saved.");
  }

  function openProfile() {
    setMenuOpen(false);
    setActive("Profile");
  }

  function openProfileEditor(sectionId?: string) {
    setActive("Profile");
    setDepartmentChoice(departments.includes(user.dept) ? user.dept : "Other");
    setCustomDepartment(departments.includes(user.dept) ? "" : user.dept);
    setDegreeChoice(user.degree && degrees.includes(user.degree) ? user.degree : user.degree ? "Other" : "");
    setCustomDegree(user.degree && !degrees.includes(user.degree) ? user.degree : "");
    setUploadError("");
    profileDialog.current?.showModal();
    if (sectionId) {
      window.setTimeout(() => document.getElementById(sectionId)?.scrollIntoView({ behavior: "smooth", block: "start" }), 80);
    }
  }

  async function toggleTheme() {
    const nextTheme = theme === "dark" ? "light" : "dark";
    setTheme(nextTheme);
    try {
      const response = await fetch("/api/profile", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ name: user.name, dept: user.dept, email: user.email, theme: nextTheme }),
      });
      if (response.status === 401) {
        redirectToLogin();
        return;
      }
      const result = await readResponse(response);
      if (!response.ok || !result?.user) {
        setMessage(result?.message ?? "Could not save your theme preference.");
        setTheme(theme);
        return;
      }
      setUser(result.user);
      localStorage.setItem("vvUser", JSON.stringify(result.user));
    } catch {
      setMessage("Could not save your theme preference.");
      setTheme(theme);
    }
  }

  function searchStudents(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (active !== "Connect") {
      setActive("Connect");
      return;
    }
    void loadStudents(studentSearch);
  }

  const profileChecklist = [
    { label: "Full name", complete: Boolean(user.name.trim()), section: "profile-personal" },
    { label: "Department", complete: Boolean(user.dept.trim()), section: "profile-personal" },
    { label: "College", complete: Boolean(user.college?.trim()), section: "profile-personal" },
    { label: "Degree", complete: Boolean(user.degree?.trim()), section: "profile-education" },
    { label: "Graduation year", complete: Boolean(user.graduationYear), section: "profile-education" },
    { label: "Skills", complete: csv(user.skills).length > 0, section: "profile-professional" },
    { label: "Resume", complete: Boolean(resumeFile || user.hasLegacyResume), section: "profile-resume" },
    { label: "Interests", complete: csv(user.interests).length > 0, section: "profile-professional" },
  ];
  const completedProfileFields = profileChecklist.filter((item) => item.complete).length;
  const profileCompletion = Math.round((completedProfileFields / profileChecklist.length) * 100);
  const recommended = (items: DashboardItem[]) => items.filter((item) => {
    const status = String(item.status ?? "");
    if (status !== "open" && status !== "upcoming") return false;
    const degrees = csv(item.degrees);
    const branches = csv(item.branches);
    const degreeMatches = !degrees.length || degrees.includes(user.degree ?? "");
    const departmentMatches = !branches.length || branches.some((branch) => branch.toLowerCase() === user.dept.toLowerCase());
    return degreeMatches && departmentMatches;
  });
  const recommendedJobs = recommended(homeJobs);
  const recommendedInternships = recommended(homeInternships);
  const recommendedExams = recommended(homeExams);
  const upcomingDeadlines = [...homeJobs, ...homeInternships, ...homeExams]
    .filter((item) => {
      const date = new Date(String(item.applicationDeadline ?? ""));
      return (item.status === "open" || item.status === "upcoming") && !Number.isNaN(date.getTime()) && date.getTime() >= Date.now();
    })
    .sort((a, b) => new Date(String(a.applicationDeadline)).getTime() - new Date(String(b.applicationDeadline)).getTime())
    .slice(0, 3);

  return (
    <div className="ecosystem-page">
      <aside className={`ecosystem-sidebar ${mobileNavOpen ? "is-open" : ""}`}>
        <div className="mobile-menu-heading">
          <a className="ecosystem-brand" href="/dashboard" aria-label="VV Portal dashboard">
            <span className="brand-mark">VV</span>
            <span>VV <strong>Portal</strong></span>
          </a>
          <button type="button" className="mobile-menu-close" aria-label="Close navigation" onClick={() => setMobileNavOpen(false)}>×</button>
        </div>
        <nav className="ecosystem-nav" aria-label="Main navigation">
          {navigation.map((item) => (
            <button
              type="button"
              key={item}
              className={active === item ? "active" : ""}
              onClick={() => {
                setActive(item);
                setMobileNavOpen(false);
                setMessage("");
              }}
            >
              <span className="nav-glyph" aria-hidden="true">{item.charAt(0)}</span>
              <span>{item}</span>
            </button>
          ))}
        </nav>
        <div className="sidebar-user">
          <span className="avatar avatar-small">{initials(user.name)}</span>
          <div><strong>{user.name}</strong><span>{user.degree || user.dept}</span></div>
        </div>
      </aside>

      <div className="ecosystem-workspace">
        <header className="ecosystem-topbar">
          <div className="topbar-brand">
            <a className="ecosystem-brand" href="/dashboard" aria-label="VV Portal dashboard">
              <span className="brand-mark">VV</span>
              <span>VV <strong>Portal</strong></span>
            </a>
            <button type="button" className="mobile-menu-button" aria-label="Open navigation" aria-expanded={mobileNavOpen} onClick={() => setMobileNavOpen((open) => !open)}>
              <DashboardIcon name="menu" />
            </button>
          </div>
          <nav className="topbar-nav" aria-label="Primary navigation">
            {primaryNavigation.map((item) => (
              <button type="button" key={item} className={active === item ? "active" : ""} aria-current={active === item ? "page" : undefined} onClick={() => setActive(item)}>{item}</button>
            ))}
          </nav>
          <form className="topbar-search" role="search" onSubmit={searchStudents}>
            <DashboardIcon name="search" size={17} />
            <input aria-label="Search students" placeholder="Search students" value={studentSearch} onChange={(event) => setStudentSearch(event.target.value)} />
          </form>
          <div className="topbar-actions">
            <button type="button" className="icon-action" aria-label="Open messages" title="Messages" onClick={() => setActive("Messages")}><DashboardIcon name="message" /></button>
            <button type="button" className="icon-action" aria-label="Open notifications" title="Notifications" onClick={() => setActive("Notifications")}><DashboardIcon name="bell" /></button>
            <button type="button" className="icon-action theme-toggle" aria-label={`Switch to ${theme === "dark" ? "light" : "dark"} theme`} title="Toggle theme" onClick={() => void toggleTheme()}><DashboardIcon name={theme === "dark" ? "sun" : "moon"} /></button>
          </div>
          <div className={`profile-menu ${menuOpen ? "is-open" : ""}`}>
            <button type="button" className="profile-trigger" aria-expanded={menuOpen} onClick={() => setMenuOpen((open) => !open)}>
              <span className="avatar avatar-small">{initials(user.name)}</span>
              <span className="profile-trigger-copy"><strong>{user.name}</strong><small>{user.dept}</small></span>
            </button>
            {menuOpen && (
              <div className="profile-dropdown">
                <button type="button" className="dropdown-item" onClick={openProfile}>View profile</button>
                <button type="button" className="dropdown-item" onClick={() => openProfileEditor()}>Edit profile</button>
                <button type="button" className="dropdown-item" onClick={() => void toggleTheme()}>Toggle theme</button>
                <button type="button" className="dropdown-item dropdown-item-danger" onClick={() => void logout()}>Logout</button>
              </div>
            )}
          </div>
        </header>

        <main className="ecosystem-main">
          {message && <div className="ecosystem-toast" role="status">{message}</div>}

          {active === "Home" && (
            <>
              <section className="welcome-banner ecosystem-banner">
                <div className="hero-copy">
                  <p className="eyebrow">YOUR STUDENT SPACE</p>
                  <h1>Welcome back, <span>{user.name}</span></h1>
                  <p>Pick up where you left off. Find your people, build your skills and take the next step.</p>
                  <div className="hero-details">
                    {user.dept && <span><DashboardIcon name="graduation" size={16} />{user.dept}</span>}
                    {user.college && <span>{user.college}</span>}
                  </div>
                  <button type="button" className="button button-primary hero-cta" onClick={() => openProfileEditor()}>
                    Complete profile <DashboardIcon name="arrow" size={16} />
                  </button>
                </div>
                <div className="hero-art" aria-hidden="true">
                  <div className="hero-art-orbit hero-art-orbit-one" />
                  <div className="hero-art-orbit hero-art-orbit-two" />
                  <div className="hero-art-card"><span className="hero-art-icon"><DashboardIcon name="graduation" size={31} /></span><span className="hero-art-bars"><i /><i /><i /></span><span className="hero-art-dot" /></div>
                </div>
              </section>

              <div className="home-section-heading">
                <div><p className="eyebrow">YOUR CAMPUS, CONNECTED</p><h2>Explore your ecosystem</h2></div>
                <span>Everything you need to move forward</span>
              </div>
              <div className="module-grid">
                {featureCards.map((card) => (
                  <button type="button" className={`module-card module-card-${card.tone}`} key={card.title} onClick={() => setActive(card.title)} aria-label={`Open ${card.title}`}>
                    <span className="module-card-icon"><DashboardIcon name={card.icon} size={22} /></span>
                    <span className="module-card-copy"><strong>{card.title}</strong><small>{card.description}</small></span>
                    <span className="module-card-arrow"><DashboardIcon name="arrow" size={17} /></span>
                  </button>
                ))}
              </div>

              <div className="home-dashboard-grid">
                <section className="surface-card completion-card">
                  <div className="home-card-heading">
                    <div><p className="card-kicker">PROFILE PROGRESS</p><h2>Make your profile stand out</h2></div>
                    <button type="button" className="text-button" onClick={() => openProfileEditor()}>Edit profile</button>
                  </div>
                  <div className="completion-overview">
                    <div className="completion-ring" style={{ "--completion": `${profileCompletion}%` } as CSSProperties} role="img" aria-label={`Profile ${profileCompletion}% complete`}>
                      <span><strong>{profileCompletion}%</strong><small>complete</small></span>
                    </div>
                    <p>{profileCompletion === 100 ? "Your profile has all the key details." : "Add a few details to help students and relevant opportunities find you."}</p>
                  </div>
                  <div className="completion-list">
                    {profileChecklist.map((item) => (
                      <button type="button" className={`completion-item ${item.complete ? "is-complete" : ""}`} key={item.label} onClick={() => openProfileEditor(item.section)}>
                        <span className="completion-check">{item.complete ? "✓" : "+"}</span>
                        <span>{item.label}</span>
                        <span>{item.complete ? "Added" : "Add details"}</span>
                      </button>
                    ))}
                  </div>
                </section>

                <section className="surface-card home-roadmap-card">
                  <div className="home-card-heading">
                    <div><p className="card-kicker">YOUR NEXT STEP</p><h2>Keep your momentum</h2></div>
                    <span className="roadmap-icon"><DashboardIcon name="route" size={21} /></span>
                  </div>
                  <p>Make progress toward your goals with a clear, practical roadmap.</p>
                  <button type="button" className="inline-action" onClick={() => setActive("My Roadmap")}>Open my roadmap <DashboardIcon name="arrow" size={16} /></button>
                  <small className="roadmap-note">Set up your first milestone to get started.</small>
                </section>
              </div>

              <section className="home-data-section">
                <div className="home-section-heading">
                  <div><p className="eyebrow">A GOOD NEXT MOVE</p><h2>Opportunities for you</h2></div>
                  <button type="button" className="text-button" onClick={() => setActive("Career Hub")}>View Career Hub <DashboardIcon name="arrow" size={15} /></button>
                </div>
                <div className="opportunity-preview-grid">
                  {[
                    { title: "Recommended jobs", items: recommendedJobs },
                    { title: "Internships", items: recommendedInternships },
                    { title: "Government exams", items: recommendedExams },
                  ].map((group) => (
                    <section className="surface-card opportunity-preview" key={group.title}>
                      <h3>{group.title}</h3>
                      {group.items.slice(0, 2).map((item) => (
                        <article className="opportunity-preview-item" key={String(item._id)}>
                          <span className="opportunity-preview-icon"><DashboardIcon name="briefcase" size={17} /></span>
                          <span><strong>{String(item.title)}</strong><small>{String(item.organization)} · {String(item.status)}</small></span>
                        </article>
                      ))}
                      {homeLoaded && !group.items.length && <div className="home-empty-state"><span className="empty-state-icon"><DashboardIcon name="briefcase" /></span><p>No matching opportunities yet.</p><button type="button" onClick={() => setActive("Career Hub")}>Browse Career Hub</button></div>}
                      {!homeLoaded && <div className="home-loading-line" aria-label="Loading opportunities" />}
                    </section>
                  ))}
                </div>
              </section>

              <div className="home-secondary-grid">
                <section className="surface-card home-list-card">
                  <div className="home-card-heading"><div><p className="card-kicker">LEARN SOMETHING NEW</p><h2>Recent campus content</h2></div><button type="button" className="text-button" onClick={() => setActive("Campus Feed")}>Open feed <DashboardIcon name="arrow" size={15} /></button></div>
                  {homeFeed.slice(0, 3).map((post) => (
                    <button type="button" className="home-list-item" key={String(post._id)} onClick={() => setActive("Campus Feed")}>
                      <span className="list-item-icon"><DashboardIcon name="play" size={17} /></span><span><strong>{String(post.title)}</strong><small>{String(post.category)}</small></span><DashboardIcon name="arrow" size={15} />
                    </button>
                  ))}
                  {homeLoaded && !homeFeed.length && <div className="home-empty-state"><p>No approved learning content yet.</p><button type="button" onClick={() => setActive("Campus Feed")}>Explore campus feed</button></div>}
                  {!homeLoaded && <div className="home-loading-line" aria-label="Loading campus content" />}
                </section>

                <section className="surface-card home-list-card">
                  <div className="home-card-heading"><div><p className="card-kicker">GROW YOUR NETWORK</p><h2>Students to discover</h2></div><button type="button" className="text-button" onClick={() => setActive("Connect")}>See students <DashboardIcon name="arrow" size={15} /></button></div>
                  {homeStudents.slice(0, 3).map((student) => (
                    <div className="home-list-item home-student-item" key={String(student.id)}>
                      <span className="avatar avatar-small">{initials(String(student.name ?? ""))}</span>
                      <span><strong>{String(student.name ?? "")}</strong><small>{[student.dept, student.college].filter(Boolean).map(String).join(" · ")}</small></span>
                      <button type="button" aria-label={`Connect with ${String(student.name ?? "student")}`} onClick={() => void connect(String(student.id))}>+</button>
                    </div>
                  ))}
                  {homeLoaded && !homeStudents.length && <div className="home-empty-state"><p>No suggested students to show yet.</p><button type="button" onClick={() => setActive("Connect")}>Discover students</button></div>}
                  {!homeLoaded && <div className="home-loading-line" aria-label="Loading suggested students" />}
                </section>
              </div>

              <div className="home-secondary-grid home-bottom-grid">
                <section className="surface-card home-list-card">
                  <div className="home-card-heading"><div><p className="card-kicker">COMING UP</p><h2>Application deadlines</h2></div><button type="button" className="text-button" onClick={() => setActive("Career Hub")}>All opportunities <DashboardIcon name="arrow" size={15} /></button></div>
                  {upcomingDeadlines.map((item) => (
                    <div className="deadline-item" key={String(item._id)}>
                      <span className="deadline-date">{new Date(String(item.applicationDeadline)).toLocaleDateString(undefined, { month: "short", day: "numeric" })}</span>
                      <span><strong>{String(item.title)}</strong><small>{String(item.organization)}</small></span>
                    </div>
                  ))}
                  {homeLoaded && !upcomingDeadlines.length && <div className="home-empty-state"><p>No upcoming deadlines on file.</p><button type="button" onClick={() => setActive("Career Hub")}>Check opportunities</button></div>}
                  {!homeLoaded && <div className="home-loading-line" aria-label="Loading deadlines" />}
                </section>
                <section className="surface-card home-list-card messages-preview">
                  <div className="home-card-heading"><div><p className="card-kicker">STAY IN TOUCH</p><h2>Recent messages</h2></div><button type="button" className="text-button" onClick={() => setActive("Messages")}>Open messages <DashboardIcon name="arrow" size={15} /></button></div>
                  <div className="home-empty-state"><span className="empty-state-icon"><DashboardIcon name="message" /></span><p>Recent conversations are not available in this overview yet.</p><button type="button" onClick={() => setActive("Messages")}>Go to messages</button></div>
                </section>
              </div>
            </>
          )}

          {active === "Connect" && (
            <>
              <div className="section-heading">
                <div><p className="eyebrow">NETWORK</p><h2>Connect with students</h2></div>
                <form className="search-form" onSubmit={(event) => { event.preventDefault(); void loadStudents(String(new FormData(event.currentTarget).get("search") ?? "")); }}>
                  <input name="search" placeholder="Search name or college" />
                  <button type="submit" className="button button-primary">Search</button>
                </form>
              </div>
              <div className="student-grid">
                {students.map((student) => (
                  <article className="student-card" key={String(student.id)}>
                    <span className="avatar avatar-large">{initials(String(student.name ?? "Student"))}</span>
                    <h3>{String(student.name ?? "")}</h3>
                    <p>{String(student.degree ?? "")} {String(student.dept ?? "")}</p>
                    <p className="muted-copy">{String(student.college ?? "College not added")}</p>
                    <div className="tag-row">{csv(student.skills).slice(0, 4).map((skill) => <span key={skill}>{skill}</span>)}</div>
                    <button type="button" className="button button-secondary" onClick={() => void connect(String(student.id))}>Connect</button>
                  </article>
                ))}
                {!students.length && <p className="empty-state">No matching students found.</p>}
              </div>
            </>
          )}

          {active === "Campus Feed" && (
            <>
              <div className="section-heading"><div><p className="eyebrow">LEARNING FEED</p><h2>Campus feed</h2></div></div>
              <form className="surface-card submit-feed-form" onSubmit={submitCampusPost}>
                <h3>Submit educational content</h3>
                <input name="title" placeholder="Title" required />
                <input name="sourceUrl" type="url" placeholder="Official or original source URL" required />
                <input name="creatorName" placeholder="Creator or channel name" />
                <select name="category" defaultValue="Technology"><option>Programming</option><option>Science</option><option>Technology</option><option>AI and ML</option><option>Career guidance</option><option>Government exams</option><option>Current affairs</option></select>
                <textarea name="summary" placeholder="Short factual summary" required />
                <button type="submit" className="button button-primary">Submit for review</button>
              </form>
              <div className="feed-grid">
                {feed.map((post) => (
                  <article className="surface-card feed-card" key={String(post._id)}>
                    <p className="card-kicker">{String(post.category)}</p>
                    <h3>{String(post.title)}</h3>
                    <p>{String(post.summary)}</p>
                    <div className="card-actions"><a href={String(post.sourceUrl)} target="_blank" rel="noreferrer">View source</a><button type="button" onClick={() => void savePost(String(post._id))}>Save</button></div>
                  </article>
                ))}
                {!feed.length && <p className="empty-state">No approved content yet.</p>}
              </div>
            </>
          )}

          {active === "Career Hub" && (
            <>
              <div className="section-heading">
                <div><p className="eyebrow">OFFICIAL OPPORTUNITIES</p><h2>Career Hub</h2><p className="muted-copy">Listings are shown only when an official source and application window can be verified.</p></div>
                <button type="button" className="button button-secondary" onClick={() => void loadOpportunities()} disabled={opportunitiesLoading}>
                  {opportunitiesLoading ? "Refreshing…" : "Refresh"}
                </button>
              </div>
              <div className="opportunity-type-filters" role="group" aria-label="Opportunity type">
                {[
                  ["", "All"],
                  ["job", "Jobs"],
                  ["internship", "Internships"],
                  ["government-exam", "Government exams"],
                ].map(([type, label]) => (
                  <button
                    type="button"
                    key={type || "all"}
                    className={opportunityType === type ? "active" : ""}
                    aria-pressed={opportunityType === type}
                    onClick={() => {
                      setOpportunityType(type);
                      void loadOpportunities(type);
                    }}
                  >
                    {label}
                  </button>
                ))}
              </div>
              <form className="opportunity-filter-form surface-card" role="search" onSubmit={(event) => { event.preventDefault(); void loadOpportunities(); }}>
                <label>Search<input aria-label="Search opportunities" value={opportunitySearch} onChange={(event) => setOpportunitySearch(event.target.value)} placeholder="Role, organization or exam" /></label>
                <label>Location<input aria-label="Filter by location" value={opportunityLocation} onChange={(event) => setOpportunityLocation(event.target.value)} placeholder="City or region" /></label>
                <label>Work mode
                  <select aria-label="Filter by work mode" value={opportunityWorkMode} onChange={(event) => setOpportunityWorkMode(event.target.value)}>
                    <option value="">All modes</option><option value="onsite">On-site</option><option value="hybrid">Hybrid</option><option value="remote">Remote</option>
                  </select>
                </label>
                <label>Eligibility
                  <select aria-label="Filter by eligibility" value={eligibilityFilter} onChange={(event) => setEligibilityFilter(event.target.value)}>
                    <option value="">All eligibility statuses</option><option value="eligible">Eligible</option><option value="potentially-eligible">Potentially eligible</option><option value="not-eligible">Not eligible</option>
                  </select>
                </label>
                <label className="opportunity-checkbox-label"><input type="checkbox" checked={fresherOnly} onChange={(event) => setFresherOnly(event.target.checked)} /> Fresher-friendly only</label>
                <label>Sort by
                  <select aria-label="Sort opportunities" value={opportunitySort} onChange={(event) => setOpportunitySort(event.target.value)}>
                    <option value="newest">Newest</option><option value="deadline">Closing soon</option>
                  </select>
                </label>
                <button type="submit" className="button button-primary">Apply filters</button>
              </form>
              <p className="opportunity-updated">Last successful source update: {lastOpportunityUpdate ? formatOpportunityDate(lastOpportunityUpdate) : "No successful update recorded"}</p>

              {user.isOpportunityAdmin && (
                <section className="surface-card opportunity-admin-panel" aria-label="Opportunity update monitoring">
                  <div className="opportunity-admin-heading">
                    <div><p className="card-kicker">ADMIN MONITORING</p><h3>Official source updates</h3></div>
                    <button type="button" className="button button-secondary" onClick={() => void refreshOpportunitySources()} disabled={refreshingOpportunities}>
                      {refreshingOpportunities ? "Checking sources…" : "Run update now"}
                    </button>
                  </div>
                  <p>Daily GitHub Actions schedule: 02:15 UTC. The repository workflow must be enabled and configured with its database secret.</p>
                  {opportunityMonitor ? (
                    <>
                      <p>Last successful update: {opportunityMonitor.lastSuccessfulUpdateAt ? formatOpportunityDate(opportunityMonitor.lastSuccessfulUpdateAt) : "None recorded"} · Next scheduled: {formatOpportunityDate(opportunityMonitor.nextScheduledAt)}</p>
                      {opportunityMonitor.recentRuns?.[0] && (
                        <div className="opportunity-monitor-metrics">
                          {[
                            ["Run status", opportunityMonitor.recentRuns[0].status],
                            ["Sources checked", opportunityMonitor.recentRuns[0].sourcesChecked],
                            ["Sources succeeded", opportunityMonitor.recentRuns[0].successfulSources],
                            ["Manual verification", opportunityMonitor.recentRuns[0].manualVerificationSources],
                            ["Discovered", opportunityMonitor.recentRuns[0].opportunitiesDiscovered],
                            ["New", opportunityMonitor.recentRuns[0].newOpportunities],
                            ["Verification issues", opportunityMonitor.recentRuns[0].verificationFailures],
                            ["Expired", opportunityMonitor.recentRuns[0].expiredOpportunities],
                            ["Source failures", Array.isArray(opportunityMonitor.recentRuns[0].failedSources) ? opportunityMonitor.recentRuns[0].failedSources.length : 0],
                            ["Scheduler errors", opportunityMonitor.recentRuns[0].status === "failed" ? 1 : 0],
                            ["In-app alerts", opportunityMonitor.recentRuns[0].inAppNotifications],
                            ["Emails sent", opportunityMonitor.recentRuns[0].emailsSent],
                            ["Email failures", opportunityMonitor.recentRuns[0].emailFailures],
                          ].map(([label, count]) => <span key={String(label)}><strong>{String(count ?? 0)}</strong>{String(label)}</span>)}
                        </div>
                      )}
                      {opportunityMonitor.recentRuns?.some((run) => run.status === "failed" || run.failedSources.length > 0) && (
                        <ul className="opportunity-source-errors">
                          {opportunityMonitor.recentRuns.slice(0, 5)
                            .filter((run) => run.status === "failed" || run.failedSources.length > 0)
                            .map((run) => (
                              <li key={run._id}>
                                {formatOpportunityDate(run.startedAt)} · {run.status}
                                {run.failedSources.length > 0
                                  ? ` — ${run.failedSources.map((failed) => `${failed.sourceName}: ${failed.error}`).join("; ")}`
                                  : " — sync failed; check the scheduled job logs."}
                              </li>
                            ))}
                        </ul>
                      )}
                    </>
                  ) : <p>Monitoring runs will appear after the first scheduled or manual update.</p>}
                  <div className="opportunity-source-registry">
                    <div className="opportunity-registry-heading">
                      <div><h4>Official source registry</h4><p>Only sources with validated parsers can publish vacancies. Other portals are checked for access and flagged for manual verification.</p></div>
                    </div>
                    <form className="opportunity-source-form" onSubmit={(event) => void addOpportunitySource(event)}>
                      <label>Portal name<input required maxLength={160} value={newSourceName} onChange={(event) => setNewSourceName(event.target.value)} /></label>
                      <label>Official HTTPS URL<input required type="url" value={newSourceUrl} onChange={(event) => setNewSourceUrl(event.target.value)} placeholder="https://careers.example.com/" /></label>
                      <label>Category
                        <select value={newSourceCategory} onChange={(event) => setNewSourceCategory(event.target.value as OpportunitySourceCategory)}>
                          <option value="government-jobs">Government jobs</option>
                          <option value="private-jobs">Private jobs</option>
                          <option value="internships">Internships</option>
                          <option value="apprenticeships">Apprenticeships</option>
                          <option value="company-careers">Company careers</option>
                        </select>
                      </label>
                      <button type="submit" className="button button-primary" disabled={sourceFormSaving}>{sourceFormSaving ? "Adding…" : "Add for verification"}</button>
                    </form>
                    <div className="opportunity-source-list">
                      {opportunityMonitor?.sources?.map((source) => (
                        <article className="opportunity-source-row" key={source.id}>
                          <div className="opportunity-source-main">
                            <a href={source.url} target="_blank" rel="noreferrer">{source.name}</a>
                            <span>{source.category.replace(/-/g, " ")} · {source.mode === "automatic" ? "automated parser" : "manual verification"}</span>
                            <small>
                              {source.enabled ? (source.lastCheck?.status ?? "pending daily check") : "monitoring disabled"}
                              {source.lastCheck?.httpStatus ? ` · HTTP ${source.lastCheck.httpStatus}` : ""}
                              {source.lastCheck?.checkedAt ? ` · Checked ${formatOpportunityDate(source.lastCheck.checkedAt)}` : ""}
                            </small>
                            <small>
                              Last successful {source.mode === "automatic" ? "sync" : "check"}: {source.lastSuccessfulCheckAt ? formatOpportunityDate(source.lastSuccessfulCheckAt) : "Never"}
                            </small>
                            {(source.lastCheck?.message || source.manualReason) && <p>{source.lastCheck?.message || source.manualReason}</p>}
                          </div>
                          <button
                            type="button"
                            className="button button-secondary"
                            onClick={() => void setOpportunitySourceEnabled(source.id, !source.enabled)}
                          >
                            {source.enabled ? "Disable" : "Enable"}
                          </button>
                        </article>
                      ))}
                    </div>
                  </div>
                </section>
              )}

              {opportunitiesError && <p className="opportunity-error" role="alert">{opportunitiesError}</p>}
              <div className="opportunity-list">
                {opportunities.map((item) => (
                  <article className="surface-card opportunity-card" key={item._id}>
                    <div className="opportunity-card-content">
                      <p className="card-kicker">{item.type.replace("-", " ")} · {item.status}</p>
                      <h3>{item.title}</h3>
                      <p>{item.organization}{item.location ? ` · ${item.location}` : ""}{item.workMode ? ` · ${item.workMode}` : ""}</p>
                      {item.salaryOrStipend && <p>{item.salaryOrStipend}</p>}
                      <p className={`opportunity-eligibility opportunity-eligibility-${item.eligibility ?? "potentially-eligible"}`}>
                        {item.eligibility === "eligible" ? "Eligible based on saved profile details" : item.eligibility === "not-eligible" ? "Does not match the listed eligibility criteria" : "Potentially eligible · verify requirements"}
                      </p>
                      {item.eligibilitySummary && <p className="muted-copy">{item.eligibilitySummary}</p>}
                      {item.fresherFriendly && <span className="opportunity-fresher-badge">Fresher-friendly</span>}
                      <div className="opportunity-meta">
                        <span>Deadline: {formatOpportunityDate(item.applicationDeadline)}</span>
                        <span>{item.sourceName ? `Source: ${item.sourceName}` : "Official source"}</span>
                      </div>
                    </div>
                    <div className="opportunity-card-actions">
                      {item.officialApplicationUrl && <a className="button button-primary" href={item.officialApplicationUrl} target="_blank" rel="noreferrer">Apply at official site</a>}
                      <a className="button button-secondary" href={item.officialNotificationUrl} target="_blank" rel="noreferrer">Official details</a>
                    </div>
                  </article>
                ))}
                {opportunitiesLoading && <p className="opportunity-loading" role="status">Loading verified opportunities…</p>}
                {!opportunitiesLoading && !opportunitiesError && !opportunities.length && (
                  <div className="surface-card opportunity-empty-state">
                    <h3>
                      {opportunityType === "internship"
                        ? "No verified internship source is currently configured"
                        : opportunityType === "job"
                          ? "No verified open jobs are available from the configured sources"
                          : "No verified opportunities match these filters"}
                    </h3>
                    <p>
                      {opportunityType === "internship"
                        ? "Internship listings are not available yet because no official internship feed has been verified. Unverified listings are intentionally not shown."
                        : opportunityType === "job"
                          ? "The current ISRO and UPSC job listings are closed or missing details needed to verify an application window. Try again after the next official source update."
                          : "Only listings found on configured official sources are shown. Try changing the filters or check again later."}
                    </p>
                    <button type="button" className="button button-secondary" onClick={() => void loadOpportunities()}>Check again</button>
                  </div>
                )}
              </div>
            </>
          )}

          {active === "Communities" && (
            <>
              <div className="section-heading"><div><p className="eyebrow">COLLABORATE</p><h2>Communities</h2></div></div>
              <form className="surface-card community-form" onSubmit={createCommunity}>
                <input name="name" placeholder="Community name" required />
                <input name="category" placeholder="Category" required />
                <input name="college" placeholder="College (optional)" />
                <textarea name="description" placeholder="What is this community about?" required />
                <button type="submit" className="button button-primary">Create community</button>
              </form>
              <div className="community-grid">
                {communities.map((community) => (
                  <article className="surface-card community-card" key={String(community._id)}>
                    <p className="card-kicker">{String(community.category)}</p><h3>{String(community.name)}</h3><p>{String(community.description)}</p>
                    <button type="button" className="button button-secondary" onClick={() => void joinCommunity(String(community._id))}>Join</button>
                  </article>
                ))}
              </div>
            </>
          )}

          {active === "Messages" && (
            <section className="surface-card messaging-placeholder">
              <p className="card-kicker">PRIVATE MESSAGING</p>
              <h2>End-to-end encrypted conversations</h2>
              <p>Encrypted delivery is enabled, but you must complete local device key enrollment before sending a message. Private keys are generated only on your device and are never stored by VV Portal.</p>
              <div className="security-notice"><strong>Device setup required</strong><span>Approve this device, verify the recipient key and review key-change warnings before the first conversation.</span></div>
            </section>
          )}

          {active === "My Roadmap" && (
            <CareerRoadmap
              user={user}
              onOpenProfileEditor={openProfileEditor}
              onOpenCareerHub={() => setActive("Career Hub")}
            />
          )}

          {active === "Notifications" && (
            <section className="notification-center">
              <div className="section-heading"><div><p className="eyebrow">ACTIVITY</p><h2>Opportunity notifications</h2></div></div>
              <section className="surface-card notification-preferences">
                <h3>Notification preferences</h3>
                <label><input type="checkbox" checked={user.opportunityInAppNotifications ?? true} disabled={notificationPreferenceSaving} onChange={(event) => void updateOpportunityNotificationPreference("inApp", event.target.checked)} /> In-app opportunity alerts</label>
                <label><input type="checkbox" checked={user.opportunityEmailNotifications ?? false} disabled={notificationPreferenceSaving} onChange={(event) => void updateOpportunityNotificationPreference("email", event.target.checked)} /> Email alerts for potential matches</label>
                <p>Email alerts require SMTP settings from the administrator. Every alert links to the official notice; verify eligibility there.</p>
              </section>
              {notificationsError && <p className="opportunity-error" role="alert">{notificationsError}</p>}
              {notificationsLoading && <p role="status">Loading notifications…</p>}
              <div className="opportunity-list">
                {opportunityNotifications.map((notification) => notification.opportunity && (
                  <article className={`surface-card opportunity-notification ${notification.readAt ? "is-read" : ""}`} key={notification._id}>
                    <div><p className="card-kicker">{notification.eligibility.replace("-", " ")}</p><h3>{notification.opportunity.title}</h3><p>{notification.opportunity.organization} · Deadline: {formatOpportunityDate(notification.opportunity.applicationDeadline)}</p><p>{notification.opportunity.eligibilitySummary}</p></div>
                    <div className="opportunity-card-actions">
                      <a className="button button-secondary" href={notification.opportunity.officialNotificationUrl} target="_blank" rel="noreferrer">Official details</a>
                      {!notification.readAt && <button type="button" className="button button-secondary" onClick={() => void markOpportunityNotificationRead(notification._id)}>Mark as read</button>}
                    </div>
                  </article>
                ))}
                {!notificationsLoading && !notificationsError && !opportunityNotifications.length && <div className="surface-card opportunity-empty-state"><p>No opportunity notifications yet.</p></div>}
              </div>
            </section>
          )}

          {active === "Profile" && (
            <section className="surface-card profile-page-card">
              <div className="card-heading"><div><p className="card-kicker">STUDENT PROFILE</p><h2>{user.name}</h2></div><button type="button" className="text-button" onClick={() => openProfileEditor()}>Edit profile</button></div>
              <div className="profile-identity"><span className="avatar avatar-large">{initials(user.name)}</span><div><h3>{user.name}</h3><span className="department-badge">{user.degree || user.dept}</span></div></div>
              <dl className="profile-details">
                <div className="detail-row"><dt>Email</dt><dd>{user.email}</dd></div>
                <div className="detail-row"><dt>Department</dt><dd>{user.dept}</dd></div>
                <div className="detail-row"><dt>College</dt><dd>{user.college || "Not added"}</dd></div>
                <div className="detail-row"><dt>Graduation year</dt><dd>{user.graduationYear || "Not added"}</dd></div>
                <div className="detail-row"><dt>Verification</dt><dd>{user.collegeVerification || "none"}</dd></div>
              </dl>
              <div className="tag-row">{csv(user.skills).map((skill) => <span key={skill}>{skill}</span>)}</div>
              <div className="danger-zone"><div><h3>Delete account</h3><p>This permanently removes your account.</p></div><button type="button" className="button button-danger-outline" onClick={() => { setDeleteMessage(""); deleteDialog.current?.showModal(); }}>Delete</button></div>
            </section>
          )}
        </main>
      </div>

      <dialog ref={profileDialog} className="app-dialog profile-dialog">
        <div className="profile-dialog-header">
          <div><p className="card-kicker">YOUR STUDENT PROFILE</p><h2>Edit profile</h2><p>Keep your details current to get more relevant connections and opportunities.</p></div>
          <button type="button" className="profile-dialog-close" aria-label="Close edit profile" onClick={() => profileDialog.current?.close()}>×</button>
        </div>
        <form className="profile-form profile-form-sections" key={JSON.stringify(user)} onSubmit={updateProfile}>
          <section className="profile-form-section" id="profile-personal">
            <div className="profile-section-heading"><span className="profile-section-icon"><DashboardIcon name="people" size={18} /></span><div><h3>Personal details</h3><p>How others in VV Portal can identify you.</p></div></div>
            <div className="form-grid">
              <label>Full name<input name="name" defaultValue={user.name} maxLength={100} autoComplete="name" required /></label>
              <label>Department / specialization
                <select name="departmentChoice" value={departmentChoice} onChange={(event) => setDepartmentChoice(event.target.value)} required>
                  <option value="">Choose your department</option>
                  {departments.map((department) => <option value={department} key={department}>{department}</option>)}
                </select>
              </label>
              {departmentChoice === "Other" && <label>Enter your department<input name="customDepartment" value={customDepartment} onChange={(event) => setCustomDepartment(event.target.value)} maxLength={100} placeholder="Your specialization" required /></label>}
              <label>Email address<input name="email" type="email" defaultValue={user.email} maxLength={254} autoComplete="email" required /></label>
              <label>College<input name="college" defaultValue={user.college ?? ""} maxLength={150} autoComplete="organization" placeholder="College or university" /></label>
            </div>
          </section>

          <section className="profile-form-section" id="profile-education">
            <div className="profile-section-heading"><span className="profile-section-icon profile-section-icon-indigo"><DashboardIcon name="graduation" size={18} /></span><div><h3>Education</h3><p>Your qualification and expected graduation.</p></div></div>
            <div className="form-grid">
              <label>Degree / qualification
                <select name="degreeChoice" value={degreeChoice} onChange={(event) => setDegreeChoice(event.target.value)}>
                  <option value="">Select degree (optional)</option>
                  {degrees.map((degree) => <option value={degree} key={degree}>{degree}</option>)}
                </select>
              </label>
              {degreeChoice === "Other" && <label>Enter your degree<input name="customDegree" value={customDegree} onChange={(event) => setCustomDegree(event.target.value)} maxLength={80} placeholder="Your qualification" required /></label>}
              <label>Graduation year<input name="graduationYear" type="number" min="1950" max="2100" defaultValue={user.graduationYear ?? ""} placeholder="e.g. 2027" /></label>
            </div>
          </section>

          <section className="profile-form-section" id="profile-professional">
            <div className="profile-section-heading"><span className="profile-section-icon profile-section-icon-green"><DashboardIcon name="briefcase" size={18} /></span><div><h3>Professional information</h3><p>Share what you know and where you want to go.</p></div></div>
            <div className="form-grid">
              <label>Skills <span className="field-hint">Separate items with commas</span><input name="skills" defaultValue={csv(user.skills).join(", ")} placeholder="e.g. React, UX design" /></label>
              <label>Experience (years)<span className="field-hint">Optional; used for opportunity matching</span><input name="experienceYears" type="number" min="0" max="80" step="0.5" defaultValue={user.experienceYears ?? ""} placeholder="e.g. 0" /></label>
              <label>Interests <span className="field-hint">Separate items with commas</span><input name="interests" defaultValue={csv(user.interests).join(", ")} placeholder="e.g. AI, renewable energy" /></label>
              <label className="form-field-wide">Projects <span className="field-hint">Separate items with commas</span><input name="projects" defaultValue={csv(user.projects).join(", ")} placeholder="Projects you have worked on" /></label>
              <label>Career preferences <span className="field-hint">Separate items with commas</span><input name="careerPreferences" defaultValue={csv(user.careerPreferences).join(", ")} placeholder="e.g. product design, research" /></label>
            </div>
          </section>

          <section className="profile-form-section" id="profile-resume">
            <div className="profile-section-heading"><span className="profile-section-icon profile-section-icon-amber"><DashboardIcon name="briefcase" size={18} /></span><div><h3>Resume</h3><p>Upload a PDF or DOCX file. Only you can access it.</p></div></div>
            {resumeFile && !removeResume ? (
              <div className="private-file-row">
                <span className="private-file-type">{resumeFile.mimeType === "application/pdf" ? "PDF" : "DOCX"}</span>
                <span className="private-file-copy"><strong>{resumeFile.filename}</strong><small>{(resumeFile.size / (1024 * 1024)).toFixed(2)} MB · Private</small></span>
                <a className="upload-secondary-action" href={`/api/profile/files/${resumeFile.id}`}>Download</a>
                <button type="button" className="upload-secondary-action" onClick={() => resumeInput.current?.click()}>Replace</button>
                <button type="button" className="upload-remove-action" onClick={() => { setRemoveResume(true); setSelectedResume(null); }}>Remove</button>
              </div>
            ) : user.hasLegacyResume && !selectedResume ? (
              <div className="legacy-file-note"><strong>Previously saved resume</strong><span>Your existing resume record has been preserved. Upload a file to add a private copy.</span></div>
            ) : null}
            {selectedResume && (
              <div className="staged-file-row"><span>{selectedResume.name}</span><button type="button" onClick={() => setSelectedResume(null)}>Remove selection</button></div>
            )}
            {removeResume && resumeFile && <div className="staged-file-row"><span>Current resume will be removed when you save.</span><button type="button" onClick={() => setRemoveResume(false)}>Undo</button></div>}
            <button type="button" className="upload-dropzone resume-dropzone" onClick={() => resumeInput.current?.click()} onDragOver={(event) => event.preventDefault()} onDrop={(event) => { event.preventDefault(); stageResume(event.dataTransfer.files[0]); }}>
              <span className="upload-drop-icon"><DashboardIcon name="arrow" size={20} /></span>
              <strong>{selectedResume ? "Choose a different resume" : "Upload Resume"}</strong>
              <small>Drag and drop, or browse · PDF or DOCX · up to 6 MB</small>
            </button>
            <input ref={resumeInput} className="visually-hidden-file" type="file" accept=".pdf,.docx,application/pdf,application/vnd.openxmlformats-officedocument.wordprocessingml.document" onChange={(event) => { stageResume(event.target.files?.[0]); event.target.value = ""; }} />
            {user.hasLegacyResume && <p className="legacy-file-footnote">Your original resume URL remains preserved in your account data.</p>}
          </section>

          <section className="profile-form-section" id="profile-certifications">
            <div className="profile-section-heading"><span className="profile-section-icon profile-section-icon-rose"><DashboardIcon name="graduation" size={18} /></span><div><h3>Certifications</h3><p>Add certificates to support your skills. These files are private.</p></div></div>
            {csv(user.certifications).length > 0 && (
              <div className="legacy-certificates">
                <strong>Previously saved certification details</strong>
                <p>{csv(user.certifications).join(" · ")}</p>
                <small>These existing entries are retained. Upload files below to add private certificates.</small>
              </div>
            )}
            <div className="certificate-file-list">
              {certificateFiles.map((certificate) => {
                const isRemoved = removeCertificates.includes(certificate.id);
                return (
                  <div className={`private-file-row ${isRemoved ? "is-marked-remove" : ""}`} key={certificate.id}>
                    <span className="private-file-type">{certificate.mimeType === "application/pdf" ? "PDF" : certificate.mimeType === "image/png" ? "PNG" : "JPG"}</span>
                    <span className="private-file-copy"><strong>{certificate.title || certificate.filename}</strong><small>{certificate.filename} · Private</small></span>
                    {!isRemoved ? (
                      <>
                        <a className="upload-secondary-action" href={`/api/profile/files/${certificate.id}`}>Download</a>
                        <button type="button" className="upload-secondary-action" onClick={() => document.getElementById(`replace-certificate-${certificate.id}`)?.click()}>Replace</button>
                        <input id={`replace-certificate-${certificate.id}`} className="visually-hidden-file" type="file" accept=".pdf,.jpg,.jpeg,.png,application/pdf,image/jpeg,image/png" onChange={(event) => { if (event.target.files) stageCertificates(event.target.files, certificate.id); event.target.value = ""; }} />
                        <button type="button" className="upload-remove-action" onClick={() => setRemoveCertificates((current) => [...current, certificate.id])}>Remove</button>
                      </>
                    ) : <button type="button" className="upload-secondary-action" onClick={() => setRemoveCertificates((current) => current.filter((id) => id !== certificate.id))}>Undo</button>}
                  </div>
                );
              })}
            </div>
            {pendingCertificates.map((item) => (
              <div className="staged-certificate-row" key={item.key}>
                <span className="private-file-type">{item.file.name.split(".").pop()?.toUpperCase()}</span>
                <label>Certificate title<input value={item.title} maxLength={120} onChange={(event) => setPendingCertificates((current) => current.map((entry) => entry.key === item.key ? { ...entry, title: event.target.value } : entry))} /></label>
                <span className="staged-certificate-name">{item.file.name}</span>
                <button type="button" className="upload-remove-action" onClick={() => setPendingCertificates((current) => current.filter((entry) => entry.key !== item.key))}>Remove</button>
              </div>
            ))}
            <button type="button" className="upload-dropzone certificate-dropzone" onClick={() => certificateInput.current?.click()} onDragOver={(event) => event.preventDefault()} onDrop={(event) => { event.preventDefault(); stageCertificates(event.dataTransfer.files); }}>
              <span className="upload-drop-icon"><DashboardIcon name="arrow" size={20} /></span>
              <strong>Add certificates</strong>
              <small>Choose or drop multiple PDF, JPG or PNG files · up to 6 MB each</small>
            </button>
            <input ref={certificateInput} className="visually-hidden-file" type="file" multiple accept=".pdf,.jpg,.jpeg,.png,application/pdf,image/jpeg,image/png" onChange={(event) => { if (event.target.files) stageCertificates(event.target.files); event.target.value = ""; }} />
          </section>

          <section className="profile-form-section">
            <div className="profile-section-heading"><span className="profile-section-icon profile-section-icon-slate"><DashboardIcon name="people" size={18} /></span><div><h3>Privacy</h3><p>Choose who can discover your student profile.</p></div></div>
            <label className="privacy-select-label">Profile visibility
              <select name="profileVisibility" defaultValue={user.profileVisibility ?? "public"}>
                <option value="public">Public — all students can discover you</option>
                <option value="connections">Connections only</option>
                <option value="private">Private — only you</option>
              </select>
            </label>
          </section>
          {uploadError && <p className="profile-form-error" role="alert">{uploadError}</p>}
          {profileSaving && (selectedResume || removeResume || pendingCertificates.length || removeCertificates.length) ? (
            <div className="upload-progress-wrap" role="status"><span>Uploading private files… {uploadProgress}%</span><progress max="100" value={uploadProgress} /></div>
          ) : null}
          <div className="dialog-actions profile-form-actions">
            <button type="button" className="button button-secondary" disabled={profileSaving} onClick={() => profileDialog.current?.close()}>Cancel</button>
            <button type="submit" className="button button-primary" disabled={profileSaving}>{profileSaving ? "Saving changes…" : "Save changes"}</button>
          </div>
        </form>
      </dialog>

      <dialog ref={deleteDialog} className="app-dialog confirm-dialog">
        <div className="dialog-heading"><h2>Delete your account?</h2></div>
        <p className="dialog-description">This action permanently deletes your account and cannot be undone.</p>
        {deleteMessage && <p className="form-message error">{deleteMessage}</p>}
        <div className="dialog-actions"><button type="button" className="button button-secondary" onClick={() => deleteDialog.current?.close()}>Cancel</button><button type="button" className="button button-danger" onClick={() => void deleteAccount()}>Confirm Delete</button></div>
      </dialog>
      {successToast && <div className="profile-success-toast" role="status"><span aria-hidden="true">✓</span><strong>{successToast}</strong></div>}
      {mobileNavOpen && <button type="button" className="mobile-nav-backdrop" aria-label="Close navigation" onClick={() => setMobileNavOpen(false)} />}
      <nav className="mobile-bottom-nav" aria-label="Quick navigation">
        {mobileNavigation.map((item) => (
          <button type="button" key={item} className={active === item ? "active" : ""} aria-current={active === item ? "page" : undefined} onClick={() => setActive(item)}>
            <DashboardIcon name={item === "Campus Feed" ? "play" : item === "Messages" ? "message" : item === "Career Hub" ? "briefcase" : item === "Connect" ? "people" : "community"} size={19} />
            <span>{item === "Campus Feed" ? "Feed" : item === "Career Hub" ? "Careers" : item}</span>
          </button>
        ))}
        <button type="button" onClick={() => setMobileNavOpen(true)} aria-label="More navigation">
          <DashboardIcon name="menu" size={19} /><span>More</span>
        </button>
      </nav>
    </div>
  );
}
