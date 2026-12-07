import { useEffect, useMemo, useState } from "react";
import "./StudentProgress.css";

type ActivityRange = "week" | "month" | "year";

interface ActivityBucket {
  key: string;
  label: string;
  count: number;
}

interface RoadmapProgress {
  goalId: string;
  progressAvailable: boolean;
  completedActivities: number;
  totalActivities: number | null;
  progressPercent: number | null;
  completedMilestones: number;
  totalMilestones: number;
  completedLearningTasks: number;
  savedResources: number;
  inProgressLearningTasks: number | null;
  remainingLearningTasks: number | null;
  completedProjects: number;
  totalProjects: number;
}

interface StudentProgressData {
  profile: {
    completionPercent: number;
    completedFields: number;
    totalFields: number;
  };
  roadmap: {
    activeGoalId: string;
    plans: RoadmapProgress[];
  };
  learning: {
    activityAvailable: boolean;
    completedTasksInRange: number | null;
    buckets: ActivityBucket[];
    activeGoal: {
      completedTasks: number | null;
      inProgressTasks: number | null;
      remainingTasks: number | null;
      progressAvailable: boolean;
    };
    coursesCompleted: number | null;
    learningHours: number | null;
  };
  projects: { completed: number; tracked: number };
  certificates: { count: number };
  careerReadiness: {
    percent: number;
    signals: Array<{ id: string; label: string; complete: boolean | null }>;
  };
  applications: { trackingAvailable: boolean };
}

const rangeOptions: Array<{ id: ActivityRange; label: string }> = [
  { id: "week", label: "Week" },
  { id: "month", label: "Month" },
  { id: "year", label: "Year" },
];

const goalNames: Record<string, string> = {
  "software-developer": "Software Developer",
  "full-stack-developer": "Full Stack Developer",
  "data-analyst": "Data Analyst",
  "data-scientist": "Data Scientist",
  "ai-ml-engineer": "AI / ML Engineer",
  "cybersecurity-engineer": "Cybersecurity Engineer",
  "cloud-engineer": "Cloud Engineer",
  "ui-ux-designer": "UI/UX Designer",
  "core-engineering": "Core Engineering",
  "government-jobs": "Government Jobs",
  "higher-studies": "Higher Studies",
  other: "Custom goal",
};

function LearningChart({ buckets }: { buckets: ActivityBucket[] }) {
  const width = 720;
  const height = 220;
  const left = 38;
  const right = 18;
  const top = 18;
  const bottom = 35;
  const plotWidth = width - left - right;
  const plotHeight = height - top - bottom;
  const maximum = Math.max(1, ...buckets.map((bucket) => bucket.count));
  const points = buckets.map((bucket, index) => ({
    ...bucket,
    x: buckets.length <= 1 ? left + plotWidth / 2 : left + index / (buckets.length - 1) * plotWidth,
    y: top + plotHeight - bucket.count / maximum * plotHeight,
  }));
  const path = points.map((point, index) => `${index ? "L" : "M"}${point.x},${point.y}`).join(" ");
  const visibleLabels = points.filter((_point, index) =>
    buckets.length <= 7 || index % (buckets.length <= 12 ? 2 : 5) === 0 || index === points.length - 1
  );

  return (
    <div className="progress-chart-wrap">
      {!buckets.some((bucket) => bucket.count > 0) && (
        <p className="progress-chart-empty">No learning-step completions were recorded in this period yet.</p>
      )}
      <svg className="progress-line-chart" viewBox={`0 0 ${width} ${height}`} role="img" aria-label="Completed roadmap learning steps over the selected period">
        {[0, 0.5, 1].map((fraction) => {
          const y = top + plotHeight * fraction;
          return <line className="progress-chart-gridline" key={fraction} x1={left} x2={width - right} y1={y} y2={y} />;
        })}
        {[1, 0.5, 0].map((fraction) => (
          <text className="progress-chart-value-label" key={fraction} x={left - 8} y={top + plotHeight * (1 - fraction) + 3} textAnchor="end">
            {Math.round(maximum * fraction)}
          </text>
        ))}
        <path className="progress-chart-area" d={`${path} L${points[points.length - 1]?.x ?? left},${top + plotHeight} L${points[0]?.x ?? left},${top + plotHeight} Z`} />
        <path className="progress-chart-line" d={path} />
        {points.map((point) => (
          <circle className="progress-chart-point" key={point.key} cx={point.x} cy={point.y} r={buckets.length > 12 ? 2.7 : 4}>
            <title>{point.label}: {point.count} completed learning steps</title>
          </circle>
        ))}
        {visibleLabels.map((point) => (
          <text className="progress-chart-label" key={point.key} x={point.x} y={height - 10} textAnchor="middle">{point.label}</text>
        ))}
      </svg>
    </div>
  );
}

function ProgressBar({ value }: { value: number }) {
  return (
    <div className="student-progress-track" role="progressbar" aria-valuemin={0} aria-valuemax={100} aria-valuenow={value}>
      <span style={{ width: `${Math.max(0, Math.min(100, value))}%` }} />
    </div>
  );
}

export default function StudentProgress() {
  const [range, setRange] = useState<ActivityRange>("week");
  const [progress, setProgress] = useState<StudentProgressData | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [retryCount, setRetryCount] = useState(0);

  useEffect(() => {
    const controller = new AbortController();
    setLoading(true);
    setError("");
    void fetch(`/api/student-progress?range=${range}`, { signal: controller.signal })
      .then(async (response) => {
        const result = await response.json() as { message?: string; progress?: StudentProgressData };
        if (response.status === 401) {
          window.location.replace("/");
          return;
        }
        if (!response.ok || !result.progress) throw new Error(result.message ?? "Student progress could not be loaded.");
        setProgress(result.progress);
      })
      .catch((loadError: unknown) => {
        if (loadError instanceof DOMException && loadError.name === "AbortError") return;
        setError(loadError instanceof Error ? loadError.message : "Student progress could not be loaded.");
      })
      .finally(() => {
        if (!controller.signal.aborted) setLoading(false);
      });
    return () => controller.abort();
  }, [range, retryCount]);

  const activeRoadmap = useMemo(
    () => progress?.roadmap.plans.find((plan) => plan.goalId === progress.roadmap.activeGoalId),
    [progress]
  );
  const chartHeading = range === "week" ? "Weekly learning progress" : range === "month" ? "Monthly learning progress" : "Yearly learning progress";

  return (
    <section className="student-progress-section" aria-labelledby="student-progress-title">
      <div className="home-section-heading student-progress-heading">
        <div><p className="eyebrow">YOUR LEARNING, MEASURED</p><h2 id="student-progress-title">My Progress</h2><p>Progress is calculated from your profile and saved roadmap state. Untracked data is labelled, not estimated.</p></div>
        <div className="progress-range-switch" role="group" aria-label="Learning activity range">
          {rangeOptions.map((option) => (
            <button type="button" key={option.id} className={range === option.id ? "active" : ""} aria-pressed={range === option.id} onClick={() => setRange(option.id)}>
              {option.label}
            </button>
          ))}
        </div>
      </div>

      {error && <div className="student-progress-error" role="alert">{error}<button type="button" onClick={() => setRetryCount((count) => count + 1)}>Retry</button></div>}
      {loading && <div className="student-progress-loading" role="status">Loading your saved progressΓÇª</div>}
      {!loading && !error && progress && (
        <>
          <div className="student-progress-metric-grid">
            <article className="student-progress-metric surface-card"><span>Profile completion</span><strong>{progress.profile.completionPercent}%</strong><small>{progress.profile.completedFields} of {progress.profile.totalFields} key fields</small></article>
            <article className="student-progress-metric surface-card"><span>Learning resources completed</span><strong>{progress.learning.activeGoal.completedTasks ?? "Not tracked"}</strong><small>{progress.learning.activeGoal.progressAvailable ? "Resources marked complete on your active roadmap" : "No completed resources are recorded for the active goal yet"}</small></article>
            <article className="student-progress-metric surface-card"><span>Currently learning</span><strong>Not tracked</strong><small>The roadmap does not store in-progress learning status</small></article>
            <article className="student-progress-metric surface-card"><span>Projects completed</span><strong>{progress.projects.completed}</strong><small>{progress.projects.tracked} roadmap projects tracked</small></article>
            <article className="student-progress-metric surface-card"><span>Certificates on profile</span><strong>{progress.certificates.count}</strong><small>Uploaded certificates and saved profile records</small></article>
            <article className="student-progress-metric student-progress-metric-muted surface-card"><span>Learning hours</span><strong>{progress.learning.learningHours ?? "Not tracked"}</strong><small>VV Portal does not record study time</small></article>
            <article className="student-progress-metric student-progress-metric-muted surface-card"><span>Courses completed</span><strong>{progress.learning.coursesCompleted ?? "Not tracked"}</strong><small>Roadmap steps are not counted as courses</small></article>
            <article className="student-progress-metric student-progress-metric-muted surface-card"><span>Applications</span><strong>{progress.applications.trackingAvailable ? "Tracked" : "Not tracked"}</strong><small>No application tracker is connected yet</small></article>
          </div>

          <div className="student-progress-chart-grid">
            <article className="student-progress-panel surface-card">
              <div className="student-progress-panel-heading"><div><p className="card-kicker">LEARNING ACTIVITY</p><h3>{chartHeading}</h3><small>{progress.learning.activityAvailable ? `${progress.learning.completedTasksInRange} learning steps completed in this period` : "Historical activity is unavailable"}</small></div>{progress.learning.activityAvailable && <span className="progress-chart-legend"><i />Completed steps</span>}</div>
              {progress.learning.activityAvailable
                ? <LearningChart buckets={progress.learning.buckets} />
                : <div className="student-progress-empty"><strong>Activity history is unavailable</strong><span>The roadmap stores current progress lists, not timestamped learning events.</span></div>}
            </article>
            <article className="student-progress-panel surface-card">
              <div className="student-progress-panel-heading"><div><p className="card-kicker">ROADMAPS</p><h3>Roadmap completion</h3><small>Calculated from recorded milestones, learning steps and project tasks</small></div></div>
              {progress.roadmap.plans.length ? (
                <div className="roadmap-progress-list">
                  {progress.roadmap.plans.map((plan) => (
                    <div className="roadmap-progress-row" key={plan.goalId}>
                      <div><strong>{goalNames[plan.goalId] ?? plan.goalId}</strong><span>{plan.completedActivities} recorded completions; {plan.completedMilestones} of {plan.totalMilestones} saved milestones; {plan.completedLearningTasks} resources completed; {plan.savedResources} saved resources; {plan.completedProjects} of {plan.totalProjects} projects completed. Overall total is unavailable.</span></div>
                      <strong>Not tracked</strong>
                      {plan.progressPercent !== null && <ProgressBar value={plan.progressPercent} />}
                    </div>
                  ))}
                </div>
              ) : <div className="student-progress-empty"><strong>No saved roadmap yet</strong><span>Choose a career goal and record activity to see progress here.</span></div>}
              <div className="roadmap-progress-note">Interview preparation and job-application activity are not currently tracked.</div>
            </article>
          </div>

          <div className="student-progress-lower-grid">
            <article className="student-progress-panel surface-card">
              <div className="student-progress-panel-heading"><div><p className="card-kicker">SKILL LEARNING</p><h3>Skills progress</h3><small>Lesson status is self-reported, not a proficiency assessment</small></div></div>
              {activeRoadmap?.progressAvailable ? (
                <div className="skill-progress-counts">
                  <span><strong>{progress.learning.activeGoal.completedTasks}</strong>Learning steps completed</span>
                  <span><strong>Not tracked</strong>Currently learning</span>
                  <span><strong>Not tracked</strong>Not started</span>
                </div>
              ) : <div className="student-progress-empty"><strong>No completed resources for the active goal</strong><span>Mark a resource complete on an active roadmap to see learning progress here.</span></div>}
            </article>
            <article className="student-progress-panel surface-card">
              <div className="student-progress-panel-heading"><div><p className="card-kicker">CAREER PREPARATION</p><h3>Career readiness</h3><small>{progress.careerReadiness.percent}% of profile evidence areas have data</small></div><strong className="readiness-percent">{progress.careerReadiness.percent}%</strong></div>
              <ProgressBar value={progress.careerReadiness.percent} />
              <ul className="readiness-signal-list">
                {progress.careerReadiness.signals.map((signal) => (
                  <li key={signal.id}><span>{signal.label}</span><strong>{signal.complete === null ? "Not tracked" : signal.complete ? "Added" : "Not added"}</strong></li>
                ))}
              </ul>
            </article>
          </div>
        </>
      )}
    </section>
  );
}
