import { useState, type FormEvent } from "react";
import { api } from "../api/client";

type PresentationEditComposerProps = {
  token: string;
  propertyName: string;
  propertyId: string;
  link: string;
  onClose: () => void;
  onSaved: (next: { propertyName: string; propertyId: string }) => void;
};

export function PresentationEditComposer({
  token,
  propertyName,
  propertyId,
  link,
  onClose,
  onSaved,
}: PresentationEditComposerProps) {
  const [name, setName] = useState(propertyName);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const nextName = name.trim();
    if (!nextName) {
      setError("Informe o nome do imóvel.");
      return;
    }
    setSaving(true);
    setError("");
    try {
      const updated = await api.updatePresentation(token, {
        propertyName: nextName,
        propertyId,
      });
      onSaved({
        propertyName: updated.propertyName,
        propertyId: updated.propertyId,
      });
    } catch (err) {
      setError(
        err instanceof Error
          ? err.message
          : "Não foi possível salvar a apresentação.",
      );
      setSaving(false);
    }
  }

  return (
    <div className="impulso-overlay" role="dialog" aria-modal="true">
      <form className="impulso-card" onSubmit={handleSubmit}>
        <header className="impulso-card__head">
          <p className="impulso-card__when">Editar apresentação</p>
          <button
            type="button"
            className="impulso-card__close"
            aria-label="Fechar"
            onClick={onClose}
          >
            ×
          </button>
        </header>

        <label className="impulso-card__label" htmlFor="presentation-name">
          Imóvel
        </label>
        <input
          id="presentation-name"
          className="impulso-card__link"
          value={name}
          onChange={(event) => setName(event.target.value)}
          placeholder="Nome do imóvel"
        />

        <label className="impulso-card__label" htmlFor="presentation-link">
          Link
        </label>
        <input
          id="presentation-link"
          className="impulso-card__link"
          value={link}
          readOnly
        />

        {error ? <p className="impulso-card__error">{error}</p> : null}

        <button type="submit" className="impulso-card__save" disabled={saving}>
          {saving ? "Salvando..." : "Salvar alterações"}
        </button>
      </form>
    </div>
  );
}
