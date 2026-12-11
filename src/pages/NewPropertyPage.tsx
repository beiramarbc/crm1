import { useEffect, useState, type ChangeEvent, type FormEvent } from "react";
import { Link, Navigate, useNavigate, useSearchParams } from "react-router-dom";
import { api } from "../api/client";
import { useAuth } from "../auth/AuthContext";
import { BrokerBottomNav } from "../components/BrokerBottomNav";
import { PrimaryButton } from "../components/PrimaryButton";
import { TextField } from "../components/TextField";
import {
  MAX_PROPERTY_MEDIA_BYTES,
  MAX_PROPERTY_MEDIA_LABEL,
} from "../data/mediaLimits";
import {
  PROPERTY_TAB_DEFS,
  ZONE_LABELS,
  type PropertyTabContent,
  type PropertyTabId,
  type PropertyZone,
} from "../data/properties";
import { useProperties } from "../properties/PropertiesContext";

type MediaDraft = {
  kind: "image" | "video";
  previewUrl: string;
  file: File;
};

function isZone(value: string | null): value is PropertyZone {
  return (
    value === "frente-mar" ||
    value === "quadra-mar" ||
    value === "segunda-quadra"
  );
}

function friendlyClientError(error: unknown): string {
  const raw = error instanceof Error ? error.message : "";
  if (!raw) {
    return `Não foi possível salvar. Use arquivos de até ${MAX_PROPERTY_MEDIA_LABEL}.`;
  }
  if (/SQL|D1_|SQLITE|TOOBIG|errno|stack/i.test(raw)) {
    return "Não foi possível salvar o imóvel. Tente novamente.";
  }
  return raw;
}

function revokeDraft(draft: MediaDraft | null | undefined) {
  if (draft?.previewUrl) URL.revokeObjectURL(draft.previewUrl);
}

export function NewPropertyPage() {
  const { user } = useAuth();
  const { addProperty } = useProperties();
  const navigate = useNavigate();
  const [params] = useSearchParams();
  const zoneParam = params.get("zona");
  const zone: PropertyZone = isZone(zoneParam) ? zoneParam : "frente-mar";

  const [name, setName] = useState("");
  const [coverDraft, setCoverDraft] = useState<MediaDraft | null>(null);
  const [teaserDraft, setTeaserDraft] = useState<MediaDraft | null>(null);
  const [mediaByTab, setMediaByTab] = useState<
    Partial<Record<PropertyTabId, MediaDraft>>
  >({});
  const [textByTab, setTextByTab] = useState<
    Partial<Record<PropertyTabId, string>>
  >({});
  const [error, setError] = useState("");
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    return () => {
      revokeDraft(coverDraft);
      revokeDraft(teaserDraft);
      for (const draft of Object.values(mediaByTab)) {
        revokeDraft(draft);
      }
    };
    // Só limpa object URLs ao desmontar a página.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  if (!user) {
    return <Navigate to="/login" replace />;
  }

  if (!user.canCreateProperty) {
    return <Navigate to="/imoveis" replace />;
  }

  function pickFile(
    event: ChangeEvent<HTMLInputElement>,
    options: {
      accept: "image" | "video";
      label: string;
      onPicked: (draft: MediaDraft) => void;
      previous: MediaDraft | null;
    },
  ) {
    const input = event.target;
    const file = input.files?.[0];
    if (!file) return;
    if (file.size > MAX_PROPERTY_MEDIA_BYTES) {
      setError(
        `Arquivo acima de ${MAX_PROPERTY_MEDIA_LABEL}. Escolha outro em ${options.label}.`,
      );
      input.value = "";
      return;
    }
    const isImage = file.type.startsWith("image/");
    const isVideo = file.type.startsWith("video/");
    if (options.accept === "image" && !isImage) {
      setError(`Use uma imagem em ${options.label}.`);
      input.value = "";
      return;
    }
    if (options.accept === "video" && !isVideo) {
      setError(`Use um vídeo em ${options.label}.`);
      input.value = "";
      return;
    }
    setError("");
    revokeDraft(options.previous);
    options.onPicked({
      kind: options.accept,
      previewUrl: URL.createObjectURL(file),
      file,
    });
  }

  async function onTabFileChange(
    tabId: PropertyTabId,
    event: ChangeEvent<HTMLInputElement>,
  ) {
    const input = event.target;
    const file = input.files?.[0];
    if (!file) return;
    if (file.size > MAX_PROPERTY_MEDIA_BYTES) {
      const tabTitle =
        PROPERTY_TAB_DEFS.find((tab) => tab.id === tabId)?.title ?? "esta etapa";
      setError(
        `Arquivo acima de ${MAX_PROPERTY_MEDIA_LABEL}. Escolha outro em ${tabTitle}.`,
      );
      input.value = "";
      return;
    }
    setError("");
    const kind = file.type.startsWith("video/") ? "video" : "image";
    const previewUrl = URL.createObjectURL(file);
    setMediaByTab((current) => {
      revokeDraft(current[tabId]);
      return { ...current, [tabId]: { kind, previewUrl, file } };
    });
  }

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setError("");

    if (!name.trim()) {
      setError("Informe o nome do imóvel.");
      return;
    }
    if (!coverDraft) {
      setError("Escolha a foto de capa do imóvel.");
      return;
    }
    if (!mediaByTab.empreendimento) {
      setError("Escolha ao menos a foto ou vídeo do Empreendimento.");
      return;
    }

    setSaving(true);
    try {
      const uploaded = new Map<File, { url: string; kind: "image" | "video" }>();

      async function ensureUploaded(draft: MediaDraft) {
        const cached = uploaded.get(draft.file);
        if (cached) return cached;
        const { url } = await api.uploadPropertyMedia(draft.file);
        const next = { url, kind: draft.kind };
        uploaded.set(draft.file, next);
        return next;
      }

      const coverUpload = await ensureUploaded(coverDraft);
      const teaserUpload = teaserDraft
        ? await ensureUploaded(teaserDraft)
        : null;

      const tabs: PropertyTabContent[] = [];
      for (const tab of PROPERTY_TAB_DEFS) {
        const draft = mediaByTab[tab.id] ?? mediaByTab.empreendimento!;
        const media = await ensureUploaded(draft);
        tabs.push({
          id: tab.id,
          title: tab.title,
          media: { kind: media.kind, src: media.url },
          text:
            textByTab[tab.id]?.trim() ||
            `Conteúdo de ${tab.title.toLowerCase()} do ${name.trim()}.`,
        });
      }

      const created = await addProperty({
        name,
        zone,
        image: coverUpload.url,
        teaserVideo: teaserUpload?.url ?? null,
        tabs,
      });
      navigate(`/imoveis/${created.id}`, { replace: true });
    } catch (err) {
      setError(friendlyClientError(err));
    } finally {
      setSaving(false);
    }
  }

  return (
    <div className="imoveis-shell imoveis-shell--form">
      <header className="imoveis-header">
        <Link to="/imoveis" className="imoveis-back" aria-label="Voltar">
          <svg viewBox="0 0 24 24" width="20" height="20" aria-hidden="true">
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
        <h1 className="imoveis-header__greeting imoveis-header__greeting--center">
          Novo imóvel
        </h1>
        <span className="imoveis-header__spacer" />
      </header>

      <main className="new-property">
        <p className="new-property__zone">{ZONE_LABELS[zone]}</p>
        <form className="new-property__form" onSubmit={handleSubmit} noValidate>
          <TextField
            id="property-name"
            label="Nome"
            placeholder="Ex.: Brickell"
            value={name}
            onChange={(e) => setName(e.target.value)}
            autoFocus
          />

          <div className="new-property__hero-files">
            <fieldset className="new-property__hero-file">
              <legend>Foto de capa</legend>
              <label className="new-property__file">
                <span>
                  {coverDraft ? "Foto selecionada" : "Escolher Arquivo"}
                </span>
                <input
                  type="file"
                  accept="image/*"
                  onChange={(e) =>
                    pickFile(e, {
                      accept: "image",
                      label: "Foto de capa",
                      previous: coverDraft,
                      onPicked: setCoverDraft,
                    })
                  }
                />
              </label>
              <p className="new-property__file-limit">
                Máx. {MAX_PROPERTY_MEDIA_LABEL} por arquivo (foto)
              </p>
              {coverDraft ? (
                <div className="new-property__preview">
                  <img src={coverDraft.previewUrl} alt="" />
                </div>
              ) : null}
            </fieldset>

            <fieldset className="new-property__hero-file">
              <legend>Vídeo teaser</legend>
              <label className="new-property__file">
                <span>
                  {teaserDraft ? "Vídeo selecionado" : "Escolher Arquivo"}
                </span>
                <input
                  type="file"
                  accept="video/*"
                  onChange={(e) =>
                    pickFile(e, {
                      accept: "video",
                      label: "Vídeo teaser",
                      previous: teaserDraft,
                      onPicked: setTeaserDraft,
                    })
                  }
                />
              </label>
              <p className="new-property__file-limit">
                Máx. {MAX_PROPERTY_MEDIA_LABEL} por arquivo (vídeo)
              </p>
              {teaserDraft ? (
                <div className="new-property__preview">
                  <video src={teaserDraft.previewUrl} controls playsInline />
                </div>
              ) : null}
            </fieldset>
          </div>

          {PROPERTY_TAB_DEFS.map((tab) => {
            const media = mediaByTab[tab.id];
            return (
              <fieldset key={tab.id} className="new-property__tab">
                <legend>{tab.title}</legend>
                <label className="new-property__file">
                  <span>
                    {media
                      ? media.kind === "video"
                        ? "Vídeo selecionado"
                        : "Foto selecionada"
                      : "Escolher foto ou vídeo"}
                  </span>
                  <input
                    type="file"
                    accept="image/*,video/*"
                    onChange={(e) => void onTabFileChange(tab.id, e)}
                  />
                </label>
                <p className="new-property__file-limit">
                  Máx. {MAX_PROPERTY_MEDIA_LABEL} por arquivo (foto ou vídeo)
                </p>
                {media ? (
                  <div className="new-property__preview">
                    {media.kind === "video" ? (
                      <video src={media.previewUrl} controls playsInline />
                    ) : (
                      <img src={media.previewUrl} alt="" />
                    )}
                  </div>
                ) : null}
                <label className="field" htmlFor={`text-${tab.id}`}>
                  <span className="field__label">Texto (opcional)</span>
                  <textarea
                    id={`text-${tab.id}`}
                    className="field__input new-property__textarea"
                    rows={3}
                    placeholder={`Breve texto de ${tab.title.toLowerCase()}`}
                    value={textByTab[tab.id] ?? ""}
                    onChange={(e) =>
                      setTextByTab((current) => ({
                        ...current,
                        [tab.id]: e.target.value,
                      }))
                    }
                    onFocus={(e) => {
                      const el = e.currentTarget;
                      window.requestAnimationFrame(() => {
                        el.scrollIntoView({
                          block: "center",
                          behavior: "smooth",
                        });
                      });
                    }}
                  />
                </label>
              </fieldset>
            );
          })}

          {error ? (
            <p className="auth-error" role="alert">
              {error}
            </p>
          ) : null}
          <PrimaryButton type="submit" disabled={saving}>
            {saving ? "Salvando…" : "Salvar imóvel"}
          </PrimaryButton>
        </form>
      </main>

      <BrokerBottomNav active="imoveis" />
    </div>
  );
}
