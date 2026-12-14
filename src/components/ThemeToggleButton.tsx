import { useTheme } from "../theme/ThemeContext";

function SunIcon() {
  return (
    <svg viewBox="0 0 24 24" width="18" height="18" aria-hidden="true">
      <circle cx="12" cy="12" r="4" fill="currentColor" />
      <path
        d="M12 2v2.2M12 19.8V22M4.2 12H2M22 12h-2.2M5.6 5.6l1.6 1.6M16.8 16.8l1.6 1.6M5.6 18.4l1.6-1.6M16.8 7.2l1.6-1.6"
        fill="none"
        stroke="currentColor"
        strokeWidth="1.8"
        strokeLinecap="round"
      />
    </svg>
  );
}

function MoonIcon() {
  return (
    <svg viewBox="0 0 24 24" width="18" height="18" aria-hidden="true">
      <path
        d="M16.8 3.2A8.8 8.8 0 1 0 20.8 14a7 7 0 0 1-4-10.8z"
        fill="currentColor"
      />
    </svg>
  );
}

/** Escuro mostra lua; claro mostra sol. */
export function ThemeToggleButton() {
  const { theme, toggleTheme } = useTheme();
  const isDark = theme === "dark";

  return (
    <button
      type="button"
      className="imoveis-icon-btn"
      aria-label={isDark ? "Ativar tela clara" : "Ativar tela escura"}
      aria-pressed={!isDark}
      title={isDark ? "Tela clara" : "Tela escura"}
      onClick={toggleTheme}
    >
      {isDark ? <MoonIcon /> : <SunIcon />}
    </button>
  );
}
