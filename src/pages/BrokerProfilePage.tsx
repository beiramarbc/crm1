import { useEffect, useState, type ChangeEvent, type FormEvent } from "react";
import { Link, Navigate } from "react-router-dom";
import { useAuth } from "../auth/AuthContext";
import { BrokerBottomNav } from "../components/BrokerBottomNav";
import { PrimaryButton } from "../components/PrimaryButton";
import { TextField } from "../components/TextField";

async function readFileAsBase64(file: File): Promise<{
  data: string;
  mime: string;
}> {
  const dataUrl = await new Promise<string>((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(String(reader.result));
    reader.onerror = () => reject(reader.error);
    reader.readAsDataURL(file);
  });
  const raw = dataUrl.split(",")[1] ?? "";
  const fallback = {
    data: raw,
    mime: file.type || "image/jpeg",
  };

  try {
    // Redimensiona para caber no ícone sem estourar o D1.
    const img = await new Promise<HTMLImageElement>((resolve, reject) => {
      const image = new Image();
      image.onload = () => resolve(image);
      image.onerror = () => reject(new Error("Falha ao ler a imagem."));
      image.src = dataUrl;
    });

    const max = 256;
    const scale = Math.min(1, max / Math.max(img.width, img.height || 1));
    const width = Math.max(1, Math.round(img.width * scale));
    const height = Math.max(1, Math.round((img.height || 1) * scale));
    const canvas = document.createElement("canvas");
    canvas.width = width;
    canvas.height = height;
    const ctx = canvas.getContext("2d");
    if (!ctx) return fallback;
    ctx.drawImage(img, 0, 0, width, height);
    const compressed = canvas.toDataURL("image/jpeg", 0.82);
    return {
      data: compressed.split(",")[1] ?? raw,
      mime: "image/jpeg",
    };
  } catch {
    return fallback;
  }
}

export function BrokerProfilePage() {
  const { user, loading, updateProfile } = useAuth();
  const [name, setName] = useState("");
  const [phone, setPhone] = useState("");
  const [personality, setPersonality] = useState("");
  const [preview, setPreview] = useState<string | null>(null);
  const [photoData, setPhotoData] = useState<string | null | undefined>(
    undefined,
  );
  const [photoMime, setPhotoMime] = useState<string | null>(null);
  const [error, setError] = useState("");
  const [saved, setSaved] = useState(false);
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    if (!user) return;
    setName(user.firstName || "");
    setPhone(user.phone ?? "");
    setPersonality(user.personality ?? "");
    setPreview(user.photoUrl ? `${user.photoUrl}&t=${Date.now()}` : null);
    setPhotoData(undefined);
    setPhotoMime(null);
  }, [user]);

  if (loading) return null;
  if (!user) return <Navigate to="/login" replace />;

  async function onFileChange(event: ChangeEvent<HTMLInputElement>) {
    const file = event.target.files?.[0];
    if (!file) return;
    if (!file.type.startsWith("image/")) {
      setError("Escolha uma imagem.");
      return;
    }
    setError("");
    setSaved(false);
    try {
      const encoded = await readFileAsBase64(file);
      setPhotoData(encoded.data);
      setPhotoMime(encoded.mime);
      setPreview(`data:${encoded.mime};base64,${encoded.data}`);
    } catch {
      setError("Não foi possível ler a foto.");
    }
  }

  async function handleSubmit(event: FormEvent) {
    event.preventDefault();
    setError("");
    setSaved(false);
    if (!name.trim() || !phone.trim()) {
      setError("Preencha nome e telefone.");
      return;
    }
    setSaving(true);
    try {
      await updateProfile({
        firstName: name.trim(),
        phone: phone.trim(),
        personality: personality.trim(),
        ...(photoData !== undefined
          ? { photoData, photoMime: photoMime }
          : {}),
      });
      setSaved(true);
      setPhotoData(undefined);
    } catch (err) {
      setError(
        err instanceof Error
          ? err.message
          : "Não foi possível salvar o perfil.",
      );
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
          Meu perfil
        </h1>
        <span className="imoveis-header__spacer" />
      </header>

      <main className="new-property broker-profile">
        <form
          className="new-property__form broker-profile__form"
          onSubmit={(e) => void handleSubmit(e)}
          noValidate
        >
          <div className="broker-profile__photo">
            <div className="broker-profile__avatar" aria-hidden="true">
              {preview ? (
                <img src={preview} alt="" />
              ) : (
                <svg viewBox="0 0 24 24" width="42" height="42">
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
            </div>
            <label className="broker-profile__file">
              <span>{preview ? "Trocar foto" : "Anexar foto de perfil"}</span>
              <input
                type="file"
                accept="image/*"
                onChange={(e) => void onFileChange(e)}
              />
            </label>
          </div>

          <TextField
            id="broker-name"
            label="Nome"
            placeholder="Seu nome"
            value={name}
            onChange={(e) => {
              setName(e.target.value);
              setSaved(false);
            }}
          />
          <TextField
            id="broker-phone"
            label="Telefone"
            type="tel"
            placeholder="(47) 99999-0000"
            value={phone}
            onChange={(e) => {
              setPhone(e.target.value);
              setSaved(false);
            }}
          />

          <label className="field" htmlFor="broker-personality">
            <span className="field__label">Personalidade</span>
            <textarea
              id="broker-personality"
              className="field__input broker-profile__textarea"
              rows={6}
              placeholder="Como você atende, estilo de comunicação, o que o cliente deve saber…"
              value={personality}
              onChange={(e) => {
                setPersonality(e.target.value);
                setSaved(false);
              }}
            />
          </label>

          {error ? (
            <p className="auth-error" role="alert">
              {error}
            </p>
          ) : null}
          {saved ? (
            <p className="broker-profile__saved" role="status">
              Perfil salvo.
            </p>
          ) : null}

          <PrimaryButton type="submit" disabled={saving}>
            {saving ? "Salvando…" : "Salvar"}
          </PrimaryButton>
        </form>
      </main>

      <BrokerBottomNav active="imoveis" />
    </div>
  );
}
