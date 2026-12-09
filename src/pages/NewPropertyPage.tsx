import { useMemo, useState, type ChangeEvent, type FormEvent } from "react";
import { Link, Navigate, useNavigate, useSearchParams } from "react-router-dom";
import { useAuth } from "../auth/AuthContext";
import { BrokerBottomNav } from "../components/BrokerBottomNav";
import { PrimaryButton } from "../components/PrimaryButton";
import { TextField } from "../components/TextField";
import {
  PROPERTY_TAB_DEFS,
  ZONE_LABELS,
  type PropertyMedia,
  type PropertyTabContent,
  type PropertyTabId,
  type PropertyZone,
} from "../data/properties";
import { useProperties } from "../properties/PropertiesContext";

function isZone(value: string | null): value is PropertyZone {
  return (
    value === "frente-mar" ||
    value === "quadra-mar" ||
    value === "segunda-quadra"
  );
}

function readFileAsDataUrl(file: File): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(String(reader.result));
    reader.onerror = () => reject(reader.error);
    reader.readAsDataURL(file);
  });
}

export function NewPropertyPage() {
  const { user } = useAuth();
  const { addProperty } = useProperties();
  const navigate = useNavigate();
  const [params] = useSearchParams();
  const zoneParam = params.get("zona");
  const zone: PropertyZone = isZone(zoneParam) ? zoneParam : "frente-mar";

  const [name, setName] = useState("");
  const [mediaByTab, setMediaByTab] = useState<
    Partial<Record<PropertyTabId, PropertyMedia>>
  >({});
  const [textByTab, setTextByTab] = useState<
    Partial<Record<PropertyTabId, string>>
  >({});
  const [error, setError] = useState("");
  const [saving, setSaving] = useState(false);

  const cover = useMemo(
    () => mediaByTab.empreendimento?.src ?? "",
    [mediaByTab],
  );

  if (!user) {
    return <Navigate to="/login" replace />;
  }

  async function onFileChange(
    tabId: PropertyTabId,
    event: ChangeEvent<HTMLInputElement>,
  ) {
    const file = event.target.files?.[0];
    if (!file) return;
    const kind = file.type.startsWith("video/") ? "video" : "image";
    const src = await readFileAsDataUrl(file);
    setMediaByTab((current) => ({ ...current, [tabId]: { kind, src } }));
  }

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setError("");

    if (!name.trim()) {
      setError("Informe o nome do imóvel.");
      return;
    }
    if (!mediaByTab.empreendimento) {
      setError("Escolha ao menos a foto ou vídeo do Empreendimento.");
      return;
    }

    setSaving(true);
    try {
      const tabs: PropertyTabContent[] = PROPERTY_TAB_DEFS.map((tab) => ({
        id: tab.id,
        title: tab.title,
        media: mediaByTab[tab.id] ?? mediaByTab.empreendimento!,
        text:
          textByTab[tab.id]?.trim() ||
          `Conteúdo de ${tab.title.toLowerCase()} do ${name.trim()}.`,
      }));

      const created = await addProperty({
        name,
        zone,
        image: cover,
        tabs,
      });
      navigate(`/imoveis/${created.id}`, { replace: true });
    } catch {
      setError("Não foi possível salvar. Tente um arquivo menor.");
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
                    onChange={(e) => void onFileChange(tab.id, e)}
                  />
                </label>
                {media ? (
                  <div className="new-property__preview">
                    {media.kind === "video" ? (
                      <video src={media.src} controls playsInline />
                    ) : (
                      <img src={media.src} alt="" />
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
