import { useEffect, useMemo, useRef, useState, type FormEvent } from "react";
import type { PublicUser } from "../types";
import "./CareerRoadmap.css";

type ProjectStatus = "planned" | "in-progress" | "completed";
type LearningLanguage = "english" | "hindi" | "kannada" | "tamil" | "telugu" | "malayalam";

interface RoadmapProject {
  id: string;
  title: string;
  description: string;
  status: ProjectStatus;
  link?: string;
}

interface GoalPlan {
  goalId: string;
  customGoal: string;
  completedMilestones: string[];
  completedResources: string[];
  savedResources: string[];
  projects: RoadmapProject[];
}

interface RoadmapResponse {
  activeGoalId: string;
  plans: GoalPlan[];
}

interface RoadmapOpportunity {
  _id: string;
  title: string;
  organization: string;
  type: "job" | "internship" | "government-exam";
  status: string;
  officialNotificationUrl: string;
  officialApplicationUrl?: string;
  applicationDeadline?: string;
  eligibility?: "eligible" | "potentially-eligible" | "not-eligible";
  eligibilitySummary?: string;
  degrees?: string[];
  branches?: string[];
  graduationYears?: number[];
  requiredSkills?: string[];
}

interface SkillStep {
  id: string;
  title: string;
  level: "Beginner" | "Intermediate" | "Advanced";
  aliases: string[];
  description: string;
}

interface CareerTrack {
  skills: SkillStep[];
  projects: Array<{ title: string; description: string }>;
}

const careerGoals = [
  { id: "software-developer", label: "Software Developer", category: "Technology" },
  { id: "full-stack-developer", label: "Full Stack Developer", category: "Technology" },
  { id: "data-analyst", label: "Data Analyst", category: "Data" },
  { id: "data-scientist", label: "Data Scientist", category: "Data" },
  { id: "ai-ml-engineer", label: "AI / ML Engineer", category: "Technology" },
  { id: "cybersecurity-engineer", label: "Cybersecurity Engineer", category: "Technology" },
  { id: "cloud-engineer", label: "Cloud Engineer", category: "Technology" },
  { id: "ui-ux-designer", label: "UI/UX Designer", category: "Design" },
  { id: "core-engineering", label: "Core Engineering Careers", category: "Engineering" },
  { id: "government-jobs", label: "Government Jobs", category: "Public service" },
  { id: "higher-studies", label: "Higher Studies", category: "Education" },
  { id: "other", label: "Other", category: "Custom" },
];

const learningLanguages: Array<{ id: LearningLanguage; label: string; searchTerm: string }> = [
  { id: "english", label: "English", searchTerm: "English" },
  { id: "hindi", label: "Hindi", searchTerm: "Hindi" },
  { id: "kannada", label: "Kannada", searchTerm: "Kannada" },
  { id: "tamil", label: "Tamil", searchTerm: "Tamil" },
  { id: "telugu", label: "Telugu", searchTerm: "Telugu" },
  { id: "malayalam", label: "Malayalam", searchTerm: "Malayalam" },
];

const tracks: Record<string, CareerTrack> = {
  "software-developer": {
    skills: [
      { id: "programming-fundamentals", title: "Programming fundamentals", level: "Beginner", aliases: ["programming", "coding"], description: "Build confidence with variables, functions, data types and debugging." },
      { id: "data-structures", title: "Data structures and algorithms", level: "Beginner", aliases: ["dsa", "data structures", "algorithms"], description: "Practice common data structures and problem-solving patterns." },
      { id: "git-version-control", title: "Git and version control", level: "Beginner", aliases: ["git", "github", "version control"], description: "Track changes and collaborate with small, reviewable commits." },
      { id: "api-development", title: "APIs and backend development", level: "Intermediate", aliases: ["api", "apis", "backend", "node.js", "express"], description: "Understand request/response design, validation and service boundaries." },
      { id: "testing-deployment", title: "Testing and deployment", level: "Advanced", aliases: ["testing", "deployment", "ci/cd"], description: "Add meaningful tests and ship a maintainable application." },
    ],
    projects: [
      { title: "Task manager API", description: "Design a documented API with validation, authentication and tests." },
      { title: "Open-source contribution", description: "Choose a small issue, contribute a focused change and document what you learned." },
      { title: "Personal developer portfolio", description: "Present selected work, decisions and links in an accessible portfolio." },
    ],
  },
  "full-stack-developer": {
    skills: [
      { id: "web-foundations", title: "HTML, CSS and responsive layouts", level: "Beginner", aliases: ["html", "css", "responsive design"], description: "Build semantic pages that adapt to different screen sizes." },
      { id: "javascript-typescript", title: "JavaScript and TypeScript", level: "Beginner", aliases: ["javascript", "js", "typescript", "ts"], description: "Learn browser and server-side language fundamentals with types." },
      { id: "react-ui", title: "React and interface state", level: "Intermediate", aliases: ["react", "react.js", "frontend"], description: "Compose reusable interfaces and handle loading, error and empty states." },
      { id: "server-apis", title: "Server APIs and authentication", level: "Intermediate", aliases: ["backend", "api", "apis", "express", "node.js"], description: "Build validated endpoints and understand secure session handling." },
      { id: "database-deployment", title: "Databases and deployment", level: "Advanced", aliases: ["database", "mongodb", "sql", "deployment", "docker"], description: "Model data, deploy the application and monitor its health." },
    ],
    projects: [
      { title: "Full-stack study planner", description: "Create a responsive planner with a real API, saved data and tests." },
      { title: "Campus events directory", description: "Build search, filters and a moderation flow for verified campus events." },
      { title: "Portfolio with a live deployment", description: "Publish one polished project with setup instructions and a working demo." },
    ],
  },
  "data-analyst": {
    skills: [
      { id: "spreadsheets", title: "Spreadsheets and data cleaning", level: "Beginner", aliases: ["excel", "spreadsheets", "google sheets"], description: "Clean data, use formulas and explain assumptions." },
      { id: "sql-analysis", title: "SQL for analysis", level: "Beginner", aliases: ["sql", "mysql", "postgresql"], description: "Query, join and aggregate data with clear, reproducible logic." },
      { id: "statistics", title: "Statistics and analytical thinking", level: "Intermediate", aliases: ["statistics", "stats"], description: "Interpret distributions, uncertainty and comparisons responsibly." },
      { id: "python-analysis", title: "Python and data analysis", level: "Intermediate", aliases: ["python", "pandas", "numpy"], description: "Use notebooks and data libraries to explore a real dataset." },
      { id: "data-visualization", title: "Data visualization and storytelling", level: "Advanced", aliases: ["tableau", "power bi", "visualization", "data visualization"], description: "Turn results into readable visual explanations and recommendations." },
    ],
    projects: [
      { title: "Public dataset investigation", description: "Ask a focused question, clean an open dataset and publish reproducible findings." },
      { title: "Interactive analytics dashboard", description: "Build a dashboard that explains a useful trend with source citations." },
      { title: "Business metrics case study", description: "Define metrics, identify limitations and communicate an evidence-based recommendation." },
    ],
  },
  "data-scientist": {
    skills: [
      { id: "python-foundations", title: "Python for data work", level: "Beginner", aliases: ["python"], description: "Write readable Python and work with notebooks and packages." },
      { id: "probability-statistics", title: "Probability and statistics", level: "Beginner", aliases: ["probability", "statistics", "stats"], description: "Build the mathematical foundations for evaluating evidence." },
      { id: "sql-data-modeling", title: "SQL and data preparation", level: "Intermediate", aliases: ["sql", "data cleaning", "data preparation"], description: "Prepare datasets and document transformations." },
      { id: "machine-learning", title: "Machine learning foundations", level: "Intermediate", aliases: ["machine learning", "ml", "scikit-learn"], description: "Compare baseline models and learn how evaluation can mislead." },
      { id: "model-evaluation", title: "Model evaluation and communication", level: "Advanced", aliases: ["model evaluation", "mlops", "machine learning"], description: "Explain trade-offs, limitations and responsible use of a model." },
    ],
    projects: [
      { title: "Reproducible prediction study", description: "Use a public dataset, compare against a baseline and document limitations." },
      { title: "Forecasting with an honest evaluation", description: "Build a time-aware evaluation rather than leaking future information." },
      { title: "Model card and demo", description: "Publish a small demo with intended use, evaluation and known limitations." },
    ],
  },
  "ai-ml-engineer": {
    skills: [
      { id: "python-engineering", title: "Python and software fundamentals", level: "Beginner", aliases: ["python", "programming"], description: "Write modular, tested Python before adding model complexity." },
      { id: "linear-algebra-probability", title: "Linear algebra and probability", level: "Beginner", aliases: ["linear algebra", "probability", "statistics"], description: "Learn the math needed to reason about common model behavior." },
      { id: "ml-foundations", title: "Machine learning foundations", level: "Intermediate", aliases: ["machine learning", "ml", "scikit-learn"], description: "Train and compare models using sound validation methods." },
      { id: "deep-learning", title: "Neural networks and deep learning", level: "Intermediate", aliases: ["deep learning", "pytorch", "tensorflow"], description: "Understand training loops, overfitting and compute trade-offs." },
      { id: "ml-deployment", title: "Model serving and evaluation", level: "Advanced", aliases: ["mlops", "model deployment", "model evaluation"], description: "Serve a model and monitor quality, latency and safety." },
    ],
    projects: [
      { title: "Baseline-first ML study", description: "Compare a simple baseline with one model and report measured results." },
      { title: "Small model-backed application", description: "Serve an evaluated model behind an API with clear limitations." },
      { title: "Responsible evaluation report", description: "Document data sources, error patterns and appropriate use cases." },
    ],
  },
  "cybersecurity-engineer": {
    skills: [
      { id: "linux-networking", title: "Linux and networking fundamentals", level: "Beginner", aliases: ["linux", "networking", "tcp/ip"], description: "Understand operating-system basics, protocols and network boundaries." },
      { id: "security-basics", title: "Security principles and threat modeling", level: "Beginner", aliases: ["cybersecurity", "security", "threat modeling"], description: "Think about assets, trust boundaries and defensive controls." },
      { id: "web-security", title: "Web application security", level: "Intermediate", aliases: ["owasp", "web security", "application security"], description: "Learn secure design and testing in authorized lab environments." },
      { id: "defensive-monitoring", title: "Logging and defensive monitoring", level: "Intermediate", aliases: ["siem", "security monitoring", "incident response"], description: "Recognize useful signals and practice incident documentation." },
      { id: "secure-engineering", title: "Secure development lifecycle", level: "Advanced", aliases: ["secure coding", "devsecops", "security engineering"], description: "Integrate threat modeling, review and remediation into delivery." },
    ],
    projects: [
      { title: "Threat model a sample application", description: "Map trust boundaries and recommend defensive mitigations." },
      { title: "Secure configuration checklist", description: "Create a defensive hardening guide for a lab service you control." },
      { title: "Incident response tabletop", description: "Document a simulated incident timeline, evidence and lessons learned." },
    ],
  },
  "cloud-engineer": {
    skills: [
      { id: "linux-network-basics", title: "Linux, networking and scripting", level: "Beginner", aliases: ["linux", "networking", "bash", "python"], description: "Build comfort with shell tools, processes and network fundamentals." },
      { id: "cloud-concepts", title: "Cloud architecture fundamentals", level: "Beginner", aliases: ["aws", "azure", "gcp", "cloud"], description: "Understand identity, compute, storage and cost-aware design." },
      { id: "infrastructure-as-code", title: "Infrastructure as code", level: "Intermediate", aliases: ["terraform", "infrastructure as code", "iac"], description: "Describe repeatable infrastructure changes and review them safely." },
      { id: "containers", title: "Containers and orchestration", level: "Intermediate", aliases: ["docker", "kubernetes", "containers"], description: "Package applications and understand deployment primitives." },
      { id: "cloud-reliability", title: "Monitoring, security and reliability", level: "Advanced", aliases: ["monitoring", "observability", "devops", "cloud security"], description: "Plan for access control, service health, resilience and costs." },
    ],
    projects: [
      { title: "Deploy a small service", description: "Deploy a service with documented configuration, health checks and cost limits." },
      { title: "Infrastructure-as-code lab", description: "Provision a test environment and document safe teardown steps." },
      { title: "Reliability runbook", description: "Create a monitoring dashboard and incident response checklist for a demo app." },
    ],
  },
  "ui-ux-designer": {
    skills: [
      { id: "ux-research", title: "User research and problem framing", level: "Beginner", aliases: ["ux research", "user research", "design research"], description: "Learn to ask neutral questions and summarize real user needs." },
      { id: "information-architecture", title: "Information architecture", level: "Beginner", aliases: ["information architecture", "ia", "user flows"], description: "Organize content and map clear journeys." },
      { id: "wireframing", title: "Wireframing and prototyping", level: "Intermediate", aliases: ["wireframes", "prototyping", "figma"], description: "Explore interaction ideas before polishing visual details." },
      { id: "visual-design", title: "Visual and interaction design", level: "Intermediate", aliases: ["visual design", "interaction design", "ui design"], description: "Build consistent, accessible interface patterns." },
      { id: "usability-testing", title: "Usability testing and iteration", level: "Advanced", aliases: ["usability testing", "accessibility", "ux"], description: "Test a design with people and show how evidence shaped changes." },
    ],
    projects: [
      { title: "Improve a real student task flow", description: "Interview users, map the flow and test a prototype before and after." },
      { title: "Accessible component study", description: "Document keyboard, contrast and focus behavior for a reusable UI component." },
      { title: "Case study with design decisions", description: "Explain context, research, iterations and what you would measure next." },
    ],
  },
  "government-jobs": {
    skills: [
      { id: "official-syllabus", title: "Read the official syllabus and notice", level: "Beginner", aliases: ["exam syllabus", "government exams"], description: "Start from the exam authority's current notification and eligibility rules." },
      { id: "quantitative-aptitude", title: "Quantitative aptitude", level: "Beginner", aliases: ["quantitative aptitude", "aptitude", "math"], description: "Practice fundamentals against the syllabus for your chosen examination." },
      { id: "reasoning", title: "Reasoning and problem solving", level: "Intermediate", aliases: ["reasoning", "logical reasoning"], description: "Build accuracy and review mistakes by topic." },
      { id: "general-awareness", title: "General awareness and current affairs", level: "Intermediate", aliases: ["general awareness", "current affairs"], description: "Use a consistent study routine and verify important facts." },
      { id: "exam-practice", title: "Timed practice and revision", level: "Advanced", aliases: ["mock tests", "exam practice", "revision"], description: "Use timed practice to identify topics that need more study." },
    ],
    projects: [
      { title: "Personal exam syllabus tracker", description: "Turn the official syllabus into a dated checklist with revision notes." },
      { title: "Error log and revision notebook", description: "Track practice mistakes by topic and record the correct reasoning." },
      { title: "Eligibility document checklist", description: "Collect the documents named in the current official recruitment notice." },
    ],
  },
  "higher-studies": {
    skills: [
      { id: "subject-foundations", title: "Strengthen subject foundations", level: "Beginner", aliases: ["subject fundamentals", "core subjects"], description: "Choose topics based on the programs and entrance requirements you are considering." },
      { id: "research-methods", title: "Research methods and source evaluation", level: "Beginner", aliases: ["research", "research methods"], description: "Learn to form a question and evaluate primary and secondary sources." },
      { id: "academic-writing", title: "Academic writing and citation", level: "Intermediate", aliases: ["academic writing", "technical writing"], description: "Present an argument clearly and cite original sources consistently." },
      { id: "entrance-readiness", title: "Program-specific entrance preparation", level: "Intermediate", aliases: ["entrance exam", "exam preparation"], description: "Check each institution's official current application and exam requirements." },
      { id: "research-project", title: "Independent research or capstone", level: "Advanced", aliases: ["research project", "capstone"], description: "Complete a small, well-scoped project and explain the method and limits." },
    ],
    projects: [
      { title: "Literature review", description: "Compare credible sources around a research question in your field." },
      { title: "Department capstone", description: "Build a small capstone with a clear method, evidence and reflection." },
      { title: "Program application tracker", description: "Track only requirements and deadlines from each institution's official site." },
    ],
  },
};

function normalize(value: string): string {
  return value.toLocaleLowerCase().replace(/[^a-z\d]+/g, "");
}

function createEmptyPlan(goalId: string): GoalPlan {
  return {
    goalId,
    customGoal: "",
    completedMilestones: [],
    completedResources: [],
    savedResources: [],
    projects: [],
  };
}

function getTrack(goalId: string, user: PublicUser): CareerTrack {
  const configured = tracks[goalId];
  if (configured) return configured;
  const specialization = user.dept?.trim() || "your academic specialization";
  return {
    skills: [
      { id: "career-foundations", title: `${specialization} foundations`, level: "Beginner", aliases: [], description: "Identify the core knowledge repeatedly requested in the official roles or programs you are targeting." },
      { id: "career-research", title: "Career-specific research", level: "Beginner", aliases: [], description: "Compare official role descriptions and learn the common requirements before choosing a specialization." },
      { id: "career-tools", title: "Tools used in your target field", level: "Intermediate", aliases: [], description: "Select one practical tool based on real role descriptions and practice it on a small task." },
      { id: "career-project", title: "Applied project work", level: "Intermediate", aliases: [], description: "Use your chosen tool to solve a problem connected to your interests or department." },
      { id: "career-evidence", title: "Portfolio and communication", level: "Advanced", aliases: [], description: "Explain your process, evidence and the next step you would take." },
    ],
    projects: [
      { title: `${specialization} applied project`, description: "Choose a small, useful problem in your field and document the research and result." },
      { title: "Career goal exploration", description: "Compare three real role descriptions and record the skills they share." },
      { title: "Evidence portfolio", description: "Present a project, its sources, your contribution and what you learned." },
    ],
  };
}

function youtubeSearchUrl(skill: SkillStep, language: LearningLanguage): string {
  const selectedLanguage = learningLanguages.find((item) => item.id === language) ?? learningLanguages[0];
  return `https://www.youtube.com/results?search_query=${encodeURIComponent(`${skill.title} ${skill.level} full course ${selectedLanguage.searchTerm}`)}`;
}

function opportunityMatchReason(opportunity: RoadmapOpportunity, user: PublicUser, goalLabel: string): string {
  const matched: string[] = [];
  const hasCriteria = Boolean(opportunity.degrees?.length || opportunity.branches?.length || opportunity.graduationYears?.length || opportunity.requiredSkills?.length);
  if (opportunity.degrees?.some((degree) => normalize(degree) === normalize(user.degree ?? ""))) matched.push(`degree ${user.degree}`);
  if (opportunity.branches?.some((department) => normalize(department) === normalize(user.dept))) matched.push(`department ${user.dept}`);
  if (user.graduationYear && opportunity.graduationYears?.includes(user.graduationYear)) matched.push(`graduation year ${user.graduationYear}`);
  const savedSkills = (user.skills ?? []).map(normalize);
  const matchingSkills = (opportunity.requiredSkills ?? []).filter((skill) => savedSkills.includes(normalize(skill)));
  if (matchingSkills.length) matched.push(`skills ${matchingSkills.join(", ")}`);
  if (matched.length) return `Shown for ${goalLabel}; matches saved ${matched.join(" and ")}.`;
  if (hasCriteria) return "The official criteria do not match all of the profile details available; review the notice before applying.";
  return `Shown for ${goalLabel}; the source has not published structured education or skill criteria here. Check the official notice.`;
}

function formatDeadline(value?: string): string {
  if (!value) return "Deadline not stated";
  const date = new Date(value);
  return Number.isNaN(date.getTime()) ? "Deadline not stated" : `Deadline ${date.toLocaleDateString(undefined, { dateStyle: "medium" })}`;
}

function Icon({ kind }: { kind: "spark" | "book" | "target" | "briefcase" | "cap" | "check" | "arrow" | "plus" | "external" }) {
  const paths: Record<string, React.ReactNode> = {
    spark: <><path d="m12 3 1.7 5.3L19 10l-5.3 1.7L12 17l-1.7-5.3L5 10l5.3-1.7L12 3Z" /><path d="m19 15 .8 2.2L22 18l-2.2.8L19 21l-.8-2.2L16 18l2.2-.8L19 15Z" /></>,
    book: <><path d="M4 5.5A2.5 2.5 0 0 1 6.5 3H20v16H6.5A2.5 2.5 0 0 0 4 21V5.5Z" /><path d="M4 17.5A2.5 2.5 0 0 1 6.5 15H20M8 7h8" /></>,
    target: <><circle cx="12" cy="12" r="9" /><circle cx="12" cy="12" r="5" /><circle cx="12" cy="12" r="1" /></>,
    briefcase: <><rect x="3" y="7" width="18" height="14" rx="2" /><path d="M8 7V5a2 2 0 0 1 2-2h4a2 2 0 0 1 2 2v2M3 12h18" /></>,
    cap: <><path d="m2 10 10-5 10 5-10 5-10-5Z" /><path d="M6 12v5c3 2 9 2 12 0v-5m4-2v6" /></>,
    check: <path d="m5 12 4 4L19 6" />,
    arrow: <><path d="M5 12h14" /><path d="m13 6 6 6-6 6" /></>,
    plus: <><path d="M12 5v14M5 12h14" /></>,
    external: <><path d="M14 4h6v6M20 4l-9 9" /><path d="M18 13v6a1 1 0 0 1-1 1H5a1 1 0 0 1-1-1V7a1 1 0 0 1 1-1h6" /></>,
  };
  return <svg viewBox="0 0 24 24" aria-hidden="true" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round">{paths[kind]}</svg>;
}

export default function CareerRoadmap({
  user,
  onOpenProfileEditor,
  onOpenCareerHub,
}: {
  user: PublicUser;
  onOpenProfileEditor: (sectionId?: string) => void;
  onOpenCareerHub: () => void;
}) {
  const [plans, setPlans] = useState<GoalPlan[]>([]);
  const [activeGoalId, setActiveGoalId] = useState("");
  const [goalDraft, setGoalDraft] = useState("");
  const [opportunities, setOpportunities] = useState<RoadmapOpportunity[]>([]);
  const [opportunitiesError, setOpportunitiesError] = useState("");
  const [loading, setLoading] = useState(true);
  const [opportunitiesLoading, setOpportunitiesLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");
  const [success, setSuccess] = useState("");
  const [language, setLanguage] = useState<LearningLanguage>("english");
  const [newProjectTitle, setNewProjectTitle] = useState("");
  const [newProjectDescription, setNewProjectDescription] = useState("");
  const [newProjectLink, setNewProjectLink] = useState("");
  const [projectError, setProjectError] = useState("");
  const [editingProjectId, setEditingProjectId] = useState("");
  const [projectDraft, setProjectDraft] = useState<RoadmapProject | null>(null);
  const [retryKey, setRetryKey] = useState(0);
  const savingRef = useRef(false);

  useEffect(() => {
    let active = true;
    setLoading(true);
    setError("");
    setOpportunitiesLoading(true);
    setOpportunitiesError("");
    void fetch("/api/career-roadmap")
      .then(async (response) => {
        const result = await response.json() as { message?: string; roadmap?: RoadmapResponse | null };
        if (response.status === 401) {
          window.location.replace("/");
          return;
        }
        if (!response.ok) throw new Error(result.message ?? "Your roadmap could not be loaded.");
        if (!active) return;
        const roadmap = result.roadmap;
        setPlans(roadmap?.plans ?? []);
        setActiveGoalId(roadmap?.activeGoalId ?? "");
        const currentPlan = roadmap?.plans.find((plan) => plan.goalId === roadmap.activeGoalId);
        setGoalDraft(currentPlan?.customGoal ?? "");
      })
      .catch((loadError: unknown) => {
        if (active) setError(loadError instanceof Error ? loadError.message : "Your roadmap could not be loaded.");
      })
      .finally(() => {
        if (active) setLoading(false);
      });

    void fetch("/api/opportunities")
      .then(async (response) => {
        const result = await response.json() as { message?: string; opportunities?: RoadmapOpportunity[] };
        if (response.status === 401) {
          window.location.replace("/");
          return;
        }
        if (!response.ok) throw new Error(result.message ?? "Verified opportunities could not be loaded.");
        if (active) setOpportunities(result.opportunities ?? []);
      })
      .catch((loadError: unknown) => {
        if (active) setOpportunitiesError(loadError instanceof Error ? loadError.message : "Verified opportunities could not be loaded.");
      })
      .finally(() => {
        if (active) setOpportunitiesLoading(false);
      });
    return () => { active = false; };
  }, [user.id, retryKey]);

  const activePlan = plans.find((plan) => plan.goalId === activeGoalId) ?? null;
  const hasSavedGoal = Boolean(activePlan && (activeGoalId !== "other" || activePlan.customGoal));
  const activeGoal = careerGoals.find((goal) => goal.id === activeGoalId);
  const goalLabel = activeGoalId === "other"
    ? activePlan?.customGoal || goalDraft || "Your custom goal"
    : activeGoal?.label ?? "";
  const track = useMemo(() => activeGoalId ? getTrack(activeGoalId, user) : null, [activeGoalId, user]);
  const listedSkills = useMemo(() => new Set((user.skills ?? []).map(normalize)), [user.skills]);
  const preferredCareer = user.careerPreferences?.find((preference) =>
    preference.trim() && careerGoals.some((goal) => goal.id !== "other" &&
      (normalize(preference).includes(normalize(goal.label)) || normalize(goal.label).includes(normalize(preference)))
    )
  );
  const preferredGoal = preferredCareer
    ? careerGoals.find((goal) => goal.id !== "other" &&
      (normalize(preferredCareer).includes(normalize(goal.label)) || normalize(goal.label).includes(normalize(preferredCareer)))
    )
    : undefined;
  const missingSkills = track?.skills.filter((skill) =>
    ![skill.title, ...skill.aliases].some((alias) => listedSkills.has(normalize(alias)))
  ) ?? [];
  const projects = activePlan?.projects ?? [];
  const profileProjects = user.projects ?? [];
  const certificateCount = (user.certificateFiles?.length ?? 0) + (user.certifications?.length ?? 0);
  const hasProfileFoundation = Boolean(user.degree && user.dept && user.graduationYear);
  const completedLearningCount = missingSkills.filter((skill) => activePlan?.completedResources.includes(skill.id)).length;
  const skillMilestoneComplete = missingSkills.length === 0 ||
    Boolean(activePlan?.completedMilestones.includes("review-skills"));
  const projectMilestoneComplete = profileProjects.length > 0 || projects.length > 0;
  const milestoneItems = [
    { id: "goal", title: "Choose your career direction", description: "Pick a goal to generate a focused skill and project track.", complete: Boolean(activePlan), locked: true, action: undefined },
    { id: "profile-foundation", title: "Ground it in your education", description: "Add your degree, Department and graduation year for better context.", complete: hasProfileFoundation, locked: true, action: () => onOpenProfileEditor(user.dept ? "profile-education" : "profile-personal") },
    { id: "review-skills", title: "Review your skill priorities", description: missingSkills.length ? `${missingSkills.length} recommended skill${missingSkills.length === 1 ? "" : "s"} are not listed on your profile yet.` : "Your saved skills cover the current track.", complete: skillMilestoneComplete || Boolean(activePlan?.completedMilestones.includes("review-skills")), locked: false, action: undefined },
    { id: "build-project", title: "Choose a project to build", description: "Add a recommended project to your plan or use project evidence already on your profile.", complete: projectMilestoneComplete, locked: true, action: undefined },
    { id: "review-opportunities", title: "Review official opportunities", description: "Use verified listings and check their source notice for eligibility.", complete: Boolean(activePlan?.completedMilestones.includes("review-opportunities")), locked: false, action: undefined },
  ];
  const completedActivities = milestoneItems.filter((item) => item.complete).length +
    completedLearningCount +
    projects.filter((project) => project.status === "completed").length;
  const totalActivities = milestoneItems.length + missingSkills.length + projects.length;
  const progress = totalActivities ? Math.round((completedActivities / totalActivities) * 100) : 0;
  const currentOpportunities = useMemo(() => {
    const potentiallyRelevant = opportunities.filter((item) => item.eligibility !== "not-eligible");
    if (activeGoalId === "government-jobs") return potentiallyRelevant.filter((item) => item.type === "government-exam");
    if (activeGoalId === "higher-studies") return [];
    if (activeGoalId === "other") return potentiallyRelevant;
    return potentiallyRelevant.filter((item) => item.type === "job" || item.type === "internship");
  }, [activeGoalId, opportunities]);
  const savedResources = activePlan?.savedResources ?? [];

  function updatePlanLocally(nextPlan: GoalPlan) {
    setPlans((current) => {
      const existingIndex = current.findIndex((plan) => plan.goalId === nextPlan.goalId);
      if (existingIndex < 0) return [...current, nextPlan];
      return current.map((plan) => plan.goalId === nextPlan.goalId ? nextPlan : plan);
    });
  }

  async function savePlan(nextPlan: GoalPlan): Promise<boolean> {
    if (savingRef.current) return false;
    savingRef.current = true;
    setSaving(true);
    setError("");
    setSuccess("");
    updatePlanLocally(nextPlan);
    setActiveGoalId(nextPlan.goalId);
    try {
      const response = await fetch("/api/career-roadmap", {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(nextPlan),
      });
      const result = await response.json() as { message?: string; roadmap?: RoadmapResponse };
      if (response.status === 401) {
        window.location.replace("/");
        return false;
      }
      if (!response.ok || !result.roadmap) throw new Error(result.message ?? "Roadmap progress could not be saved.");
      setPlans(result.roadmap.plans);
      setActiveGoalId(result.roadmap.activeGoalId);
      setSuccess("Roadmap progress saved.");
      return true;
    } catch (saveError) {
      setError(saveError instanceof Error ? saveError.message : "Roadmap progress could not be saved. Your changes remain on this page.");
      return false;
    } finally {
      savingRef.current = false;
      setSaving(false);
    }
  }

  function handleGoalChange(goalId: string) {
    setError("");
    setSuccess("");
    setActiveGoalId(goalId);
    if (!goalId) return;
    const nextPlan = plans.find((plan) => plan.goalId === goalId) ?? createEmptyPlan(goalId);
    setGoalDraft(nextPlan.customGoal);
    if (goalId !== "other" || nextPlan.customGoal) void savePlan(nextPlan);
    else updatePlanLocally(nextPlan);
  }

  function saveCustomGoal(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!activePlan || !goalDraft.trim()) return;
    void savePlan({ ...activePlan, customGoal: goalDraft.trim() });
  }

  function toggleMilestone(milestoneId: string) {
    if (!activePlan || saving) return;
    const values = activePlan.completedMilestones.includes(milestoneId)
      ? activePlan.completedMilestones.filter((id) => id !== milestoneId)
      : [...activePlan.completedMilestones, milestoneId];
    void savePlan({ ...activePlan, completedMilestones: values });
  }

  function toggleResource(skillId: string) {
    if (!activePlan || saving) return;
    const values = activePlan.completedResources.includes(skillId)
      ? activePlan.completedResources.filter((id) => id !== skillId)
      : [...activePlan.completedResources, skillId];
    void savePlan({ ...activePlan, completedResources: values });
  }

  function toggleSavedResource(resourceId: string) {
    if (!activePlan || saving) return;
    const values = activePlan.savedResources.includes(resourceId)
      ? activePlan.savedResources.filter((id) => id !== resourceId)
      : [...activePlan.savedResources, resourceId];
    void savePlan({ ...activePlan, savedResources: values });
  }

  function addProject(title: string, description: string) {
    if (!activePlan || saving) return;
    if (activePlan.projects.length >= 30) {
      setProjectError("A goal can have up to 30 tracked projects.");
      return;
    }
    const slug = title.toLocaleLowerCase().replace(/[^a-z\d]+/g, "-").replace(/^-|-$/g, "").slice(0, 34) || "project";
    const newProject: RoadmapProject = {
      id: `${activePlan.goalId}-${slug}-${crypto.randomUUID().slice(0, 8)}`,
      title: title.trim(),
      description: description.trim(),
      status: "planned",
    };
    void savePlan({ ...activePlan, projects: [...activePlan.projects, newProject] });
  }

  function addCustomProject(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setProjectError("");
    if (!activePlan || !newProjectTitle.trim()) return;
    if (activePlan.projects.length >= 30) {
      setProjectError("A goal can have up to 30 tracked projects.");
      return;
    }
    let link: string | undefined;
    if (newProjectLink.trim()) {
      try {
        const parsed = new URL(newProjectLink.trim());
        if (parsed.protocol !== "https:") throw new Error("Use an HTTPS project link.");
        link = parsed.toString();
      } catch {
        setProjectError("Enter a valid HTTPS link, or leave the link blank.");
        return;
      }
    }
    const slug = newProjectTitle.toLocaleLowerCase().replace(/[^a-z\d]+/g, "-").replace(/^-|-$/g, "").slice(0, 34) || "project";
    const project: RoadmapProject = {
      id: `${activePlan.goalId}-${slug}-${crypto.randomUUID().slice(0, 8)}`,
      title: newProjectTitle.trim(),
      description: newProjectDescription.trim(),
      status: "planned",
      link,
    };
    void savePlan({ ...activePlan, projects: [...activePlan.projects, project] }).then((saved) => {
      if (saved) {
        setNewProjectTitle("");
        setNewProjectDescription("");
        setNewProjectLink("");
      }
    });
  }

  function beginEditProject(project: RoadmapProject) {
    setEditingProjectId(project.id);
    setProjectDraft({ ...project });
  }

  function saveEditedProject(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!activePlan || !projectDraft || !projectDraft.title.trim()) return;
    const projects = activePlan.projects.map((project) => project.id === projectDraft.id
      ? { ...projectDraft, title: projectDraft.title.trim(), description: projectDraft.description.trim() }
      : project
    );
    void savePlan({ ...activePlan, projects }).then((saved) => {
      if (saved) {
        setEditingProjectId("");
        setProjectDraft(null);
      }
    });
  }

  function removeProject(projectId: string) {
    if (!activePlan || saving) return;
    void savePlan({ ...activePlan, projects: activePlan.projects.filter((project) => project.id !== projectId) });
  }

  if (loading) {
    return <section className="career-roadmap-loading surface-card" role="status"><span className="roadmap-spinner" /> Loading your saved career roadmap…</section>;
  }

  return (
    <div className="career-roadmap">
      <section className="career-roadmap-hero">
        <div className="career-roadmap-hero-copy">
          <p className="eyebrow"><Icon kind="spark" /> YOUR CAREER, WITH A PLAN</p>
          <h1>{hasSavedGoal ? `A path toward ${goalLabel}` : `Make your next move, ${user.name.split(" ")[0]}`}</h1>
          <p>Turn your current profile into a practical sequence of skills, projects and verified opportunities. Your roadmap saves as you work.</p>
          <div className="roadmap-hero-facts">
            {user.degree && <span><Icon kind="cap" />{user.degree}</span>}
            {user.dept && <span>{user.dept}</span>}
            {user.graduationYear && <span>Class of {user.graduationYear}</span>}
          </div>
          {!activePlan && preferredGoal && <button className="roadmap-preference-hint" type="button" onClick={() => handleGoalChange(preferredGoal.id)}>Use saved career preference: <strong>{preferredGoal.label}</strong><Icon kind="arrow" /></button>}
          <div className="roadmap-goal-picker">
            <label htmlFor="roadmap-career-goal">Career goal</label>
            <select id="roadmap-career-goal" value={activeGoalId} disabled={saving} onChange={(event) => handleGoalChange(event.target.value)}>
              <option value="">Choose a direction</option>
              {careerGoals.map((goal) => <option value={goal.id} key={goal.id}>{goal.label}</option>)}
            </select>
          </div>
          {activeGoalId === "other" && (
            <form className="roadmap-custom-goal" onSubmit={saveCustomGoal}>
              <label htmlFor="roadmap-custom-goal">Name your goal</label>
              <div><input id="roadmap-custom-goal" maxLength={80} required value={goalDraft} disabled={saving} onChange={(event) => setGoalDraft(event.target.value)} placeholder="e.g. Product Manager" /><button className="button button-primary" disabled={saving || !goalDraft.trim()} type="submit">{saving ? "Saving…" : "Save goal"}</button></div>
            </form>
          )}
        </div>
        <div className="career-roadmap-hero-art" aria-hidden="true">
          <div className="roadmap-orbit roadmap-orbit-one" />
          <div className="roadmap-orbit roadmap-orbit-two" />
          <div className="roadmap-hero-node roadmap-node-one"><Icon kind="target" /></div>
          <div className="roadmap-hero-node roadmap-node-two"><Icon kind="book" /></div>
          <div className="roadmap-hero-node roadmap-node-three"><Icon kind="briefcase" /></div>
          <div className="roadmap-hero-center"><Icon kind="cap" /></div>
        </div>
      </section>

      {error && <div className="roadmap-message roadmap-message-error" role="alert">{error}{activePlan ? <button type="button" onClick={() => void savePlan(activePlan)} disabled={saving}>Retry save</button> : <button type="button" onClick={() => setRetryKey((current) => current + 1)}>Try again</button>}</div>}
      {success && <div className="roadmap-message roadmap-message-success" role="status">{success}</div>}

      <section className="roadmap-progress-panel surface-card" aria-label="Career roadmap progress">
        <div className="roadmap-progress-copy">
          <div><p className="card-kicker">YOUR MOMENTUM</p><h2>{hasSavedGoal ? `${completedActivities} of ${totalActivities} activities complete` : "Your roadmap starts with one decision"}</h2></div>
          <strong>{hasSavedGoal ? `${progress}%` : "—"}</strong>
        </div>
        <div className="roadmap-progress-track" role="progressbar" aria-label="Roadmap activity completion" aria-valuemin={0} aria-valuemax={100} aria-valuenow={hasSavedGoal ? progress : 0}><span style={{ width: `${hasSavedGoal ? progress : 0}%` }} /></div>
        <div className="roadmap-progress-legend"><span><i className="legend-complete" /> {hasSavedGoal ? completedActivities : 0} completed</span><span>{hasSavedGoal ? `${Math.max(0, totalActivities - completedActivities)} activities to go` : "Choose a career goal to build your plan"}</span></div>
      </section>

      {hasSavedGoal && activePlan && track ? (
        <>
          <section className="roadmap-section">
            <div className="roadmap-section-heading"><div><p className="eyebrow">YOUR JOURNEY</p><h2>Milestones</h2><p>Steps reflect your saved profile and the progress you record below.</p></div><div className="roadmap-status-key"><span className="status-completed">Completed</span><span className="status-ongoing">Ongoing</span><span className="status-upcoming">Upcoming</span></div></div>
            <div className="roadmap-timeline">
              {milestoneItems.map((milestone, index) => {
                const earlierIncomplete = milestoneItems.slice(0, index).some((item) => !item.complete);
                const isOngoing = !milestone.complete && !earlierIncomplete;
                const status = milestone.complete ? "completed" : isOngoing ? "ongoing" : "upcoming";
                return (
                  <article className={`roadmap-milestone roadmap-milestone-${status}`} key={milestone.id}>
                    <div className="roadmap-milestone-marker">{milestone.complete ? <Icon kind="check" /> : <span>{String(index + 1).padStart(2, "0")}</span>}</div>
                    <div className="roadmap-milestone-card surface-card">
                      <div className="roadmap-milestone-top"><span className={`roadmap-status-pill status-${status}`}>{status}</span>{milestone.complete && <span className="roadmap-done-mark"><Icon kind="check" /> Done</span>}</div>
                      <h3>{milestone.title}</h3><p>{milestone.description}</p>
                      {milestone.action && !milestone.complete && <button className="roadmap-text-action" type="button" onClick={milestone.action}>Update profile <Icon kind="arrow" /></button>}
                      {milestone.id === "review-skills" && !milestone.complete && (
                        <button className="roadmap-text-action" type="button" disabled={saving} onClick={() => toggleMilestone(milestone.id)}>Mark skill review complete <Icon kind="check" /></button>
                      )}
                      {milestone.id === "review-opportunities" && (
                        <button className="roadmap-text-action" type="button" disabled={saving} onClick={() => toggleMilestone(milestone.id)}>{milestone.complete ? "Undo completion" : "Mark opportunities reviewed"} <Icon kind={milestone.complete ? "arrow" : "check"} /></button>
                      )}
                      {milestone.id === "build-project" && !milestone.complete && <button className="roadmap-text-action" type="button" onClick={() => document.getElementById("roadmap-projects")?.scrollIntoView({ behavior: "smooth" })}>Open project planner <Icon kind="arrow" /></button>}
                    </div>
                  </article>
                );
              })}
            </div>
          </section>

          <section className="roadmap-section roadmap-skill-section">
            <div className="roadmap-section-heading"><div><p className="eyebrow">SKILL GAP ANALYSIS</p><h2>Learn in a useful order</h2><p>Profile skills are matched by name only; no proficiency score is inferred.</p></div><label className="roadmap-language-select">Resource search language<select value={language} onChange={(event) => setLanguage(event.target.value as LearningLanguage)}>{learningLanguages.map((item) => <option value={item.id} key={item.id}>{item.label}</option>)}</select></label></div>
            <div className="roadmap-skill-summary">
              <div><span className="roadmap-summary-icon roadmap-summary-icon-blue"><Icon kind="check" /></span><span><strong>{track.skills.length - missingSkills.length}</strong><small>Already listed</small></span></div>
              <div><span className="roadmap-summary-icon roadmap-summary-icon-amber"><Icon kind="book" /></span><span><strong>{missingSkills.length}</strong><small>Suggested to learn</small></span></div>
              <div><span className="roadmap-summary-icon roadmap-summary-icon-violet"><Icon kind="cap" /></span><span><strong>{completedLearningCount}</strong><small>Learning steps completed</small></span></div>
            </div>
            <div className="roadmap-skill-list">
              {track.skills.map((skill, index) => {
                const alreadyListed = !missingSkills.some((item) => item.id === skill.id);
                const complete = activePlan.completedResources.includes(skill.id) || alreadyListed;
                const resourceId = `${skill.id}:${language}`;
                const saved = savedResources.includes(resourceId);
                return (
                  <article className={`roadmap-skill-card surface-card ${complete ? "is-skill-complete" : ""}`} key={skill.id}>
                    <div className="roadmap-skill-number">{String(index + 1).padStart(2, "0")}</div>
                    <div className="roadmap-skill-content">
                      <div className="roadmap-skill-heading"><div><span className={`roadmap-level roadmap-level-${skill.level.toLowerCase()}`}>{skill.level} learning order</span><h3>{skill.title}</h3></div>{alreadyListed ? <span className="roadmap-existing-skill"><Icon kind="check" /> On your profile</span> : <span className="roadmap-gap-label">Suggested skill</span>}</div>
                      <p>{skill.description}</p>
                      {!alreadyListed && (
                        <div className="roadmap-youtube-resource">
                          <span className="roadmap-youtube-icon">▶</span>
                          <div><strong>YouTube search: {skill.title} {skill.level.toLowerCase()} course</strong><small>{learningLanguages.find((item) => item.id === language)?.label} · Search results, not a specific video · Length varies</small><small>Choose a current course or playlist from the results; thumbnails and channel names are shown by YouTube.</small></div>
                          <div className="roadmap-resource-actions"><a href={youtubeSearchUrl(skill, language)} target="_blank" rel="noreferrer">Find a course <Icon kind="external" /></a><button type="button" disabled={saving} onClick={() => toggleSavedResource(resourceId)}>{saved ? "Saved" : "Save link"}</button><button type="button" disabled={saving} onClick={() => toggleResource(skill.id)}>{activePlan.completedResources.includes(skill.id) ? "Undo lesson" : "Mark lesson complete"}</button></div>
                        </div>
                      )}
                      {alreadyListed && <p className="roadmap-skill-note">Already listed on your profile. This is not a proficiency assessment.</p>}
                    </div>
                  </article>
                );
              })}
            </div>
            {savedResources.length > 0 && (
              <div className="roadmap-saved-links surface-card"><div><p className="card-kicker">SAVED FOR LATER</p><h3>Your learning links</h3></div>{savedResources.map((savedId) => {
                const [skillId, savedLanguage] = savedId.split(":");
                const savedSkill = track.skills.find((item) => item.id === skillId);
                const languageOption = learningLanguages.find((item) => item.id === savedLanguage);
                if (!savedSkill || !languageOption) return null;
                return <div className="roadmap-saved-link-row" key={savedId}><span><strong>{savedSkill.title}</strong><small>{languageOption.label} · YouTube search</small></span><a href={youtubeSearchUrl(savedSkill, languageOption.id)} target="_blank" rel="noreferrer">Open search <Icon kind="external" /></a><button type="button" disabled={saving} onClick={() => toggleSavedResource(savedId)}>Remove</button></div>;
              })}</div>
            )}
          </section>

          <section className="roadmap-section" id="roadmap-projects">
            <div className="roadmap-section-heading"><div><p className="eyebrow">PRACTICAL EVIDENCE</p><h2>Projects to make your skills visible</h2><p>Choose an idea, customize it and track its status. Add your own work whenever you like.{user.interests?.length ? ` Connect it to an interest you saved: ${user.interests.join(", ")}.` : ""}</p></div></div>
            {profileProjects.length > 0 && <div className="roadmap-profile-projects surface-card"><div><p className="card-kicker">ALREADY ON YOUR PROFILE</p><h3>Existing project evidence</h3></div><div className="roadmap-project-chip-list">{profileProjects.map((project, index) => <span key={`${project}-${index}`}>{project}</span>)}</div><button className="roadmap-text-action" type="button" onClick={() => onOpenProfileEditor("profile-professional")}>Edit profile projects <Icon kind="arrow" /></button></div>}
            <div className="roadmap-project-suggestions">
              {track.projects.map((project) => {
                const added = projects.some((item) => item.title === project.title);
                return <article className="roadmap-suggestion-card surface-card" key={project.title}><span className="roadmap-suggestion-icon"><Icon kind="briefcase" /></span><div><h3>{project.title}</h3><p>{project.description}</p></div><button type="button" className="button button-secondary" disabled={saving || added} onClick={() => addProject(project.title, project.description)}>{added ? "Added to plan" : <><Icon kind="plus" /> Add to plan</>}</button></article>;
              })}
            </div>
            <form className="roadmap-project-form surface-card" onSubmit={addCustomProject}>
              <div><p className="card-kicker">YOUR OWN IDEA</p><h3>Add a project</h3><p>Only add a link once you have one. You can update status and details later.</p></div>
              <div className="roadmap-project-form-fields"><label>Project title<input required maxLength={120} disabled={saving} value={newProjectTitle} onChange={(event) => setNewProjectTitle(event.target.value)} placeholder="What are you building?" /></label><label>Project link (optional)<input type="url" disabled={saving} value={newProjectLink} onChange={(event) => setNewProjectLink(event.target.value)} placeholder="https://…" /></label><label className="roadmap-form-wide">Description<textarea maxLength={1000} disabled={saving} value={newProjectDescription} onChange={(event) => setNewProjectDescription(event.target.value)} placeholder="What problem does it solve? What will you learn?" /></label></div>
              {projectError && <p className="roadmap-inline-error" role="alert">{projectError}</p>}
              <button type="submit" className="button button-primary" disabled={saving || !newProjectTitle.trim()}>{saving ? "Saving…" : "Add project to roadmap"}</button>
            </form>
            {projects.length > 0 && (
              <div className="roadmap-project-list">
                {projects.map((project) => (
                  <article className={`roadmap-project-card surface-card roadmap-project-${project.status}`} key={project.id}>
                    {editingProjectId === project.id && projectDraft ? (
                      <form onSubmit={saveEditedProject}>
                        <div className="roadmap-project-edit-grid"><label>Project title<input required maxLength={120} disabled={saving} value={projectDraft.title} onChange={(event) => setProjectDraft({ ...projectDraft, title: event.target.value })} /></label><label>Status<select disabled={saving} value={projectDraft.status} onChange={(event) => setProjectDraft({ ...projectDraft, status: event.target.value as ProjectStatus })}><option value="planned">Planned</option><option value="in-progress">In progress</option><option value="completed">Completed</option></select></label><label className="roadmap-form-wide">Description<textarea maxLength={1000} disabled={saving} value={projectDraft.description} onChange={(event) => setProjectDraft({ ...projectDraft, description: event.target.value })} /></label><label className="roadmap-form-wide">HTTPS project link<input type="url" disabled={saving} value={projectDraft.link ?? ""} onChange={(event) => setProjectDraft({ ...projectDraft, link: event.target.value })} placeholder="https://…" /></label></div>
                        <div className="roadmap-project-edit-actions"><button type="button" className="button button-secondary" disabled={saving} onClick={() => { setEditingProjectId(""); setProjectDraft(null); }}>Cancel</button><button type="submit" className="button button-primary" disabled={saving}>{saving ? "Saving…" : "Save project"}</button></div>
                      </form>
                    ) : (
                      <><div className="roadmap-project-card-heading"><span className={`roadmap-project-status roadmap-project-status-${project.status}`}>{project.status.replace("-", " ")}</span>{project.link && <a href={project.link} target="_blank" rel="noreferrer">Open project <Icon kind="external" /></a>}</div><h3>{project.title}</h3><p>{project.description || "Add a short description of the work and what you learned."}</p><div className="roadmap-project-actions"><button type="button" className="roadmap-text-action" onClick={() => beginEditProject(project)}>Edit details or status</button><button type="button" className="roadmap-text-action roadmap-remove-action" disabled={saving} onClick={() => removeProject(project.id)}>Remove</button></div></>
                    )}
                  </article>
                ))}
              </div>
            )}
          </section>

          <section className="roadmap-section">
            <div className="roadmap-section-heading"><div><p className="eyebrow">REAL OPPORTUNITIES</p><h2>Connect your learning to the next step</h2><p>Only open listings returned by VV Portal’s verified Career Hub appear here.</p></div><button type="button" className="roadmap-text-action" onClick={onOpenCareerHub}>Open Career Hub <Icon kind="arrow" /></button></div>
            {opportunitiesError && <p className="roadmap-inline-error" role="alert">{opportunitiesError} <button type="button" className="roadmap-text-action" onClick={() => setRetryKey((current) => current + 1)}>Try again</button></p>}
            {opportunitiesLoading ? <div className="roadmap-empty surface-card" role="status"><span className="roadmap-spinner" /> Checking verified listings…</div> : currentOpportunities.length ? (
              <div className="roadmap-opportunity-list">
                {currentOpportunities.map((opportunity) => (
                  <article className="roadmap-opportunity-card surface-card" key={opportunity._id}>
                    <div><span className="roadmap-opportunity-type">{opportunity.type.replace("-", " ")}</span><span className={`roadmap-eligibility-tag roadmap-eligibility-${opportunity.eligibility ?? "potentially-eligible"}`}>{opportunity.eligibility === "eligible" ? "Profile criteria match" : "Check eligibility"}</span><h3>{opportunity.title}</h3><p>{opportunity.organization} · {formatDeadline(opportunity.applicationDeadline)}</p><p className="roadmap-match-reason">{opportunityMatchReason(opportunity, user, goalLabel)}</p>{opportunity.eligibilitySummary && <small>{opportunity.eligibilitySummary}</small>}</div>
                    <div className="roadmap-opportunity-actions">{opportunity.officialApplicationUrl && <a className="button button-primary" href={opportunity.officialApplicationUrl} target="_blank" rel="noreferrer">Official application <Icon kind="external" /></a>}<a className="button button-secondary" href={opportunity.officialNotificationUrl} target="_blank" rel="noreferrer">Read official notice <Icon kind="external" /></a>{opportunity.type === "government-exam" && !activePlan.completedMilestones.includes("review-opportunities") && <button type="button" className="roadmap-text-action" disabled={saving} onClick={() => toggleMilestone("review-opportunities")}>Mark reviewed</button>}</div>
                  </article>
                ))}
              </div>
            ) : (
              <div className="roadmap-empty surface-card"><span className="roadmap-empty-icon"><Icon kind="briefcase" /></span><h3>{activeGoalId === "higher-studies" ? "Use your target institutions as your opportunity source" : "No verified open listings match this goal yet"}</h3><p>{activeGoalId === "higher-studies" ? "Check official university and program pages for current admissions and funding details; no listings are invented here." : "The Career Hub only shows real open listings from configured official sources. Keep building skills and check again later."}</p><button type="button" className="button button-secondary" onClick={onOpenCareerHub}>Browse Career Hub <Icon kind="arrow" /></button></div>
            )}
          </section>

          <section className="roadmap-profile-context surface-card">
            <div><p className="card-kicker">YOUR STARTING POINT</p><h2>Profile context</h2><p>This plan uses saved details, not assumptions. Update them any time to refresh the gap analysis.</p></div>
            <div className="roadmap-context-grid">
              <div><strong>Department</strong><span>{user.dept || "Not added"}</span></div><div><strong>Degree</strong><span>{user.degree || "Not added"}</span></div><div><strong>Graduation</strong><span>{user.graduationYear || "Not added"}</span></div><div><strong>Interests</strong><span>{user.interests?.join(", ") || "Not added"}</span></div><div><strong>Career preferences</strong><span>{user.careerPreferences?.join(", ") || "Not added"}</span></div><div><strong>Projects</strong><span>{profileProjects.length} saved in profile</span></div><div><strong>Certificates</strong><span>{certificateCount} on profile</span></div>
            </div>
            <div className="roadmap-context-skills"><strong>Skills listed</strong>{user.skills?.length ? <div className="roadmap-project-chip-list">{user.skills.map((skill) => <span key={skill}>{skill}</span>)}</div> : <p>No skills added yet. <button className="roadmap-text-action" type="button" onClick={() => onOpenProfileEditor("profile-professional")}>Add skills <Icon kind="arrow" /></button></p>}</div>
            {certificateCount > 0 && <div className="roadmap-certificates"><strong>Certificate evidence</strong><div>{user.certificateFiles?.map((certificate) => <span key={certificate.id}><Icon kind="check" />{certificate.title || certificate.filename}</span>)}{user.certifications?.map((certificate, index) => <span key={`${certificate}-${index}`}><Icon kind="check" />{certificate}</span>)}</div><button type="button" className="roadmap-text-action" onClick={() => onOpenProfileEditor("profile-certifications")}>Manage certificates <Icon kind="arrow" /></button></div>}
            {!certificateCount && <button type="button" className="roadmap-text-action" onClick={() => onOpenProfileEditor("profile-certifications")}>Add a certificate to your profile <Icon kind="arrow" /></button>}
          </section>
        </>
      ) : (
        <section className="roadmap-start-state surface-card">
          <div className="roadmap-start-icon"><Icon kind="target" /></div><p className="eyebrow">START WITH YOUR DIRECTION</p><h2>Build a roadmap around a real goal</h2><p>Choose a career direction above. We’ll compare its learning track with skills on your profile, suggest projects and connect to verified open opportunities.</p><div className="roadmap-start-profile"><span>{user.degree || "Degree not added"}</span><span>{user.dept || "Department not added"}</span><span>{user.skills?.length ?? 0} profile skills</span></div><button type="button" className="roadmap-text-action" onClick={() => onOpenProfileEditor("profile-education")}>Complete education details <Icon kind="arrow" /></button>
        </section>
      )}
    </div>
  );
}
