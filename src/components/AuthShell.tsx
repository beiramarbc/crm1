import type { ReactNode } from "react";
import { Link } from "react-router-dom";
import { BrandLogo } from "./BrandLogo";

type AuthShellProps = {
  mode: "login" | "signup";
  title: string;
  children: ReactNode;
  footer: ReactNode;
  backTo?: string;
  badge?: string;
};

export function AuthShell({
  mode,
  title,
  children,
  footer,
  backTo = "/login",
  badge,
}: AuthShellProps) {
  return (
    <div className={`auth-shell auth-shell--${mode}`}>
      <div className="auth-shell__header" aria-hidden={mode === "signup"}>
        <div className="auth-shell__pattern" />
        {mode === "login" ? (
          <div className="auth-shell__brand">
            <BrandLogo />
            {badge ? <p className="auth-shell__badge">{badge}</p> : null}
          </div>
        ) : (
          <div className="auth-shell__topbar">
            <Link to={backTo} className="auth-shell__back" aria-label="Voltar">
              <svg viewBox="0 0 24 24" width="22" height="22" aria-hidden="true">
                <path
                  d="M15.5 5.5 9 12l6.5 6.5"
                  fill="none"
                  stroke="currentColor"
                  strokeWidth="2.2"
                  strokeLinecap="round"
                  strokeLinejoin="round"
                />
              </svg>
            </Link>
            <h1 className="auth-shell__header-title">{title}</h1>
            <span className="auth-shell__topbar-spacer" />
          </div>
        )}
      </div>

      <main className="auth-shell__sheet">
        {mode === "login" ? <h1 className="auth-shell__title">{title}</h1> : null}
        <div className="auth-shell__form">{children}</div>
        <div className="auth-shell__footer">{footer}</div>
      </main>
    </div>
  );
}
