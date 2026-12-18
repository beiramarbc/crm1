import { useEffect, useRef } from "react";
import { Link } from "react-router-dom";

type BrokerBottomNavProps =
  | { active: "imoveis" | "leads"; mode?: "home"; leadsTo?: string }
  | {
      active: "imoveis" | "apresentacao" | "leads";
      mode: "property";
      propertyId: string;
      leadsTo?: string;
    };

export function BrokerBottomNav(props: BrokerBottomNavProps) {
  const mode = props.mode ?? "home";
  const active = props.active;
  const leadsTo = props.leadsTo ?? "/inicio";
  const navRef = useRef<HTMLElement>(null);

  useEffect(() => {
    const nav = navRef.current;
    const viewport = window.visualViewport;
    if (!nav || !viewport) return;

    const syncToLayoutBottom = () => {
      // Com o teclado aberto, a barra fica no fundo do layout (atrás do teclado).
      // Um deslocamento menor — a barra do Safari ou a área segura — solta a
      // barra e deixa uma faixa clara embaixo. Nesse caso ela permanece colada.
      const offset = Math.max(
        0,
        window.innerHeight - viewport.height - viewport.offsetTop,
      );
      const keyboardOpen = offset > 80;
      nav.style.transform = keyboardOpen
        ? `translate3d(0, ${offset}px, 0)`
        : "";
      document.documentElement.classList.toggle("keyboard-open", keyboardOpen);
      document.documentElement.style.setProperty(
        "--vv-height",
        `${Math.round(viewport.height)}px`,
      );
    };

    syncToLayoutBottom();
    viewport.addEventListener("resize", syncToLayoutBottom);
    viewport.addEventListener("scroll", syncToLayoutBottom);
    window.addEventListener("resize", syncToLayoutBottom);

    return () => {
      viewport.removeEventListener("resize", syncToLayoutBottom);
      viewport.removeEventListener("scroll", syncToLayoutBottom);
      window.removeEventListener("resize", syncToLayoutBottom);
      nav.style.transform = "";
      document.documentElement.classList.remove("keyboard-open");
      document.documentElement.style.removeProperty("--vv-height");
    };
  }, []);

  return (
    <nav ref={navRef} className="broker-nav" aria-label="Navegação principal">
      <Link
        to="/imoveis"
        className={`broker-nav__item ${active === "imoveis" ? "is-active" : ""}`}
        aria-current={active === "imoveis" ? "page" : undefined}
      >
        <span className="broker-nav__icon" aria-hidden="true">
          <svg viewBox="0 0 24 24" width="22" height="22">
            <path
              d="M4 11.5 12 5l8 6.5V20a1 1 0 0 1-1 1h-5.2v-5.2H10.2V21H5a1 1 0 0 1-1-1v-8.5z"
              fill="none"
              stroke="currentColor"
              strokeWidth="1.8"
              strokeLinejoin="round"
            />
          </svg>
        </span>
        <span className="broker-nav__label">Imóveis</span>
      </Link>

      {mode === "property" && "propertyId" in props ? (
        <Link
          to={`/imoveis/${props.propertyId}/apresentacao`}
          className={`broker-nav__center ${active === "apresentacao" ? "is-active" : ""}`}
        >
          <span className="broker-nav__icon" aria-hidden="true">
            <svg viewBox="0 0 24 24" width="22" height="22">
              <path
                d="M12 3v12M8.5 6.5 12 3l3.5 3.5"
                fill="none"
                stroke="currentColor"
                strokeWidth="1.8"
                strokeLinecap="round"
                strokeLinejoin="round"
              />
              <path
                d="M5 14v5a1 1 0 0 0 1 1h12a1 1 0 0 0 1-1v-5"
                fill="none"
                stroke="currentColor"
                strokeWidth="1.8"
                strokeLinecap="round"
              />
            </svg>
          </span>
          <span className="broker-nav__label broker-nav__label--wide">
            Apresentação rastreável
          </span>
        </Link>
      ) : (
        <Link to="/imoveis" className="broker-nav__logo" aria-label="Beira Mar BC">
          <svg
            viewBox="0 0 72 72"
            className="broker-nav__logo-mark"
            aria-hidden="true"
          >
            <path
              d="M20 16h14.8c7.2 0 11.8 3.6 11.8 9.2 0 3.5-1.9 6.2-5 7.7 4.1 1.3 6.8 4.5 6.8 9 0 6.3-5 10.3-13.2 10.3H20V16zm9.8 8.2v6.7h4.2c2.7 0 4.2-1.2 4.2-3.4s-1.5-3.3-4.1-3.3h-4.3zm0 14.6v7.3h5.2c3.1 0 5-1.4 5-3.7s-1.9-3.6-5.1-3.6h-5.1z"
              fill="currentColor"
            />
            <path
              d="M18 56c8.5-4 22-4 30.5 0M26 61c6-2.4 15-2.4 21 0"
              fill="none"
              stroke="currentColor"
              strokeWidth="2.2"
              strokeLinecap="round"
            />
          </svg>
          <span className="broker-nav__logo-text">
            BEIRA MAR BC
            <small>IMOBILIÁRIA</small>
          </span>
        </Link>
      )}

      <Link
        to={leadsTo}
        className={`broker-nav__item ${active === "leads" ? "is-active" : ""}`}
        aria-current={active === "leads" ? "page" : undefined}
      >
        <span className="broker-nav__icon" aria-hidden="true">
          <svg viewBox="0 0 24 24" width="22" height="22">
            <path
              d="M2.5 12s3.5-6.5 9.5-6.5S21.5 12 21.5 12s-3.5 6.5-9.5 6.5S2.5 12 2.5 12z"
              fill="none"
              stroke="currentColor"
              strokeWidth="1.8"
            />
            <circle cx="12" cy="12" r="2.6" fill="currentColor" />
          </svg>
        </span>
        <span className="broker-nav__label">CRM</span>
      </Link>
    </nav>
  );
}
