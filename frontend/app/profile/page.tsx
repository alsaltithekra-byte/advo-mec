"use client";

import { useEffect, useMemo, useState, FormEvent } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";

const API_BASE = process.env.NEXT_PUBLIC_API_BASE ?? "http://localhost:8095";

type Role = "visitor" | "adventurer";
type Tab = "map" | "gear" | "safety" | "guides" | "bookings";

interface MeResponse {
  id: number;
  username: string;
  email: string;
  role: Role;
  bio?: string | null;
  adventures?: number;
  followers?: number;
  following?: number;
}

interface RouteOut {
  id: number;
  name: string;
  description?: string | null;
  gpx_url?: string | null;
  distance_km?: number | null;
  difficulty?: string | null;
  is_public: boolean;
}

interface GuideStats {
  id: number;
  username: string;
  adventures: number;
  followers: number;
  following: number;
  is_following: boolean;
}

interface GearItem {
  id: number;
  name: string;
  notes?: string | null;
}

/** Expeditions that visitors can join */
interface VisitorExpedition {
  id: number;
  title: string;
  starts_at?: string | null;
  location?: string | null;
  notes?: string | null;
  seat_limit?: number | null;
}

/** Bookings for the current visitor */
interface MyBooking {
  id: number;
  expedition_id: number;
  visitor_id: number;
  visitor_username: string;
  status: string; // confirmed | cancelled | paid
}

function openUrl(url: string) {
  window.open(url, "_blank", "noopener,noreferrer");
}

export default function VisitorProfilePage() {
  const router = useRouter();

  const [token, setToken] = useState<string | null>(null);
  const [me, setMe] = useState<MeResponse | null>(null);
  const [loading, setLoading] = useState(true);

  const [tab, setTab] = useState<Tab>("map");

  // MAP routes (public feed)
  const [routes, setRoutes] = useState<RouteOut[]>([]);
  const [routesLoading, setRoutesLoading] = useState(false);

  // GUIDES
  const [guides, setGuides] = useState<GuideStats[]>([]);
  const [guidesLoading, setGuidesLoading] = useState(false);
  const [followBusyId, setFollowBusyId] = useState<number | null>(null);

  // ✅ Search behavior
  const [search, setSearch] = useState("");
  const [hasSearched, setHasSearched] = useState(false);

  // GEAR
  const [gear, setGear] = useState<GearItem[]>([]);
  const [gearName, setGearName] = useState("");
  const [gearNotes, setGearNotes] = useState("");

  // EXPEDITIONS + BOOKINGS (visitor)
  const [expeditions, setExpeditions] = useState<VisitorExpedition[]>([]);
  const [expeditionsLoading, setExpeditionsLoading] = useState(false);

  const [bookings, setBookings] = useState<MyBooking[]>([]);
  const [bookingsLoading, setBookingsLoading] = useState(false);
  const [joinBusyId, setJoinBusyId] = useState<number | null>(null);

  const avatarLetter = useMemo(
    () => (me?.username?.[0] || "A").toUpperCase(),
    [me?.username]
  );

  useEffect(() => {
    async function load() {
      const storedToken =
        typeof window !== "undefined"
          ? localStorage.getItem("advo_token")
          : null;

      if (!storedToken) {
        router.replace("/auth?mode=login");
        return;
      }

      setToken(storedToken);

      try {
        const meRes = await fetch(
          `${API_BASE}/auth/me?token=${encodeURIComponent(storedToken)}`
        );

        if (meRes.status === 401) {
          localStorage.removeItem("advo_token");
          router.replace("/auth?mode=login");
          return;
        }

        const meData: MeResponse = await meRes.json();
        setMe(meData);

        if (meData.role === "adventurer") {
          router.replace("/creator");
          return;
        }

        // initial loads
        await Promise.all([loadRoutes(), loadGear(storedToken), loadExpeditions()]);
      } finally {
        setLoading(false);
      }
    }

    load();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [router]);

  async function loadRoutes() {
    setRoutesLoading(true);
    try {
      const res = await fetch(`${API_BASE}/routes`);
      if (res.ok) {
        const list: RouteOut[] = await res.json();
        setRoutes(list);
      }
    } finally {
      setRoutesLoading(false);
    }
  }

  async function loadExpeditions() {
    setExpeditionsLoading(true);
    try {
      const res = await fetch(`${API_BASE}/expeditions`);
      if (res.ok) {
        const list: VisitorExpedition[] = await res.json();
        setExpeditions(list);
      }
    } finally {
      setExpeditionsLoading(false);
    }
  }

  async function loadMyBookings(t: string) {
    setBookingsLoading(true);
    try {
      const res = await fetch(
        `${API_BASE}/bookings/me?token=${encodeURIComponent(t)}`
      );
      if (!res.ok) {
        const txt = await res.text().catch(() => "");
        console.error("Failed to load bookings", res.status, txt);
        return;
      }
      const list: MyBooking[] = await res.json();
      setBookings(list);
    } finally {
      setBookingsLoading(false);
    }
  }

  async function searchGuides(query: string) {
    if (!token) return;

    setGuidesLoading(true);
    setHasSearched(true);

    try {
      const q = query.trim();
      const url =
        q.length === 0
          ? `${API_BASE}/users/guides?token=${encodeURIComponent(token)}`
          : `${API_BASE}/users/guides?search=${encodeURIComponent(
              q
            )}&token=${encodeURIComponent(token)}`;

      const res = await fetch(url);

      if (!res.ok) {
        const txt = await res.text().catch(() => "");
        alert(`Search failed (HTTP ${res.status})\n${txt}`);
        setGuides([]);
        return;
      }

      const list: GuideStats[] = await res.json();
      setGuides(list);
    } finally {
      setGuidesLoading(false);
    }
  }

  async function toggleFollow(guideId: number) {
    if (!token) return;

    setFollowBusyId(guideId);
    try {
      const current = guides.find((g) => g.id === guideId);
      if (!current) return;

      const method = current.is_following ? "DELETE" : "POST";

      const res = await fetch(
        `${API_BASE}/users/${guideId}/follow?token=${encodeURIComponent(token)}`,
        { method }
      );

      const data = await res.json().catch(() => null);

      if (!res.ok) {
        alert(data?.detail || `Follow failed (HTTP ${res.status})`);
        return;
      }

      setGuides((prev) => prev.map((g) => (g.id === guideId ? data : g)));

      const meRes = await fetch(
        `${API_BASE}/auth/me?token=${encodeURIComponent(token)}`
      );
      if (meRes.ok) setMe(await meRes.json());
    } finally {
      setFollowBusyId(null);
    }
  }

  async function loadGear(t: string) {
    try {
      const res = await fetch(`${API_BASE}/gear/me?token=${encodeURIComponent(t)}`);
      if (res.ok) setGear(await res.json());
    } catch {
      // ignore
    }
  }

  async function addGear() {
    if (!token) return;
    const name = gearName.trim();
    const notes = gearNotes.trim();
    if (!name) return;

    const res = await fetch(`${API_BASE}/gear/me?token=${encodeURIComponent(token)}`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ name, notes: notes || null }),
    });

    const data = await res.json().catch(() => null);
    if (!res.ok) {
      alert(data?.detail || `Failed (HTTP ${res.status})`);
      return;
    }

    setGear((prev) => [data, ...prev]);
    setGearName("");
    setGearNotes("");
  }

  async function joinExpedition(expeditionId: number) {
    if (!token) return;
    setJoinBusyId(expeditionId);
    try {
      const res = await fetch(
        `${API_BASE}/bookings/join/${expeditionId}?token=${encodeURIComponent(token)}`,
        { method: "POST" }
      );

      if (!res.ok) {
        const txt = await res.text().catch(() => "");
        alert(`Join failed (HTTP ${res.status})\n${txt}`);
        return;
      }

      alert("Joined expedition successfully!");
      await loadMyBookings(token);
    } finally {
      setJoinBusyId(null);
    }
  }

  if (loading) {
    return (
      <main className="v2-root">
        <div className="v2-card">Loading…</div>
      </main>
    );
  }

  if (!me) {
    return (
      <main className="v2-root">
        <div className="v2-card">No session.</div>
      </main>
    );
  }

  return (
    <main className="v2-root">
      {/* Top bar */}
      <header className="v2-topbar">
        <Link href="/" className="v2-brand">
          <img className="v2-logo" src="/advo-logo.png" alt="ADVO" />
          <div>
            <div className="v2-brandTitle">adventure_oman</div>
            <div className="v2-brandSub">Oman adventures platform</div>
          </div>
        </Link>

        <div className="v2-right">
          <div className="v2-handle">@{me.username}</div>
          <div className="v2-pill">VISITOR</div>
        </div>
      </header>

      {/* Profile card */}
      <section className="v2-profile">
        <div className="v2-avatar">{avatarLetter}</div>

        <div className="v2-profileMain">
          <div className="v2-nameRow">
            <div className="v2-name">{me.username}</div>
          </div>

          <div className="v2-stats">
            <div className="v2-stat">
              <div className="v2-num">{me.adventures ?? 0}</div>
              <div className="v2-label">posts</div>
            </div>
            <div className="v2-stat">
              <div className="v2-num">{me.followers ?? 0}</div>
              <div className="v2-label">followers</div>
            </div>
            <div className="v2-stat">
              <div className="v2-num">{me.following ?? 0}</div>
              <div className="v2-label">following</div>
            </div>
          </div>

          <div className="v2-bio">
            <div className="v2-bioTitle">Adventurer</div>
            <ul>
              <li>Essential gear for explorers</li>
              <li>Tips for the outdoors</li>
              <li>Stay safe, stay prepared</li>
            </ul>
            <div className="v2-location">Oman</div>
          </div>
        </div>
      </section>

      {/* Tabs */}
      <nav className="v2-tabs">
        <button
          className={"v2-tab" + (tab === "map" ? " v2-tabActive" : "")}
          onClick={() => setTab("map")}
        >
          <div className="v2-icon">🗺️</div>
          <div className="v2-tabText">Map</div>
        </button>

        <button
          className={"v2-tab" + (tab === "gear" ? " v2-tabActive" : "")}
          onClick={() => setTab("gear")}
        >
          <div className="v2-icon">🥾</div>
          <div className="v2-tabText">Gear</div>
        </button>

        <button
          className={"v2-tab" + (tab === "safety" ? " v2-tabActive" : "")}
          onClick={() => setTab("safety")}
        >
          <div className="v2-icon">🔥</div>
          <div className="v2-tabText">Safety</div>
        </button>

        <button
          className={"v2-tab" + (tab === "guides" ? " v2-tabActive" : "")}
          onClick={() => setTab("guides")}
        >
          <div className="v2-icon">ℹ️</div>
          <div className="v2-tabText">Guides</div>
        </button>

        <button
          className={"v2-tab" + (tab === "bookings" ? " v2-tabActive" : "")}
          onClick={() => {
            setTab("bookings");
            if (token) loadMyBookings(token);
          }}
        >
          <div className="v2-icon">📅</div>
          <div className="v2-tabText">My Bookings</div>
        </button>
      </nav>

      {/* Content */}
      <section className="v2-panel">
        {/* MAP */}
        {tab === "map" && (
          <div className="v2-box">
            <div className="v2-boxHeader">
              <div className="v2-boxTitle">Public Routes</div>
              <button className="v2-ghost" onClick={loadRoutes} disabled={routesLoading}>
                {routesLoading ? "Refreshing…" : "Refresh"}
              </button>
            </div>

            {routes.length === 0 && <div className="v2-muted">No public routes yet.</div>}

            <div className="v2-grid">
              {routes.map((r) => (
                <div key={r.id} className="v2-routeCard">
                  <div className="v2-routeTop">
                    <div className="v2-routeName">{r.name}</div>
                    <div className="v2-chip">{r.difficulty || "route"}</div>
                  </div>
                  <div className="v2-routeMeta">
                    {typeof r.distance_km === "number" ? `${r.distance_km.toFixed(1)} km` : "—"}
                  </div>
                  {r.description ? <div className="v2-routeDesc">{r.description}</div> : null}
                  <div className="v2-routeActions">
                    {r.gpx_url ? (
                      <button className="v2-btn" onClick={() => openUrl(r.gpx_url!)}>
                        Open GPX
                      </button>
                    ) : (
                      <button className="v2-btn v2-btnDisabled" disabled>
                        No GPX
                      </button>
                    )}
                  </div>
                </div>
              ))}
            </div>
          </div>
        )}

        {/* GEAR */}
        {tab === "gear" && (
          <div className="v2-box">
            <div className="v2-boxTitle">My Gear</div>

            <div className="v2-gearAdd">
              <input
                className="v2-input"
                value={gearName}
                onChange={(e) => setGearName(e.target.value)}
                placeholder="Gear item (e.g., Headlamp)"
              />
              <input
                className="v2-input"
                value={gearNotes}
                onChange={(e) => setGearNotes(e.target.value)}
                placeholder="Notes (optional)"
              />
              <button className="v2-btn" onClick={addGear}>
                Add
              </button>
            </div>

            <div className="v2-list">
              {gear.map((g) => (
                <div key={g.id} className="v2-listItem">
                  <div className="v2-listTitle">{g.name}</div>
                  {g.notes ? <div className="v2-listSub">{g.notes}</div> : null}
                </div>
              ))}
              {gear.length === 0 && (
                <div className="v2-muted">No gear yet. Add your first item.</div>
              )}
            </div>
          </div>
        )}

        {/* SAFETY */}
        {tab === "safety" && (
          <div className="v2-box">
            <div className="v2-boxTitle">Safety</div>
            <ul className="v2-ul">
              <li>Tell someone your route and expected return time.</li>
              <li>Carry water + electrolytes (Oman heat).</li>
              <li>Check weather & wadi flood risk before going.</li>
              <li>Headlamp + power bank + offline maps.</li>
            </ul>
          </div>
        )}

        {/* GUIDES */}
        {tab === "guides" && (
          <div className="v2-box">
            <div className="v2-boxTitle">Find Adventurers</div>

            <form
              onSubmit={(e: FormEvent) => {
                e.preventDefault();
                searchGuides(search);
              }}
              className="v2-gearAdd"
            >
              <input
                className="v2-input"
                placeholder="Search by name, specialty, location..."
                value={search}
                onChange={(e) => setSearch(e.target.value)}
              />
              <button className="v2-btn" type="submit" disabled={guidesLoading}>
                {guidesLoading ? "Searching…" : "Search"}
              </button>
            </form>

            {!hasSearched && (
              <div className="v2-muted">
                Start typing and press Search to find adventurers.
              </div>
            )}

            {hasSearched && !guidesLoading && guides.length === 0 && (
              <div className="v2-muted">No adventurers found.</div>
            )}

            {hasSearched && guides.length > 0 && (
              <div className="v2-guides">
                {guides.map((g) => (
                  <div key={g.id} className="v2-guideCard">
                    {/* CLICKABLE profile link (left side) */}
                    <Link
                      href={`/a/${encodeURIComponent(g.username)}`}
                      className="v2-guideLeft"
                      style={{ textDecoration: "none", color: "inherit" }}
                    >
                      <div className="v2-miniAvatar">{g.username[0].toUpperCase()}</div>
                      <div>
                        <div className="v2-guideName">@{g.username}</div>
                        <div className="v2-guideMeta">
                          {g.adventures} posts • {g.followers} followers
                        </div>
                      </div>
                    </Link>

                    {/* Right actions */}
                    <div style={{ display: "flex", gap: 10, alignItems: "center" }}>
                      <Link href={`/a/${encodeURIComponent(g.username)}`}>
                        <button className="v2-btn" type="button">
                          View
                        </button>
                      </Link>

                      <button
                        className={"v2-follow" + (g.is_following ? " v2-following" : "")}
                        disabled={followBusyId === g.id}
                        onClick={() => toggleFollow(g.id)}
                        type="button"
                      >
                        {followBusyId === g.id
                          ? "..."
                          : g.is_following
                          ? "Following"
                          : "Follow"}
                      </button>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>
        )}

        {/* BOOKINGS */}
        {tab === "bookings" && (
          <div className="v2-box">
            <div className="v2-boxHeader">
              <div className="v2-boxTitle">Available Expeditions</div>
              <button className="v2-ghost" onClick={loadExpeditions} disabled={expeditionsLoading}>
                {expeditionsLoading ? "Refreshing…" : "Refresh"}
              </button>
            </div>

            {expeditions.length === 0 && !expeditionsLoading && (
              <div className="v2-muted">No expeditions yet. Check back later.</div>
            )}

            <div className="v2-list">
              {expeditions.map((e) => (
                <div key={e.id} className="v2-listItem">
                  <div>
                    <div className="v2-listTitle">{e.title}</div>
                    <div className="v2-listSub">
                      {e.starts_at ? new Date(e.starts_at).toLocaleString() : "Date TBA"}
                      {e.location ? ` · ${e.location}` : ""}
                    </div>
                  </div>
                  <button
                    className="v2-btn"
                    disabled={joinBusyId === e.id}
                    onClick={() => joinExpedition(e.id)}
                  >
                    {joinBusyId === e.id ? "Joining…" : "Join"}
                  </button>
                </div>
              ))}
            </div>

            <hr style={{ margin: "24px 0", borderColor: "#333" }} />

            <div className="v2-boxHeader">
              <div className="v2-boxTitle">My Bookings</div>
              <button
                    className="v2-ghost"
                    disabled={!token || bookingsLoading}
                    onClick={() => token && loadMyBookings(token)}
              >
                {bookingsLoading ? "Refreshing…" : "Refresh"}
              </button>
            </div>

            {bookings.length === 0 && !bookingsLoading && (
              <div className="v2-muted">You haven&apos;t joined any expeditions yet.</div>
            )}

            <div className="v2-list">
              {bookings.map((b) => (
                <div key={b.id} className="v2-listItem">
                  <div>
                    <div className="v2-listTitle">Expedition #{b.expedition_id}</div>
                    <div className="v2-listSub">
                      Status:{" "}
                      {b.status === "paid"
                        ? "Paid"
                        : b.status === "confirmed"
                        ? "Confirmed"
                        : b.status === "cancelled"
                        ? "Cancelled"
                        : b.status}
                    </div>
                  </div>
                </div>
              ))}
            </div>
          </div>
        )}
      </section>
    </main>
  );
}