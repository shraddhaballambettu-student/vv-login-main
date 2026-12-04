import { useEffect, useRef, useState } from "react";
import type { FormEvent } from "react";
import type { ApiResponse, PublicUser } from "../types";

function initials(name: string): string {
  return name.trim().split(/\s+/).slice(0, 2).map((part) => part.charAt(0)).join("").toUpperCase() || "VV";
}

export default function DashboardPage({ initialUser }: { initialUser: PublicUser }) {
  const [user, setUser] = useState(initialUser);
  const [menuOpen, setMenuOpen] = useState(false);
  const [dashboardMessage, setDashboardMessage] = useState("");
  const [profileMessage, setProfileMessage] = useState("");
  const [deleteMessage, setDeleteMessage] = useState("");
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
          localStorage.setItem("vvUser", JSON.stringify(result.user));
        }
      })
      .catch(() => setDashboardMessage("Cannot reach the server. Please try again."));
  }, []);

  async function saveProfile(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const form = new FormData(event.currentTarget);
    setProfileMessage("");
    try {
      const response = await fetch("/api/profile", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          name: form.get("name"),
          dept: form.get("dept"),
          email: form.get("email"),
        }),
      });
      const result = await readResponse(response);
      if (response.status === 401) {
        redirectToLogin();
        return;
      }
      if (!response.ok || !result?.user) {
        setProfileMessage(result?.message ?? "Could not update your profile.");
        return;
      }
      setUser(result.user);
      localStorage.setItem("vvUser", JSON.stringify(result.user));
      setProfileMessage("Your profile has been updated.");
    } catch {
      setProfileMessage("Cannot reach the server. Please try again.");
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

  function openProfile() {
    setMenuOpen(false);
    setProfileMessage("");
    profileDialog.current?.showModal();
  }

  return (
    <div className="dashboard-page">
      <div className="dashboard-shell">
        <header className="dashboard-topbar">
          <a className="brand" href="/" aria-label="VV Portal dashboard">
            <span className="brand-mark">VV</span>
            <span className="brand-name">VV <span>Portal</span></span>
          </a>
          <div className={`profile-menu ${menuOpen ? "is-open" : ""}`}>
            <button type="button" className="profile-trigger" aria-expanded={menuOpen} onClick={() => setMenuOpen((open) => !open)}>
              <span className="avatar avatar-small">{initials(user.name)}</span>
              <span className="profile-trigger-copy">
                <span className="profile-trigger-name">{user.name}</span>
                <span className="profile-trigger-caption">Account menu</span>
              </span>
            </button>
            {menuOpen && (
              <div className="profile-dropdown">
                <button type="button" className="dropdown-item" onClick={openProfile}>Edit Profile</button>
                <button type="button" className="dropdown-item dropdown-item-danger" onClick={() => void logout()}>Logout</button>
              </div>
            )}
          </div>
        </header>

        <main className="dashboard-main">
          <section className="welcome-banner">
            <div className="welcome-copy">
              <p className="eyebrow">YOUR WORKSPACE</p>
              <h1>Welcome back, <span>{user.name}</span></h1>
              <p className="welcome-description">Here&apos;s your account overview and profile information.</p>
            </div>
          </section>

          <div className="section-heading">
            <div><p className="eyebrow">OVERVIEW</p><h2>Your account</h2></div>
            <p className="section-hint">Manage your personal information and account settings.</p>
          </div>

          <div className="overview-grid">
            <section className="surface-card profile-overview">
              <div className="card-heading">
                <div><p className="card-kicker">PROFILE</p><h2>Personal information</h2></div>
                <button type="button" className="text-button" onClick={openProfile}>Edit profile</button>
              </div>
              <div className="profile-identity">
                <span className="avatar avatar-large">{initials(user.name)}</span>
                <div><h3>{user.name}</h3><span className="department-badge">{user.dept}</span></div>
              </div>
              <dl className="profile-details">
                <div className="detail-row"><dt>Email address</dt><dd>{user.email}</dd></div>
                <div className="detail-row"><dt>Department</dt><dd>{user.dept}</dd></div>
              </dl>
            </section>

            <section className="surface-card account-actions">
              <p className="card-kicker">ACCOUNT SETTINGS</p>
              <h2>Keep your details up to date</h2>
              <p className="action-description">Update your name, department, or email whenever your information changes.</p>
              <button type="button" className="button button-primary manage-profile-button" onClick={openProfile}>Edit your profile</button>
              <div className="danger-zone">
                <div><h3>Delete account</h3><p>This permanently removes your account.</p></div>
                <button type="button" className="button button-danger-outline" onClick={() => { setDeleteMessage(""); deleteDialog.current?.showModal(); }}>Delete</button>
              </div>
            </section>
          </div>
          {dashboardMessage && <p className="dashboard-message error">{dashboardMessage}</p>}
        </main>

        <footer className="dashboard-footer"><span>VV Portal</span><span>Your account, all in one place.</span></footer>
      </div>

      <dialog ref={profileDialog} className="app-dialog profile-dialog">
        <div className="dialog-heading"><div><p className="card-kicker">PERSONAL DETAILS</p><h2>Edit profile</h2></div></div>
        <form className="profile-form" onSubmit={saveProfile}>
          <label>Full name</label>
          <input name="name" defaultValue={user.name} maxLength={100} required />
          <label>Department</label>
          <input name="dept" defaultValue={user.dept} maxLength={100} required />
          <label>Email address</label>
          <input name="email" type="email" defaultValue={user.email} maxLength={254} required />
          {profileMessage && <p className="form-message">{profileMessage}</p>}
          <div className="dialog-actions">
            <button type="button" className="button button-secondary" onClick={() => profileDialog.current?.close()}>Cancel</button>
            <button type="submit" className="button button-primary">Save changes</button>
          </div>
        </form>
      </dialog>

      <dialog ref={deleteDialog} className="app-dialog confirm-dialog">
        <div className="dialog-heading"><h2>Delete your account?</h2></div>
        <p className="dialog-description">This action permanently deletes your account and cannot be undone.</p>
        {deleteMessage && <p className="form-message error">{deleteMessage}</p>}
        <div className="dialog-actions">
          <button type="button" className="button button-secondary" onClick={() => deleteDialog.current?.close()}>Cancel</button>
          <button type="button" className="button button-danger" onClick={() => void deleteAccount()}>Confirm Delete</button>
        </div>
      </dialog>
    </div>
  );
}
