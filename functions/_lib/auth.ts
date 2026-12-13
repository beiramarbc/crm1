export type BrokerRole = "gerente" | "corretor";

export type BrokerRow = {
  email: string;
  first_name: string;
  last_name: string;
  phone: string;
  password_hash: string;
  role: BrokerRole;
  photo_data?: string | null;
  photo_mime?: string | null;
  personality?: string | null;
  can_create_property?: number | null;
  invite_token?: string | null;
  invite_expires_at?: string | null;
};

export type SessionUser = {
  email: string;
  firstName: string;
  lastName: string;
  phone: string;
  role: BrokerRole;
  personality: string;
  photoUrl?: string;
  canCreateProperty: boolean;
};

const SESSION_COOKIE = "beiramar_session";
const SESSION_DAYS = 30;
const PBKDF2_ITERATIONS = 100_000;

function bytesToHex(bytes: ArrayBuffer | Uint8Array): string {
  const arr = bytes instanceof Uint8Array ? bytes : new Uint8Array(bytes);
  return [...arr].map((b) => b.toString(16).padStart(2, "0")).join("");
}

function hexToBytes(hex: string): Uint8Array {
  const out = new Uint8Array(hex.length / 2);
  for (let i = 0; i < out.length; i += 1) {
    out[i] = Number.parseInt(hex.slice(i * 2, i * 2 + 2), 16);
  }
  return out;
}

export async function hashPassword(password: string): Promise<string> {
  const salt = crypto.getRandomValues(new Uint8Array(16));
  const keyMaterial = await crypto.subtle.importKey(
    "raw",
    new TextEncoder().encode(password),
    "PBKDF2",
    false,
    ["deriveBits"],
  );
  const bits = await crypto.subtle.deriveBits(
    {
      name: "PBKDF2",
      hash: "SHA-256",
      salt,
      iterations: PBKDF2_ITERATIONS,
    },
    keyMaterial,
    256,
  );
  return `pbkdf2$${PBKDF2_ITERATIONS}$${bytesToHex(salt)}$${bytesToHex(bits)}`;
}

export async function verifyPassword(
  password: string,
  stored: string,
): Promise<boolean> {
  const parts = stored.split("$");
  if (parts.length !== 4 || parts[0] !== "pbkdf2") return false;
  const iterations = Number(parts[1]);
  const salt = hexToBytes(parts[2]);
  const expected = parts[3];
  const keyMaterial = await crypto.subtle.importKey(
    "raw",
    new TextEncoder().encode(password),
    "PBKDF2",
    false,
    ["deriveBits"],
  );
  const bits = await crypto.subtle.deriveBits(
    {
      name: "PBKDF2",
      hash: "SHA-256",
      salt,
      iterations,
    },
    keyMaterial,
    256,
  );
  return bytesToHex(bits) === expected;
}

export function mapBroker(row: BrokerRow): SessionUser {
  const hasPhoto = Boolean(row.photo_data && row.photo_mime);
  const role = row.role === "gerente" ? "gerente" : "corretor";
  return {
    email: row.email,
    firstName: row.first_name,
    lastName: row.last_name,
    phone: row.phone,
    role,
    personality: row.personality ?? "",
    photoUrl: hasPhoto ? `/api/profile/photo?v=${encodeURIComponent(row.email)}` : undefined,
    canCreateProperty:
      role === "gerente" || Number(row.can_create_property ?? 1) === 1,
  };
}

export function parseCookies(header: string | null): Record<string, string> {
  if (!header) return {};
  const out: Record<string, string> = {};
  for (const part of header.split(";")) {
    const idx = part.indexOf("=");
    if (idx < 0) continue;
    const key = part.slice(0, idx).trim();
    const value = part.slice(idx + 1).trim();
    out[key] = decodeURIComponent(value);
  }
  return out;
}

export function sessionCookie(
  token: string,
  expiresAt: Date,
  secure: boolean,
): string {
  const secureFlag = secure ? "; Secure" : "";
  return `${SESSION_COOKIE}=${encodeURIComponent(token)}; Path=/; HttpOnly${secureFlag}; SameSite=Lax; Expires=${expiresAt.toUTCString()}`;
}

export function clearSessionCookie(secure: boolean): string {
  const secureFlag = secure ? "; Secure" : "";
  return `${SESSION_COOKIE}=; Path=/; HttpOnly${secureFlag}; SameSite=Lax; Max-Age=0`;
}

export function readSessionToken(request: Request): string | null {
  const cookies = parseCookies(request.headers.get("cookie"));
  if (cookies[SESSION_COOKIE]) return cookies[SESSION_COOKIE];
  const auth = request.headers.get("authorization");
  if (auth?.toLowerCase().startsWith("bearer ")) {
    return auth.slice(7).trim();
  }
  return null;
}

export function newToken(): string {
  return bytesToHex(crypto.getRandomValues(new Uint8Array(32)));
}

/** Senha temporária enviada ao corretor no WhatsApp (sem 0/O/1/l). */
export function generateTemporaryPassword(length = 10): string {
  const alphabet = "ABCDEFGHJKLMNPQRSTUVWXYZabcdefghijkmnpqrstuvwxyz23456789";
  const bytes = crypto.getRandomValues(new Uint8Array(length));
  return [...bytes].map((byte) => alphabet[byte % alphabet.length]).join("");
}

export function sessionExpiry(from = new Date()): Date {
  const expires = new Date(from);
  expires.setDate(expires.getDate() + SESSION_DAYS);
  return expires;
}

export async function getSessionUser(
  db: D1Database,
  request: Request,
): Promise<SessionUser | null> {
  const token = readSessionToken(request);
  if (!token) return null;
  const row = await db
    .prepare(
      `SELECT b.email, b.first_name, b.last_name, b.phone, b.password_hash, b.role,
              b.photo_data, b.photo_mime, b.personality, b.can_create_property,
              b.invite_token, b.invite_expires_at
       FROM sessions s
       JOIN brokers b ON b.email = s.broker_email
       WHERE s.token = ? AND s.expires_at > ?`,
    )
    .bind(token, new Date().toISOString())
    .first<BrokerRow>();
  return row ? mapBroker(row) : null;
}

export async function ensureGerenteBootstrap(
  db: D1Database,
  env: { GERENTE_EMAIL?: string; GERENTE_PASSWORD?: string },
): Promise<void> {
  const email = (env.GERENTE_EMAIL || "maicon@beiramarbc.com.br")
    .trim()
    .toLowerCase();
  const password = env.GERENTE_PASSWORD?.trim();
  if (!password) return;

  const existing = await db
    .prepare(`SELECT email, password_hash, role FROM brokers WHERE email = ?`)
    .bind(email)
    .first<{ email: string; password_hash: string; role: string }>();

  const hash = await hashPassword(password);
  const updatedAt = new Date().toISOString();

  if (!existing) {
    await db
      .prepare(
        `INSERT INTO brokers (email, first_name, last_name, phone, password_hash, role, can_create_property, updated_at)
         VALUES (?, 'Maicon', 'Fonseca', '', ?, 'gerente', 1, ?)`,
      )
      .bind(email, hash, updatedAt)
      .run();
    return;
  }

  // Só reforça papel gerente; senha só se ainda estiver vazia.
  if (!existing.password_hash) {
    await db
      .prepare(
        `UPDATE brokers
         SET password_hash = ?, role = 'gerente', updated_at = ?,
             first_name = CASE WHEN first_name = '' THEN 'Maicon' ELSE first_name END
         WHERE email = ?`,
      )
      .bind(hash, updatedAt, email)
      .run();
    return;
  }

  if (existing.role !== "gerente") {
    await db
      .prepare(
        `UPDATE brokers SET role = 'gerente', updated_at = ? WHERE email = ?`,
      )
      .bind(updatedAt, email)
      .run();
  }
}
