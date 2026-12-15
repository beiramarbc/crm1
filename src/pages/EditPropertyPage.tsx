import {
  useEffect,
  useRef,
  useState,
  type ChangeEvent,
  type FormEvent,
} from "react";
import { Link, Navigate, useNavigate, useParams } from "react-router-dom";
import { api } from "../api/client";
import { useAuth } from "../auth/AuthContext";
import { BrokerBottomNav } from "../components/BrokerBottomNav";
import { PaymentFields } from "../components/PaymentConditionBoard";
import { PrimaryButton } from "../components/PrimaryButton";
import { TextField } from "../components/TextField";
import {
  MAX_PROPERTY_MEDIA_BYTES,
  MAX_PROPERTY_MEDIA_LABEL,
} from "../data/mediaLimits";
import {
  EMPTY_PAYMENT,
  PROPERTY_TAB_DEFS,
  ZONE_LABELS,
  paymentFromProperty,
  paymentHasText,
  paymentSummary,
  type PropertyPayment,
  type PropertyTabContent,
  type PropertyTabId,
} from "../data/properties";
import { useProperties } from "../properties/PropertiesContext";

type LocalMedia = {
  origin: "local";
  kind: "image" | "video";
  previewUrl: string;
  file: File;
  uploadedUrl?: string;
};

type RemoteMedia = {
  origin: "remote";
  kind: "image" | "video";
  url: string;
};

type MediaSlot = LocalMedia | RemoteMedia | null;

function detectMediaKind(file: File): "image" | "video" | null {
  const mime = (file.type || "").toLowerCase();
  if (mime.startsWith("image/")) return "image";
  if (mime.startsWith("video/")) return "video";
  const name = (file.name || "").toLowerCase();
  if (/\.(jpe?g|png|gif|webp|heic|heif|bmp|avif)$/i.test(name)) return "image";
  if (/\.(mp4|mov|webm|m4v|avi|mkv)$/i.test(name)) return "video";
  return null;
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

function revokeSlot(slot: MediaSlot) {
  if (slot?.origin === "local" && slot.previewUrl) {
    URL.revokeObjectURL(slot.previewUrl);
  }
}

function slotSrc(slot: MediaSlot): string {
  if (!slot) return "";
  return slot.origin === "remote" ? slot.url : slot.previewUrl;
}

function MediaPreview({
  slot,
  onRemove,
}: {
  slot: Exclude<MediaSlot, null>;
  onRemove: () => void;
}) {
  const src = slotSrc(slot);
  return (
    <div className="new-property__preview">
      {slot.kind === "video" ? (
        <video src={src} controls playsInline />
      ) : (
        <img src={src} alt="" />
      )}
      <button type="button" className="new-property__remove" onClick={onRemove}>
        Excluir
      </button>
    </div>
  );
}

export function EditPropertyPage() {
  const { propertyId = "" } = useParams();
  const { user, loading: authLoading } = useAuth();
  const { getProperty, loading: propertiesLoading, updateProperty } =
    useProperties();
  const property = getProperty(propertyId);
  const navigate = useNavigate();

  const [name, setName] = useState("");
  const [cover, setCover] = useState<MediaSlot>(null);
  const [teaser, setTeaser] = useState<MediaSlot>(null);
  const [mediaByTab, setMediaByTab] = useState<
    Partial<Record<PropertyTabId, MediaSlot>>
  >({});
  const [textByTab, setTextByTab] = useState<
    Partial<Record<PropertyTabId, string>>
  >({});
  const [payment, setPayment] = useState<PropertyPayment>(EMPTY_PAYMENT);
  const [paymentWasSet, setPaymentWasSet] = useState(false);
  const [seededId, setSeededId] = useState("");
  const [error, setError] = useState("");
  const [saving, setSaving] = useState(false);
  const [uploadProgress, setUploadProgress] = useState("");
  const uploadCacheRef = useRef(
    new Map<File, Promise<{ url: string; kind: "image" | "video" }>>(),
  );
  const uploadQueueRef = useRef<Promise<void>>(Promise.resolve());
  const slotsRef = useRef<{
    cover: MediaSlot;
    teaser: MediaSlot;
    tabs: Partial<Record<PropertyTabId, MediaSlot>>;
  }>({ cover: null, teaser: null, tabs: {} });
  slotsRef.current = { cover, teaser, tabs: mediaByTab };

  useEffect(() => {
    if (!property || seededId === property.id) return;
    setName(property.name);
    setCover({ origin: "remote", kind: "image", url: property.image });
    setTeaser(
      property.teaserVideo
        ? { origin: "remote", kind: "video", url: property.teaserVideo }
        : null,
    );
    const nextMedia: Partial<Record<PropertyTabId, MediaSlot>> = {};
    const nextText: Partial<Record<PropertyTabId, string>> = {};
    for (const def of PROPERTY_TAB_DEFS) {
      const tab = property.tabs.find((item) => item.id === def.id);
      if (tab?.media?.src) {
        nextMedia[def.id] = {
          origin: "remote",
          kind: tab.media.kind === "video" ? "video" : "image",
          url: tab.media.src,
        };
      }
      nextText[def.id] = tab?.text ?? "";
    }
    setMediaByTab(nextMedia);
    setTextByTab(nextText);
    const saved = paymentFromProperty(property);
    setPayment(saved ?? EMPTY_PAYMENT);
    setPaymentWasSet(Boolean(saved));
    setSeededId(property.id);
  }, [property, seededId]);

  useEffect(() => {
    return () => {
      revokeSlot(slotsRef.current.cover);
      revokeSlot(slotsRef.current.teaser);
      for (const slot of Object.values(slotsRef.current.tabs)) {
        revokeSlot(slot ?? null);
      }
    };
  }, []);

  if (authLoading || (propertiesLoading && !property)) {
    return (
      <main className="page page--new-property">
        <p className="muted">Carregando…</p>
      </main>
    );
  }

  if (!user) {
    return <Navigate to="/login" replace />;
  }

  if (!user.canCreateProperty) {
    return <Navigate to="/imoveis" replace />;
  }

  if (!property) {
    return <Navigate to="/imoveis" replace />;
  }

  const editing = property;

  function rememberUpload(
    draft: LocalMedia,
    markDone: (url: string) => void,
  ): Promise<{ url: string; kind: "image" | "video" }> {
    const cached = uploadCacheRef.current.get(draft.file);
    if (cached) return cached;
    const job = uploadQueueRef.current
      .catch(() => undefined)
      .then(async () => {
        const { url } = await api.uploadPropertyMedia(draft.file);
        markDone(url);
        return { url, kind: draft.kind };
      });
    uploadCacheRef.current.set(draft.file, job);
    uploadQueueRef.current = job.then(
      () => undefined,
      () => undefined,
    );
    job.catch(() => {
      uploadCacheRef.current.delete(draft.file);
    });
    return job;
  }

  function pickFile(
    event: ChangeEvent<HTMLInputElement>,
    options: {
      accept: "image" | "video" | "any";
      label: string;
      previous: MediaSlot;
      onPicked: (draft: LocalMedia) => void;
      markUploaded: (url: string, file: File) => void;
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
    const kind = detectMediaKind(file);
    if (!kind || (options.accept !== "any" && kind !== options.accept)) {
      setError(
        options.accept === "video"
          ? `Use um vídeo em ${options.label}.`
          : options.accept === "image"
            ? `Use uma imagem em ${options.label}.`
            : "Use um arquivo de foto ou vídeo.",
      );
      input.value = "";
      return;
    }
    setError("");
    revokeSlot(options.previous);
    const draft: LocalMedia = {
      origin: "local",
      kind,
      previewUrl: URL.createObjectURL(file),
      file,
    };
    options.onPicked(draft);
    void rememberUpload(draft, (url) => options.markUploaded(url, file)).catch(
      (err) => {
        setError(friendlyClientError(err));
      },
    );
  }

  function clearSlot(previous: MediaSlot, apply: (slot: MediaSlot) => void) {
    revokeSlot(previous);
    apply(null);
    setError("");
  }

  async function resolveSlot(
    slot: MediaSlot,
    markUploaded: (url: string) => void,
  ): Promise<{ url: string; kind: "image" | "video" } | null> {
    if (!slot) return null;
    if (slot.origin === "remote") return { url: slot.url, kind: slot.kind };
    if (slot.uploadedUrl) return { url: slot.uploadedUrl, kind: slot.kind };
    return rememberUpload(slot, markUploaded);
  }

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setError("");
    if (!name.trim()) {
      setError("Informe o nome do imóvel.");
      return;
    }
    if (!cover) {
      setError("Escolha a foto de capa do imóvel.");
      return;
    }
    if (!mediaByTab.empreendimento) {
      setError("Escolha ao menos a foto ou vídeo do Empreendimento.");
      return;
    }
    for (const tab of PROPERTY_TAB_DEFS) {
      if (!mediaByTab[tab.id]) {
        setError(`Escolha a foto ou o vídeo de ${tab.title}.`);
        return;
      }
    }

    setSaving(true);
    setUploadProgress("Enviando arquivos…");
    try {
      setUploadProgress("Enviando capa…");
      const coverUpload = await resolveSlot(cover, (url) => {
        setCover((current) =>
          current?.origin === "local" ? { ...current, uploadedUrl: url } : current,
        );
      });
      if (!coverUpload || coverUpload.kind !== "image") {
        setError("Escolha a foto de capa do imóvel.");
        return;
      }

      let teaserUrl: string | null = null;
      if (teaser) {
        setUploadProgress("Enviando vídeo teaser…");
        const teaserUpload = await resolveSlot(teaser, (url) => {
          setTeaser((current) =>
            current?.origin === "local"
              ? { ...current, uploadedUrl: url }
              : current,
          );
        });
        teaserUrl = teaserUpload?.url ?? null;
      }

      const tabs: PropertyTabContent[] = [];
      for (const tab of PROPERTY_TAB_DEFS) {
        const slot = mediaByTab[tab.id] ?? null;
        setUploadProgress(`Enviando ${tab.title}…`);
        const media = await resolveSlot(slot, (url) => {
          setMediaByTab((current) => {
            const existing = current[tab.id];
            if (!existing || existing.origin !== "local") return current;
            return { ...current, [tab.id]: { ...existing, uploadedUrl: url } };
          });
        });
        if (!media) {
          setError(`Escolha a foto ou o vídeo de ${tab.title}.`);
          return;
        }
        const summary = paymentSummary(payment);
        tabs.push({
          id: tab.id,
          title: tab.title,
          media: { kind: media.kind, src: media.url },
          text:
            tab.id === "condicao" && (paymentWasSet || paymentHasText(payment))
              ? summary || `Condição de pagamento do ${name.trim()}.`
              : textByTab[tab.id]?.trim() ||
                `Conteúdo de ${tab.title.toLowerCase()} do ${name.trim()}.`,
        });
      }

      setUploadProgress("Salvando imóvel…");
      await updateProperty(editing.id, {
        name: name.trim(),
        image: coverUpload.url,
        teaserVideo: teaserUrl,
        tabs,
        payment:
          paymentWasSet || paymentHasText(payment) ? payment : undefined,
      });
      navigate(`/imoveis/zona/${editing.zone}`, { replace: true });
    } catch (err) {
      setError(friendlyClientError(err));
    } finally {
      setSaving(false);
      setUploadProgress("");
    }
  }

  const backTo = `/imoveis/zona/${editing.zone}`;

  return (
    <div className="imoveis-shell imoveis-shell--form">
      <header className="imoveis-header">
        <Link to={backTo} className="imoveis-back" aria-label="Voltar">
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
          Editar imóvel
        </h1>
        <span className="imoveis-header__spacer" />
      </header>

      <main className="new-property">
        <p className="new-property__zone">{ZONE_LABELS[editing.zone]}</p>
        <form className="new-property__form" onSubmit={handleSubmit} noValidate>
          <TextField
            id="property-name"
            label="Nome"
            placeholder="Ex.: Brickell"
            value={name}
            onChange={(e) => setName(e.target.value)}
          />

          <div className="new-property__hero-files">
            <fieldset className="new-property__hero-file">
              <legend>Foto de capa</legend>
              <label className="new-property__file">
                <span>{cover ? "Foto selecionada" : "Escolher Arquivo"}</span>
                <input
                  type="file"
                  accept="image/*,.heic,.heif"
                  onChange={(e) =>
                    pickFile(e, {
                      accept: "image",
                      label: "Foto de capa",
                      previous: cover,
                      onPicked: setCover,
                      markUploaded: (url, file) => {
                        setCover((current) =>
                          current?.origin === "local" && current.file === file
                            ? { ...current, uploadedUrl: url }
                            : current,
                        );
                      },
                    })
                  }
                />
              </label>
              <p className="new-property__file-limit">
                Máx. {MAX_PROPERTY_MEDIA_LABEL} por arquivo (foto)
              </p>
              {cover ? (
                <MediaPreview
                  slot={cover}
                  onRemove={() => clearSlot(cover, setCover)}
                />
              ) : null}
            </fieldset>

            <fieldset className="new-property__hero-file">
              <legend>Vídeo teaser</legend>
              <label className="new-property__file">
                <span>
                  {teaser ? "Vídeo selecionado" : "Escolher Arquivo"}
                </span>
                <input
                  type="file"
                  accept="video/*,.mov,.mp4,.webm,.m4v"
                  onChange={(e) =>
                    pickFile(e, {
                      accept: "video",
                      label: "Vídeo teaser",
                      previous: teaser,
                      onPicked: setTeaser,
                      markUploaded: (url, file) => {
                        setTeaser((current) =>
                          current?.origin === "local" && current.file === file
                            ? { ...current, uploadedUrl: url }
                            : current,
                        );
                      },
                    })
                  }
                />
              </label>
              <p className="new-property__file-limit">
                Máx. {MAX_PROPERTY_MEDIA_LABEL} por arquivo (vídeo)
              </p>
              {teaser ? (
                <MediaPreview
                  slot={teaser}
                  onRemove={() => clearSlot(teaser, setTeaser)}
                />
              ) : null}
            </fieldset>
          </div>

          {PROPERTY_TAB_DEFS.map((tab) => {
            const media = mediaByTab[tab.id] ?? null;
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
                    accept="image/*,video/*,.heic,.heif,.mov,.mp4,.webm,.m4v"
                    onChange={(e) =>
                      pickFile(e, {
                        accept: "any",
                        label: tab.title,
                        previous: media,
                        onPicked: (draft) => {
                          setMediaByTab((current) => ({
                            ...current,
                            [tab.id]: draft,
                          }));
                        },
                        markUploaded: (url, file) => {
                          setMediaByTab((current) => {
                            const existing = current[tab.id];
                            if (
                              !existing ||
                              existing.origin !== "local" ||
                              existing.file !== file
                            ) {
                              return current;
                            }
                            return {
                              ...current,
                              [tab.id]: { ...existing, uploadedUrl: url },
                            };
                          });
                        },
                      })
                    }
                  />
                </label>
                <p className="new-property__file-limit">
                  Máx. {MAX_PROPERTY_MEDIA_LABEL} por arquivo (foto ou vídeo)
                </p>
                {media ? (
                  <MediaPreview
                    slot={media}
                    onRemove={() =>
                      clearSlot(media, () => {
                        setMediaByTab((current) => ({
                          ...current,
                          [tab.id]: null,
                        }));
                      })
                    }
                  />
                ) : null}
                {tab.id === "condicao" ? (
                  <PaymentFields value={payment} onChange={setPayment} />
                ) : (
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
                    />
                  </label>
                )}
              </fieldset>
            );
          })}

          {error ? (
            <p className="auth-error" role="alert">
              {error}
            </p>
          ) : null}
          <PrimaryButton type="submit" disabled={saving}>
            {saving ? uploadProgress || "Salvando…" : "Salvar imóvel"}
          </PrimaryButton>
        </form>
      </main>

      <BrokerBottomNav active="imoveis" />
    </div>
  );
}
