import { useMemo, useRef, useState, type FormEvent } from "react";
import { api } from "../api/client";

const MONTHS_SHORT = [
  "jan",
  "fev",
  "mar",
  "abr",
  "mai",
  "jun",
  "jul",
  "ago",
  "set",
  "out",
  "nov",
  "dez",
];

const WEEKDAYS = ["Dom", "Seg", "Ter", "Qua", "Qui", "Sex", "Sáb"];
const DAY_HOURS = Array.from({ length: 16 }, (_, index) => 7 + index);

function formatSlotLabel(day: Date, hour: number): string {
  const hh = String(hour).padStart(2, "0");
  return `${WEEKDAYS[day.getDay()]} · ${day.getDate()} ${MONTHS_SHORT[day.getMonth()]} · ${hh}:00`;
}

function toDateInputValue(day: Date): string {
  const y = day.getFullYear();
  const m = String(day.getMonth() + 1).padStart(2, "0");
  const d = String(day.getDate()).padStart(2, "0");
  return `${y}-${m}-${d}`;
}

function parseDateInput(value: string): Date | null {
  const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(value.trim());
  if (!match) return null;
  const day = new Date(
    Number(match[1]),
    Number(match[2]) - 1,
    Number(match[3]),
    0,
    0,
    0,
    0,
  );
  return Number.isNaN(day.getTime()) ? null : day;
}

function fileToBase64(file: File): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => {
      const result = String(reader.result || "");
      const base64 = result.includes(",") ? result.split(",")[1] : result;
      resolve(base64);
    };
    reader.onerror = () => reject(new Error("Falha ao ler o arquivo"));
    reader.readAsDataURL(file);
  });
}

export type ImpulsoComposerInitial = {
  id: string;
  startsAt: string;
  message: string;
  presentationLink?: string;
};

type ImpulsoComposerProps = {
  day: Date;
  hour: number;
  leadId?: number | null;
  initial?: ImpulsoComposerInitial | null;
  onClose: () => void;
  onSaved: (result: { leadId?: number }) => void;
};

export function ImpulsoComposer({
  day,
  hour,
  leadId = null,
  initial = null,
  onClose,
  onSaved,
}: ImpulsoComposerProps) {
  const editing = Boolean(initial?.id);
  const initialDay = useMemo(() => {
    if (!initial?.startsAt) return day;
    const value = new Date(initial.startsAt);
    return Number.isNaN(value.getTime()) ? day : value;
  }, [day, initial?.startsAt]);
  const initialHour = useMemo(() => {
    if (!initial?.startsAt) return hour;
    const value = new Date(initial.startsAt);
    return Number.isNaN(value.getTime()) ? hour : value.getHours();
  }, [hour, initial?.startsAt]);

  const [selectedDay, setSelectedDay] = useState(() => {
    const value = new Date(initialDay);
    value.setHours(0, 0, 0, 0);
    return value;
  });
  const [selectedHour, setSelectedHour] = useState(() =>
    DAY_HOURS.includes(initialHour) ? initialHour : hour,
  );
  const [message, setMessage] = useState(initial?.message ?? "");
  const [presentationLink, setPresentationLink] = useState(
    initial?.presentationLink ?? "",
  );
  const [mediaKind, setMediaKind] = useState<"photo" | "video" | null>(null);
  const [mediaFile, setMediaFile] = useState<File | null>(null);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const photoRef = useRef<HTMLInputElement>(null);
  const videoRef = useRef<HTMLInputElement>(null);

  const startsAt = (() => {
    const value = new Date(selectedDay);
    value.setHours(selectedHour, 0, 0, 0);
    return value.toISOString();
  })();

  async function handlePastePresentationLink() {
    setError(null);
    try {
      const text = await navigator.clipboard.readText();
      const trimmed = text.trim();
      if (!trimmed) {
        setError("Área de transferência vazia");
        return;
      }
      setPresentationLink(trimmed);
    } catch {
      setError("Não foi possível colar. Cole o link manualmente no campo.");
    }
  }

  function onPickPhoto(file: File | null) {
    if (!file) return;
    setMediaKind("photo");
    setMediaFile(file);
    if (videoRef.current) videoRef.current.value = "";
  }

  function onPickVideo(file: File | null) {
    if (!file) return;
    setMediaKind("video");
    setMediaFile(file);
    if (photoRef.current) photoRef.current.value = "";
  }

  async function handleSubmit(event: FormEvent) {
    event.preventDefault();
    if (!message.trim()) {
      setError("Escreva a mensagem do impulso");
      return;
    }
    setSaving(true);
    setError(null);
    try {
      if (editing && initial?.id) {
        await api.updateImpulso(initial.id, {
          startsAt,
          message: message.trim(),
          presentationLink: presentationLink.trim() || null,
        });
        onSaved({ leadId: leadId ?? undefined });
        return;
      }

      let mediaData: string | undefined;
      if (mediaFile && mediaKind) {
        mediaData = await fileToBase64(mediaFile);
      }
      const saved = await api.createImpulso({
        startsAt,
        message: message.trim(),
        leadId: leadId ?? undefined,
        presentationLink: presentationLink.trim() || undefined,
        mediaKind,
        mediaName: mediaFile?.name,
        mediaMime: mediaFile?.type,
        mediaData,
      });
      onSaved({ leadId: saved.leadId ?? leadId ?? undefined });
    } catch (err) {
      setError(err instanceof Error ? err.message : "Falha ao salvar impulso");
    } finally {
      setSaving(false);
    }
  }

  return (
    <div className="impulso-overlay" role="dialog" aria-modal="true">
      <form className="impulso-card" onSubmit={handleSubmit}>
        <header className="impulso-card__head">
          <p className="impulso-card__when">
            {editing ? "Editar impulso" : formatSlotLabel(selectedDay, selectedHour)}
          </p>
          <button
            type="button"
            className="impulso-card__close"
            aria-label="Fechar"
            onClick={onClose}
          >
            ×
          </button>
        </header>

        {editing ? (
          <div className="impulso-card__schedule">
            <label className="impulso-card__label" htmlFor="impulso-day">
              Dia
            </label>
            <input
              id="impulso-day"
              className="impulso-card__link"
              type="date"
              value={toDateInputValue(selectedDay)}
              onChange={(event) => {
                const next = parseDateInput(event.target.value);
                if (next) setSelectedDay(next);
              }}
            />
            <label className="impulso-card__label" htmlFor="impulso-hour">
              Hora
            </label>
            <select
              id="impulso-hour"
              className="impulso-card__link"
              value={selectedHour}
              onChange={(event) => setSelectedHour(Number(event.target.value))}
            >
              {DAY_HOURS.map((value) => (
                <option key={value} value={value}>
                  {String(value).padStart(2, "0")}:00
                </option>
              ))}
            </select>
          </div>
        ) : null}

        <label className="impulso-card__label" htmlFor="impulso-message">
          Mensagem
        </label>
        <textarea
          id="impulso-message"
          className="impulso-card__message"
          rows={4}
          value={message}
          onChange={(event) => setMessage(event.target.value)}
          placeholder="Escreva a mensagem para o cliente"
        />

        {!editing ? (
          <>
            <div className="impulso-card__attach">
              <input
                ref={photoRef}
                type="file"
                accept="image/*"
                hidden
                onChange={(event) => onPickPhoto(event.target.files?.[0] ?? null)}
              />
              <input
                ref={videoRef}
                type="file"
                accept="video/*"
                hidden
                onChange={(event) => onPickVideo(event.target.files?.[0] ?? null)}
              />
              <button
                type="button"
                className={`impulso-card__attach-btn${mediaKind === "photo" ? " is-selected" : ""}`}
                onClick={() => photoRef.current?.click()}
              >
                Anexar foto
              </button>
              <button
                type="button"
                className={`impulso-card__attach-btn${mediaKind === "video" ? " is-selected" : ""}`}
                onClick={() => videoRef.current?.click()}
              >
                Anexar vídeo
              </button>
            </div>
            {mediaFile ? (
              <p className="impulso-card__file">
                {mediaKind === "video" ? "Vídeo" : "Foto"}: {mediaFile.name}
              </p>
            ) : (
              <p className="impulso-card__hint">Escolha foto ou vídeo (um arquivo).</p>
            )}
          </>
        ) : null}

        <label className="impulso-card__label" htmlFor="impulso-link">
          Link da apresentação
        </label>
        <input
          id="impulso-link"
          className="impulso-card__link"
          value={presentationLink}
          onChange={(event) => setPresentationLink(event.target.value)}
          placeholder="https://…/p/…"
        />
        <button
          type="button"
          className="impulso-card__paste"
          onClick={() => void handlePastePresentationLink()}
        >
          Colar link da apresentação rastreável
        </button>

        {error ? <p className="impulso-card__error">{error}</p> : null}

        <button type="submit" className="impulso-card__save" disabled={saving}>
          {saving ? "Salvando..." : editing ? "Salvar alterações" : "Salvar impulso"}
        </button>
      </form>
    </div>
  );
}
