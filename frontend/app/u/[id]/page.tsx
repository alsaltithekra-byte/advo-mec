"use client";

import { useEffect, useState } from "react";
import { useParams, useRouter } from "next/navigation";
import Link from "next/link";

const API_BASE = process.env.NEXT_PUBLIC_API_BASE ?? "http://localhost:8095";

interface UserStats {
  id: number;
  username: string;
  adventures: number;
  followers: number;
  following: number;
  is_following: boolean;
}

interface ViewerMe {
  id: number;
  username: string;
  role: "visitor" | "adventurer";
}

interface Post {
  id: number;
  image_url: string | null;
  title?: string | null;
  description?: string | null;
}

function resolveImageUrl(imageUrl: string | null | undefined): string {
  if (!imageUrl) return "/hero-advo.jpg";

  if (imageUrl.startsWith("http://") || imageUrl.startsWith("https://")) {
    return imageUrl;
  }

  // backend returns /media/...
  if (imageUrl.startsWith("/")) {
    return `${API_BASE}${imageUrl}`;
  }

  return imageUrl;
}

export default function PublicUserPage() {
  const params = useParams<{ id: string }>();
  const router = useRouter();

  const userId = Number(params.id);

  const [token, setToken] = useState<string | null>(null);
  const [viewer, setViewer] = useState<ViewerMe | null>(null);

  const [stats, setStats] = useState<UserStats | null>(null);
  const [posts, setPosts] = useState<Post[]>([]);

  const [loading, setLoading] = useState(true);
  const [followBusy, setFollowBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    async function load() {
      setLoading(true);
      setError(null);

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
        // 1) who is viewing?
        const meRes = await fetch(
          `${API_BASE}/auth/me?token=${encodeURIComponent(storedToken)}`
        );

        if (!meRes.ok) {
          window.localStorage.removeItem("advo_token");
          router.replace("/auth?mode=login");
          return;
        }

        const meData: ViewerMe = await meRes.json();
        setViewer(meData);

        // If you open /u/{your_own_id} → go to your own page
        if (meData.id === userId) {
          router.replace(meData.role === "adventurer" ? "/creator" : "/profile");
          return;
        }

        // 2) stats for the target user (token is OPTIONAL in backend, but we send it to compute is_following)
        const statsRes = await fetch(
          `${API_BASE}/users/${userId}/stats?token=${encodeURIComponent(storedToken)}`
        );

        if (!statsRes.ok) {
          setError("Profile not found.");
          setStats(null);
          return;
        }

        const s: UserStats = await statsRes.json();
        setStats(s);

        // 3) that user's posts
        const postsRes = await fetch(`${API_BASE}/posts?user_id=${userId}`);
        if (postsRes.ok) {
          const list: Post[] = await postsRes.json();
          setPosts(list);
        } else {
          setPosts([]);
        }
      } catch (e: any) {
        console.error(e);
        setError(e?.message || "Failed to load profile");
      } finally {
        setLoading(false);
      }
    }

    if (!Number.isNaN(userId) && userId > 0) {
      load();
    }
  }, [router, userId]);

  async function toggleFollow() {
    if (!token || !stats) return;

    setFollowBusy(true);
    setError(null);

    // optimistic UI (instant feedback)
    const prev = stats;
    const optimistic: UserStats = {
      ...stats,
      is_following: !stats.is_following,
      followers: stats.is_following ? Math.max(0, stats.followers - 1) : stats.followers + 1,
    };
    setStats(optimistic);

    try {
      const method = prev.is_following ? "DELETE" : "POST";

      const res = await fetch(
        `${API_BASE}/users/${prev.id}/follow?token=${encodeURIComponent(token)}`,
        { method }
      );

      if (!res.ok) {
        // rollback if failed
        setStats(prev);
        const d = await res.json().catch(() => ({}));
        setError(d.detail || "Follow request failed");
        return;
      }

      const updated: UserStats = await res.json();
      setStats(updated); // server truth
    } catch (e: any) {
      console.error(e);
      setStats(prev);
      setError(e?.message || "Follow request failed");
    } finally {
      setFollowBusy(false);
    }
  }

  if (loading) {
    return (
      <main className="profile-root">
        <div className="profile-loading">Loading profile…</div>
      </main>
    );
  }

  if (error || !stats) {
    return (
      <main className="profile-root">
        <div className="profile-loading">{error ?? "Profile not found."}</div>
      </main>
    );
  }

  return (
    <main className="profile-root">
      {/* Header */}
      <header className="profile-header">
        <div className="profile-left">
          <Link href="/" className="profile-logo-link">
            <img src="/advo-logo.png" alt="ADVO" className="profile-logo" />
          </Link>

          <div className="profile-title-block">
            <div className="profile-title">@{stats.username}</div>
            <div className="profile-subtitle">
              Discover adventures, gear tips and safety guides around Oman.
            </div>
          </div>
        </div>

        <div className="profile-right">
          <span className="profile-username">
            Viewing as @{viewer?.username ?? "user"}
          </span>
          <span className="profile-role-pill">PUBLIC</span>
        </div>
      </header>

      {/* Top profile card */}
      <section className="profile-top-section">
        <div className="profile-avatar-wrapper">
          <div className="profile-avatar">
            <span>{stats.username.charAt(0).toUpperCase()}</span>
          </div>
        </div>

        <div className="profile-main-info">
          <div className="profile-main-row">
            <span className="profile-handle">@{stats.username}</span>

            <button
              type="button"
              className={"profile-edit-btn " + (stats.is_following ? "" : "profile-edit-btn-save")}
              disabled={followBusy}
              onClick={toggleFollow}
            >
              {followBusy ? "..." : stats.is_following ? "Following" : "Follow"}
            </button>
          </div>

          <div className="profile-stats-row">
            <div className="profile-stat">
              <span className="profile-stat-number">{stats.adventures}</span>
              <span className="profile-stat-label">Adventures</span>
            </div>

            <div className="profile-stat">
              <span className="profile-stat-number">{stats.following}</span>
              <span className="profile-stat-label">Following</span>
            </div>

            <div className="profile-stat">
              <span className="profile-stat-number">{stats.followers}</span>
              <span className="profile-stat-label">Followers</span>
            </div>
          </div>

          <div className="profile-bio">
            <p>
              Adventure creator on ADVO. Follow @{stats.username} to get their latest trips and routes.
            </p>
            {error && <p className="profile-upload-error">{error}</p>}
          </div>
        </div>
      </section>

      {/* Tabs */}
      <nav className="profile-tabs">
        <button className="profile-tab profile-tab-active">Posts (Adventures)</button>
      </nav>

      {/* Posts grid */}
      <section className="profile-grid">
        {posts.map((post) => {
          const label = post.title || post.description || "Adventure in Oman";

          return (
            <article key={post.id} className="profile-card">
              <div className="profile-card-img-wrap">
                <img
                  src={resolveImageUrl(post.image_url)}
                  alt={label}
                  className="profile-card-img"
                />
              </div>

              <div className="profile-card-footer">
                <span className="profile-card-desc">{label}</span>
                <span className="profile-card-views">👁 views</span>
              </div>
            </article>
          );
        })}

        {posts.length === 0 && (
          <p style={{ fontSize: 13, color: "#6b7280" }}>
            No adventures published yet.
          </p>
        )}
      </section>
    </main>
  );
}
