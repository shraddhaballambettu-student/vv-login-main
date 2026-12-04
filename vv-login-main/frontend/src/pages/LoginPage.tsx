import { GoogleLogin, type CredentialResponse } from "@react-oauth/google";
import { useEffect, useRef, useState } from "react";
import type { FormEvent } from "react";
import type { ApiResponse } from "../types";

type AuthTab = "login" | "signup";

let googleNonceRequest: Promise<string> | null = null;

function requestGoogleNonce(): Promise<string> {
  if (!googleNonceRequest) {
    googleNonceRequest = fetch("/api/google/nonce", { cache: "no-store" })
      .then(async (response) => {
        if (!response.ok) return "";
        const result = (await response.json()) as { nonce?: string };
        return typeof result.nonce === "string" ? result.nonce : "";
      })
      .catch(() => "")
      .finally(() => {
        googleNonceRequest = null;
      });
  }
  return googleNonceRequest;
}

export default function LoginPage({ googleClientId }: { googleClientId: string }) {
  const [tab, setTab] = useState<AuthTab>("login");
  const [message, setMessage] = useState("");
  const [success, setSuccess] = useState(false);
  const [showPassword, setShowPassword] = useState(false);
  const [rememberMe, setRememberMe] = useState(false);
  const [googleWidth, setGoogleWidth] = useState(320);
  const [googleLoading, setGoogleLoading] = useState(false);
  const [googleNonce, setGoogleNonce] = useState("");
  const departmentInput = useRef<HTMLInputElement>(null);

  useEffect(() => {
    const updateGoogleWidth = () => {
      setGoogleWidth(Math.min(360, Math.max(220, window.innerWidth - 80)));
    };
    updateGoogleWidth();
    window.addEventListener("resize", updateGoogleWidth);
    return () => window.removeEventListener("resize", updateGoogleWidth);
  }, []);

  useEffect(() => {
    if (!googleClientId) return;
    let active = true;
    void requestGoogleNonce().then((nonce) => {
      if (active) setGoogleNonce(nonce);
    });
    return () => {
      active = false;
    };
  }, [googleClientId]);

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

  async function googleAuth(response: CredentialResponse) {
    if (!response.credential) {
      setMessage("Google did not return an identity token. Please try again.");
      setSuccess(false);
      return;
    }

    setGoogleLoading(true);
    setMessage("");
    try {
      const result = await fetch("/api/google", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          credential: response.credential,
          intent: tab,
          dept: tab === "signup" ? departmentInput.current?.value.trim() : undefined,
          rememberMe,
        }),
      });
      const body = (await result.json()) as ApiResponse;
      setMessage(body.message);
      setSuccess(result.ok);
      if (result.ok && body.user) {
        localStorage.setItem("vvUser", JSON.stringify(body.user));
        setTimeout(() => window.location.assign("/dashboard"), 500);
      }
    } catch {
      setMessage("Could not complete Google sign-in. Please try again.");
      setSuccess(false);
    } finally {
      const nonce = await requestGoogleNonce();
      setGoogleNonce(nonce);
      setGoogleLoading(false);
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

          <div className="auth-divider"><span>OR</span></div>
          <div className={`google-button ${googleLoading ? "is-loading" : ""}`}>
            {googleClientId && googleNonce ? (
              <GoogleLogin
                onSuccess={(response) => void googleAuth(response)}
                onError={() => {
                  setMessage("Google sign-in was cancelled or could not start.");
                  setSuccess(false);
                }}
                text="continue_with"
                shape="rectangular"
                theme="outline"
                size="large"
                width={googleWidth}
                nonce={googleNonce}
                useOneTap={false}
              />
            ) : (
              <button type="button" className="google-unconfigured" disabled>
                <GoogleMark />
                <span>{googleClientId ? "Preparing Google sign-in…" : "Continue with Google"}</span>
              </button>
            )}
          </div>
          {!googleClientId && (
            <p className="oauth-note">Google sign-in is unavailable until a Google OAuth client ID is configured.</p>
          )}
          {googleClientId && !googleNonce && (
            <p className="oauth-note">Google sign-in could not initialize. Check the backend configuration and try again.</p>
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

function GoogleMark() {
  return (
    <svg className="google-mark" viewBox="0 0 24 24" aria-hidden="true">
      <path fill="#4285F4" d="M22.56 12.25c0-.78-.07-1.53-.2-2.25H12v4.26h5.92a5.06 5.06 0 0 1-2.2 3.32v2.77h3.57c2.08-1.92 3.27-4.74 3.27-8.1Z" />
      <path fill="#34A853" d="M12 23c2.97 0 5.46-.98 7.28-2.65l-3.57-2.77c-.98.66-2.23 1.06-3.71 1.06-2.86 0-5.29-1.93-6.16-4.53H2.15v2.84A11 11 0 0 0 12 23Z" />
      <path fill="#FBBC05" d="M5.84 14.11a6.6 6.6 0 0 1 0-4.22V7.05H2.15a11 11 0 0 0 0 9.9l3.69-2.84Z" />
      <path fill="#EA4335" d="M12 4.36c1.62 0 3.06.56 4.21 1.66l3.15-3.15C17.45 1.1 14.97 0 12 0a11 11 0 0 0-9.85 7.05l3.69 2.84C6.71 7.29 9.14 4.36 12 4.36Z" transform="translate(0 1)" />
    </svg>
  );
}
