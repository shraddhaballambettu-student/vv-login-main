import { useState } from "react";
import type { PublicUser } from "./types";
import LoginPage from "./pages/LoginPage";
import DashboardPage from "./pages/DashboardPage";

export default function App() {
  const [user] = useState<PublicUser | null>(() => {
    const saved = localStorage.getItem("vvUser");
    if (!saved) return null;
    try {
      return JSON.parse(saved) as PublicUser;
    } catch {
      localStorage.removeItem("vvUser");
      return null;
    }
  });

  const isDashboard = window.location.pathname === "/dashboard" || window.location.pathname === "/dashboard.html";

  const page = isDashboard ? (
    user ? <DashboardPage initialUser={user} /> : null
  ) : (
    <LoginPage />
  );

  if (isDashboard && !user) {
    window.location.replace("/");
    return null;
  }

  return page;
}
