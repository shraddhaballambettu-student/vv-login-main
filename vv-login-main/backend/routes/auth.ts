// ------------------------------------------------------------
// routes/auth.ts
// Contains signup, login, logout, and account deletion API routes.
// ------------------------------------------------------------

import { Router, type Request, type Response } from "express";
import { randomBytes, timingSafeEqual } from "node:crypto";
import { OAuth2Client } from "google-auth-library";
import User from "../models/User";
import type {
  ApiResponse,
  GoogleAuthBody,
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
const googleClient = new OAuth2Client();
const googleClientId = process.env.GOOGLE_CLIENT_ID?.trim();
const googleNonceCookieName = "vvGoogleNonce";
const googleNonceCookieOptions = {
  httpOnly: true,
  sameSite: "strict" as const,
  secure: process.env.NODE_ENV === "production",
  path: "/api/google",
};

function getRequestCookie(req: Request, name: string): string | null {
  const cookies = req.headers.cookie?.split(";") ?? [];
  const matchingCookies = cookies
    .map((cookie) => cookie.trim())
    .filter((cookie) => cookie.startsWith(`${name}=`));
  if (matchingCookies.length !== 1) return null;
  return matchingCookies[0].slice(name.length + 1);
}

function requireSessionUserId(
  req: Pick<Request, "headers">,
  res: Response<ApiResponse>
): string | null {
  const userId = getSessionUserId(req);
  if (!userId) {
    clearSessionCookie(res);
    res.status(401).json({ message: "Your session has expired. Please login again." });
    return null;
  }
  return userId;
}

// Request<{}, ApiResponse, SignupBody> means:
//   {}          -> no URL params
//   ApiResponse -> the type of data we send back
//   SignupBody  -> the type of data in req.body
// Now TypeScript knows req.body.name exists, and checks what we send in res.json()

// ===================== SIGNUP =====================
router.post(
  "/signup",
  async (req: Request<{}, ApiResponse, Partial<SignupBody>>, res: Response<ApiResponse>) => {
    try {
      // Partial<> = fields might be missing, because the browser could send anything
      const { name, dept, email, password } = req.body;

      // 1. Check that all fields are filled
      if (!name || !dept || !email || !password) {
        res.status(400).json({ message: "Please fill in all fields." });
        return;
      }
      if (password.length < 6) {
        res.status(400).json({ message: "Password must be at least 6 characters." });
        return;
      }

      // 2. Check if the email is already registered
      const existingUser = await User.findOne({ email: email.toLowerCase() });
      if (existingUser) {
        res.status(400).json({ message: "This email is already registered. Please login." });
        return;
      }

      // 3. Hash (scramble) the password before saving it
      //    Bun.password is built into Bun - it uses the strong "argon2" algorithm
      const hashedPassword = await Bun.password.hash(password);

      // 4. Save the new user in MongoDB
      const user = await User.create({ name, dept, email, password: hashedPassword });

      // 5. Send a success reply (never send the password back!)
      res.status(201).json({
        message: "Signup successful! You can now login.",
        user: { id: user._id.toString(), name: user.name, dept: user.dept,email: user.email },
      });
    } catch (err) {
      console.error("Signup error:", err);
      res.status(500).json({ message: "Something went wrong. Please try again." });
    }
  }
);

// ===================== LOGIN =====================
router.post(
  "/login",
  async (req: Request<{}, ApiResponse, Partial<LoginBody>>, res: Response<ApiResponse>) => {
    try {
      const { email, password } = req.body;

      // 1. Check that both fields are filled
      if (!email || !password) {
        res.status(400).json({ message: "Please enter email and password." });
        return;
      }

      // 2. Find the user by email
      const user = await User.findOne({ email: email.toLowerCase() });
      if (!user) {
        res.status(401).json({ message: "Invalid email or password." });
        return;
      }

      // 3. Compare the typed password with the saved hash
      const isMatch = user.password
        ? await Bun.password.verify(password, user.password)
        : false;
      if (!isMatch) {
        res.status(401).json({ message: "Invalid email or password." });
        return;
      }

      // 4. Success!
      setSessionCookie(res, user._id.toString(), req.body.rememberMe === true);
      res.json({
        message: `Welcome back, ${user.name}!`,
        user: {
          id: user._id.toString(),
          name: user.name,
          dept: user.dept,
          email: user.email,
        },
      });
    } catch (err) {
      console.error("Login error:", err);
      res.status(500).json({ message: "Something went wrong. Please try again." });
    }
  }
);

// ===================== GOOGLE LOGIN / SIGNUP =====================
router.get("/google/nonce", (_req: Request, res: Response) => {
  if (!googleClientId) {
    res.status(503).json({ message: "Google sign-in is not configured on the server." });
    return;
  }

  const nonce = randomBytes(32).toString("base64url");
  res.setHeader("Cache-Control", "no-store");
  res.cookie(googleNonceCookieName, nonce, {
    ...googleNonceCookieOptions,
    maxAge: 5 * 60 * 1000,
  });
  res.json({ nonce });
});

router.post(
  "/google",
  async (
    req: Request<{}, ApiResponse, Partial<GoogleAuthBody>>,
    res: Response<ApiResponse>
  ) => {
    const expectedNonce = getRequestCookie(req, googleNonceCookieName);
    res.clearCookie(googleNonceCookieName, googleNonceCookieOptions);

    if (!googleClientId) {
      res.status(503).json({
        message: "Google sign-in is not configured on the server.",
      });
      return;
    }

    const { credential, intent, dept, rememberMe } = req.body ?? {};
    if (
      typeof credential !== "string" ||
      credential.length > 8192 ||
      (intent !== "login" && intent !== "signup")
    ) {
      res.status(400).json({ message: "Invalid Google sign-in request." });
      return;
    }

    let payload;
    try {
      const ticket = await googleClient.verifyIdToken({
        idToken: credential,
        audience: googleClientId,
      });
      payload = ticket.getPayload();
    } catch {
      res.status(401).json({ message: "Google authentication could not be verified." });
      return;
    }

    if (
      !payload ||
      !payload.sub ||
      !payload.email ||
      payload.email_verified !== true ||
      typeof payload.nonce !== "string" ||
      !expectedNonce
    ) {
      res.status(401).json({ message: "Google identity verification failed. Please try again." });
      return;
    }

    const tokenNonce = Buffer.from(payload.nonce);
    const cookieNonce = Buffer.from(expectedNonce);
    if (
      tokenNonce.length !== cookieNonce.length ||
      !timingSafeEqual(tokenNonce, cookieNonce)
    ) {
      res.status(401).json({ message: "Google sign-in expired. Please try again." });
      return;
    }

    const email = payload.email.trim().toLowerCase();
    if (!email || email.length > 254) {
      res.status(401).json({ message: "Google returned an invalid email address." });
      return;
    }

    const department = typeof dept === "string" ? dept.trim() : "";
    if (intent === "signup" && (!department || department.length > 100)) {
      res.status(400).json({
        message: "Enter a department before creating an account with Google.",
      });
      return;
    }

    try {
      let user = await User.findOne({ googleId: payload.sub });
      if (!user) {
        user = await User.findOne({ email });
        if (user) {
          if (user.googleId && user.googleId !== payload.sub) {
            res.status(409).json({
              message: "This account is linked to a different Google account.",
            });
            return;
          }
          user.googleId = payload.sub;
          await user.save();
        } else {
          if (intent === "login") {
            res.status(404).json({
              message: "No account was found. Choose Sign Up to create one with Google.",
            });
            return;
          }
          user = await User.create({
            name: (payload.name?.trim() || email.split("@")[0]).slice(0, 100),
            dept: department,
            email,
            googleId: payload.sub,
          });
        }
      }

      setSessionCookie(res, user._id.toString(), rememberMe === true);
      res.json({
        message: intent === "signup" ? "Google account ready." : "Signed in with Google.",
        user: {
          id: user._id.toString(),
          name: user.name,
          dept: user.dept,
          email: user.email,
        },
      });
    } catch (err) {
      if (
        typeof err === "object" &&
        err !== null &&
        "code" in err &&
        err.code === 11000
      ) {
        res.status(409).json({
          message: "This account already exists. Please sign in and try again.",
        });
        return;
      }
      console.error("Google authentication error:", err);
      res.status(500).json({ message: "Google sign-in failed. Please try again." });
    }
  }
);

// ===================== LOGOUT =====================
router.post("/logout", (_req: Request, res: Response<ApiResponse>) => {
  clearSessionCookie(res);
  res.json({ message: "Logged out successfully." });
});

// ===================== PROFILE =====================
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

    res.json({
      message: "Profile loaded.",
      user: {
        id: user._id.toString(),
        name: user.name,
        dept: user.dept,
        email: user.email,
      },
    });
  } catch (err) {
    console.error("Load profile error:", err);
    res.status(500).json({ message: "Could not load your profile. Please try again." });
  }
});

router.patch(
  "/profile",
  async (
    req: Request<{}, ApiResponse, Partial<UpdateProfileBody>>,
    res: Response<ApiResponse>
  ) => {
    const userId = requireSessionUserId(req, res);
    if (!userId) return;

    if (!req.body || typeof req.body !== "object" || Array.isArray(req.body)) {
      res.status(400).json({ message: "Please provide your name, department, and email." });
      return;
    }

    const { name, dept, email } = req.body;
    if (
      typeof name !== "string" ||
      typeof dept !== "string" ||
      typeof email !== "string"
    ) {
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

    try {
      const user = await User.findById(userId);
      if (!user) {
        clearSessionCookie(res);
        res.status(401).json({ message: "Account not found. Please login again." });
        return;
      }

      const existingEmail = await User.findOne({
        email: normalizedEmail,
        _id: { $ne: userId },
      });
      if (existingEmail) {
        res.status(409).json({ message: "That email is already in use by another account." });
        return;
      }

      user.name = normalizedName;
      user.dept = normalizedDept;
      user.email = normalizedEmail;
      await user.save();

      res.json({
        message: "Profile updated successfully.",
        user: {
          id: user._id.toString(),
          name: user.name,
          dept: user.dept,
          email: user.email,
        },
      });
    } catch (err) {
      if (typeof err === "object" && err !== null && "code" in err && err.code === 11000) {
        res.status(409).json({ message: "That email is already in use by another account." });
        return;
      }

      console.error("Update profile error:", err);
      res.status(500).json({ message: "Could not update your profile. Please try again." });
    }
  }
);

// ===================== DELETE ACCOUNT =====================
router.delete(
  "/delete-account",
  async (req: Request, res: Response<ApiResponse>) => {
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
  }
);

export default router;
