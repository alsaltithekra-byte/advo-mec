"use client";

import { useEffect, useState, FormEvent } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";

const API_BASE = process.env.NEXT_PUBLIC_API_BASE ?? "http://localhost:8095";

type Role = "visitor" | "adventurer";

interface MeResponse {
  id: number;
  username: string;
  email: string;
  role: Role;
  bio?: string | null;
  adventures: number;
  followers: number;
  following: number;
}

interface Post {
  id: number;
  image_url: string | null;
  title: string | null;
  description?: string | null;
}

interface GearItem {
  id: number;
  name: string;
  notes?: string | null;
}

interface RouteItem {
  id: number;
  name: string;
  gpx_url?: string | null;
  notes?: string | null;
}

interface Expedition {
  id: number;
  title: string;
  starts_at?: string | null;
  location?: string | null;
  notes?: string | null;
}

interface ParticipantBooking {
  id: number;
  expedition_id: number;
  visitor_id: number;
  visitor_username: string;
  status: string; // confirmed | cancelled | paid | (we'll extend)
}

type Tab = "posts" | "maps" | "gear" | "upcoming" | "bookings";

function resolveImageUrl(imageUrl: string | null | undefined): string {
  if (!imageUrl) return "/hero-advo.jpg";
  if (imageUrl.startsWith("http://") || imageUrl.startsWith("https://"))
    return imageUrl;
  if (imageUrl.startsWith("/")) return `${API_BASE}${imageUrl}`;
  return imageUrl;
}

export default function CreatorDashboardPage() {
  const router = useRouter();

  const [token, setToken] = useState<string | null>(null);
  const [user, setUser] = useState<MeResponse | null>(null);

  const [posts, setPosts] = useState<Post[]>([]);
  const [gear, setGear] = useState<GearItem[]>([]);
  const [routesList, setRoutesList] = useState<RouteItem[]>([]);
  const [expeditions, setExpeditions] = useState<Expedition[]>([]);
  const [loading, setLoading] = useState(true);

  const [activeTab, setActiveTab] = useState<Tab>("posts");

  const [editingBio, setEditingBio] = useState(false);
  const [bioDraft, setBioDraft] = useState("");

  // upload post
  const [uploading, setUploading] = useState(false);
  const [uploadTitle, setUploadTitle] = useState("");
  const [uploadFile, setUploadFile] = useState<File | null>(null);
  const [uploadError, setUploadError] = useState<string | null>(null);

  // gear form
  const [gearName, setGearName] = useState("");
  const [gearNotes, setGearNotes] = useState("");

  // routes form
  const [routeName, setRouteName] = useState("");
  const [routeUrl, setRouteUrl] = useState("");

  // expedition form
  const [expTitle, setExpTitle] = useState("");
  const [expDate, setExpDate] = useState(""); // datetime-local string
  const [expLocation, setExpLocation] = useState("");

  // BOOKINGS (Adventurer: see who joined, mark paid/unpaid, approve/reject later)
  const [participantsByExpedition, setParticipantsByExpedition] = useState<
    Record<number, ParticipantBooking[]>
  >({});
  const [participantsLoading, setParticipantsLoading] = useState<
    Record<number, boolean>
  >({});
  const [bookingBusyId, setBookingBusyId] = useState<number | null>(null);

  // -------------------------------------------------
  // Refresh "me" (important for accurate counters)
  // -------------------------------------------------
  async function refreshMe(t: string) {
    const meRes = await fetch(
      `${API_BASE}/auth/me?token=${encodeURIComponent(t)}`
    );
    if (meRes.status === 401) {
      window.localStorage.removeItem("advo_token");
      router.replace("/auth?mode=login");
      return;
    }
    if (meRes.ok) {
      const meData: MeResponse = await meRes.json();
      setUser(meData);

      // only set draft the first time if empty (avoid overwriting user edits)
      setBioDraft((prev) => {
        if (prev && prev.trim().length > 0) return prev;
        return (
          meData.bio ??
          "Passionate about exploring Oman’s wadis, hidden beaches and mountain trails. Share routes, gear tips and safety notes with your audience."
        );
      });
    }
  }

  // -------------------------------------------------
  // Load everything
  // -------------------------------------------------
  useEffect(() => {
    async function load() {
      const storedToken =
        typeof window !== "undefined"
          ? window.localStorage.getItem("advo_token")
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
          window.localStorage.removeItem("advo_token");
          router.replace("/auth?mode=login");
          return;
        }

        const meData: MeResponse = await meRes.json();
        if (meData.role === "visitor") {
          router.replace("/profile");
          return;
        }

        setUser(meData);
        setBioDraft(
          meData.bio ??
            "Passionate about exploring Oman’s wadis, hidden beaches and mountain trails. Share routes, gear tips and safety notes with your audience."
        );

        const [postsRes, gearRes, routesRes, expRes] = await Promise.all([
          fetch(
            `${API_BASE}/posts/me?token=${encodeURIComponent(storedToken)}`
          ),
          fetch(
            `${API_BASE}/gear/me?token=${encodeURIComponent(storedToken)}`
          ),
          fetch(
            `${API_BASE}/routes/me?token=${encodeURIComponent(storedToken)}`
          ),
          fetch(
            `${API_BASE}/expeditions/me?token=${encodeURIComponent(
              storedToken
            )}`
          ),
        ]);

        if (postsRes.ok) setPosts(await postsRes.json());
        if (gearRes.ok) setGear(await gearRes.json());
        if (routesRes.ok) setRoutesList(await routesRes.json());
        if (expRes.ok) {
          const exps: Expedition[] = await expRes.json();
          setExpeditions(exps);
        }
      } finally {
        setLoading(false);
      }
    }

    load();
  }, [router]);

  // -------------------------------------------------
  // Load participants for one expedition
  // -------------------------------------------------
  async function loadParticipants(expeditionId: number) {
    if (!token) return;
    setParticipantsLoading((prev) => ({ ...prev, [expeditionId]: true }));
    try {
      const res = await fetch(
        `${API_BASE}/bookings/expedition/${expeditionId}?token=${encodeURIComponent(
          token
        )}`
      );
      if (!res.ok) {
        const txt = await res.text().catch(() => "");
        console.error(
          `Failed to load participants for expedition ${expeditionId}:`,
          res.status,
          txt
        );
        return;
      }
      const list: ParticipantBooking[] = await res.json();
      setParticipantsByExpedition((prev) => ({
        ...prev,
        [expeditionId]: list,
      }));
    } finally {
      setParticipantsLoading((prev) => ({ ...prev, [expeditionId]: false }));
    }
  }

  // -------------------------------------------------
  // Update booking status: approve/reject/mark paid/unpaid
  // Right now backend has a single string "status" column (confirmed|cancelled|paid).
  // We'll treat:
  //  - "confirmed" as approved+unpaid
  //  - "paid"      as approved+paid
  //  - "cancelled" as rejected
  // -------------------------------------------------
  async function updateBookingStatus(
    bookingId: number,
    newStatus: string,
    expeditionId: number
  ) {
    if (!token) return;
    setBookingBusyId(bookingId);
    try {
      const res = await fetch(
        `${API_BASE}/bookings/status/${bookingId}?token=${encodeURIComponent(
          token
        )}`,
        {
          method: "PATCH",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ status: newStatus }),
        }
      );

      if (!res.ok) {
        const txt = await res.text().catch(() => "");
        alert(`Failed to update booking (HTTP ${res.status}).\n${txt}`);
        return;
      }

      const updated: ParticipantBooking = await res.json();

      setParticipantsByExpedition((prev) => {
        const list = prev[expeditionId] ?? [];
        return {
          ...prev,
          [expeditionId]: list.map((b) => (b.id === bookingId ? updated : b)),
        };
      });
    } finally {
      setBookingBusyId(null);
    }
  }

  // Convenient wrappers
  function markApproved(booking: ParticipantBooking) {
    // Use "confirmed" for approved+unpaid
    updateBookingStatus(booking.id, "confirmed", booking.expedition_id);
  }

  function markRejected(booking: ParticipantBooking) {
    updateBookingStatus(booking.id, "cancelled", booking.expedition_id);
  }

  function togglePaid(booking: ParticipantBooking) {
    // If currently "paid" → back to "confirmed"
    const nextStatus = booking.status === "paid" ? "confirmed" : "paid";
    updateBookingStatus(booking.id, nextStatus, booking.expedition_id);
  }

  // -------------------------------------------------
  // Update bio
  // -------------------------------------------------
  async function handleSaveBio() {
    if (!token || !user) return;

    setEditingBio(false);

    try {
      const res = await fetch(
        `${API_BASE}/auth/me?token=${encodeURIComponent(token)}`,
        {
          method: "PATCH",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ bio: bioDraft }),
        }
      );

      if (!res.ok) return;

      // refresh to ensure counters still correct
      await refreshMe(token);
    } catch (err) {
      console.error(err);
    }
  }

  // -------------------------------------------------
  // Upload new post
  // -------------------------------------------------
  async function handleUpload(e: FormEvent) {
    e.preventDefault();
    if (!token || !user) return;

    if (!uploadFile) {
      setUploadError("Please choose an image.");
      return;
    }

    setUploading(true);
    setUploadError(null);

    try {
      const form = new FormData();
      form.append("title", uploadTitle || "Adventure in Oman");
      form.append("description", uploadTitle || "");
      form.append("image", uploadFile);

      const res = await fetch(
        `${API_BASE}/posts?token=${encodeURIComponent(token)}`,
        {
          method: "POST",
          body: form,
        }
      );

      if (!res.ok) {
        const data = await res.json().catch(() => ({}));
        throw new Error(data.detail || "Upload failed");
      }

      const created: Post = await res.json();
      setPosts((prev) => [created, ...prev]);

      // Always refresh counters from backend (don’t rely on +1)
      await refreshMe(token);

      setUploadTitle("");
      setUploadFile(null);
    } catch (err: any) {
      setUploadError(err.message || "Upload failed");
    } finally {
      setUploading(false);
    }
  }

  // -------------------------------------------------
  // Gear: add item
  // -------------------------------------------------
  async function handleAddGear(e: FormEvent) {
    e.preventDefault();
    if (!token || !gearName.trim()) return;

    const payload = { name: gearName.trim(), notes: gearNotes.trim() || null };

    const res = await fetch(
      `${API_BASE}/gear/me?token=${encodeURIComponent(token)}`,
      {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload),
      }
    );

    if (!res.ok) return;

    const created: GearItem = await res.json();
    setGear((prev) => [created, ...prev]);
    setGearName("");
    setGearNotes("");
  }

  // -------------------------------------------------
  // Routes: add route  ✅ FIXED ENDPOINT
  // Backend creates routes at POST /routes/
  // -------------------------------------------------
  async function handleAddRoute(e: FormEvent) {
    e.preventDefault();
    if (!token || !routeName.trim()) return;

    const payload = {
      name: routeName.trim(),
      gpx_url: routeUrl.trim() || null,
      description: null,
      distance_km: null,
      difficulty: null,
      is_public: true,
    };

    const res = await fetch(
      `${API_BASE}/routes/?token=${encodeURIComponent(token)}`,
      {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload),
      }
    );

    if (!res.ok) {
      console.error("Failed to add route");
      return;
    }

    const created: RouteItem = await res.json();
    setRoutesList((prev) => [created, ...prev]);
    setRouteName("");
    setRouteUrl("");

    // refresh sidebar numbers
    await refreshMe(token);
  }

  // -------------------------------------------------
  // Expeditions: add
  // -------------------------------------------------
  async function handleAddExpedition(e: FormEvent) {
    e.preventDefault();
    if (!token || !expTitle.trim()) return;

    const payload: any = {
      title: expTitle.trim(),
      location: expLocation.trim() || null,
      notes: null,
    };

    if (expDate) payload.starts_at = new Date(expDate).toISOString();

    const res = await fetch(
      `${API_BASE}/expeditions/me?token=${encodeURIComponent(token)}`,
      {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload),
      }
    );

    if (!res.ok) return;

    const created: Expedition = await res.json();
    setExpeditions((prev) => [created, ...prev]);
    setExpTitle("");
    setExpDate("");
    setExpLocation("");
  }

  // Next expedition
  const nextExpedition: Expedition | null = (() => {
    if (!expeditions.length) return null;
    const now = new Date();

    const withDates = expeditions
      .map((e) => ({ e, d: e.starts_at ? new Date(e.starts_at) : null }))
      .filter(({ d }) => d && !Number.isNaN(d.getTime()) && d >= now)
      .sort((a, b) => a.d!.getTime() - b.d!.getTime());

    return withDates[0]?.e ?? null;
  })();

  function formatExpDate(e: Expedition | null): string {
    if (!e || !e.starts_at) return "No adventure scheduled yet.";
    const d = new Date(e.starts_at);
    return d.toLocaleString(undefined, {
      weekday: "short",
      month: "short",
      day: "numeric",
      hour: "2-digit",
      minute: "2-digit",
    });
  }

  // -------------------------------------------------
  if (loading) {
    return (
      <main className="creator-root">
        <div className="profile-loading">Loading dashboard…</div>
      </main>
    );
  }

  if (!user) {
    return (
      <main className="creator-root">
        <div className="profile-loading">No user session found.</div>
      </main>
    );
  }

  return (
    <main className="creator-root">
      {/* TOP BAR */}
      <header className="creator-topbar">
        <div className="creator-top-left">
          <Link href="/" className="creator-logo-wrap">
            <img src="/advo-logo.png" alt="ADVO" className="creator-logo" />
            <div className="creator-brand">
              <h1>I&apos;m the Adventurer</h1>
              <p>Share routes, gear tips and safety notes with your audience.</p>
            </div>
          </Link>
        </div>
        <div className="creator-top-right">
          <button
            type="button"
            className="creator-new-post-pill"
            onClick={() => {
              const el =
                document.getElementById("creator-upload-title") ||
                document.getElementById("creator-upload-file");
              el?.scrollIntoView({ behavior: "smooth", block: "center" });
              (el as HTMLInputElement | null)?.focus?.();
            }}
          >
            + New Post
          </button>
          <span className="creator-top-username">@{user.username}</span>
        </div>
      </header>

      <section className="creator-main">
        {/* LEFT */}
        <div className="creator-left">
          {/* Profile card */}
          <section className="creator-profile-card">
            <div className="creator-avatar">
              {user.username.charAt(0).toUpperCase()}
            </div>

            <div className="creator-profile-middle">
              <div className="creator-profile-header-row">
                {/* ✅ BIG NAME + HANDLE */}
                <div className="creator-identity">
                  <div className="creator-name">{user.username}</div>
                  <div className="creator-handle">@{user.username}</div>
                </div>

                {!editingBio ? (
                  <button
                    type="button"
                    className="creator-outline-btn"
                    onClick={() => setEditingBio(true)}
                  >
                    Edit Profile
                  </button>
                ) : (
                  <button
                    type="button"
                    className="creator-primary-btn"
                    onClick={handleSaveBio}
                  >
                    Save
                  </button>
                )}
              </div>

              {/* ✅ clearer stats */}
              <div className="creator-stats-row">
                <div className="creator-stat">
                  <span className="creator-stat-number">
                    {user.adventures}
                  </span>
                  <span className="creator-stat-label">Adventures</span>
                </div>
                <div className="creator-stat">
                  <span className="creator-stat-number">
                    {user.following}
                  </span>
                  <span className="creator-stat-label">Following</span>
                </div>
                <div className="creator-stat">
                  <span className="creator-stat-number">
                    {user.followers}
                  </span>
                  <span className="creator-stat-label">Followers</span>
                </div>
              </div>

              <div className="creator-bio">
                {editingBio ? (
                  <textarea
                    className="creator-bio-input"
                    value={bioDraft}
                    onChange={(e) => setBioDraft(e.target.value)}
                  />
                ) : (
                  <p>
                    {(user.bio && user.bio.trim()) ||
                      "Passionate about exploring Oman’s wadis, hidden beaches and mountain trails. Share routes, gear tips and safety notes with your audience."}
                  </p>
                )}
              </div>
            </div>
          </section>

          {/* Tabs */}
          <nav className="creator-tabs">
            <button
              className={`creator-tab ${
                activeTab === "posts" ? "creator-tab-active" : ""
              }`}
              type="button"
              onClick={() => setActiveTab("posts")}
            >
              Posts (Adventures)
            </button>
            <button
              className={`creator-tab ${
                activeTab === "maps" ? "creator-tab-active" : ""
              }`}
              type="button"
              onClick={() => setActiveTab("maps")}
            >
              Maps (Routes)
            </button>
            <button
              className={`creator-tab ${
                activeTab === "gear" ? "creator-tab-active" : ""
              }`}
              type="button"
              onClick={() => setActiveTab("gear")}
            >
              Gear List
            </button>
            <button
              className={`creator-tab ${
                activeTab === "upcoming" ? "creator-tab-active" : ""
              }`}
              type="button"
              onClick={() => setActiveTab("upcoming")}
            >
              Upcoming Expeditions
            </button>
            <button
              className={`creator-tab ${
                activeTab === "bookings" ? "creator-tab-active" : ""
              }`}
              type="button"
              onClick={() => {
                setActiveTab("bookings");
                // lazy-load participants for all expeditions the first time we enter the tab
                if (token) {
                  expeditions.forEach((exp) => {
                    if (!participantsByExpedition[exp.id]) {
                      loadParticipants(exp.id);
                    }
                  });
                }
              }}
            >
              Bookings (Who Joined)
            </button>
          </nav>

          {/* Upload bar */}
          <section className="creator-upload-wrap">
            <form className="creator-upload-form" onSubmit={handleUpload}>
              <div className="creator-upload-left">
                <label className="creator-upload-file">
                  <span>Choose Image</span>
                  <input
                    id="creator-upload-file"
                    type="file"
                    accept="image/*"
                    onChange={(e) =>
                      setUploadFile(e.target.files?.[0] ?? null)
                    }
                  />
                </label>

                <input
                  id="creator-upload-title"
                  type="text"
                  placeholder="Adventure title"
                  className="creator-upload-input"
                  value={uploadTitle}
                  onChange={(e) => setUploadTitle(e.target.value)}
                />
              </div>

              <button
                type="submit"
                disabled={uploading}
                className="creator-primary-btn creator-upload-btn"
              >
                {uploading ? "Uploading…" : "New Post"}
              </button>
            </form>

            {uploadError && (
              <p className="creator-upload-error">{uploadError}</p>
            )}
          </section>

          {/* POSTS */}
          {activeTab === "posts" && (
            <section className="creator-gallery">
              {posts.length === 0 && (
                <p className="creator-empty-hint">
                  No adventures yet. Upload your first route or trip photo to
                  get started.
                </p>
              )}

              <div className="creator-photo-grid">
                {posts.map((post) => (
                  <article key={post.id} className="creator-photo-card">
                    <div className="creator-photo-img-wrap">
                      <img
                        src={resolveImageUrl(post.image_url)}
                        alt={
                          post.title ||
                          post.description ||
                          "Adventure"
                        }
                        className="creator-photo-img"
                      />
                    </div>
                    <div className="creator-photo-footer">
                      <span className="creator-photo-title">
                        {post.title || "Adventure in Oman"}
                      </span>
                      <span className="creator-photo-views">
                        👁 1.3K views
                      </span>
                    </div>
                  </article>
                ))}
              </div>
            </section>
          )}

          {/* MAPS */}
          {activeTab === "maps" && (
            <section className="creator-gallery">
              <form onSubmit={handleAddRoute} style={{ marginBottom: 12 }}>
                <div className="creator-upload-left">
                  <input
                    type="text"
                    placeholder="Trail name (e.g. Wadi Shab GPX)"
                    className="creator-upload-input"
                    value={routeName}
                    onChange={(e) => setRouteName(e.target.value)}
                  />
                </div>

                <div
                  style={{
                    display: "flex",
                    gap: 10,
                    marginTop: 8,
                    alignItems: "center",
                  }}
                >
                  <input
                    type="text"
                    placeholder="GPX / Google Maps URL (optional)"
                    className="creator-upload-input"
                    value={routeUrl}
                    onChange={(e) => setRouteUrl(e.target.value)}
                  />
                  <button
                    type="submit"
                    className="creator-primary-btn creator-upload-btn"
                  >
                    Save Route
                  </button>
                </div>
              </form>

              {routesList.length === 0 ? (
                <p className="creator-empty-hint">
                  No routes saved yet. Add GPX links or map URLs for your
                  favourite trails.
                </p>
              ) : (
                <ul className="creator-card-body">
                  {routesList.map((r) => (
                    <li key={r.id} style={{ marginBottom: 6 }}>
                      <strong>{r.name}</strong>
                      {r.gpx_url && (
                        <>
                          {" – "}
                          <a
                            href={r.gpx_url}
                            target="_blank"
                            rel="noreferrer"
                          >
                            Open map
                          </a>
                        </>
                      )}
                    </li>
                  ))}
                </ul>
              )}
            </section>
          )}

          {/* GEAR */}
          {activeTab === "gear" && (
            <section className="creator-gallery">
              <form onSubmit={handleAddGear} style={{ marginBottom: 12 }}>
                <div className="creator-upload-left">
                  <input
                    type="text"
                    placeholder="Gear item (tent, stove, camera…)"
                    className="creator-upload-input"
                    value={gearName}
                    onChange={(e) => setGearName(e.target.value)}
                  />
                </div>

                <div style={{ marginTop: 8 }}>
                  <input
                    type="text"
                    placeholder="Notes (brand, size, weight)…"
                    className="creator-upload-input"
                    value={gearNotes}
                    onChange={(e) => setGearNotes(e.target.value)}
                  />
                </div>

                <button
                  type="submit"
                  className="creator-primary-btn creator-upload-btn"
                  style={{ marginTop: 8 }}
                >
                  Add Gear
                </button>
              </form>

              {gear.length === 0 ? (
                <p className="creator-empty-hint">
                  Gear list coming soon – start saving your tents, stoves and
                  camera setups here.
                </p>
              ) : (
                <ul className="creator-card-body">
                  {gear.map((g) => (
                    <li key={g.id} style={{ marginBottom: 6 }}>
                      <strong>{g.name}</strong>
                      {g.notes && <> – {g.notes}</>}
                    </li>
                  ))}
                </ul>
              )}
            </section>
          )}

          {/* UPCOMING */}
          {activeTab === "upcoming" && (
            <section className="creator-gallery">
              <form onSubmit={handleAddExpedition} style={{ marginBottom: 12 }}>
                <div className="creator-upload-left">
                  <input
                    type="text"
                    placeholder="Trip title (e.g. Jabal Akhdar overnight)"
                    className="creator-upload-input"
                    value={expTitle}
                    onChange={(e) => setExpTitle(e.target.value)}
                  />
                </div>

                <div
                  style={{
                    display: "flex",
                    gap: 10,
                    marginTop: 8,
                    alignItems: "center",
                  }}
                >
                  <input
                    type="datetime-local"
                    className="creator-upload-input"
                    value={expDate}
                    onChange={(e) => setExpDate(e.target.value)}
                  />
                  <input
                    type="text"
                    placeholder="Location (optional)"
                    className="creator-upload-input"
                    value={expLocation}
                    onChange={(e) => setExpLocation(e.target.value)}
                  />
                  <button
                    type="submit"
                    className="creator-primary-btn creator-upload-btn"
                  >
                    Save Trip
                  </button>
                </div>
              </form>

              {expeditions.length === 0 ? (
                <p className="creator-empty-hint">
                  Upcoming expeditions will show a timeline of your next trips
                  and who&apos;s joining.
                </p>
              ) : (
                <ul className="creator-card-body">
                  {expeditions
                    .slice()
                    .sort((a, b) =>
                      (a.starts_at || "").localeCompare(b.starts_at || "")
                    )
                    .map((e) => (
                      <li key={e.id} style={{ marginBottom: 6 }}>
                        <strong>{e.title}</strong>{" "}
                        {e.starts_at && (
                          <>
                            –{" "}
                            {new Date(e.starts_at).toLocaleString(
                              undefined,
                              {
                                month: "short",
                                day: "numeric",
                                hour: "2-digit",
                                minute: "2-digit",
                              }
                            )}
                          </>
                        )}
                        {e.location && <> · {e.location}</>}
                      </li>
                    ))}
                </ul>
              )}
            </section>
          )}

          {/* BOOKINGS TAB – who joined, approve/reject, paid/unpaid */}
          {activeTab === "bookings" && (
            <section className="creator-gallery">
              {expeditions.length === 0 && (
                <p className="creator-empty-hint">
                  No expeditions yet. Create an upcoming trip first.
                </p>
              )}

              {expeditions.map((exp) => {
                const participants =
                  participantsByExpedition[exp.id] ?? [];
                const isLoading = participantsLoading[exp.id];

                return (
                  <article
                    key={exp.id}
                    className="creator-card"
                    style={{ marginBottom: 16 }}
                  >
                    <div className="creator-card-header">
                      <div>
                        <h3>{exp.title}</h3>
                        <p className="creator-card-sub">
                          {exp.starts_at
                            ? new Date(exp.starts_at).toLocaleString()
                            : "Date TBA"}
                          {exp.location ? ` · ${exp.location}` : ""}
                        </p>
                      </div>
                      <button
                        type="button"
                        className="creator-outline-btn"
                        onClick={() => loadParticipants(exp.id)}
                        disabled={isLoading}
                      >
                        {isLoading ? "Loading…" : "Refresh list"}
                      </button>
                    </div>

                    {participants.length === 0 && !isLoading && (
                      <p className="creator-card-body">
                        No visitors joined this expedition yet.
                      </p>
                    )}

                    {participants.length > 0 && (
                      <div className="creator-card-body">
                        <div
                          style={{
                            display: "flex",
                            flexDirection: "column",
                            gap: 8,
                          }}
                        >
                          {participants.map((p) => (
                            <div
                              key={p.id}
                              style={{
                                display: "flex",
                                alignItems: "center",
                                justifyContent: "space-between",
                                gap: 12,
                                padding: "8px 0",
                                borderBottom: "1px solid rgba(255,255,255,0.05)",
                              }}
                            >
                              <div
                                style={{
                                  display: "flex",
                                  alignItems: "center",
                                  gap: 8,
                                }}
                              >
                                <div className="v2-miniAvatar">
                                  {p.visitor_username
                                    .charAt(0)
                                    .toUpperCase()}
                                </div>
                                <div>
                                  <div className="v2-guideName">
                                    @{p.visitor_username}
                                  </div>
                                  <div className="v2-guideMeta">
                                    Status: {p.status}
                                  </div>
                                </div>
                              </div>

                              <div
                                style={{
                                  display: "flex",
                                  alignItems: "center",
                                  gap: 8,
                                }}
                              >
                                {/* Paid / unpaid toggle uses status=paid/confirmed */}
                                <button
                                  type="button"
                                  className={`creator-outline-btn ${
                                    p.status === "paid"
                                      ? "v2-following"
                                      : ""
                                  }`}
                                  disabled={bookingBusyId === p.id}
                                  onClick={() => togglePaid(p)}
                                >
                                  {bookingBusyId === p.id
                                    ? "..."
                                    : p.status === "paid"
                                    ? "Mark unpaid"
                                    : "Mark paid"}
                                </button>

                                {/* Approve / Reject */}
                                {p.status === "confirmed" && (
                                  <>
                                    <span className="v2-chip v2-chipSuccess">
                                      Approved
                                    </span>
                                    <button
                                      type="button"
                                      className="creator-outline-btn"
                                      disabled={bookingBusyId === p.id}
                                      onClick={() => markRejected(p)}
                                    >
                                      Reject
                                    </button>
                                  </>
                                )}

                                {p.status === "paid" && (
                                  <span className="v2-chip v2-chipSuccess">
                                    Paid
                                  </span>
                                )}

                                {p.status === "cancelled" && (
                                  <span className="v2-chip v2-chipDanger">
                                    Rejected
                                  </span>
                                )}

                                {/* If you want an explicit "Approve" button for initial join,
                                    treat any non-confirmed/non-paid as pending, e.g. "requested". */}
                                {p.status !== "confirmed" &&
                                  p.status !== "paid" &&
                                  p.status !== "cancelled" && (
                                    <>
                                      <button
                                        type="button"
                                        className="creator-primary-btn"
                                        disabled={bookingBusyId === p.id}
                                        onClick={() => markApproved(p)}
                                      >
                                        {bookingBusyId === p.id
                                          ? "..."
                                          : "Approve"}
                                      </button>
                                      <button
                                        type="button"
                                        className="creator-outline-btn"
                                        disabled={bookingBusyId === p.id}
                                        onClick={() => markRejected(p)}
                                      >
                                        Reject
                                      </button>
                                    </>
                                  )}
                              </div>
                            </div>
                          ))}
                        </div>
                      </div>
                    )}
                  </article>
                );
              })}
            </section>
          )}
        </div>

        {/* RIGHT */}
        <aside className="creator-right">
          <section className="creator-card">
            <div className="creator-card-header">
              <h3>Post Analytics</h3>
              <span className="creator-chip-positive">+15%</span>
            </div>
            <p className="creator-card-sub">Weekly views</p>
            <p className="creator-card-body">
              2,600 views last week · simple analytics placeholder – later you
              can plug in real stats.
            </p>
          </section>

          <section className="creator-card">
            <div className="creator-card-header">
              <h3>Audience List</h3>
              <span className="creator-card-stat">{user.followers}</span>
            </div>
            <p className="creator-card-sub">Recent followers this week.</p>
            <p className="creator-card-body">
              Show a small list of your newest followers here in the future.
            </p>
          </section>

          <section className="creator-card">
            <div className="creator-card-header">
              <h3>Schedule</h3>
            </div>
            <p className="creator-card-sub">
              Plan your next post or trip for Thursday evening.
            </p>
            <p className="creator-card-body">
              {nextExpedition
                ? `Next trip: ${nextExpedition.title} – ${formatExpDate(
                    nextExpedition
                  )}${
                    nextExpedition.location
                      ? " · " + nextExpedition.location
                      : ""
                  }`
                : "No adventure scheduled yet. Add one in the Upcoming Expeditions tab."}
            </p>
          </section>

          <section className="creator-card">
            <div className="creator-card-header">
              <h3>Maps & Routes</h3>
            </div>
            <p className="creator-card-sub">
              {routesList.length} saved routes.
            </p>
            <p className="creator-card-body">
              Add GPX links and waypoints for your favourite trails in the
              &quot;Maps (Routes)&quot; tab.
            </p>
          </section>

          <section className="creator-card">
            <div className="creator-card-header">
              <h3>Upcoming Expedition</h3>
            </div>
            <p className="creator-card-sub">
              Draft a card for your next group hike or camping trip.
            </p>
            <p className="creator-card-body">
              The &quot;Upcoming Expeditions&quot; tab keeps a simple timeline
              of your next trips.
            </p>
          </section>
        </aside>
      </section>
    </main>
  );
}