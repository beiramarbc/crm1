import { Link } from "react-router-dom";
import { useAuth } from "../auth/AuthContext";

export function ProfileIconButton() {
  const { user } = useAuth();
  const photoUrl = user?.photoUrl
    ? `${user.photoUrl}${user.photoUrl.includes("?") ? "&" : "?"}t=${encodeURIComponent(user.email)}`
    : null;

  return (
    <Link
      to="/perfil"
      className={`imoveis-icon-btn imoveis-icon-btn--profile${photoUrl ? " has-photo" : ""}`}
      aria-label="Perfil"
    >
      {photoUrl ? (
        <img src={photoUrl} alt="" className="imoveis-icon-btn__photo" />
      ) : (
        <svg viewBox="0 0 24 24" width="18" height="18" aria-hidden="true">
          <circle cx="12" cy="8.5" r="3.2" fill="currentColor" />
          <path
            d="M5.5 19c1.8-3 4-4.5 6.5-4.5S16.7 16 18.5 19"
            fill="none"
            stroke="currentColor"
            strokeWidth="1.8"
            strokeLinecap="round"
          />
        </svg>
      )}
    </Link>
  );
}
