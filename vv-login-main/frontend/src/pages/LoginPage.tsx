import { useEffect, useRef, useState } from "react";
import type { FormEvent } from "react";
import type { ApiResponse } from "../types";

type AuthTab = "login" | "signup";

export default function LoginPage() {
  const [tab, setTab] = useState<AuthTab>("login");
  const [message, setMessage] = useState("");
  const [success, setSuccess] = useState(false);
  const [showPassword, setShowPassword] = useState(false);
  const [rememberMe, setRememberMe] = useState(false);
  const departmentInput = useRef<HTMLInputElement>(null);

  async function submit(url: string, body: object) {
    try {
      const response = await fetch(url, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(body),
      });
      const result = (await response.json()) as ApiResponse;
      setMessage(result.message);
      setSuccess(response.ok);
      return { ok: response.ok, result };
    } catch {
      setMessage("Cannot reach the server. Is it running?");
      setSuccess(false);
      return null;
    }
  }

  async function login(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const form = new FormData(event.currentTarget);
    const response = await submit("/api/login", {
      email: form.get("email"),
      password: form.get("password"),
      rememberMe,
    });
    if (response?.ok && response.result.user) {
      localStorage.setItem("vvUser", JSON.stringify(response.result.user));
      setTimeout(() => window.location.assign("/dashboard"), 650);
    }
  }

  async function signup(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const form = new FormData(event.currentTarget);
    const response = await submit("/api/signup", {
      name: form.get("name"),
      dept: form.get("dept"),
      email: form.get("email"),
      password: form.get("password"),
    });
    if (response?.ok) {
      event.currentTarget.reset();
      setTimeout(() => {
        setTab("login");
        setMessage("Account created. Please sign in.");
        setSuccess(true);
      }, 1200);
    }
  }

  function switchTab(next: AuthTab) {
    setTab(next);
    setShowPassword(false);
    setMessage("");
  }

  function forgotPassword() {
    setMessage("Password recovery is not configured yet. Please contact your administrator.");
    setSuccess(false);
  }

  return (
    <main className="auth-page">
      <aside className="auth-visual">
        <a className="auth-brand" href="/" aria-label="VV Portal home">
          <span className="brand-mark">VV</span>
          <span>VV <strong>Portal</strong></span>
        </a>
        <div className="auth-visual-copy">
          <span className="auth-visual-kicker">A CLEARER WAY TO WORK</span>
          <h2>{tab === "login" ? "Everything you need, in one place." : "Your workspace starts here."}</h2>
          <p>
            {tab === "login"
              ? "Sign in to your secure workspace and pick up right where you left off."
              : "Create your account to access your personal workspace and profile."}
          </p>
        </div>
        <div className="auth-visual-art" aria-hidden="true">
          <span className="art-orbit art-orbit-one" />
          <span className="art-orbit art-orbit-two" />
          <span className="art-orbit art-orbit-three" />
          <span className="art-star art-star-one" />
          <span className="art-star art-star-two" />
          <span className="art-glass-card">
            <span className="art-glass-mark">VV</span>
            <span className="art-glass-lines"><i /><i /><i /></span>
            <span className="art-glass-dot" />
          </span>
        </div>
        <p className="auth-visual-footnote">PRIVATE BY DESIGN <span /> BUILT FOR YOUR WORKDAY</p>
      </aside>

      <section className="auth-content">
        <div className="auth-card">
          <div className="auth-heading">
            <p className="auth-eyebrow">{tab === "login" ? "WELCOME TO YOUR WORKSPACE" : "GET STARTED TODAY"}</p>
            <h1>{tab === "login" ? "Welcome Back" : "Create Your Account"}</h1>
            <p>
              {tab === "login" ? "New to VV Portal? " : "Already have an account? "}
              <button
                type="button"
                className="auth-text-link"
                onClick={() => switchTab(tab === "login" ? "signup" : "login")}
              >
                {tab === "login" ? "Sign up" : "Sign in"}
              </button>
            </p>
          </div>

          <div className="tabs" role="tablist" aria-label="Account access">
            <button
              type="button"
              role="tab"
              aria-selected={tab === "login"}
              className={`tab ${tab === "login" ? "active" : ""}`}
              onClick={() => switchTab("login")}
            >
              Sign in
            </button>
            <button
              type="button"
              role="tab"
              aria-selected={tab === "signup"}
              className={`tab ${tab === "signup" ? "active" : ""}`}
              onClick={() => switchTab("signup")}
            >
              Create account
            </button>
          </div>

          {tab === "login" ? (
            <form className="auth-form" onSubmit={login}>
              <label htmlFor="loginEmail">Email address</label>
              <input id="loginEmail" name="email" type="email" placeholder="you@example.com" autoComplete="email" required />
              <label htmlFor="loginPassword">Password</label>
              <div className="password-field">
                <input
                  id="loginPassword"
                  name="password"
                  type={showPassword ? "text" : "password"}
                  placeholder="Enter your password"
                  autoComplete="current-password"
                  required
                />
                <button
                  type="button"
                  className="password-toggle"
                  aria-label={showPassword ? "Hide password" : "Show password"}
                  onClick={() => setShowPassword((visible) => !visible)}
                >
                  {showPassword ? "Hide" : "Show"}
                </button>
              </div>
              <div className="login-options">
                <label className="remember-option">
                  <input
                    type="checkbox"
                    name="rememberMe"
                    checked={rememberMe}
                    onChange={(event) => setRememberMe(event.target.checked)}
                  />
                  <span>Remember me</span>
                </label>
                <button type="button" className="auth-text-link" onClick={forgotPassword}>Forgot password?</button>
              </div>
              <button type="submit" className="btn">Sign in to your account</button>
            </form>
          ) : (
            <form className="auth-form" onSubmit={signup}>
              <label htmlFor="signupName">Full name</label>
              <input id="signupName" name="name" type="text" placeholder="Your name" autoComplete="name" required />
              <label htmlFor="signupDepartment">Department</label>
              <input
                ref={departmentInput}
                id="signupDepartment"
                name="dept"
                type="text"
                placeholder="Your department"
                autoComplete="organization-title"
                required
              />
              <label htmlFor="signupEmail">Email address</label>
              <input id="signupEmail" name="email" type="email" placeholder="you@example.com" autoComplete="email" required />
              <label htmlFor="signupPassword">Password</label>
              <div className="password-field">
                <input
                  id="signupPassword"
                  name="password"
                  type={showPassword ? "text" : "password"}
                  placeholder="At least 6 characters"
                  autoComplete="new-password"
                  minLength={6}
                  required
                />
                <button
                  type="button"
                  className="password-toggle"
                  aria-label={showPassword ? "Hide password" : "Show password"}
                  onClick={() => setShowPassword((visible) => !visible)}
                >
                  {showPassword ? "Hide" : "Show"}
                </button>
              </div>
              <button type="submit" className="btn">Create your account</button>
            </form>
          )}

          {message && (
            <p id="message" className={`auth-message ${success ? "success" : "error"}`} role="status" aria-live="polite">
              {message}
            </p>
          )}
          <p className="auth-security-note"><span aria-hidden="true">●</span> Your account is protected with secure sign-in</p>
        </div>
      </section>
    </main>
  );
}
