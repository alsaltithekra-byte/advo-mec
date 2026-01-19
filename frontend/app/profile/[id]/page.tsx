// frontend/app/profile/[id]/page.tsx
"use client";

import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";

const API_BASE =
  process.env.NEXT_PUBLIC_API_BASE ?? "http://localhost:8095";

type Role = "visitor" | "adventurer";

interface MeResponse {
  id: number;
  username: string;
  email: string;
  role: Role;
}

export default function ProfilePage() {
  const router = useRouter();
  const [user, setUser] = useState<MeResponse | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    const token =
      typeof window !== "undefined"
        ? localStorage.getItem("advo_token")
        : null;

    if (!token) {
      router.replace("/auth?mode=login");
      return;
    }

    async function loadMe() {
      try {
        const res = await fetch(`${API_BASE}/auth/me?token=${token}`);
        if (res.status === 401) {
          localStorage.removeItem("advo_token");
          router.replace("/auth?mode=login");
          return;
        }
        if (!res.ok) throw new Error("Failed to load profile");

        const data: MeResponse = await res.json();
        setUser(data);
      } catch (err: any) {
        console.error(err);
        setError("Failed to load profile");
      } finally {
        setLoading(false);
      }
    }

    loadMe();
  }, [router]);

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
      <header className="dash-header">
        <div className="dash-brand">
          <img src="/advo-logo.PNG" className="dash-logo" alt="ADVO" />
          <div>
            <div className="dash-title">
              {isAdventurer ? "I'm the Adventurer" : "Welcome to ADVO"}
            </div>
            <div className="dash-subtitle">
              {isAdventurer
                ? "Share your routes, gear and trips with visitors."
                : "Discover adventures, gear tips and safety guides around Oman."}
            </div>
          </div>
        </div>

        <div className="dash-user">
          <div className="dash-username">@{user.username}</div>
          <div className="dash-role-pill">
            {isAdventurer ? "Adventurer" : "Visitor"}
          </div>
        </div>
      </header>

      <section className="dash-content">
        {isAdventurer ? <AdventurerView /> : <VisitorView />}
      </section>
    </main>
  );
}

function AdventurerView() {
  return (
    <div className="dash-grid">
      <div className="dash-card span-2">
        <h3>My Adventures</h3>
        <p>Create posts, upload photos and manage your adventure feed.</p>
      </div>

      <div className="dash-card">
        <h3>Creator Dashboard</h3>
        <p>Views, followers and trip inquiries (coming soon).</p>
      </div>

      <div className="dash-card">
        <h3>Routes &amp; Maps</h3>
        <p>Save GPS tracks, difficulty and safety notes for each route.</p>
      </div>
    </div>
  );
}

function VisitorView() {
  return (
    <div className="dash-grid">
      <div className="dash-card span-2">
        <h3>Discover Adventures</h3>
        <p>Browse curated trips by Oman adventurers and save your favourites.</p>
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
