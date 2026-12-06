import { Router, type Request, type Response } from "express";
import User from "../models/User";
import ProfileFile from "../models/ProfileFile";
import type {
  ApiResponse,
  LoginBody,
  SignupBody,
  UpdateProfileBody,
} from "../shared/types";
import {
  clearSessionCookie,
  getSessionUserId,
  setSessionCookie,
} from "../auth/session";

const router = Router();

function isOpportunityAdmin(email: string): boolean {
  const allowedEmails = new Set(
    (process.env.OPPORTUNITY_ADMIN_EMAILS ?? "")
      .split(",")
      .map((value) => value.trim().toLowerCase())
      .filter(Boolean)
  );
  return allowedEmails.has(email.toLowerCase());
}

function requireSessionUserId(req: Pick<Request, "headers">, res: Response<ApiResponse>): string | null {
  const userId = getSessionUserId(req);
  if (!userId) {
    clearSessionCookie(res);
    res.status(401).json({ message: "Your session has expired. Please login again." });
    return null;
  }
  return userId;
}

function publicUser(user: InstanceType<typeof User>) {
  return {
    id: user._id.toString(),
    name: user.name,
    dept: user.dept,
    email: user.email,
    profilePicture: user.profilePicture,
    college: user.college,
    degree: user.degree,
    experienceYears: user.experienceYears,
    branch: user.branch,
    graduationYear: user.graduationYear,
    skills: user.skills,
    interests: user.interests,
    projects: user.projects,
    certifications: user.certifications,
    careerPreferences: user.careerPreferences,
    hasLegacyResume: Boolean(user.resumeUrl),
    collegeVerification: user.collegeVerification,
    profileVisibility: user.profileVisibility,
    theme: user.theme,
    opportunityInAppNotifications: user.opportunityInAppNotifications ?? true,
    opportunityEmailNotifications: user.opportunityEmailNotifications ?? false,
    isOpportunityAdmin: isOpportunityAdmin(user.email),
  };
}

router.post("/signup", async (
  req: Request<{}, ApiResponse, Partial<SignupBody>>,
  res: Response<ApiResponse>
) => {
  try {
    const { name, dept, email, password } = req.body;
    if (!name || !dept || !email || !password) {
      res.status(400).json({ message: "Please fill in all fields." });
      return;
    }
    if (password.length < 6) {
      res.status(400).json({ message: "Password must be at least 6 characters." });
      return;
    }
    const normalizedEmail = email.trim().toLowerCase();
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(normalizedEmail)) {
      res.status(400).json({ message: "Please enter a valid email address." });
      return;
    }
    const existingUser = await User.findOne({ email: normalizedEmail });
    if (existingUser) {
      res.status(400).json({ message: "This email is already registered. Please login." });
      return;
    }
    const hashedPassword = await Bun.password.hash(password);
    const user = await User.create({
      name: name.trim().slice(0, 100),
      dept: dept.trim().slice(0, 100),
      email: normalizedEmail,
      password: hashedPassword,
    });
    res.status(201).json({ message: "Signup successful! You can now login.", user: publicUser(user) });
  } catch (err) {
    console.error("Signup error:", err);
    res.status(500).json({ message: "Something went wrong. Please try again." });
  }
});

router.post("/login", async (
  req: Request<{}, ApiResponse, Partial<LoginBody>>,
  res: Response<ApiResponse>
) => {
  try {
    const { email, password } = req.body;
    if (!email || !password) {
      res.status(401).json({ message: "Please enter email and password." });
      return;
    }
    const user = await User.findOne({ email: email.trim().toLowerCase() });
    if (!user || !user.password || !(await Bun.password.verify(password, user.password))) {
      res.status(401).json({ message: "Invalid email or password." });
      return;
    }
    setSessionCookie(res, user._id.toString(), req.body.rememberMe === true);
    res.json({ message: `Welcome back, ${user.name}!`, user: publicUser(user) });
  } catch (err) {
    console.error("Login error:", err);
    res.status(500).json({ message: "Something went wrong. Please try again." });
  }
});

router.post("/logout", (_req: Request, res: Response<ApiResponse>) => {
  clearSessionCookie(res);
  res.json({ message: "Logged out successfully." });
});

router.get("/profile", async (req: Request, res: Response<ApiResponse>) => {
  const userId = requireSessionUserId(req, res);
  if (!userId) return;
  try {
    const user = await User.findById(userId);
    if (!user) {
      clearSessionCookie(res);
      res.status(401).json({ message: "Account not found. Please login again." });
      return;
    }
    const [resumeFile, certificateFiles] = await Promise.all([
      ProfileFile.findOne({ owner: userId, kind: "resume" }).sort({ createdAt: -1 }),
      ProfileFile.find({ owner: userId, kind: "certificate" }).sort({ createdAt: -1 }),
    ]);
    res.json({
      message: "Profile loaded.",
      user: {
        ...publicUser(user),
        resumeFile: resumeFile ? {
          id: resumeFile._id.toString(),
          filename: resumeFile.filename,
          mimeType: resumeFile.mimeType,
          size: resumeFile.size,
        } : null,
        certificateFiles: certificateFiles.map((file) => ({
          id: file._id.toString(),
          filename: file.filename,
          mimeType: file.mimeType,
          size: file.size,
          title: file.title,
        })),
      },
    });
  } catch (err) {
    console.error("Load profile error:", err);
    res.status(500).json({ message: "Could not load your profile. Please try again." });
  }
});

router.patch("/profile", async (
  req: Request<{}, ApiResponse, Partial<UpdateProfileBody>>,
  res: Response<ApiResponse>
) => {
  const userId = requireSessionUserId(req, res);
  if (!userId) return;
  const {
    name,
    dept,
    email,
    college,
    degree,
    branch,
    graduationYear,
    skills,
    interests,
    projects,
    certifications,
    careerPreferences,
    resumeUrl,
    experienceYears,
    profileVisibility,
    theme,
    opportunityInAppNotifications,
    opportunityEmailNotifications,
  } = req.body;
  if (typeof name !== "string" || typeof dept !== "string" || typeof email !== "string") {
    res.status(400).json({ message: "Please provide your name, department, and email." });
    return;
  }
  const normalizedName = name.trim();
  const normalizedDept = dept.trim();
  const normalizedEmail = email.trim().toLowerCase();
  if (!normalizedName || !normalizedDept || !normalizedEmail) {
    res.status(400).json({ message: "Name, department, and email cannot be blank." });
    return;
  }
  if (
    normalizedName.length > 100 ||
    normalizedDept.length > 100 ||
    normalizedEmail.length > 254 ||
    !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(normalizedEmail)
  ) {
    res.status(400).json({ message: "Please enter valid profile details." });
    return;
  }
  if (
    experienceYears !== undefined &&
    (typeof experienceYears !== "number" || !Number.isFinite(experienceYears) || experienceYears < 0 || experienceYears > 80)
  ) {
    res.status(400).json({ message: "Experience must be between 0 and 80 years." });
    return;
  }
  try {
    const user = await User.findById(userId);
    if (!user) {
      clearSessionCookie(res);
      res.status(401).json({ message: "Account not found. Please login again." });
      return;
    }
    const existingEmail = await User.findOne({ email: normalizedEmail, _id: { $ne: userId } });
    if (existingEmail) {
      res.status(409).json({ message: "That email is already in use by another account." });
      return;
    }
    user.name = normalizedName;
    user.dept = normalizedDept;
    user.email = normalizedEmail;
    if (typeof college === "string") user.college = college.trim().slice(0, 150);
    if (typeof degree === "string") user.degree = degree.trim().slice(0, 80);
    if (typeof experienceYears === "number") user.experienceYears = experienceYears;
    if (typeof branch === "string") user.branch = branch.trim().slice(0, 120);
    if (typeof graduationYear === "number" && graduationYear >= 1950 && graduationYear <= 2100) {
      user.graduationYear = graduationYear;
    }
    const listFields = (values: unknown, limit = 30) =>
      Array.isArray(values)
        ? values.filter((value): value is string => typeof value === "string").map((value) => value.trim()).filter(Boolean).slice(0, limit)
        : undefined;
    const nextSkills = listFields(skills);
    const nextInterests = listFields(interests);
    const nextProjects = listFields(projects);
    const nextCertifications = listFields(certifications);
    const nextCareerPreferences = listFields(careerPreferences);
    if (nextSkills) user.skills = nextSkills;
    if (nextInterests) user.interests = nextInterests;
    if (nextProjects) user.projects = nextProjects;
    if (nextCertifications) user.certifications = nextCertifications;
    if (nextCareerPreferences) user.careerPreferences = nextCareerPreferences;
    if (typeof resumeUrl === "string") user.resumeUrl = resumeUrl.trim().slice(0, 2048);
    if (profileVisibility === "public" || profileVisibility === "connections" || profileVisibility === "private") {
      user.profileVisibility = profileVisibility;
    }
    if (theme === "light" || theme === "dark" || theme === "system") {
      user.theme = theme;
    }
    if (typeof opportunityInAppNotifications === "boolean") {
      user.opportunityInAppNotifications = opportunityInAppNotifications;
    }
    if (typeof opportunityEmailNotifications === "boolean") {
      user.opportunityEmailNotifications = opportunityEmailNotifications;
    }
    await user.save();
    res.json({ message: "Profile updated successfully.", user: publicUser(user) });
  } catch (err) {
    if (typeof err === "object" && err !== null && "code" in err && err.code === 11000) {
      res.status(409).json({ message: "That email is already in use by another account." });
      return;
    }
    console.error("Update profile error:", err);
    res.status(500).json({ message: "Could not update your profile. Please try again." });
  }
});

router.delete("/delete-account", async (req: Request, res: Response<ApiResponse>) => {
  const userId = requireSessionUserId(req, res);
  if (!userId) return;
  try {
    const deletedUser = await User.findByIdAndDelete(userId);
    if (!deletedUser) {
      clearSessionCookie(res);
      res.status(404).json({ message: "This account no longer exists. Please login again." });
      return;
    }
    clearSessionCookie(res);
    res.json({ message: "Your account has been deleted successfully." });
  } catch (err) {
    console.error("Delete account error:", err);
    res.status(500).json({ message: "Could not delete your account. Please try again." });
  }
});

export default router;
