"use client";

import { useEffect, useMemo, useState } from "react";
import { useSearchParams } from "next/navigation";
import Link from "next/link";

const API_BASE = process.env.NEXT_PUBLIC_API_BASE ?? "http://localhost:8095";

type PublicUser = {
  id: number;
  username: string;
  bio?: string | null;
  location?: string | null;
  role: string;
};

type UserStats = {
  id: number;
  username: string;
  adventures: number;
  followers: number;
  following: number;
  is_following: boolean;
};

type Post = {
  id: number;
  title: string;
  description?: string | null;
  image_url?: string | null;
  user_id: number;
};

type Route = {
  id: number;
  name: string;
  description?: string | null;
  gpx_url?: string | null;
  distance_km?: number | null;
  difficulty?: string | null;
  is_public: boolean;
};

type PageProps = {
  params: {
    username?: string;
  };
};

function isValidUsername(u: unknown): u is string {
  return typeof u === "string" && u.trim().length > 0 && u !== "undefined";
}

export default function AdventurerPublicProfilePage({ params }: PageProps) {
  const searchParams = useSearchParams();
  const token = searchParams.get("token") ?? "";

  const username = useMemo(() => {
    const u = params?.username;
    if (!isValidUsername(u)) return "";
    return u.trim();
  }, [params?.username]);

  const [user, setUser] = useState<PublicUser | null>(null);
  const [stats, setStats] = useState<UserStats | null>(null);
  const [posts, setPosts] = useState<Post[]>([]);
  const [routes, setRoutes] = useState<Route[]>([]);
  const [loading, setLoading] = useState(true);
  const [notFound, setNotFound] = useState(false);

  useEffect(() => {
    let cancelled = false;

    async function loadAll() {
      // Guard: do not call API with empty/undefined username
      if (!username) {
        setLoading(false);
        setNotFound(true);
        return;
      }

      setLoading(true);
      setNotFound(false);

      try {
        // 1) user
        const uRes = await fetch(
          `${API_BASE}/users/by-username/${encodeURIComponent(username)}`
        );

        if (!uRes.ok) {
          if (uRes.status === 404) {
            if (!cancelled) setNotFound(true);
            return;
          }
          console.error("Failed to load user", uRes.status, await uRes.text());
          if (!cancelled) setNotFound(true);
          return;
        }

        const u: PublicUser = await uRes.json();
        if (cancelled) return;
        setUser(u);

        // 2) stats (optional token)
        const sUrl = token
          ? `${API_BASE}/users/by-username/${encodeURIComponent(
              username
            )}/stats?token=${encodeURIComponent(token)}`
          : `${API_BASE}/users/by-username/${encodeURIComponent(username)}/stats`;

        const sRes = await fetch(sUrl);
        if (sRes.ok) {
          const s: UserStats = await sRes.json();
          if (!cancelled) setStats(s);
        }

        // 3) posts
        const pRes = await fetch(
          `${API_BASE}/posts?user_id=${encodeURIComponent(String(u.id))}`
        );
        if (pRes.ok) {
          const p: Post[] = await pRes.json();
          if (!cancelled) setPosts(p);
        } else {
          console.error("Failed to load posts", pRes.status, await pRes.text());
        }

        // 4) routes
        const rRes = await fetch(
          `${API_BASE}/routes?user_id=${encodeURIComponent(String(u.id))}`
        );
        if (rRes.ok) {
          const r: Route[] = await rRes.json();
          if (!cancelled) setRoutes(r);
        } else {
          console.error("Failed to load routes", rRes.status, await rRes.text());
        }
      } catch (err) {
        console.error("Failed to load adventurer profile", err);
        if (!cancelled) setNotFound(true);
      } finally {
        if (!cancelled) setLoading(false);
      }
    }

    loadAll();
    return () => {
      cancelled = true;
    };
  }, [username, token]);

  if (loading) {
    return (
      <main className="v2-root">
        <div className="v2-shell">
          <p className="v2-muted">Loading adventurer…</p>
        </div>
      </main>
    );
  }

  if (notFound || !user) {
    return (
      <main className="v2-root">
        <div className="v2-shell">
          <p className="v2-muted">This adventurer could not be found.</p>
          <div style={{ marginTop: 12 }}>
            <Link className="v2-btn" href="/profile">
              Back
            </Link>
          </div>
        </div>
      </main>
    );
  }

  const initial = user.username?.charAt(0)?.toUpperCase() ?? "?";

  return (
    <main className="v2-root">
      <div className="v2-shell">
        <header className="v2-topbar">
          <Link href="/" className="v2-brand">
            <img className="v2-logo" src="/advo-logo.png" alt="ADVO" />
            <div>
              <div className="v2-brandTitle">adventure_oman</div>
              <div className="v2-brandSub">Oman adventures platform</div>
            </div>
          </Link>

          <div className="v2-right">
            <div className="v2-handle">@{user.username}</div>
            <div className="v2-pill">ADVENTURER</div>
          </div>
        </header>

        {/* Profile header */}
        <section className="v2-profile">
          <div className="v2-avatar">{initial}</div>

          <div className="v2-profileMain">
            <div className="v2-nameRow">
              <div className="v2-name">{user.username}</div>
            </div>

            {stats && (
              <div className="v2-stats">
                <div className="v2-stat">
                  <div className="v2-num">{stats.adventures}</div>
                  <div className="v2-label">posts</div>
                </div>
                <div className="v2-stat">
                  <div className="v2-num">{stats.followers}</div>
                  <div className="v2-label">followers</div>
                </div>
                <div className="v2-stat">
                  <div className="v2-num">{stats.following}</div>
                  <div className="v2-label">following</div>
                </div>
              </div>
            )}

            {user.bio ? (
              <div className="v2-bio">
                <div className="v2-bioTitle">About</div>
                <div>{user.bio}</div>
              </div>
            ) : null}
          </div>
        </section>

        {/* Posts */}
        <section className="v2-box">
          <div className="v2-boxHeader">
            <div className="v2-boxTitle">Adventures</div>
          </div>

          {posts.length === 0 ? (
            <div className="v2-muted">No posts yet.</div>
          ) : (
            <div className="v2-grid">
              {posts.map((p) => (
                <div key={p.id} className="v2-routeCard">
                  {p.image_url ? (
                    <img
                      src={`${API_BASE}${p.image_url}`}
                      alt={p.title}
                      style={{
                        width: "100%",
                        height: 220,
                        objectFit: "cover",
                        borderRadius: 12,
                        marginBottom: 10,
                      }}
                    />
                  ) : null}
                  <div className="v2-routeName">{p.title}</div>
                  {p.description ? (
                    <div className="v2-routeDesc">{p.description}</div>
                  ) : null}
                </div>
              ))}
            </div>
          )}
        </section>

        {/* Routes */}
        <section className="v2-box">
          <div className="v2-boxHeader">
            <div className="v2-boxTitle">Routes</div>
          </div>

          {routes.length === 0 ? (
            <div className="v2-muted">No public routes yet.</div>
          ) : (
            <div className="v2-list">
              {routes.map((r) => (
                <div key={r.id} className="v2-listItem">
                  <div>
                    <div className="v2-listTitle">{r.name}</div>
                    {r.description ? (
                      <div className="v2-listSub">{r.description}</div>
                    ) : null}
                    {(r.distance_km || r.difficulty) && (
                      <div className="v2-listSub">
                        {r.distance_km ? `${r.distance_km} km` : ""}
                        {r.distance_km && r.difficulty ? " • " : ""}
                        {r.difficulty ?? ""}
                      </div>
                    )}
                  </div>
                  {r.gpx_url ? (
                    <a
                      href={r.gpx_url}
                      target="_blank"
                      rel="noreferrer"
                      className="v2-btn"
                    >
                      GPX
                    </a>
                  ) : null}
                </div>
              ))}
            </div>
          )}
        </section>
      </div>
    </main>
  );
}