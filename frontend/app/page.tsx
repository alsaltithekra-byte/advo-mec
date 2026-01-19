// frontend/app/page.tsx
import Link from "next/link";

export default function HomePage() {
  return (
    <main className="landing-root">
      {/* HERO AREA */}
      <section className="landing-hero">
        <div className="landing-hero-overlay">
          {/* Top bar */}
          <div className="landing-topbar">
            <div className="landing-logo-row">
              <img
                src="/advo-logo.png"
                alt="ADVO Logo"
                className="landing-logo"
              />
              <input
                className="landing-site-input"
                placeholder="Enter site name"
              />
            </div>

            <nav className="landing-nav">
              <Link href="/" className="landing-nav-link">
                الصفحة الرئيسية
              </Link>
              <Link href="/auth" className="landing-nav-link">
                Sign in
              </Link>
            </nav>
          </div>

          {/* Centered hero text */}
          <div className="landing-hero-text">
            <h1 className="landing-title-ar">
              اخطُ إلى عالمٍ تنبضُ فيه الحياةُ بالمغامرة
            </h1>
            <p className="landing-subtitle-en">
              Step into a world where life pulses with adventure in the
              Sultanate of Oman.
            </p>
          </div>
        </div>
      </section>

      {/* LOGIN SECTION */}
      <section className="landing-login">
        <p className="landing-login-label">
          Login as / <span>سجّل دخولك كـ</span>
        </p>

        <a
          href="#"
          className="landing-login-link"
        >
          إذا كنت تملك حساباً مسبقاً، يمكنك الدخول من هنا
        </a>

        <div className="landing-role-buttons">
          <Link href="/auth?role=team_manager" className="landing-role-btn">
            Team Manager
          </Link>
          <Link href="/auth?role=adventurous" className="landing-role-btn">
            Adventurous
          </Link>
        </div>
      </section>

      {/* FOOTER */}
      <footer className="landing-footer">www.advo.om</footer>
    </main>
  );
}
