// frontend/app/dashboard/page.tsx
"use client";

import { useEffect, useState } from "react";
import Link from "next/link";

const API_BASE =
  process.env.NEXT_PUBLIC_API_BASE ?? "http://localhost:8095";

type Role = "visitor" | "adventurer";

interface MeResponse {
  id: number;
  username: string;
  email: string;
  role: Role;
}

export default function DashboardPage() {
  const [user, setUser] = useState<MeResponse | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    const stored =
      typeof window !== "undefined"
        ? window.localStorage.getItem("advo_token")
        : null;

    if (!stored) {
      // no token → send to login
      window.location.href = "/auth?mode=login";
      return;
    }

    const token: string = stored; // now definitely a string

    async function fetchMe() {
      try {
        // ✅ correct backend route: /auth/me?token=...
        const res = await fetch(
          `${API_BASE}/auth/me?token=${encodeURIComponent(token)}`
        );

        if (res.status === 401) {
          window.localStorage.removeItem("advo_token");
          window.location.href = "/auth?mode=login";
          return;
        }

        if (!res.ok) {
          throw new Error(`HTTP ${res.status}`);
        }

        const data: MeResponse = await res.json();
        setUser(data);
      } catch (err) {
        console.error(err);
        setError("Failed to load profile");
      } finally {
        setLoading(false);
      }
    }

    fetchMe();
  }, []);

  if (loading) {
    return (
      <main className="advo-center">
        <div className="auth-shell">
          <p style={{ color: "#cbd5f5", fontSize: 14 }}>Loading dashboard…</p>
        </div>
      </main>
    );
  }

  if (error || !user) {
    return (
      <main className="advo-center">
        <div className="auth-shell">
          <p className="auth-error">{error ?? "No user data"}</p>
        </div>
      </main>
    );
  }

  const isAdventurer = user.role === "adventurer";

  return (
    <main className="dashboard-root">
      {/* HEADER */}
      <header className="dash-header">
        <Link href="/" className="dash-brand">
          {/* ✅ match actual file name (see next section) */}
          <img
            src="/advo-logo.png"
            className="dash-logo"
            alt="ADVO logo"
          />
          <div>
            <div className="dash-title">
              {isAdventurer ? "I'm the Adventurer" : "Welcome to ADVO"}
            </div>
            <div className="dash-subtitle">
              Discover adventures, gear tips and safety guides around Oman.
            </div>
          </div>
        </Link>

        <div className="dash-user">
          <div className="dash-username">@{user.username}</div>
          <div className="dash-role-pill">
            {isAdventurer ? "ADVENTURER" : "VISITOR"}
          </div>
        </div>
      </header>

      {/* CONTENT */}
      <section className="dash-content">
        {isAdventurer ? <AdventurerView /> : <VisitorView />}
      </section>
    </main>
  );
}

function AdventurerView() {
  // Instagram-style placeholder grid
  return (
    <div className="dash-grid">
      <div className="dash-card span-2">
        <h3>My Adventures</h3>
        <p>
          Upload photos, describe your routes and share adventures with visitors.
        </p>
      </div>

      <div className="dash-card">
        <h3>Creator Dashboard</h3>
        <p>Weekly views, followers and trip inquiries (coming soon).</p>
      </div>

      <div className="dash-card">
        <h3>Routes &amp; Maps</h3>
        <p>Plan your hikes, climbing routes and camping spots.</p>
      </div>
    </div>
  );
}

function VisitorView() {
  return (
    <div className="dash-grid">
      <div className="dash-card span-2">
        <h3>Discover Adventures</h3>
        <p>Browse curated adventures by Oman explorers and save your favourites.</p>
      </div>

      <div className="dash-card">
        <h3>Gear &amp; Safety</h3>
        <p>Check essential gear lists and safety tips before you go.</p>
      </div>

      <div className="dash-card">
        <h3>Guides</h3>
        <p>Find trusted adventurers to guide you on your next trip.</p>
      </div>
    </div>
  );
}
