"use client";

import { FormEvent, useEffect, useState } from "react";
import Link from "next/link";

const API_BASE = process.env.NEXT_PUBLIC_API_BASE ?? "http://localhost:8095";

type Role = "adventurer" | "visitor";
type Mode = "login" | "register";

export default function AuthPage() {
  const [mode, setMode] = useState<Mode>("register");
  const [role, setRole] = useState<Role>("visitor");
  const [username, setUsername] = useState("");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [loading, setLoading] = useState(false);
  const [message, setMessage] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  // read ?mode=&role= from URL so links from home work
  useEffect(() => {
    if (typeof window === "undefined") return;
    const params = new URLSearchParams(window.location.search);
    const m = params.get("mode");
    const r = params.get("role");
    if (m === "login" || m === "register") setMode(m);
    if (r === "adventurer" || r === "visitor") setRole(r);
  }, []);

  async function handleSubmit(e: FormEvent) {
    e.preventDefault();
    setLoading(true);
    setMessage(null);
    setError(null);

    try {
      const path = mode === "login" ? "/auth/login" : "/auth/register";
      const url = `${API_BASE}${path}`;

      const payload =
        mode === "login"
          ? { email, password }
          : { username, email, password, role };

      const res = await fetch(url, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload),
      });

      const data = await res.json().catch(() => ({}));

      if (!res.ok) {
        throw new Error(
          (data && (data.detail || data.error)) || `HTTP ${res.status}`
        );
      }

      if (mode === "login") {
        if (data.access_token) {
          localStorage.setItem("advo_token", data.access_token);
          // Ask backend who we are, then redirect
          const meRes = await fetch(
            `${API_BASE}/auth/me?token=${data.access_token}`
          );
          const meData = await meRes.json();
          const userRole: Role = meData?.role || "visitor";
          window.location.href =
            userRole === "adventurer" ? "/creator" : "/profile";
        } else {
          setMessage("Logged in successfully ✅");
        }
      } else {
        // After register, auto-login and redirect based on role
        const loginRes = await fetch(`${API_BASE}/auth/login`, {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ email, password }),
        });
        const loginData = await loginRes.json();
        if (loginRes.ok && loginData.access_token) {
          localStorage.setItem("advo_token", loginData.access_token);
          const meRes = await fetch(
            `${API_BASE}/auth/me?token=${loginData.access_token}`
          );
          const meData = await meRes.json();
          const userRole: Role = meData?.role || role;
          window.location.href =
            userRole === "adventurer" ? "/creator" : "/profile";
        } else {
          setMessage("Account created ✅ You can now log in.");
          setMode("login");
        }
      }
    } catch (err: any) {
      console.error("Auth request failed:", err);
      setError(err.message || "Request failed");
    } finally {
      setLoading(false);
    }
  }

  return (
    <main className="advo-center">
      <div className="auth-shell">
        {/* Logo row – click to go home */}
        <Link href="/" className="auth-logo-row">
          <img
            src="/advo-logo.PNG"
            alt="ADVO Logo"
            className="auth-logo-small"
          />
          <div className="auth-brand-text">
            <span className="auth-brand-name">ADVO</span>
            <span className="auth-brand-tagline">
              Oman adventures platform
            </span>
          </div>
        </Link>

        {/* Mode toggle */}
        <div className="auth-mode-toggle">
          <button
            type="button"
            onClick={() => setMode("register")}
            className={
              "auth-mode-btn" +
              (mode === "register" ? " auth-mode-btn-active" : "")
            }
          >
            Register
          </button>
          <button
            type="button"
            onClick={() => setMode("login")}
            className={
              "auth-mode-btn" +
              (mode === "login" ? " auth-mode-btn-active" : "")
            }
          >
            Login
          </button>
        </div>

        {/* Role selection */}
        <div className="auth-role-row">
          <button
            type="button"
            onClick={() => setRole("visitor")}
            className={
              "auth-role-card" +
              (role === "visitor" ? " auth-role-card-active" : "")
            }
          >
            <div className="auth-role-title">Visitor</div>
            <div className="auth-role-body">
              Browse trips, follow guides, save adventures.
            </div>
          </button>

          <button
            type="button"
            onClick={() => setRole("adventurer")}
            className={
              "auth-role-card" +
              (role === "adventurer" ? " auth-role-card-active" : "")
            }
          >
            <div className="auth-role-title">Adventurer</div>
            <div className="auth-role-body">
              Create adventures, share routes, guide visitors.
            </div>
          </button>
        </div>

        {/* Form */}
        <form className="auth-form" onSubmit={handleSubmit}>
          {mode === "register" && (
            <div className="auth-field">
              <label>Username</label>
              <input
                type="text"
                value={username}
                required
                onChange={(e) => setUsername(e.target.value)}
                placeholder="Your public name"
              />
            </div>
          )}

          <div className="auth-field">
            <label>Email</label>
            <input
              type="email"
              value={email}
              required
              onChange={(e) => setEmail(e.target.value)}
              placeholder="you@example.com"
            />
          </div>

          <div className="auth-field">
            <label>Password</label>
            <input
              type="password"
              value={password}
              required
              onChange={(e) => setPassword(e.target.value)}
              placeholder="••••••••"
            />
          </div>

          {mode === "register" && (
            <p className="auth-hint">
              You are signing up as:{" "}
              <strong>
                {role === "adventurer" ? "Adventurer (guide)" : "Visitor"}
              </strong>
            </p>
          )}

          {error && <p className="auth-error">{error}</p>}
          {message && <p className="auth-success">{message}</p>}

          <button type="submit" className="auth-submit" disabled={loading}>
            {loading
              ? "Please wait..."
              : mode === "login"
              ? "Login"
              : "Create account"}
          </button>
        </form>
      </div>
    </main>
  );
}
