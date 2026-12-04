import type { Lead } from "../../data/kanban";
import { whatsappUrl } from "../../data/kanban";

type LeadCardProps = {
  lead: Lead;
};

function WhatsAppIcon() {
  return (
    <svg viewBox="0 0 24 24" width="16" height="16" aria-hidden="true">
      <path
        fill="currentColor"
        d="M12.04 2c-5.46 0-9.9 4.43-9.9 9.9 0 1.74.45 3.44 1.32 4.94L2 22l5.3-1.39a9.87 9.87 0 0 0 4.74 1.21h.01c5.46 0 9.9-4.44 9.9-9.9C22 6.44 17.5 2 12.04 2zm5.78 14.15c-.24.68-1.4 1.25-1.93 1.33-.5.07-1.13.1-1.82-.11-.42-.13-.96-.31-1.66-.61-2.92-1.26-4.82-4.2-4.96-4.4-.14-.19-1.15-1.53-1.15-2.92 0-1.39.73-2.07.99-2.36.26-.29.57-.36.76-.36h.55c.17 0 .41-.06.64.49.24.57.81 1.98.88 2.12.07.14.12.31.02.5-.1.19-.14.31-.28.48-.14.17-.3.38-.43.51-.14.14-.29.29-.12.57.17.28.75 1.24 1.61 2.01 1.11.99 2.04 1.3 2.33 1.44.29.14.45.12.62-.07.17-.19.72-.84.91-1.13.19-.28.39-.24.65-.14.26.1 1.66.78 1.95.93.29.14.48.21.55.33.07.12.07.68-.17 1.36z"
      />
    </svg>
  );
}

function PhoneIcon() {
  return (
    <svg viewBox="0 0 24 24" width="14" height="14" aria-hidden="true">
      <path
        fill="currentColor"
        d="M6.6 10.8c1.4 2.8 3.8 5.1 6.6 6.6l2.2-2.2c.3-.3.7-.4 1.1-.2 1.2.4 2.5.6 3.8.6.6 0 1 .4 1 1V20c0 .6-.4 1-1 1C10.6 21 3 13.4 3 4c0-.6.4-1 1-1h3.5c.6 0 1 .4 1 1 0 1.3.2 2.6.6 3.8.1.4 0 .8-.3 1.1L6.6 10.8z"
      />
    </svg>
  );
}

export function LeadCard({ lead }: LeadCardProps) {
  const initial = lead.name.trim().charAt(0).toUpperCase() || "?";
  const detailTags = [lead.location, lead.interest].filter(Boolean) as string[];

  return (
    <article className="lead-card">
      <header className="lead-card__header">
        <div className="lead-card__identity">
          <span className="lead-card__avatar" aria-hidden="true">
            {initial}
          </span>
          <div className="lead-card__name-block">
            <h3 className="lead-card__name">{lead.name}</h3>
            <p className="lead-card__source">{lead.source}</p>
          </div>
        </div>
        <span className="lead-card__id">#{lead.id}</span>
      </header>

      {lead.tags.length > 0 ? (
        <div className="lead-card__tags">
          {lead.tags.map((tag) => (
            <span
              key={`${lead.id}-${tag.label}`}
              className={`lead-tag lead-tag--${tag.tone}`}
            >
              {tag.label}
            </span>
          ))}
        </div>
      ) : null}

      <p className="lead-card__phone">
        <span className="lead-card__phone-icon">
          <PhoneIcon />
        </span>
        {lead.phone}
      </p>

      {detailTags.length > 0 ? (
        <div className="lead-card__tags">
          {detailTags.map((tag) => (
            <span key={`${lead.id}-${tag}`} className="lead-tag lead-tag--muted">
              {tag}
            </span>
          ))}
        </div>
      ) : null}

      {lead.value ? <p className="lead-card__value">{lead.value}</p> : null}

      {lead.note ? (
        <p className="lead-card__note">
          <span className="lead-card__note-icon" aria-hidden="true">
            <svg viewBox="0 0 24 24" width="13" height="13">
              <path
                fill="currentColor"
                d="M16.5 6.5v8.8a4.5 4.5 0 1 1-9 0V6.2a2.7 2.7 0 1 1 5.4 0v8.6a.9.9 0 1 1-1.8 0V6.5h-1.5v8.3a2.4 2.4 0 1 0 4.8 0V6.2a4.2 4.2 0 1 0-8.4 0v9.1a6 6 0 1 0 12 0V6.5h-1.5z"
              />
            </svg>
          </span>
          {lead.note}
        </p>
      ) : null}

      {lead.history?.length ? (
        <div className="lead-card__history">
          <p className="lead-card__history-title">Histórico</p>
          <ul>
            {lead.history.slice(0, 4).map((item) => (
              <li key={item.id}>{item.summary}</li>
            ))}
          </ul>
        </div>
      ) : null}

      <a
        className="lead-card__whatsapp"
        href={whatsappUrl(lead.phone)}
        target="_blank"
        rel="noreferrer"
      >
        <WhatsAppIcon />
        WhatsApp
      </a>
    </article>
  );
}
