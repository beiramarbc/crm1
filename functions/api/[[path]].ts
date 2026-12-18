import {
  clearSessionCookie,
  ensureGerenteBootstrap,
  generateTemporaryPassword,
  getSessionUser,
  hashPassword,
  mapBroker,
  newToken,
  sessionCookie,
  sessionExpiry,
  verifyPassword,
  type BrokerRow,
  type SessionUser,
} from "../_lib/auth";
import { MAX_PROPERTY_MEDIA_LABEL } from "../_lib/mediaLimits";
import {
  friendlyServerError,
  isMediaObjectKey,
  isPropertyMediaUrl,
  newMediaKey,
  validatePropertyMediaFile,
} from "../_lib/mediaStore";
import { handleChunkedPropertyMedia } from "../_lib/propertyMediaUpload";
import {
  getVapidKeys,
  notifyBroker,
  resolveNotificationUrl,
  tickDueImpulsos,
} from "../_lib/push";

type Env = {
  DB: D1Database;
  MEDIA?: R2Bucket;
  GERENTE_EMAIL?: string;
  GERENTE_PASSWORD?: string;
  VAPID_PUBLIC_KEY?: string;
  VAPID_PRIVATE_KEY?: string;
  VAPID_SUBJECT?: string;
  CRON_SECRET?: string;
};

type LeadRow = {
  id: number;
  broker_email: string;
  name: string;
  phone: string;
  source: string;
  tags_json: string;
  location: string | null;
  interest: string | null;
  value_label: string | null;
  note: string | null;
  temperature: string | null;
  column_id: string;
};

type HistoryRow = {
  id: string;
  lead_id: number;
  at: string;
  kind: string;
  summary: string;
  property_id: string | null;
  property_name: string | null;
  tab_id: string | null;
  seconds: number | null;
};

type PropertyRow = {
  id: string;
  name: string;
  zone: string;
  image: string;
  tabs_json: string;
  sort_order?: number | null;
  teaser_video?: string | null;
  vitrine_json?: string | null;
};

type VitrineRow = {
  token: string;
  broker_email: string;
  broker_phone: string;
  lead_id: number;
  lead_name: string;
  zone: string | null;
  created_at: string;
  opened_at: string | null;
  property_ids_json?: string | null;
};

type VitrineVisitRow = {
  id: string;
  token: string;
  property_id: string | null;
  zone: string | null;
  seconds: number;
  at: string;
};

type AgendaRow = {
  id: string;
  broker_email: string;
  lead_id: number;
  title: string;
  phone: string;
  campaign: string;
  starts_at: string;
};

type PresentationRow = {
  token: string;
  property_id: string;
  property_name: string;
  lead_id: number;
  lead_name: string;
  broker_email: string;
  broker_phone: string;
  created_at: string;
  opened_at: string | null;
};

type VisitRow = {
  tab_id: string;
  seconds: number;
  at: string;
};

function json(
  data: unknown,
  status = 200,
  extraHeaders?: HeadersInit,
): Response {
  return new Response(JSON.stringify(data), {
    status,
    headers: {
      "content-type": "application/json; charset=utf-8",
      // API é same-origin no Pages; sem CORS aberto para outros sites.
      ...(extraHeaders ?? {}),
    },
  });
}

function bad(message: string, status = 400): Response {
  return json({ error: message }, status);
}

/** Intervalo único de bytes; vários intervalos ou lixo = arquivo inteiro. */
function parseByteRange(
  header: string | null,
  size: number,
): { start: number; end: number } | "unsatisfiable" | null {
  if (!header) return null;
  const match = /^bytes=(\d*)-(\d*)$/i.exec(header.trim());
  if (!match) return null;
  const startRaw = match[1] ?? "";
  const endRaw = match[2] ?? "";
  if (startRaw === "" && endRaw === "") return "unsatisfiable";
  if (size <= 0) return "unsatisfiable";
  if (startRaw === "") {
    const suffix = Number(endRaw);
    if (!Number.isFinite(suffix) || suffix <= 0) return "unsatisfiable";
    return { start: Math.max(0, size - suffix), end: size - 1 };
  }
  const start = Number(startRaw);
  const end = endRaw === "" ? size - 1 : Number(endRaw);
  if (!Number.isFinite(start) || start < 0 || start >= size) {
    return "unsatisfiable";
  }
  if (!Number.isFinite(end) || end < start) return "unsatisfiable";
  return { start, end: Math.min(end, size - 1) };
}

async function servePropertyMedia(
  request: Request,
  media: R2Bucket,
  key: string,
): Promise<Response> {
  const head = await media.head(key);
  if (!head) return bad("Arquivo não encontrado.", 404);

  const range = parseByteRange(request.headers.get("Range"), head.size);
  if (range === "unsatisfiable") {
    return new Response(null, {
      status: 416,
      headers: {
        "content-range": `bytes */${head.size}`,
        "accept-ranges": "bytes",
        "x-media-size": String(head.size),
      },
    });
  }

  const object = range
    ? await media.get(key, {
        range: { offset: range.start, length: range.end - range.start + 1 },
      })
    : await media.get(key);
  if (!object) return bad("Arquivo não encontrado.", 404);

  const headers = new Headers();
  object.writeHttpMetadata(headers);
  headers.set("etag", object.httpEtag);
  headers.set("x-media-size", String(head.size));
  headers.set("accept-ranges", "bytes");
  headers.set("cache-control", "public, max-age=31536000, immutable");
  if (range) {
    const length = range.end - range.start + 1;
    headers.set("content-range", `bytes ${range.start}-${range.end}/${head.size}`);
    headers.set("content-length", String(length));
    return new Response(object.body, { status: 206, headers });
  }
  headers.set("content-length", String(head.size));
  return new Response(object.body, { headers });
}

async function readJson<T>(request: Request): Promise<T | null> {
  try {
    return (await request.json()) as T;
  } catch {
    return null;
  }
}

function safeJson<T>(raw: string, fallback: T): T {
  try {
    return JSON.parse(raw) as T;
  } catch {
    return fallback;
  }
}

function newId(prefix: string): string {
  const bytes = crypto.getRandomValues(new Uint8Array(16));
  const hex = [...bytes].map((b) => b.toString(16).padStart(2, "0")).join("");
  return `${prefix}-${hex}`;
}

/** O cadastro automático antigo usava "Próximo contato". O texto oficial é "Novo cliente". */
function normalizeCadastroImpulsoMessage(message: string): string {
  const trimmed = message.trim();
  if (trimmed === "Próximo contato") return "Novo cliente";
  return trimmed;
}

function mapLead(row: LeadRow, history: HistoryRow[] = []) {
  const temperature =
    row.temperature === "quente" ||
    row.temperature === "morno" ||
    row.temperature === "frio"
      ? row.temperature
      : undefined;
  return {
    id: row.id,
    brokerEmail: row.broker_email,
    name: row.name,
    phone: row.phone,
    source: row.source,
    tags: safeJson(row.tags_json, [] as unknown[]),
    location: row.location ?? undefined,
    interest: row.interest ?? undefined,
    value: row.value_label ?? undefined,
    note: row.note ?? undefined,
    temperature,
    columnId: row.column_id,
    history: history.map((h) => ({
      id: h.id,
      at: h.at,
      kind: h.kind,
      summary: h.summary,
      propertyId: h.property_id ?? undefined,
      propertyName: h.property_name ?? undefined,
      tabId: h.tab_id ?? undefined,
      seconds: h.seconds ?? undefined,
    })),
  };
}

function clipPaymentText(value: unknown): string {
  return typeof value === "string" ? value.trim().slice(0, 160) : "";
}

type PaymentInput = {
  dados: string;
  entrada: string;
  mensais: string;
  reforcos: string;
  valorFinal: string;
};

function readPayment(raw: unknown): PaymentInput | null {
  if (!raw || typeof raw !== "object") return null;
  const data = raw as Record<string, unknown>;
  return {
    dados: clipPaymentText(data.dados),
    entrada: clipPaymentText(data.entrada),
    mensais: clipPaymentText(data.mensais),
    reforcos: clipPaymentText(data.reforcos),
    valorFinal: clipPaymentText(data.valorFinal),
  };
}

function vitrineJsonWithPayment(
  payment: PaymentInput,
  previousRaw?: string | null,
): string {
  const previous =
    previousRaw && previousRaw.trim()
      ? (safeJson(previousRaw, {}) as Record<string, unknown>)
      : {};
  const keep = (key: string, fallback: string) => {
    const value = previous[key];
    return typeof value === "string" && value.trim() ? value.trim() : fallback;
  };
  return JSON.stringify({
    suites: keep("suites", "3"),
    vagas: keep("vagas", "2"),
    areaM2: keep("areaM2", "120"),
    semestrais: keep("semestrais", "R$ 45 mil"),
    entrada: payment.entrada,
    mensais: payment.mensais,
    dados: payment.dados,
    reforcos: payment.reforcos,
    valorFinal: payment.valorFinal,
    paymentSet: true,
  });
}

function normalizeVitrineInfo(raw: unknown) {
  const defaults = {
    suites: "3",
    vagas: "2",
    areaM2: "120",
    entrada: "R$ 250 mil",
    mensais: "R$ 8.900",
    semestrais: "R$ 45 mil",
  };
  const data =
    raw && typeof raw === "object" ? (raw as Record<string, unknown>) : {};
  const paymentSet = data.paymentSet === true;
  const pick = (key: keyof typeof defaults) => {
    const value = data[key];
    return typeof value === "string" && value.trim()
      ? value.trim()
      : defaults[key];
  };
  return {
    suites: pick("suites"),
    vagas: pick("vagas"),
    areaM2: pick("areaM2"),
    entrada: paymentSet ? clipPaymentText(data.entrada) : pick("entrada"),
    mensais: paymentSet ? clipPaymentText(data.mensais) : pick("mensais"),
    semestrais: pick("semestrais"),
    dados: clipPaymentText(data.dados),
    reforcos: clipPaymentText(data.reforcos),
    valorFinal: clipPaymentText(data.valorFinal),
    paymentSet,
  };
}

function mapProperty(row: PropertyRow) {
  const teaser = row.teaser_video?.trim() || undefined;
  return {
    id: row.id,
    name: row.name,
    zone: row.zone,
    image: row.image,
    tabs: safeJson(row.tabs_json, [] as unknown[]),
    sortOrder: Number(row.sort_order ?? 0),
    teaserVideo: teaser || undefined,
    vitrine: normalizeVitrineInfo(safeJson(row.vitrine_json ?? "{}", {})),
  };
}

function mapVitrine(row: VitrineRow) {
  const propertyIds = safeJson(row.property_ids_json ?? "null", null as string[] | null);
  return {
    token: row.token,
    brokerEmail: row.broker_email,
    brokerPhone: row.broker_phone,
    leadId: row.lead_id,
    leadName: row.lead_name,
    zone: row.zone ?? undefined,
    createdAt: row.created_at,
    openedAt: row.opened_at ?? undefined,
    propertyIds: Array.isArray(propertyIds)
      ? propertyIds.filter((id): id is string => typeof id === "string" && Boolean(id.trim()))
      : undefined,
  };
}

function mapAgenda(row: AgendaRow) {
  return {
    id: row.id,
    brokerEmail: row.broker_email,
    leadId: row.lead_id,
    title: row.title,
    phone: row.phone,
    campaign: row.campaign,
    startsAt: row.starts_at,
  };
}

function mapPresentation(row: PresentationRow) {
  return {
    token: row.token,
    propertyId: row.property_id,
    propertyName: row.property_name,
    leadId: row.lead_id,
    leadName: row.lead_name,
    brokerEmail: row.broker_email,
    brokerPhone: row.broker_phone,
    createdAt: row.created_at,
    openedAt: row.opened_at ?? undefined,
  };
}

async function requireUser(
  db: D1Database,
  request: Request,
): Promise<SessionUser | Response> {
  const user = await getSessionUser(db, request);
  if (!user) return bad("Faça login para continuar.", 401);
  return user;
}

function isGerente(user: SessionUser): boolean {
  return user.role === "gerente";
}

/** Corretor só vê o próprio CRM. Gerente, sem filtro, vê o time inteiro. */
function scopedBrokerEmail(
  user: SessionUser,
  requested: string | null | undefined,
): string | null {
  if (!isGerente(user)) return user.email;
  const email = requested?.trim().toLowerCase() ?? "";
  return email || null;
}

async function ownerEmailForWrite(
  db: D1Database,
  user: SessionUser,
  requested: string | null | undefined,
): Promise<string | Response> {
  if (!isGerente(user)) return user.email;
  const email = requested?.trim().toLowerCase() ?? "";
  if (!email) return user.email;
  const row = await db
    .prepare(`SELECT email FROM brokers WHERE email = ?`)
    .bind(email)
    .first<{ email: string }>();
  if (!row) return bad("Corretor não encontrado", 404);
  return row.email;
}

async function loadLeads(db: D1Database, user: SessionUser, brokerFilter?: string | null) {
  let sql = `SELECT id, broker_email, name, phone, source, tags_json, location, interest, value_label, note, temperature, column_id
             FROM leads`;
  const binds: string[] = [];

  if (isGerente(user)) {
    if (brokerFilter) {
      sql += ` WHERE broker_email = ?`;
      binds.push(brokerFilter.toLowerCase());
    }
  } else {
    sql += ` WHERE broker_email = ?`;
    binds.push(user.email);
  }
  sql += ` ORDER BY id DESC`;

  const stmt = db.prepare(sql);
  const leads = binds.length
    ? await stmt.bind(...binds).all<LeadRow>()
    : await stmt.all<LeadRow>();

  const history = await db
    .prepare(
      `SELECT id, lead_id, at, kind, summary, property_id, property_name, tab_id, seconds
       FROM lead_history ORDER BY at DESC`,
    )
    .all<HistoryRow>();
  const byLead = new Map<number, HistoryRow[]>();
  for (const row of history.results ?? []) {
    const list = byLead.get(row.lead_id) ?? [];
    list.push(row);
    byLead.set(row.lead_id, list);
  }
  return (leads.results ?? []).map((row) => mapLead(row, byLead.get(row.id) ?? []));
}

async function assertLeadAccess(
  db: D1Database,
  user: SessionUser,
  leadId: number,
): Promise<LeadRow | Response> {
  const row = await db
    .prepare(
      `SELECT id, broker_email, name, phone, source, tags_json, location, interest, value_label, note, temperature, column_id
       FROM leads WHERE id = ?`,
    )
    .bind(leadId)
    .first<LeadRow>();
  if (!row) return bad("Lead não encontrado", 404);
  if (!isGerente(user) && row.broker_email !== user.email) {
    return bad("Sem permissão para este lead.", 403);
  }
  return row;
}

export const onRequest: PagesFunction<Env> = async (context) => {
  const { request, env, params } = context;
  if (!env.DB) {
    return bad(
      "Banco D1 não configurado. Crie o banco e faça o bind DB no projeto Pages.",
      503,
    );
  }

  if (request.method === "OPTIONS") {
    return json({ ok: true });
  }

  const segments = Array.isArray(params.path)
    ? params.path
    : params.path
      ? [params.path]
      : [];
  const [resource, id, action] = segments;
  const db = env.DB;
  const url = new URL(request.url);
  const secureCookie = url.protocol === "https:";

  try {
    await ensureGerenteBootstrap(db, env);

    if (resource === "health" && request.method === "GET") {
      return json({ ok: true });
    }

    // ——— Auth ———
    if (resource === "auth") {
      if (id === "me" && request.method === "GET") {
        const user = await getSessionUser(db, request);
        if (!user) return bad("Não autenticado", 401);
        return json({ user });
      }

      if (id === "logout" && request.method === "POST") {
        const token = (await getSessionUser(db, request))
          ? // delete by cookie token
            null
          : null;
        void token;
        const cookies = request.headers.get("cookie") ?? "";
        const match = /beiramar_session=([^;]+)/.exec(cookies);
        if (match?.[1]) {
          await db
            .prepare(`DELETE FROM sessions WHERE token = ?`)
            .bind(decodeURIComponent(match[1]))
            .run();
        }
        return json({ ok: true }, 200, {
          "set-cookie": clearSessionCookie(secureCookie),
        });
      }

      if (id === "login" && request.method === "POST") {
        const body = await readJson<{ email?: string; password?: string }>(
          request,
        );
        const email = body?.email?.trim().toLowerCase();
        const password = body?.password ?? "";
        if (!email || !password) return bad("Informe e-mail e senha.");

        const row = await db
          .prepare(
            `SELECT email, first_name, last_name, phone, password_hash, role,
                    photo_data, photo_mime, personality, can_create_property,
                    invite_token, invite_expires_at
             FROM brokers WHERE email = ?`,
          )
          .bind(email)
          .first<BrokerRow>();
        if (!row?.password_hash) {
          return bad("E-mail ou senha incorretos.", 401);
        }
        if (row.role === "gerente") {
          return bad(
            "Administradores entram pelo login admin em /admin/login.",
            403,
          );
        }
        const ok = await verifyPassword(password, row.password_hash);
        if (!ok) return bad("E-mail ou senha incorretos.", 401);

        const token = newToken();
        const expires = sessionExpiry();
        await db
          .prepare(
            `INSERT INTO sessions (token, broker_email, expires_at, created_at)
             VALUES (?, ?, ?, ?)`,
          )
          .bind(token, email, expires.toISOString(), new Date().toISOString())
          .run();

        return json(
          { user: mapBroker(row) },
          200,
          { "set-cookie": sessionCookie(token, expires, secureCookie) },
        );
      }

      if (id === "signup" && request.method === "POST") {
        // Cadastro público fechado: corretor entra só pelo convite do admin.
        return bad(
          "Cadastro aberto desativado. Peça ao administrador o link de acesso.",
          403,
        );
      }
    }

    // ——— Admin (cadastro/login separados do corretor) ———
    if (resource === "admin") {
      if (id === "signup" && request.method === "POST") {
        // Bootstrap único: só cria admin se ainda não existir nenhum com senha.
        const activeAdmin = await db
          .prepare(
            `SELECT email FROM brokers
             WHERE role = 'gerente' AND password_hash != ''
             LIMIT 1`,
          )
          .first<{ email: string }>();
        if (activeAdmin) {
          return bad(
            "Já existe um administrador. Use o login admin.",
            409,
          );
        }

        const body = await readJson<{
          firstName?: string;
          lastName?: string;
          email?: string;
          phone?: string;
          password?: string;
        }>(request);
        const email = body?.email?.trim().toLowerCase();
        const password = body?.password ?? "";
        const firstName = body?.firstName?.trim() ?? "";
        const lastName = body?.lastName?.trim() ?? "";
        const phone = body?.phone?.trim() ?? "";
        if (!email || !password || !firstName) {
          return bad("Preencha nome, e-mail e senha do administrador.");
        }
        if (password.length < 6) {
          return bad("A senha precisa ter pelo menos 6 caracteres.");
        }

        const existing = await db
          .prepare(
            `SELECT email, first_name, last_name, phone, password_hash, role,
                    photo_data, photo_mime, personality, can_create_property,
                    invite_token, invite_expires_at
             FROM brokers WHERE email = ?`,
          )
          .bind(email)
          .first<BrokerRow>();

        if (existing && existing.role === "corretor") {
          return bad(
            "Este e-mail já está cadastrado como corretor. Use outro e-mail.",
            409,
          );
        }
        if (existing?.password_hash && existing.role === "gerente") {
          return bad(
            "Já existe um administrador. Use o login admin.",
            409,
          );
        }

        const passwordHash = await hashPassword(password);
        const updatedAt = new Date().toISOString();
        if (existing) {
          // Conta gerente sem senha (bootstrap incompleto): completa uma vez.
          await db
            .prepare(
              `UPDATE brokers
               SET first_name = ?, last_name = ?, phone = ?, password_hash = ?,
                   role = 'gerente', can_create_property = 1,
                   invite_token = NULL, invite_expires_at = NULL, updated_at = ?
               WHERE email = ? AND (password_hash = '' OR password_hash IS NULL)`,
            )
            .bind(firstName, lastName, phone, passwordHash, updatedAt, email)
            .run();
        } else {
          await db
            .prepare(
              `INSERT INTO brokers (
                 email, first_name, last_name, phone, password_hash, role,
                 can_create_property, updated_at
               ) VALUES (?, ?, ?, ?, ?, 'gerente', 1, ?)`,
            )
            .bind(email, firstName, lastName, phone, passwordHash, updatedAt)
            .run();
        }

        // Confirma que não surgiu outro admin nesse meio-tempo e que a senha foi gravada.
        const row = await db
          .prepare(
            `SELECT email, first_name, last_name, phone, password_hash, role,
                    photo_data, photo_mime, personality, can_create_property,
                    invite_token, invite_expires_at
             FROM brokers WHERE email = ?`,
          )
          .bind(email)
          .first<BrokerRow>();
        if (!row?.password_hash || row.role !== "gerente") {
          return bad("Não foi possível criar o administrador.", 500);
        }

        const token = newToken();
        const expires = sessionExpiry();
        await db
          .prepare(
            `INSERT INTO sessions (token, broker_email, expires_at, created_at)
             VALUES (?, ?, ?, ?)`,
          )
          .bind(token, email, expires.toISOString(), updatedAt)
          .run();

        return json(
          { user: mapBroker(row) },
          201,
          { "set-cookie": sessionCookie(token, expires, secureCookie) },
        );
      }

      if (id === "login" && request.method === "POST") {
        const body = await readJson<{ email?: string; password?: string }>(
          request,
        );
        const email = body?.email?.trim().toLowerCase();
        const password = body?.password ?? "";
        if (!email || !password) return bad("Informe e-mail e senha.");

        const row = await db
          .prepare(
            `SELECT email, first_name, last_name, phone, password_hash, role,
                    photo_data, photo_mime, personality, can_create_property,
                    invite_token, invite_expires_at
             FROM brokers WHERE email = ?`,
          )
          .bind(email)
          .first<BrokerRow>();
        if (!row?.password_hash || row.role !== "gerente") {
          return bad("E-mail ou senha incorretos.", 401);
        }
        const ok = await verifyPassword(password, row.password_hash);
        if (!ok) return bad("E-mail ou senha incorretos.", 401);

        const token = newToken();
        const expires = sessionExpiry();
        await db
          .prepare(
            `INSERT INTO sessions (token, broker_email, expires_at, created_at)
             VALUES (?, ?, ?, ?)`,
          )
          .bind(token, email, expires.toISOString(), new Date().toISOString())
          .run();

        return json(
          { user: mapBroker(row) },
          200,
          { "set-cookie": sessionCookie(token, expires, secureCookie) },
        );
      }

      if (id === "stats" && request.method === "GET") {
        const user = await requireUser(db, request);
        if (user instanceof Response) return user;
        if (!isGerente(user)) return bad("Só o administrador pode ver estes dados.", 403);

        const periodRaw = (url.searchParams.get("periodo") || "hoje").trim();
        const period =
          periodRaw === "hoje" ||
          periodRaw === "amanha" ||
          periodRaw === "7" ||
          periodRaw === "30" ||
          periodRaw === "60"
            ? periodRaw
            : "hoje";

        const dayFmt = new Intl.DateTimeFormat("en-CA", {
          timeZone: "America/Sao_Paulo",
          year: "numeric",
          month: "2-digit",
          day: "2-digit",
        });
        const todayStr = dayFmt.format(new Date());
        const addDaysStr = (isoDay: string, days: number) => {
          const [y, m, d] = isoDay.split("-").map(Number);
          const dt = new Date(Date.UTC(y, m - 1, d + days));
          return dt.toISOString().slice(0, 10);
        };

        const brokers = await db
          .prepare(
            `SELECT email, first_name, last_name FROM brokers
             WHERE role = 'corretor'
             ORDER BY first_name ASC`,
          )
          .all<{ email: string; first_name: string; last_name: string }>();

        const leads = await db
          .prepare(
            `SELECT id, broker_email AS email, created_at AS createdAt
             FROM leads`,
          )
          .all<{ id: number; email: string; createdAt: string }>();
        const impulsos = await db
          .prepare(
            `SELECT id, broker_email AS email, lead_id AS leadId, starts_at AS startsAt
             FROM impulsos`,
          )
          .all<{
            id: string;
            email: string;
            leadId: number | null;
            startsAt: string;
          }>();
        const presentations = await db
          .prepare(
            `SELECT token, broker_email AS email, created_at AS createdAt
             FROM presentations`,
          )
          .all<{ token: string; email: string; createdAt: string }>();
        const vitrines = await db
          .prepare(
            `SELECT token, broker_email AS email, created_at AS createdAt
             FROM vitrines`,
          )
          .all<{ token: string; email: string; createdAt: string }>();

        const leadRows = leads.results ?? [];
        const impulsoRows = impulsos.results ?? [];
        const presentationRows = presentations.results ?? [];
        const vitrineRows = vitrines.results ?? [];
        const brokerRows = brokers.results ?? [];

        const upcomingByLead = new Map<number, string>();
        for (const row of impulsoRows) {
          if (typeof row.leadId !== "number") continue;
          if (row.startsAt < `${todayStr}T00:00:00.000-03:00`) continue;
          const current = upcomingByLead.get(row.leadId);
          if (!current || row.startsAt < current) {
            upcomingByLead.set(row.leadId, row.startsAt);
          }
        }

        const windowFor = (p: string) => {
          const startDay =
            p === "amanha" ? addDaysStr(todayStr, 1) : todayStr;
          const endDay =
            p === "hoje" || p === "amanha"
              ? startDay
              : addDaysStr(
                  todayStr,
                  p === "7" ? 7 : p === "30" ? 30 : 60,
                );
          return {
            startDay,
            endDay,
            startIso: `${startDay}T00:00:00.000-03:00`,
            endIso: `${endDay}T23:59:59.999-03:00`,
          };
        };

        const computeForPeriod = (p: string) => {
          const { startDay, endDay, startIso, endIso } = windowFor(p);
          const inWindow = (iso: string) => {
            const t = new Date(iso).getTime();
            if (Number.isNaN(t)) return false;
            return t >= new Date(startIso).getTime() && t <= new Date(endIso).getTime();
          };
          const leadVisible = (leadId: number) => {
            const next = upcomingByLead.get(leadId);
            if (!next) return p === "hoje";
            return inWindow(next);
          };
          const byBroker = brokerRows.map((b) => {
            const email = b.email;
            const name = `${b.first_name} ${b.last_name}`.trim() || email;
            const novosClientes = leadRows.filter(
              (lead) => lead.email === email && leadVisible(lead.id),
            ).length;
            const impulsosGerados = impulsoRows.filter(
              (row) => row.email === email && inWindow(row.startsAt),
            ).length;
            const linksRastreaveis =
              presentationRows.filter(
                (row) => row.email === email && inWindow(row.createdAt),
              ).length +
              vitrineRows.filter(
                (row) => row.email === email && inWindow(row.createdAt),
              ).length;
            return {
              email,
              name,
              novosClientes,
              impulsosGerados,
              linksRastreaveis,
            };
          });
          const novosClientes = leadRows.filter((lead) =>
            leadVisible(lead.id),
          ).length;
          const impulsosGerados = impulsoRows.filter((row) =>
            inWindow(row.startsAt),
          ).length;
          const linksRastreaveis =
            presentationRows.filter((row) => inWindow(row.createdAt)).length +
            vitrineRows.filter((row) => inWindow(row.createdAt)).length;
          return {
            startDay,
            endDay,
            byBroker,
            totals: { novosClientes, impulsosGerados, linksRastreaveis },
          };
        };

        const selected = computeForPeriod(period);
        const evolutionPeriods = [
          { id: "hoje", label: "Dia" },
          { id: "7", label: "7 dias" },
          { id: "30", label: "30 dias" },
          { id: "60", label: "60 dias" },
        ] as const;
        const computed = Object.fromEntries(
          evolutionPeriods.map((item) => [item.id, computeForPeriod(item.id)]),
        ) as Record<
          string,
          ReturnType<typeof computeForPeriod>
        >;
        const evolution = brokerRows.map((b) => {
          const email = b.email;
          const name = `${b.first_name} ${b.last_name}`.trim() || email;
          return {
            email,
            name,
            points: evolutionPeriods.map((item) => {
              const row = computed[item.id].byBroker.find(
                (broker) => broker.email === email,
              );
              return {
                period: item.id,
                label: item.label,
                novosClientes: row?.novosClientes ?? 0,
                impulsosGerados: row?.impulsosGerados ?? 0,
                linksRastreaveis: row?.linksRastreaveis ?? 0,
              };
            }),
          };
        });

        const { novosClientes, impulsosGerados, linksRastreaveis } =
          selected.totals;
        const peak = Math.max(novosClientes, impulsosGerados, linksRastreaveis, 1);
        const pct = (n: number) => Math.round((n / peak) * 100);

        return json({
          period,
          startDay: selected.startDay,
          endDay: selected.endDay,
          indicators: {
            novosClientes: { count: novosClientes, percent: pct(novosClientes) },
            impulsosGerados: {
              count: impulsosGerados,
              percent: pct(impulsosGerados),
            },
            linksRastreaveis: {
              count: linksRastreaveis,
              percent: pct(linksRastreaveis),
            },
          },
          byBroker: selected.byBroker,
          evolution,
        });
      }
    }

    // ——— Perfil do corretor logado ———
    if (resource === "profile") {
      if (id === "photo" && request.method === "GET") {
        const user = await requireUser(db, request);
        if (user instanceof Response) return user;
        const requested = url.searchParams.get("v")?.trim().toLowerCase() ?? "";
        const email =
          isGerente(user) && requested.includes("@") ? requested : user.email;
        const row = await db
          .prepare(
            `SELECT photo_data, photo_mime FROM brokers WHERE email = ?`,
          )
          .bind(email)
          .first<{ photo_data: string | null; photo_mime: string | null }>();
        if (!row?.photo_data || !row.photo_mime) {
          return bad("Foto não encontrada", 404);
        }
        const binary = Uint8Array.from(atob(row.photo_data), (c) =>
          c.charCodeAt(0),
        );
        return new Response(binary, {
          status: 200,
          headers: {
            "content-type": row.photo_mime,
            "cache-control": "private, max-age=60",
          },
        });
      }

      if (request.method === "PATCH" && !id) {
        const user = await requireUser(db, request);
        if (user instanceof Response) return user;
        const body = await readJson<{
          firstName?: string;
          phone?: string;
          personality?: string;
          photoData?: string | null;
          photoMime?: string | null;
        }>(request);

        const firstName = body?.firstName?.trim() ?? "";
        const phone = body?.phone?.trim() ?? "";
        const personality = body?.personality?.trim() ?? "";
        if (!firstName) return bad("Informe o nome.");
        if (!phone) return bad("Informe o telefone.");

        const updatedAt = new Date().toISOString();
        const clearPhoto = body?.photoData === null;
        const nextPhoto =
          typeof body?.photoData === "string" && body.photoData.trim()
            ? body.photoData.trim()
            : null;
        const nextMime =
          typeof body?.photoMime === "string" && body.photoMime.trim()
            ? body.photoMime.trim()
            : null;

        if (clearPhoto) {
          await db
            .prepare(
              `UPDATE brokers
               SET first_name = ?, last_name = '', phone = ?, personality = ?,
                   photo_data = NULL, photo_mime = NULL, updated_at = ?
               WHERE email = ?`,
            )
            .bind(firstName, phone, personality, updatedAt, user.email)
            .run();
        } else if (nextPhoto && nextMime) {
          await db
            .prepare(
              `UPDATE brokers
               SET first_name = ?, last_name = '', phone = ?, personality = ?,
                   photo_data = ?, photo_mime = ?, updated_at = ?
               WHERE email = ?`,
            )
            .bind(
              firstName,
              phone,
              personality,
              nextPhoto,
              nextMime,
              updatedAt,
              user.email,
            )
            .run();
        } else {
          await db
            .prepare(
              `UPDATE brokers
               SET first_name = ?, last_name = '', phone = ?, personality = ?, updated_at = ?
               WHERE email = ?`,
            )
            .bind(firstName, phone, personality, updatedAt, user.email)
            .run();
        }

        const row = await db
          .prepare(
            `SELECT email, first_name, last_name, phone, password_hash, role,
                    photo_data, photo_mime, personality, can_create_property,
                    invite_token, invite_expires_at
             FROM brokers WHERE email = ?`,
          )
          .bind(user.email)
          .first<BrokerRow>();
        if (!row) return bad("Corretor não encontrado", 404);
        return json({ user: mapBroker(row) });
      }
    }

    // ——— Brokers (admin cadastra e controla corretores) ———
    if (resource === "brokers") {
      const mapAdminBroker = (row: BrokerRow, origin: string) => {
        const mapped = mapBroker(row);
        const now = new Date().toISOString();
        const hasInvite =
          Boolean(row.invite_token) &&
          (!row.invite_expires_at || row.invite_expires_at > now);
        return {
          ...mapped,
          invitePending: !row.password_hash,
          accessUrl:
            hasInvite && row.invite_token
              ? `${origin}/acesso/${row.invite_token}`
              : undefined,
        };
      };

      if (request.method === "GET" && !id) {
        const user = await requireUser(db, request);
        if (user instanceof Response) return user;
        if (!isGerente(user)) {
          return bad("Só o administrador pode listar corretores.", 403);
        }
        const rows = await db
          .prepare(
            `SELECT email, first_name, last_name, phone, password_hash, role,
                    photo_data, photo_mime, personality, can_create_property,
                    invite_token, invite_expires_at
             FROM brokers
             WHERE role = 'corretor'
             ORDER BY first_name ASC`,
          )
          .all<BrokerRow>();
        return json(
          (rows.results ?? []).map((row) => mapAdminBroker(row, url.origin)),
        );
      }

      if (request.method === "POST" && !id) {
        const user = await requireUser(db, request);
        if (user instanceof Response) return user;
        if (!isGerente(user)) {
          return bad("Só o administrador pode cadastrar corretores.", 403);
        }
        const body = await readJson<{
          firstName?: string;
          lastName?: string;
          email?: string;
          phone?: string;
          password?: string;
          canCreateProperty?: boolean;
        }>(request);
        const email = body?.email?.trim().toLowerCase();
        const firstName = body?.firstName?.trim() ?? "";
        const lastName = body?.lastName?.trim() ?? "";
        const phone = body?.phone?.trim() ?? "";
        const password = body?.password ?? "";
        const canCreate =
          body?.canCreateProperty === undefined
            ? true
            : Boolean(body.canCreateProperty);
        if (!email || !firstName || !phone || !password) {
          return bad("Preencha nome, telefone, e-mail e senha do corretor.");
        }
        if (password.length < 6) {
          return bad("A senha precisa ter pelo menos 6 caracteres.");
        }
        const existing = await db
          .prepare(`SELECT email FROM brokers WHERE email = ?`)
          .bind(email)
          .first();
        if (existing) return bad("Este e-mail já está cadastrado.", 409);

        const inviteToken = newToken();
        const inviteExpires = new Date();
        inviteExpires.setDate(inviteExpires.getDate() + 14);
        const updatedAt = new Date().toISOString();
        const passwordHash = await hashPassword(password);
        await db
          .prepare(
            `INSERT INTO brokers (
               email, first_name, last_name, phone, password_hash, role,
               can_create_property, invite_token, invite_expires_at, updated_at
             ) VALUES (?, ?, ?, ?, ?, 'corretor', ?, ?, ?, ?)`,
          )
          .bind(
            email,
            firstName,
            lastName,
            phone,
            passwordHash,
            canCreate ? 1 : 0,
            inviteToken,
            inviteExpires.toISOString(),
            updatedAt,
          )
          .run();

        const row = await db
          .prepare(
            `SELECT email, first_name, last_name, phone, password_hash, role,
                    photo_data, photo_mime, personality, can_create_property,
                    invite_token, invite_expires_at
             FROM brokers WHERE email = ?`,
          )
          .bind(email)
          .first<BrokerRow>();
        if (!row) return bad("Não foi possível cadastrar o corretor.", 500);
        const broker = mapAdminBroker(row, url.origin);
        return json(
          {
            broker,
            accessUrl: broker.accessUrl,
            login: email,
            password,
          },
          201,
        );
      }

      if (request.method === "PATCH" && id && !action) {
        const user = await requireUser(db, request);
        if (user instanceof Response) return user;
        if (!isGerente(user)) {
          return bad("Só o administrador pode alterar corretores.", 403);
        }
        const email = decodeURIComponent(id).trim().toLowerCase();
        const body = await readJson<{
          firstName?: string;
          lastName?: string;
          phone?: string;
          canCreateProperty?: boolean;
        }>(request);
        const existing = await db
          .prepare(
            `SELECT email, first_name, last_name, phone, can_create_property, role
             FROM brokers WHERE email = ?`,
          )
          .bind(email)
          .first<{
            email: string;
            first_name: string;
            last_name: string;
            phone: string;
            can_create_property: number;
            role: string;
          }>();
        if (!existing || existing.role !== "corretor") {
          return bad("Corretor não encontrado.", 404);
        }

        const firstName =
          body?.firstName !== undefined
            ? body.firstName.trim()
            : existing.first_name;
        const lastName =
          body?.lastName !== undefined
            ? body.lastName.trim()
            : existing.last_name;
        const phone =
          body?.phone !== undefined ? body.phone.trim() : existing.phone;
        const canCreate =
          typeof body?.canCreateProperty === "boolean"
            ? body.canCreateProperty
            : Boolean(existing.can_create_property);

        if (!firstName || !phone) {
          return bad("Preencha nome e telefone do corretor.");
        }
        if (
          body?.firstName === undefined &&
          body?.lastName === undefined &&
          body?.phone === undefined &&
          typeof body?.canCreateProperty !== "boolean"
        ) {
          return bad("Informe os dados para atualizar o corretor.");
        }

        await db
          .prepare(
            `UPDATE brokers
             SET first_name = ?, last_name = ?, phone = ?,
                 can_create_property = ?, updated_at = ?
             WHERE email = ?`,
          )
          .bind(
            firstName,
            lastName,
            phone,
            canCreate ? 1 : 0,
            new Date().toISOString(),
            email,
          )
          .run();
        const row = await db
          .prepare(
            `SELECT email, first_name, last_name, phone, password_hash, role,
                    photo_data, photo_mime, personality, can_create_property,
                    invite_token, invite_expires_at
             FROM brokers WHERE email = ?`,
          )
          .bind(email)
          .first<BrokerRow>();
        if (!row) return bad("Corretor não encontrado.", 404);
        return json({ broker: mapAdminBroker(row, url.origin) });
      }

      if (request.method === "DELETE" && id && !action) {
        const user = await requireUser(db, request);
        if (user instanceof Response) return user;
        if (!isGerente(user)) {
          return bad("Só o administrador pode apagar corretores.", 403);
        }
        const email = decodeURIComponent(id).trim().toLowerCase();
        const existing = await db
          .prepare(`SELECT email, role FROM brokers WHERE email = ?`)
          .bind(email)
          .first<{ email: string; role: string }>();
        if (!existing) return bad("Corretor não encontrado.", 404);
        if (existing.role !== "corretor") {
          return bad("A conta do administrador não pode ser apagada.", 403);
        }

        await db
          .prepare(`DELETE FROM sessions WHERE broker_email = ?`)
          .bind(email)
          .run();
        await db
          .prepare(`DELETE FROM push_subscriptions WHERE broker_email = ?`)
          .bind(email)
          .run();
        await db
          .prepare(`DELETE FROM notification_outbox WHERE broker_email = ?`)
          .bind(email)
          .run();
        await db.prepare(`DELETE FROM brokers WHERE email = ?`).bind(email).run();
        return json({ ok: true });
      }

      if (request.method === "POST" && id && action === "invite") {
        const user = await requireUser(db, request);
        if (user instanceof Response) return user;
        if (!isGerente(user)) {
          return bad("Só o administrador pode enviar o link de acesso.", 403);
        }
        const email = decodeURIComponent(id).trim().toLowerCase();
        const existing = await db
          .prepare(
            `SELECT email, role FROM brokers WHERE email = ?`,
          )
          .bind(email)
          .first<{ email: string; role: string }>();
        if (!existing || existing.role !== "corretor") {
          return bad("Corretor não encontrado.", 404);
        }
        const inviteToken = newToken();
        const inviteExpires = new Date();
        inviteExpires.setDate(inviteExpires.getDate() + 14);
        const temporaryPassword = generateTemporaryPassword();
        const passwordHash = await hashPassword(temporaryPassword);
        await db
          .prepare(
            `UPDATE brokers
             SET invite_token = ?, invite_expires_at = ?, password_hash = ?,
                 updated_at = ?
             WHERE email = ?`,
          )
          .bind(
            inviteToken,
            inviteExpires.toISOString(),
            passwordHash,
            new Date().toISOString(),
            email,
          )
          .run();
        const row = await db
          .prepare(
            `SELECT email, first_name, last_name, phone, password_hash, role,
                    photo_data, photo_mime, personality, can_create_property,
                    invite_token, invite_expires_at
             FROM brokers WHERE email = ?`,
          )
          .bind(email)
          .first<BrokerRow>();
        if (!row) return bad("Corretor não encontrado.", 404);
        const broker = mapAdminBroker(row, url.origin);
        return json({
          broker,
          accessUrl:
            broker.accessUrl ?? `${url.origin}/acesso/${inviteToken}`,
          login: email,
          password: temporaryPassword,
        });
      }
    }

    // ——— Convite de acesso do corretor ———
    if (resource === "invite" && id) {
      if (request.method === "GET") {
        const row = await db
          .prepare(
            `SELECT email, first_name, last_name, phone, password_hash, role,
                    invite_token, invite_expires_at
             FROM brokers WHERE invite_token = ?`,
          )
          .bind(id)
          .first<BrokerRow>();
        if (!row || row.role !== "corretor") {
          return bad("Link de acesso inválido ou expirado.", 404);
        }
        if (
          row.invite_expires_at &&
          row.invite_expires_at < new Date().toISOString()
        ) {
          return bad("Este link de acesso expirou. Peça um novo ao administrador.", 410);
        }
        return json({
          email: row.email,
          firstName: row.first_name,
          lastName: row.last_name,
        });
      }

      if (request.method === "POST") {
        const body = await readJson<{ email?: string; password?: string }>(
          request,
        );
        const email = body?.email?.trim().toLowerCase() ?? "";
        const password = body?.password ?? "";
        if (!email || !password) {
          return bad("Confirme o login e a senha enviados pelo administrador.");
        }
        const row = await db
          .prepare(
            `SELECT email, first_name, last_name, phone, password_hash, role,
                    photo_data, photo_mime, personality, can_create_property,
                    invite_token, invite_expires_at
             FROM brokers WHERE invite_token = ?`,
          )
          .bind(id)
          .first<BrokerRow>();
        if (!row || row.role !== "corretor") {
          return bad("Link de acesso inválido ou expirado.", 404);
        }
        if (
          row.invite_expires_at &&
          row.invite_expires_at < new Date().toISOString()
        ) {
          return bad("Este link de acesso expirou. Peça um novo ao administrador.", 410);
        }
        if (row.email !== email) {
          return bad("Confirme o login enviado pelo administrador.", 401);
        }
        if (!row.password_hash) {
          return bad(
            "Este acesso ainda não tem senha. Peça um novo cadastro ao administrador.",
            401,
          );
        }
        const ok = await verifyPassword(password, row.password_hash);
        if (!ok) return bad("Login ou senha incorretos.", 401);

        const token = newToken();
        const expires = sessionExpiry();
        const updatedAt = new Date().toISOString();
        await db
          .prepare(
            `INSERT INTO sessions (token, broker_email, expires_at, created_at)
             VALUES (?, ?, ?, ?)`,
          )
          .bind(token, row.email, expires.toISOString(), updatedAt)
          .run();

        return json(
          { user: mapBroker(row) },
          200,
          { "set-cookie": sessionCookie(token, expires, secureCookie) },
        );
      }
    }

    // ——— Property media (R2 / disco local do demo; só o endereço vai no D1) ———
    if (resource === "media") {
      if (id === "uploads") {
        const user = await requireUser(db, request);
        if (user instanceof Response) return user;
        if (!env.MEDIA) {
          return bad(
            "Armazenamento de mídia não configurado. Contate o suporte.",
            503,
          );
        }
        return handleChunkedPropertyMedia(request, env.MEDIA, segments);
      }

      if (request.method === "POST" && !id) {
        const user = await requireUser(db, request);
        if (user instanceof Response) return user;
        if (!env.MEDIA) {
          return bad(
            "Armazenamento de mídia não configurado. Contate o suporte.",
            503,
          );
        }
        const form = await request.formData();
        const entry = form.get("file");
        if (!(entry instanceof File)) {
          return bad("Envie um arquivo de foto ou vídeo.");
        }
        const check = validatePropertyMediaFile(entry);
        if (!check.ok) return bad(check.message);
        const key = newMediaKey(entry);
        await env.MEDIA.put(key, await entry.arrayBuffer(), {
          httpMetadata: {
            contentType: entry.type || "application/octet-stream",
          },
          customMetadata: {
            originalName: (entry.name || "arquivo").slice(0, 180),
          },
        });
        return json({ url: `/api/media/${key}` }, 201);
      }

      if (
        (request.method === "GET" || request.method === "HEAD") &&
        id &&
        !action
      ) {
        if (!isMediaObjectKey(id) || !env.MEDIA) {
          return bad("Arquivo não encontrado.", 404);
        }
        // HEAD só devolve o tamanho. O vídeo da apresentação usa Range para
        // começar no primeiro pedaço, sem esperar o arquivo inteiro.
        if (request.method === "HEAD") {
          const head = await env.MEDIA.head(id);
          if (!head) return bad("Arquivo não encontrado.", 404);
          const headers = new Headers();
          head.writeHttpMetadata(headers);
          headers.set("etag", head.httpEtag);
          headers.set("content-length", String(head.size));
          headers.set("x-media-size", String(head.size));
          headers.set("accept-ranges", "bytes");
          headers.set("cache-control", "no-store");
          return new Response(null, { status: 200, headers });
        }
        return servePropertyMedia(request, env.MEDIA, id);
      }
    }

    // ——— Properties (catálogo compartilhado; leitura autenticada; cliente via apresentação) ———
    if (resource === "properties") {
      if (request.method === "GET" && !id) {
        const user = await requireUser(db, request);
        if (user instanceof Response) return user;
        const rows = await db
          .prepare(
            `SELECT id, name, zone, image, tabs_json, sort_order, teaser_video, vitrine_json
             FROM properties
             ORDER BY sort_order ASC, created_at ASC, id ASC`,
          )
          .all<PropertyRow>();
        return json((rows.results ?? []).map(mapProperty));
      }

      if (request.method === "GET" && id) {
        const user = await requireUser(db, request);
        if (user instanceof Response) return user;
        const row = await db
          .prepare(
            `SELECT id, name, zone, image, tabs_json, sort_order, teaser_video, vitrine_json
             FROM properties WHERE id = ?`,
          )
          .bind(id)
          .first<PropertyRow>();
        if (!row) return bad("Imóvel não encontrado", 404);
        return json(mapProperty(row));
      }

      if (request.method === "PUT" && id === "reorder") {
        const user = await requireUser(db, request);
        if (user instanceof Response) return user;
        if (!user.canCreateProperty) {
          return bad(
            "Seu acesso não permite reordenar imóveis. Fale com o administrador.",
            403,
          );
        }
        const body = await readJson<{
          zone?: string;
          orderedIds?: string[];
        }>(request);
        const zone = body?.zone;
        const orderedIds = body?.orderedIds;
        if (
          zone !== "frente-mar" &&
          zone !== "quadra-mar" &&
          zone !== "segunda-quadra"
        ) {
          return bad("Zona inválida.");
        }
        if (!Array.isArray(orderedIds) || orderedIds.length === 0) {
          return bad("Informe a nova ordem dos imóveis.");
        }
        if (orderedIds.some((item) => typeof item !== "string" || !item.trim())) {
          return bad("Ordem dos imóveis inválida.");
        }
        const unique = new Set(orderedIds);
        if (unique.size !== orderedIds.length) {
          return bad("Ordem dos imóveis inválida.");
        }
        const existing = await db
          .prepare(`SELECT id FROM properties WHERE zone = ?`)
          .bind(zone)
          .all<{ id: string }>();
        const existingIds = new Set((existing.results ?? []).map((row) => row.id));
        if (
          orderedIds.length !== existingIds.size ||
          orderedIds.some((item) => !existingIds.has(item))
        ) {
          return bad("A lista de imóveis não confere com esta zona.");
        }
        try {
          const statements = orderedIds.map((propertyId, index) =>
            db
              .prepare(
                `UPDATE properties SET sort_order = ? WHERE id = ? AND zone = ?`,
              )
              .bind(index, propertyId, zone),
          );
          await db.batch(statements);
        } catch (error) {
          return bad(friendlyServerError(error), 500);
        }
        const rows = await db
          .prepare(
            `SELECT id, name, zone, image, tabs_json, sort_order, teaser_video, vitrine_json
             FROM properties
             WHERE zone = ?
             ORDER BY sort_order ASC, created_at ASC, id ASC`,
          )
          .bind(zone)
          .all<PropertyRow>();
        return json((rows.results ?? []).map(mapProperty));
      }

      if (request.method === "POST" && !id) {
        const user = await requireUser(db, request);
        if (user instanceof Response) return user;
        if (!user.canCreateProperty) {
          return bad(
            "Seu acesso não permite cadastrar imóveis. Fale com o administrador.",
            403,
          );
        }
        const body = await readJson<{
          name?: string;
          zone?: string;
          image?: string;
          teaserVideo?: string | null;
          payment?: unknown;
          tabs?: Array<{
            id?: string;
            title?: string;
            text?: string;
            media?: { kind?: string; src?: string };
          }>;
        }>(request);
        if (!body?.name?.trim() || !body.zone || !body.image || !body.tabs) {
          return bad("Dados do imóvel incompletos");
        }
        if (body.image.startsWith("data:")) {
          return bad("Envie a foto de capa pelo campo de arquivo.");
        }
        if (!isPropertyMediaUrl(body.image) && !body.image.startsWith("/properties/")) {
          return bad(
            "Foto de capa inválida. Escolha novamente a imagem (máx. " +
              MAX_PROPERTY_MEDIA_LABEL +
              ").",
          );
        }
        const teaserVideo =
          typeof body.teaserVideo === "string" ? body.teaserVideo.trim() : "";
        if (teaserVideo) {
          if (teaserVideo.startsWith("data:")) {
            return bad("Envie o vídeo teaser pelo campo de arquivo.");
          }
          if (
            !isPropertyMediaUrl(teaserVideo) &&
            !teaserVideo.startsWith("/properties/")
          ) {
            return bad(
              "Vídeo teaser inválido. Escolha novamente o arquivo (máx. " +
                MAX_PROPERTY_MEDIA_LABEL +
                ").",
            );
          }
        }
        for (const tab of body.tabs) {
          const src = tab?.media?.src;
          if (!src) {
            return bad(
              `Falta a foto ou o vídeo${tab.title ? ` em ${tab.title}` : ""}.`,
            );
          }
          if (src.startsWith("data:")) {
            return bad(
              `Envie o arquivo pelo campo de ${tab.title || "cada etapa"}, sem conteúdo embutido.`,
            );
          }
          if (!isPropertyMediaUrl(src) && !src.startsWith("/properties/")) {
            return bad(
              `Arquivo inválido${tab.title ? ` em ${tab.title}` : ""}. Escolha outro (máx. ${MAX_PROPERTY_MEDIA_LABEL}).`,
            );
          }
        }
        const propertyId = `custom-${Date.now()}`;
        const createdAt = new Date().toISOString();
        const tabsJson = JSON.stringify(body.tabs);
        const nextOrderRow = await db
          .prepare(
            `SELECT COALESCE(MAX(sort_order), -1) + 1 AS next_order
             FROM properties WHERE zone = ?`,
          )
          .bind(body.zone)
          .first<{ next_order: number }>();
        const sortOrder = Number(nextOrderRow?.next_order ?? 0);
        const payment = readPayment(body.payment);
        const vitrineJson = payment
          ? vitrineJsonWithPayment(payment)
          : JSON.stringify({
              suites: "3",
              vagas: "2",
              areaM2: "120",
              entrada: "R$ 250 mil",
              mensais: "R$ 8.900",
              semestrais: "R$ 45 mil",
            });
        try {
          await db
            .prepare(
              `INSERT INTO properties (id, name, zone, image, tabs_json, created_at, sort_order, teaser_video, vitrine_json)
               VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`,
            )
            .bind(
              propertyId,
              body.name.trim(),
              body.zone,
              body.image,
              tabsJson,
              createdAt,
              sortOrder,
              teaserVideo || null,
              vitrineJson,
            )
            .run();
        } catch (error) {
          return bad(friendlyServerError(error), 500);
        }
        return json(
          mapProperty({
            id: propertyId,
            name: body.name.trim(),
            zone: body.zone,
            image: body.image,
            tabs_json: tabsJson,
            sort_order: sortOrder,
            teaser_video: teaserVideo || null,
            vitrine_json: vitrineJson,
          }),
          201,
        );
      }

      if (request.method === "PATCH" && id && id !== "reorder") {
        const user = await requireUser(db, request);
        if (user instanceof Response) return user;
        if (!user.canCreateProperty) {
          return bad(
            "Seu acesso não permite editar imóveis. Fale com o administrador.",
            403,
          );
        }
        const body = await readJson<{
          name?: string;
          image?: string;
          teaserVideo?: string | null;
          payment?: unknown;
          tabs?: Array<{
            id?: string;
            title?: string;
            text?: string;
            media?: { kind?: string; src?: string };
          }>;
        }>(request);
        if (!body?.name?.trim() || !body.image || !body.tabs?.length) {
          return bad("Dados do imóvel incompletos");
        }
        if (body.image.startsWith("data:")) {
          return bad("Envie a foto de capa pelo campo de arquivo.");
        }
        if (!isPropertyMediaUrl(body.image) && !body.image.startsWith("/properties/")) {
          return bad(
            "Foto de capa inválida. Escolha novamente a imagem (máx. " +
              MAX_PROPERTY_MEDIA_LABEL +
              ").",
          );
        }
        const teaserVideo =
          typeof body.teaserVideo === "string" ? body.teaserVideo.trim() : "";
        if (teaserVideo) {
          if (teaserVideo.startsWith("data:")) {
            return bad("Envie o vídeo teaser pelo campo de arquivo.");
          }
          if (
            !isPropertyMediaUrl(teaserVideo) &&
            !teaserVideo.startsWith("/properties/")
          ) {
            return bad(
              "Vídeo teaser inválido. Escolha novamente o arquivo (máx. " +
                MAX_PROPERTY_MEDIA_LABEL +
                ").",
            );
          }
        }
        for (const tab of body.tabs) {
          const src = tab?.media?.src;
          if (!src) {
            return bad(
              `Falta a foto ou o vídeo${tab.title ? ` em ${tab.title}` : ""}.`,
            );
          }
          if (src.startsWith("data:")) {
            return bad(
              `Envie o arquivo pelo campo de ${tab.title || "cada etapa"}, sem conteúdo embutido.`,
            );
          }
          if (!isPropertyMediaUrl(src) && !src.startsWith("/properties/")) {
            return bad(
              `Arquivo inválido${tab.title ? ` em ${tab.title}` : ""}. Escolha outro (máx. ${MAX_PROPERTY_MEDIA_LABEL}).`,
            );
          }
        }
        const tabsJson = JSON.stringify(body.tabs);
        const payment = readPayment(body.payment);
        let vitrineJson: string | null = null;
        if (payment) {
          const current = await db
            .prepare(`SELECT vitrine_json FROM properties WHERE id = ?`)
            .bind(id)
            .first<{ vitrine_json: string | null }>();
          vitrineJson = vitrineJsonWithPayment(payment, current?.vitrine_json);
        }
        try {
          if (vitrineJson) {
            await db
              .prepare(
                `UPDATE properties
                 SET name = ?, image = ?, tabs_json = ?, teaser_video = ?, vitrine_json = ?
                 WHERE id = ?`,
              )
              .bind(
                body.name.trim(),
                body.image,
                tabsJson,
                teaserVideo || null,
                vitrineJson,
                id,
              )
              .run();
          } else {
            await db
              .prepare(
                `UPDATE properties
                 SET name = ?, image = ?, tabs_json = ?, teaser_video = ?
                 WHERE id = ?`,
              )
              .bind(
                body.name.trim(),
                body.image,
                tabsJson,
                teaserVideo || null,
                id,
              )
              .run();
          }
        } catch (error) {
          return bad(friendlyServerError(error), 500);
        }
        const updated = await db
          .prepare(
            `SELECT id, name, zone, image, tabs_json, sort_order, teaser_video, vitrine_json
             FROM properties WHERE id = ?`,
          )
          .bind(id)
          .first<PropertyRow>();
        if (!updated) return bad("Imóvel não encontrado", 404);
        return json(mapProperty(updated));
      }
    }

    // ——— Leads ———
    if (resource === "leads") {
      if (request.method === "GET" && !id) {
        const user = await requireUser(db, request);
        if (user instanceof Response) return user;
        const broker = url.searchParams.get("broker");
        return json(await loadLeads(db, user, broker));
      }

      if (request.method === "POST" && !id) {
        const user = await requireUser(db, request);
        if (user instanceof Response) return user;
        const body = await readJson<{
          name?: string;
          phone?: string;
          campaign?: string;
          columnId?: string;
          brokerEmail?: string;
        }>(request);
        if (!body?.name?.trim() || !body.phone?.trim() || !body.campaign?.trim()) {
          return bad("Preencha nome, telefone e campanha");
        }
        const allowedColumns = new Set([
          "novos-leads",
          "em-atendimento",
          "follow-up",
          "buscar-opcoes",
          "call",
          "visita",
          "fechamento",
        ]);
        const columnId =
          body.columnId && allowedColumns.has(body.columnId)
            ? body.columnId
            : "novos-leads";
        const ownerEmail = await ownerEmailForWrite(db, user, body.brokerEmail);
        if (ownerEmail instanceof Response) return ownerEmail;
        const createdAt = new Date().toISOString();
        const result = await db
          .prepare(
            `INSERT INTO leads (broker_email, name, phone, source, tags_json, column_id, created_at)
             VALUES (?, ?, ?, ?, '[]', ?, ?)`,
          )
          .bind(
            ownerEmail,
            body.name.trim(),
            body.phone.trim(),
            body.campaign.trim(),
            columnId,
            createdAt,
          )
          .run();
        const leadId = Number(result.meta.last_row_id);
        return json(
          {
            id: leadId,
            brokerEmail: ownerEmail,
            name: body.name.trim(),
            phone: body.phone.trim(),
            source: body.campaign.trim(),
            tags: [],
            columnId,
            history: [],
          },
          201,
        );
      }

      if (request.method === "PATCH" && id && !action) {
        const user = await requireUser(db, request);
        if (user instanceof Response) return user;
        const leadId = Number(id);
        if (!Number.isFinite(leadId)) return bad("Lead inválido");
        const lead = await assertLeadAccess(db, user, leadId);
        if (lead instanceof Response) return lead;

        const body = await readJson<{
          note?: string;
          columnId?: string;
          temperature?: string | null;
        }>(request);
        if (
          body?.note === undefined &&
          body?.columnId === undefined &&
          body?.temperature === undefined
        ) {
          return bad("Nada para atualizar");
        }

        const allowedColumns = new Set([
          "novos-leads",
          "em-atendimento",
          "follow-up",
          "buscar-opcoes",
          "call",
          "visita",
          "fechamento",
        ]);
        const allowedTemperatures = new Set(["quente", "morno", "frio"]);

        if (body.note !== undefined) {
          await db
            .prepare(`UPDATE leads SET note = ? WHERE id = ?`)
            .bind(body.note.trim() || null, leadId)
            .run();
        }

        if (body.columnId !== undefined) {
          if (!allowedColumns.has(body.columnId)) {
            return bad("Etapa inválida");
          }
          await db
            .prepare(`UPDATE leads SET column_id = ? WHERE id = ?`)
            .bind(body.columnId, leadId)
            .run();
        }

        if (body.temperature !== undefined) {
          if (
            body.temperature !== null &&
            !allowedTemperatures.has(body.temperature)
          ) {
            return bad("Etiqueta inválida");
          }
          await db
            .prepare(`UPDATE leads SET temperature = ? WHERE id = ?`)
            .bind(body.temperature, leadId)
            .run();
        }

        const history = await db
          .prepare(
            `SELECT id, at, kind, summary, property_id, property_name, tab_id, seconds
             FROM lead_history WHERE lead_id = ? ORDER BY at DESC`,
          )
          .bind(leadId)
          .all<HistoryRow>();
        const row = await db
          .prepare(
            `SELECT id, broker_email, name, phone, source, tags_json, location, interest, value_label, note, temperature, column_id
             FROM leads WHERE id = ?`,
          )
          .bind(leadId)
          .first<LeadRow>();
        if (!row) return bad("Lead não encontrado", 404);
        return json(mapLead(row, history.results ?? []));
      }

      if (request.method === "DELETE" && id && !action) {
        const user = await requireUser(db, request);
        if (user instanceof Response) return user;
        const leadId = Number(id);
        if (!Number.isFinite(leadId)) return bad("Lead inválido");
        const lead = await assertLeadAccess(db, user, leadId);
        if (lead instanceof Response) return lead;

        await db
          .prepare(`DELETE FROM impulsos WHERE lead_id = ?`)
          .bind(leadId)
          .run();
        await db
          .prepare(`DELETE FROM agenda_events WHERE lead_id = ?`)
          .bind(leadId)
          .run();
        await db
          .prepare(`DELETE FROM lead_history WHERE lead_id = ?`)
          .bind(leadId)
          .run();
        // Visitas de apresentação ficam órfãs se o token permanecer; remove sessões do lead.
        const presentationRows = await db
          .prepare(`SELECT token FROM presentations WHERE lead_id = ?`)
          .bind(leadId)
          .all<{ token: string }>();
        for (const row of presentationRows.results ?? []) {
          await db
            .prepare(`DELETE FROM presentation_visits WHERE token = ?`)
            .bind(row.token)
            .run();
        }
        await db
          .prepare(`DELETE FROM presentations WHERE lead_id = ?`)
          .bind(leadId)
          .run();
        await db.prepare(`DELETE FROM leads WHERE id = ?`).bind(leadId).run();
        return json({ ok: true });
      }

      if (request.method === "POST" && id && action === "history") {
        const user = await requireUser(db, request);
        if (user instanceof Response) return user;
        const leadId = Number(id);
        if (!Number.isFinite(leadId)) return bad("Lead inválido");
        const lead = await assertLeadAccess(db, user, leadId);
        if (lead instanceof Response) return lead;

        const body = await readJson<{
          kind?: string;
          summary?: string;
          propertyId?: string;
          propertyName?: string;
          tabId?: string;
          seconds?: number;
          at?: string;
        }>(request);
        if (!body?.kind || !body.summary) return bad("Histórico incompleto");
        const historyId = newId("h");
        const at = body.at ?? new Date().toISOString();
        await db
          .prepare(
            `INSERT INTO lead_history
             (id, lead_id, at, kind, summary, property_id, property_name, tab_id, seconds)
             VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`,
          )
          .bind(
            historyId,
            leadId,
            at,
            body.kind,
            body.summary,
            body.propertyId ?? null,
            body.propertyName ?? null,
            body.tabId ?? null,
            body.seconds ?? null,
          )
          .run();
        return json(
          {
            id: historyId,
            at,
            kind: body.kind,
            summary: body.summary,
            propertyId: body.propertyId,
            propertyName: body.propertyName,
            tabId: body.tabId,
            seconds: body.seconds,
          },
          201,
        );
      }
    }

    // ——— Agenda ———
    if (resource === "agenda") {
      if (request.method === "GET") {
        const user = await requireUser(db, request);
        if (user instanceof Response) return user;
        const broker = url.searchParams.get("broker");
        let sql = `SELECT id, broker_email, lead_id, title, phone, campaign, starts_at
                   FROM agenda_events`;
        const binds: string[] = [];
        if (isGerente(user)) {
          if (broker) {
            sql += ` WHERE broker_email = ?`;
            binds.push(broker.toLowerCase());
          }
        } else {
          sql += ` WHERE broker_email = ?`;
          binds.push(user.email);
        }
        sql += ` ORDER BY starts_at ASC`;
        const stmt = db.prepare(sql);
        const rows = binds.length
          ? await stmt.bind(...binds).all<AgendaRow>()
          : await stmt.all<AgendaRow>();
        return json((rows.results ?? []).map(mapAgenda));
      }

      if (request.method === "POST") {
        const user = await requireUser(db, request);
        if (user instanceof Response) return user;
        const body = await readJson<{
          leadId?: number;
          name?: string;
          phone?: string;
          campaign?: string;
          startsAt?: string;
        }>(request);
        if (
          body?.leadId == null ||
          !body.name?.trim() ||
          !body.phone?.trim() ||
          !body.campaign?.trim()
        ) {
          return bad("Dados da agenda incompletos");
        }
        const lead = await assertLeadAccess(db, user, body.leadId);
        if (lead instanceof Response) return lead;

        const eventId = newId("evt");
        const startsAt =
          body.startsAt ??
          (() => {
            const next = new Date();
            next.setDate(next.getDate() + 1);
            next.setHours(14, 0, 0, 0);
            return next.toISOString();
          })();
        const createdAt = new Date().toISOString();
        await db
          .prepare(
            `INSERT INTO agenda_events
             (id, broker_email, lead_id, title, phone, campaign, starts_at, created_at)
             VALUES (?, ?, ?, ?, ?, ?, ?, ?)`,
          )
          .bind(
            eventId,
            lead.broker_email,
            body.leadId,
            body.name.trim(),
            body.phone.trim(),
            body.campaign.trim(),
            startsAt,
            createdAt,
          )
          .run();
        return json(
          {
            id: eventId,
            brokerEmail: lead.broker_email,
            leadId: body.leadId,
            title: body.name.trim(),
            phone: body.phone.trim(),
            campaign: body.campaign.trim(),
            startsAt,
          },
          201,
        );
      }
    }

    // ——— Presentations ———
    // GET by token is PUBLIC (visão do cliente). Mutations de visita também públicas.
    if (resource === "presentations") {
      if (request.method === "GET" && id && !action) {
        const row = await db
          .prepare(
            `SELECT token, property_id, property_name, lead_id, lead_name, broker_email, broker_phone, created_at, opened_at
             FROM presentations WHERE token = ?`,
          )
          .bind(id)
          .first<PresentationRow>();
        if (!row) return bad("Apresentação não encontrada", 404);
        const property = await db
          .prepare(
            `SELECT id, name, zone, image, tabs_json, sort_order, teaser_video, vitrine_json FROM properties WHERE id = ?`,
          )
          .bind(row.property_id)
          .first<PropertyRow>();
        const catalog = await db
          .prepare(
            `SELECT id, name, zone, image, tabs_json, sort_order, teaser_video, vitrine_json
             FROM properties
             ORDER BY zone ASC, sort_order ASC, id ASC`,
          )
          .all<PropertyRow>();
        const visits = await db
          .prepare(
            `SELECT tab_id, seconds, at FROM presentation_visits
             WHERE token = ? ORDER BY at ASC`,
          )
          .bind(id)
          .all<VisitRow>();
        // Resposta pública: sem e-mail do corretor nem id interno do lead.
        const publicSession = mapPresentation(row);
        delete (publicSession as { brokerEmail?: string }).brokerEmail;
        delete (publicSession as { leadId?: number }).leadId;
        return json({
          session: publicSession,
          property: property ? mapProperty(property) : null,
          properties: (catalog.results ?? []).map(mapProperty),
          visits: (visits.results ?? []).map((v) => ({
            tabId: v.tab_id,
            seconds: v.seconds,
            at: v.at,
          })),
        });
      }

      if (request.method === "GET" && !id) {
        const user = await requireUser(db, request);
        if (user instanceof Response) return user;
        let sql = `SELECT token, property_id, property_name, lead_id, lead_name, broker_email, broker_phone, created_at, opened_at
                   FROM presentations`;
        const binds: string[] = [];
        if (!isGerente(user)) {
          sql += ` WHERE broker_email = ?`;
          binds.push(user.email);
        }
        sql += ` ORDER BY created_at DESC`;
        const stmt = db.prepare(sql);
        const rows = binds.length
          ? await stmt.bind(...binds).all<PresentationRow>()
          : await stmt.all<PresentationRow>();
        const presentations = rows.results ?? [];
        const tokens = presentations.map((row) => row.token);
        const visitsByToken: Record<
          string,
          { tabId: string; seconds: number; at: string }[]
        > = {};
        if (tokens.length > 0) {
          const placeholders = tokens.map(() => "?").join(", ");
          const visitRows = await db
            .prepare(
              `SELECT token, tab_id, seconds, at FROM presentation_visits
               WHERE token IN (${placeholders})
               ORDER BY at ASC`,
            )
            .bind(...tokens)
            .all<VisitRow & { token: string }>();
          for (const visit of visitRows.results ?? []) {
            const list = visitsByToken[visit.token] ?? [];
            list.push({
              tabId: visit.tab_id,
              seconds: visit.seconds,
              at: visit.at,
            });
            visitsByToken[visit.token] = list;
          }
        }
        return json(
          presentations.map((row) => ({
            ...mapPresentation(row),
            visits: visitsByToken[row.token] ?? [],
          })),
        );
      }

      if (request.method === "POST" && !id) {
        const user = await requireUser(db, request);
        if (user instanceof Response) return user;
        const body = await readJson<{
          propertyId?: string;
          propertyName?: string;
          leadId?: number;
          leadName?: string;
          brokerPhone?: string;
        }>(request);
        if (
          !body?.propertyId ||
          !body.propertyName ||
          body.leadId == null ||
          !body.leadName ||
          !body.brokerPhone?.trim()
        ) {
          return bad("Dados da apresentação incompletos");
        }
        const lead = await assertLeadAccess(db, user, body.leadId);
        if (lead instanceof Response) return lead;

        const token = newId("p");
        const createdAt = new Date().toISOString();
        await db
          .prepare(
            `INSERT INTO presentations
             (token, property_id, property_name, lead_id, lead_name, broker_email, broker_phone, created_at, opened_at)
             VALUES (?, ?, ?, ?, ?, ?, ?, ?, NULL)`,
          )
          .bind(
            token,
            body.propertyId,
            body.propertyName,
            body.leadId,
            body.leadName,
            lead.broker_email,
            body.brokerPhone.trim(),
            createdAt,
          )
          .run();
        return json(
          {
            token,
            propertyId: body.propertyId,
            propertyName: body.propertyName,
            leadId: body.leadId,
            leadName: body.leadName,
            brokerEmail: lead.broker_email,
            brokerPhone: body.brokerPhone.trim(),
            createdAt,
          },
          201,
        );
      }

      // Public: mark opened + record history-ish side effects via client calling authenticated APIs is wrong.
      // Client page is public — open + visits are public; lead history for broker is written if we can find lead.
      if (request.method === "POST" && id && action === "open") {
        const openedAt = new Date().toISOString();
        const existing = await db
          .prepare(
            `SELECT token, property_id, property_name, lead_id, lead_name, broker_email, broker_phone, created_at, opened_at
             FROM presentations WHERE token = ?`,
          )
          .bind(id)
          .first<PresentationRow>();
        if (!existing) return bad("Apresentação não encontrada", 404);

        const firstOpen = !existing.opened_at;
        await db
          .prepare(
            `UPDATE presentations
             SET opened_at = COALESCE(opened_at, ?)
             WHERE token = ?`,
          )
          .bind(openedAt, id)
          .run();

        if (firstOpen) {
          const historyId = newId("h");
          await db
            .prepare(
              `INSERT INTO lead_history
               (id, lead_id, at, kind, summary, property_id, property_name, tab_id, seconds)
               VALUES (?, ?, ?, 'presentation_opened', ?, ?, ?, NULL, NULL)`,
            )
            .bind(
              historyId,
              existing.lead_id,
              openedAt,
              `${existing.lead_name} abriu a apresentação de ${existing.property_name}`,
              existing.property_id,
              existing.property_name,
            )
            .run();

          await notifyBroker(db, env, {
            brokerEmail: existing.broker_email,
            title: existing.lead_name,
            body: `Abriu a apresentação de ${existing.property_name}`,
            kind: "presentation_opened",
            refId: existing.token,
            url: `/inicio/lead/${existing.lead_id}`,
          });
        }

        const row = await db
          .prepare(
            `SELECT token, property_id, property_name, lead_id, lead_name, broker_email, broker_phone, created_at, opened_at
             FROM presentations WHERE token = ?`,
          )
          .bind(id)
          .first<PresentationRow>();
        return json(mapPresentation(row!));
      }

      if (request.method === "POST" && id && action === "visits") {
        const body = await readJson<{
          tabId?: string;
          seconds?: number;
        }>(request);
        if (!body?.tabId || body.seconds == null || body.seconds < 1) {
          return bad("Visita inválida");
        }
        const existing = await db
          .prepare(
            `SELECT token, property_id, property_name, lead_id, lead_name FROM presentations WHERE token = ?`,
          )
          .bind(id)
          .first<{
            token: string;
            property_id: string;
            property_name: string;
            lead_id: number;
            lead_name: string;
          }>();
        if (!existing) return bad("Apresentação não encontrada", 404);

        const at = new Date().toISOString();
        await db
          .prepare(
            `INSERT INTO presentation_visits (token, tab_id, seconds, at)
             VALUES (?, ?, ?, ?)`,
          )
          .bind(id, body.tabId, body.seconds, at)
          .run();

        const tabLabels: Record<string, string> = {
          empreendimento: "Empreendimento",
          apartamento: "Apartamento",
          localizacao: "Localização",
          condicao: "Condição de pagamento",
        };
        const label = tabLabels[body.tabId] ?? body.tabId;
        const historyId = newId("h");
        await db
          .prepare(
            `INSERT INTO lead_history
             (id, lead_id, at, kind, summary, property_id, property_name, tab_id, seconds)
             VALUES (?, ?, ?, 'tab_view', ?, ?, ?, ?, ?)`,
          )
          .bind(
            historyId,
            existing.lead_id,
            at,
            `${existing.lead_name} ficou ${body.seconds}s em ${label}`,
            existing.property_id,
            existing.property_name,
            body.tabId,
            body.seconds,
          )
          .run();

        return json({ tabId: body.tabId, seconds: body.seconds, at }, 201);
      }

      if (request.method === "PATCH" && id && !action) {
        const user = await requireUser(db, request);
        if (user instanceof Response) return user;
        const existing = await db
          .prepare(
            `SELECT token, property_id, property_name, lead_id, lead_name, broker_email, broker_phone, created_at, opened_at
             FROM presentations WHERE token = ?`,
          )
          .bind(id)
          .first<PresentationRow>();
        if (!existing) return bad("Apresentação não encontrada", 404);
        if (!isGerente(user) && existing.broker_email !== user.email) {
          return bad("Sem permissão para esta apresentação.", 403);
        }
        const body = await readJson<{
          propertyName?: string;
          propertyId?: string;
        }>(request);
        const nextName = body?.propertyName?.trim();
        if (!nextName) return bad("Nome do imóvel é obrigatório");
        const nextPropertyId = body?.propertyId?.trim() || existing.property_id;
        await db
          .prepare(
            `UPDATE presentations
             SET property_name = ?, property_id = ?
             WHERE token = ?`,
          )
          .bind(nextName, nextPropertyId, id)
          .run();
        const row = await db
          .prepare(
            `SELECT token, property_id, property_name, lead_id, lead_name, broker_email, broker_phone, created_at, opened_at
             FROM presentations WHERE token = ?`,
          )
          .bind(id)
          .first<PresentationRow>();
        return json(mapPresentation(row!));
      }

      if (request.method === "DELETE" && id && !action) {
        const user = await requireUser(db, request);
        if (user instanceof Response) return user;
        const existing = await db
          .prepare(
            `SELECT token, property_id, lead_id, broker_email
             FROM presentations WHERE token = ?`,
          )
          .bind(id)
          .first<{
            token: string;
            property_id: string;
            lead_id: number;
            broker_email: string;
          }>();
        if (!existing) return bad("Apresentação não encontrada", 404);
        if (!isGerente(user) && existing.broker_email !== user.email) {
          return bad("Sem permissão para esta apresentação.", 403);
        }
        await db
          .prepare(`DELETE FROM presentation_visits WHERE token = ?`)
          .bind(id)
          .run();
        await db
          .prepare(
            `DELETE FROM lead_history
             WHERE lead_id = ? AND property_id = ?
               AND kind IN ('presentation_sent', 'presentation_opened', 'tab_view')`,
          )
          .bind(existing.lead_id, existing.property_id)
          .run();
        await db
          .prepare(`DELETE FROM presentations WHERE token = ?`)
          .bind(id)
          .run();
        return json({ ok: true });
      }
    }

    // ——— Vitrines (compartilhamento rastreável do catálogo) ———
    if (resource === "vitrines") {
      if (request.method === "GET" && id && !action) {
        const row = await db
          .prepare(
            `SELECT token, broker_email, broker_phone, lead_id, lead_name, zone, created_at, opened_at,
                    property_ids_json
             FROM vitrines WHERE token = ?`,
          )
          .bind(id)
          .first<VitrineRow>();
        if (!row) return bad("Vitrine não encontrada", 404);

        const propertyRows = await db
          .prepare(
            `SELECT id, name, zone, image, tabs_json, sort_order, teaser_video, vitrine_json
             FROM properties
             ORDER BY zone ASC, sort_order ASC, id ASC`,
          )
          .all<PropertyRow>();

        const visits = await db
          .prepare(
            `SELECT id, token, property_id, zone, seconds, at FROM vitrine_visits
             WHERE token = ? ORDER BY at ASC`,
          )
          .bind(id)
          .all<VitrineVisitRow>();

        const mapped = mapVitrine(row);
        const selectedIds = mapped.propertyIds;
        const allProperties = (propertyRows.results ?? []).map(mapProperty);
        const properties =
          selectedIds && selectedIds.length > 0
            ? allProperties.filter((property) => selectedIds.includes(property.id))
            : allProperties;

        const publicSession = { ...mapped };
        delete (publicSession as { brokerEmail?: string }).brokerEmail;
        delete (publicSession as { leadId?: number }).leadId;
        return json({
          session: publicSession,
          properties,
          visits: (visits.results ?? []).map((v) => ({
            id: v.id,
            propertyId: v.property_id ?? undefined,
            zone: v.zone ?? undefined,
            seconds: v.seconds,
            at: v.at,
          })),
        });
      }

      if (request.method === "GET" && !id) {
        const user = await requireUser(db, request);
        if (user instanceof Response) return user;
        let sql = `SELECT token, broker_email, broker_phone, lead_id, lead_name, zone, created_at, opened_at,
                          property_ids_json
                   FROM vitrines`;
        const binds: string[] = [];
        if (!isGerente(user)) {
          sql += ` WHERE broker_email = ?`;
          binds.push(user.email);
        }
        sql += ` ORDER BY created_at DESC`;
        const stmt = db.prepare(sql);
        const rows = binds.length
          ? await stmt.bind(...binds).all<VitrineRow>()
          : await stmt.all<VitrineRow>();
        const vitrines = rows.results ?? [];
        const tokens = vitrines.map((row) => row.token);
        const visitsByToken: Record<
          string,
          {
            id: string;
            propertyId?: string;
            zone?: string;
            seconds: number;
            at: string;
          }[]
        > = {};
        if (tokens.length > 0) {
          const placeholders = tokens.map(() => "?").join(", ");
          const visitRows = await db
            .prepare(
              `SELECT id, token, property_id, zone, seconds, at FROM vitrine_visits
               WHERE token IN (${placeholders})
               ORDER BY at ASC`,
            )
            .bind(...tokens)
            .all<VitrineVisitRow>();
          for (const visit of visitRows.results ?? []) {
            const list = visitsByToken[visit.token] ?? [];
            list.push({
              id: visit.id,
              propertyId: visit.property_id ?? undefined,
              zone: visit.zone ?? undefined,
              seconds: visit.seconds,
              at: visit.at,
            });
            visitsByToken[visit.token] = list;
          }
        }
        return json(
          vitrines.map((row) => ({
            ...mapVitrine(row),
            visits: visitsByToken[row.token] ?? [],
          })),
        );
      }

      if (request.method === "POST" && !id) {
        const user = await requireUser(db, request);
        if (user instanceof Response) return user;
        const body = await readJson<{
          leadId?: number;
          leadName?: string;
          brokerPhone?: string;
          zone?: string | null;
          propertyIds?: string[];
        }>(request);
        if (body?.leadId == null || !body.leadName || !body.brokerPhone?.trim()) {
          return bad("Dados da vitrine incompletos");
        }
        const lead = await assertLeadAccess(db, user, body.leadId);
        if (lead instanceof Response) return lead;

        const zone =
          body.zone === "frente-mar" ||
          body.zone === "quadra-mar" ||
          body.zone === "segunda-quadra"
            ? body.zone
            : null;

        const rawIds = Array.isArray(body.propertyIds) ? body.propertyIds : [];
        const propertyIds = [
          ...new Set(
            rawIds
              .filter((id): id is string => typeof id === "string")
              .map((id) => id.trim())
              .filter(Boolean),
          ),
        ];
        if (propertyIds.length === 0) {
          return bad("Selecione ao menos um imóvel para a vitrine.");
        }
        const existing = await db
          .prepare(
            `SELECT id FROM properties WHERE id IN (${propertyIds.map(() => "?").join(", ")})`,
          )
          .bind(...propertyIds)
          .all<{ id: string }>();
        const existingIds = new Set((existing.results ?? []).map((row) => row.id));
        if (propertyIds.some((id) => !existingIds.has(id))) {
          return bad("Um ou mais imóveis selecionados não existem.");
        }

        const token = newId("v");
        const createdAt = new Date().toISOString();
        await db
          .prepare(
            `INSERT INTO vitrines
             (token, broker_email, broker_phone, lead_id, lead_name, zone, created_at, opened_at, property_ids_json)
             VALUES (?, ?, ?, ?, ?, ?, ?, NULL, ?)`,
          )
          .bind(
            token,
            lead.broker_email,
            body.brokerPhone.trim(),
            body.leadId,
            body.leadName,
            zone,
            createdAt,
            JSON.stringify(propertyIds),
          )
          .run();
        return json(
          {
            token,
            brokerEmail: lead.broker_email,
            brokerPhone: body.brokerPhone.trim(),
            leadId: body.leadId,
            leadName: body.leadName,
            zone: zone ?? undefined,
            createdAt,
            propertyIds,
          },
          201,
        );
      }

      if (request.method === "POST" && id && action === "open") {
        const openedAt = new Date().toISOString();
        const existing = await db
          .prepare(
            `SELECT token, broker_email, broker_phone, lead_id, lead_name, zone, created_at, opened_at,
                    property_ids_json
             FROM vitrines WHERE token = ?`,
          )
          .bind(id)
          .first<VitrineRow>();
        if (!existing) return bad("Vitrine não encontrada", 404);

        const firstOpen = !existing.opened_at;
        await db
          .prepare(
            `UPDATE vitrines
             SET opened_at = COALESCE(opened_at, ?)
             WHERE token = ?`,
          )
          .bind(openedAt, id)
          .run();

        if (firstOpen) {
          const zoneLabel =
            existing.zone === "frente-mar"
              ? "Frente Mar"
              : existing.zone === "quadra-mar"
                ? "Quadra Mar"
                : existing.zone === "segunda-quadra"
                  ? "2ª Quadra"
                  : "todas as zonas";
          const historyId = newId("h");
          await db
            .prepare(
              `INSERT INTO lead_history
               (id, lead_id, at, kind, summary, property_id, property_name, tab_id, seconds)
               VALUES (?, ?, ?, 'vitrine_opened', ?, NULL, NULL, NULL, NULL)`,
            )
            .bind(
              historyId,
              existing.lead_id,
              openedAt,
              `${existing.lead_name} abriu a vitrine (${zoneLabel})`,
            )
            .run();

          await notifyBroker(db, env, {
            brokerEmail: existing.broker_email,
            title: existing.lead_name,
            body: `Abriu a vitrine (${zoneLabel})`,
            kind: "vitrine_opened",
            refId: existing.token,
            url: `/inicio/lead/${existing.lead_id}`,
          });
        }

        const row = await db
          .prepare(
            `SELECT token, broker_email, broker_phone, lead_id, lead_name, zone, created_at, opened_at
             FROM vitrines WHERE token = ?`,
          )
          .bind(id)
          .first<VitrineRow>();
        return json(mapVitrine(row!));
      }

      if (request.method === "POST" && id && action === "visits") {
        const body = await readJson<{
          propertyId?: string | null;
          zone?: string | null;
          seconds?: number;
        }>(request);
        if (body?.seconds == null || body.seconds < 1) {
          return bad("Visita inválida");
        }
        const existing = await db
          .prepare(
            `SELECT token, lead_id, lead_name FROM vitrines WHERE token = ?`,
          )
          .bind(id)
          .first<{ token: string; lead_id: number; lead_name: string }>();
        if (!existing) return bad("Vitrine não encontrada", 404);

        const propertyId = body.propertyId?.trim() || null;
        let propertyName: string | null = null;
        let zone = body.zone?.trim() || null;
        if (propertyId) {
          const property = await db
            .prepare(
              `SELECT id, name, zone FROM properties WHERE id = ?`,
            )
            .bind(propertyId)
            .first<{ id: string; name: string; zone: string }>();
          if (property) {
            propertyName = property.name;
            zone = property.zone;
          }
        }

        const at = new Date().toISOString();
        const visitId = newId("vv");
        await db
          .prepare(
            `INSERT INTO vitrine_visits (id, token, property_id, zone, seconds, at)
             VALUES (?, ?, ?, ?, ?, ?)`,
          )
          .bind(visitId, id, propertyId, zone, body.seconds, at)
          .run();

        const label = propertyName
          ? propertyName
          : zone === "frente-mar"
            ? "Frente Mar"
            : zone === "quadra-mar"
              ? "Quadra Mar"
              : zone === "segunda-quadra"
                ? "2ª Quadra"
                : "a vitrine";
        const historyId = newId("h");
        await db
          .prepare(
            `INSERT INTO lead_history
             (id, lead_id, at, kind, summary, property_id, property_name, tab_id, seconds)
             VALUES (?, ?, ?, 'tab_view', ?, ?, ?, NULL, ?)`,
          )
          .bind(
            historyId,
            existing.lead_id,
            at,
            `${existing.lead_name} ficou ${body.seconds}s em ${label}`,
            propertyId,
            propertyName,
            body.seconds,
          )
          .run();

        return json(
          {
            id: visitId,
            propertyId: propertyId ?? undefined,
            zone: zone ?? undefined,
            seconds: body.seconds,
            at,
          },
          201,
        );
      }

      if (request.method === "DELETE" && id && !action) {
        const user = await requireUser(db, request);
        if (user instanceof Response) return user;
        const existing = await db
          .prepare(
            `SELECT token, lead_id, broker_email FROM vitrines WHERE token = ?`,
          )
          .bind(id)
          .first<{ token: string; lead_id: number; broker_email: string }>();
        if (!existing) return bad("Vitrine não encontrada", 404);
        if (!isGerente(user) && existing.broker_email !== user.email) {
          return bad("Sem permissão para esta vitrine.", 403);
        }
        await db
          .prepare(`DELETE FROM vitrine_visits WHERE token = ?`)
          .bind(id)
          .run();
        await db
          .prepare(
            `DELETE FROM lead_history
             WHERE lead_id = ?
               AND kind IN ('vitrine_sent', 'vitrine_opened')`,
          )
          .bind(existing.lead_id)
          .run();
        await db
          .prepare(`DELETE FROM vitrines WHERE token = ?`)
          .bind(id)
          .run();
        return json({ ok: true });
      }
    }

    // ——— Impulsos (comunicação agendada) ———
    if (resource === "impulsos") {
      if (request.method === "GET" && id && action === "media") {
        const user = await requireUser(db, request);
        if (user instanceof Response) return user;
        const row = await db
          .prepare(
            `SELECT broker_email, media_kind, media_name, media_mime, media_data
             FROM impulsos WHERE id = ?`,
          )
          .bind(id)
          .first<{
            broker_email: string;
            media_kind: string | null;
            media_name: string | null;
            media_mime: string | null;
            media_data: string | null;
          }>();
        if (!row || !row.media_data) return bad("Mídia não encontrada", 404);
        if (!isGerente(user) && row.broker_email !== user.email) {
          return bad("Sem permissão", 403);
        }
        const binary = Uint8Array.from(atob(row.media_data), (c) =>
          c.charCodeAt(0),
        );
        return new Response(binary, {
          status: 200,
          headers: {
            "content-type": row.media_mime || "application/octet-stream",
            "content-disposition": `inline; filename="${(row.media_name || "anexo").replace(/"/g, "")}"`,
            "cache-control": "private, max-age=3600",
          },
        });
      }

      if (request.method === "GET" && !id) {
        const user = await requireUser(db, request);
        if (user instanceof Response) return user;
        const leadIdParam = url.searchParams.get("leadId");
        const leadIdFilter =
          leadIdParam && Number.isFinite(Number(leadIdParam))
            ? Number(leadIdParam)
            : null;
        const brokerEmail = scopedBrokerEmail(
          user,
          url.searchParams.get("broker"),
        );

        let sql = `SELECT id, broker_email, lead_id, starts_at, message, presentation_link,
                        media_kind, media_name, media_mime, agenda_event_id, created_at
                 FROM impulsos`;
        const binds: Array<string | number> = [];
        const where: string[] = [];
        if (leadIdFilter != null) {
          if (!isGerente(user)) {
            const lead = await assertLeadAccess(db, user, leadIdFilter);
            if (lead instanceof Response) return lead;
          }
          where.push(`lead_id = ?`);
          binds.push(leadIdFilter);
        }
        if (brokerEmail) {
          where.push(`broker_email = ?`);
          binds.push(brokerEmail);
        }
        if (where.length) sql += ` WHERE ${where.join(" AND ")}`;
        sql += ` ORDER BY starts_at ASC`;
        const stmt = db.prepare(sql);
        const rows = binds.length
          ? await stmt.bind(...binds).all<{
              id: string;
              broker_email: string;
              lead_id: number | null;
              starts_at: string;
              message: string;
              presentation_link: string | null;
              media_kind: string | null;
              media_name: string | null;
              media_mime: string | null;
              agenda_event_id: string | null;
              created_at: string;
            }>()
          : await stmt.all<{
              id: string;
              broker_email: string;
              lead_id: number | null;
              starts_at: string;
              message: string;
              presentation_link: string | null;
              media_kind: string | null;
              media_name: string | null;
              media_mime: string | null;
              agenda_event_id: string | null;
              created_at: string;
            }>();
        return json(
          (rows.results ?? []).map((row) => ({
            id: row.id,
            brokerEmail: row.broker_email,
            leadId: row.lead_id ?? undefined,
            startsAt: row.starts_at,
            message: row.message,
            presentationLink: row.presentation_link ?? undefined,
            mediaKind: row.media_kind ?? undefined,
            mediaName: row.media_name ?? undefined,
            mediaMime: row.media_mime ?? undefined,
            mediaUrl: row.media_kind
              ? `/api/impulsos/${row.id}/media`
              : undefined,
            agendaEventId: row.agenda_event_id ?? undefined,
            createdAt: row.created_at,
          })),
        );
      }

      if (request.method === "POST" && !id) {
        const user = await requireUser(db, request);
        if (user instanceof Response) return user;
        const body = await readJson<{
          startsAt?: string;
          message?: string;
          presentationLink?: string;
          leadId?: number | null;
          brokerEmail?: string;
          mediaKind?: "photo" | "video" | null;
          mediaName?: string;
          mediaMime?: string;
          mediaData?: string;
        }>(request);
        if (!body?.startsAt || !body.message?.trim()) {
          return bad("Informe horário e mensagem do impulso");
        }
        if (body.mediaKind && body.mediaKind !== "photo" && body.mediaKind !== "video") {
          return bad("Anexo deve ser foto ou vídeo");
        }
        if (body.mediaKind && !body.mediaData) {
          return bad("Arquivo do anexo incompleto");
        }
        if (body.mediaData && body.mediaData.length > 2_800_000) {
          return bad("Arquivo muito grande (máx. ~2 MB)");
        }

        const leadId =
          typeof body.leadId === "number" && Number.isFinite(body.leadId)
            ? body.leadId
            : null;
        let eventLeadId = 0;
        let eventPhone = "-";
        let eventCampaign = "Impulso";
        let eventTitle = "";
        let ownerEmail = user.email;

        const message = normalizeCadastroImpulsoMessage(body.message);
        eventTitle =
          message.length > 40 ? `${message.slice(0, 37)}…` : message;

        if (leadId) {
          const lead = await db
            .prepare(
              `SELECT id, name, phone, source, broker_email FROM leads WHERE id = ?`,
            )
            .bind(leadId)
            .first<{
              id: number;
              name: string;
              phone: string;
              source: string;
              broker_email: string;
            }>();
          if (!lead) return bad("Lead não encontrado", 404);
          if (!isGerente(user) && lead.broker_email !== user.email) {
            return bad("Sem permissão", 403);
          }
          eventLeadId = lead.id;
          eventPhone = lead.phone;
          eventCampaign = lead.source || "Impulso";
          ownerEmail = lead.broker_email;
          eventTitle =
            message.length > 28
              ? `${lead.name}: ${message.slice(0, 25)}…`
              : `${lead.name}: ${message}`;
        } else {
          const resolved = await ownerEmailForWrite(db, user, body.brokerEmail);
          if (resolved instanceof Response) return resolved;
          ownerEmail = resolved;
        }

        const impulsoId = newId("imp");
        const eventId = newId("evt");
        const createdAt = new Date().toISOString();

        await db
          .prepare(
            `INSERT INTO agenda_events
             (id, broker_email, lead_id, title, phone, campaign, starts_at, created_at)
             VALUES (?, ?, ?, ?, ?, ?, ?, ?)`,
          )
          .bind(
            eventId,
            ownerEmail,
            eventLeadId,
            eventTitle,
            eventPhone,
            eventCampaign,
            body.startsAt,
            createdAt,
          )
          .run();

        const presentationLink = body.presentationLink?.trim() || null;
        // Impulso de "apresentação compartilhada" é registro, não lembrete — já nasce notificado.
        const notifiedAt = presentationLink ? createdAt : null;

        await db
          .prepare(
            `INSERT INTO impulsos
             (id, broker_email, lead_id, starts_at, message, presentation_link,
              media_kind, media_name, media_mime, media_data, agenda_event_id, created_at, notified_at)
             VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
          )
          .bind(
            impulsoId,
            ownerEmail,
            leadId,
            body.startsAt,
            message,
            presentationLink,
            body.mediaKind ?? null,
            body.mediaName ?? null,
            body.mediaMime ?? null,
            body.mediaData ?? null,
            eventId,
            createdAt,
            notifiedAt,
          )
          .run();

        if (!presentationLink && new Date(body.startsAt).getTime() <= Date.now()) {
          await tickDueImpulsos(db, env, ownerEmail);
        }

        return json(
          {
            id: impulsoId,
            brokerEmail: ownerEmail,
            leadId: leadId ?? undefined,
            startsAt: body.startsAt,
            message,
            presentationLink: body.presentationLink?.trim() || undefined,
            mediaKind: body.mediaKind ?? undefined,
            mediaName: body.mediaName ?? undefined,
            mediaMime: body.mediaMime ?? undefined,
            mediaUrl: body.mediaKind
              ? `/api/impulsos/${impulsoId}/media`
              : undefined,
            agendaEventId: eventId,
            createdAt,
          },
          201,
        );
      }

      if (request.method === "PATCH" && id && !action) {
        const user = await requireUser(db, request);
        if (user instanceof Response) return user;
        const row = await db
          .prepare(
            `SELECT id, broker_email, lead_id, starts_at, message, presentation_link,
                    media_kind, media_name, media_mime, agenda_event_id, created_at
             FROM impulsos WHERE id = ?`,
          )
          .bind(id)
          .first<{
            id: string;
            broker_email: string;
            lead_id: number | null;
            starts_at: string;
            message: string;
            presentation_link: string | null;
            media_kind: string | null;
            media_name: string | null;
            media_mime: string | null;
            agenda_event_id: string | null;
            created_at: string;
          }>();
        if (!row) return bad("Impulso não encontrado", 404);
        if (!isGerente(user) && row.broker_email !== user.email) {
          return bad("Sem permissão", 403);
        }

        const body = await readJson<{
          startsAt?: string;
          message?: string;
          presentationLink?: string | null;
        }>(request);
        const startsAt = body?.startsAt?.trim() || row.starts_at;
        const rawMessage = body?.message?.trim() || row.message;
        if (!rawMessage.trim()) return bad("Informe a mensagem do impulso");
        const message = normalizeCadastroImpulsoMessage(rawMessage);
        const presentationLink =
          body?.presentationLink === undefined
            ? row.presentation_link
            : body.presentationLink?.trim() || null;

        const timeChanged = startsAt !== row.starts_at;
        const shareRecord =
          Boolean(presentationLink) ||
          message.startsWith("Apresentação compartilhada:") ||
          message.startsWith("Vitrine compartilhada:");
        await db
          .prepare(
            `UPDATE impulsos
             SET starts_at = ?, message = ?, presentation_link = ?,
                 notified_at = CASE WHEN ? = 1 THEN NULL ELSE notified_at END
             WHERE id = ?`,
          )
          .bind(
            startsAt,
            message,
            presentationLink,
            timeChanged && !shareRecord ? 1 : 0,
            id,
          )
          .run();

        if (row.agenda_event_id) {
          let eventTitle =
            message.length > 40 ? `${message.slice(0, 37)}…` : message;
          if (row.lead_id) {
            const lead = await db
              .prepare(`SELECT name FROM leads WHERE id = ?`)
              .bind(row.lead_id)
              .first<{ name: string }>();
            if (lead?.name) {
              eventTitle =
                message.length > 28
                  ? `${lead.name}: ${message.slice(0, 25)}…`
                  : `${lead.name}: ${message}`;
            }
          }
          await db
            .prepare(
              `UPDATE agenda_events
               SET title = ?, starts_at = ?
               WHERE id = ?`,
            )
            .bind(eventTitle, startsAt, row.agenda_event_id)
            .run();
        }

        return json({
          id: row.id,
          brokerEmail: row.broker_email,
          leadId: row.lead_id ?? undefined,
          startsAt,
          message,
          presentationLink: presentationLink ?? undefined,
          mediaKind: row.media_kind ?? undefined,
          mediaName: row.media_name ?? undefined,
          mediaUrl: row.media_kind
            ? `/api/impulsos/${row.id}/media`
            : undefined,
          agendaEventId: row.agenda_event_id ?? undefined,
          createdAt: row.created_at,
        });
      }

      if (request.method === "DELETE" && id && !action) {
        const user = await requireUser(db, request);
        if (user instanceof Response) return user;
        const row = await db
          .prepare(
            `SELECT id, broker_email, agenda_event_id
             FROM impulsos WHERE id = ?`,
          )
          .bind(id)
          .first<{
            id: string;
            broker_email: string;
            agenda_event_id: string | null;
          }>();
        if (!row) return bad("Impulso não encontrado", 404);
        if (!isGerente(user) && row.broker_email !== user.email) {
          return bad("Sem permissão", 403);
        }
        if (row.agenda_event_id) {
          await db
            .prepare(`DELETE FROM agenda_events WHERE id = ?`)
            .bind(row.agenda_event_id)
            .run();
        }
        await db.prepare(`DELETE FROM impulsos WHERE id = ?`).bind(id).run();
        return json({ ok: true });
      }
    }

    // ——— Push / notificações do celular ———
    if (resource === "push") {
      if (id === "cron" && request.method === "POST") {
        const secret = env.CRON_SECRET?.trim();
        const header = request.headers.get("authorization") ?? "";
        if (!secret || header !== `Bearer ${secret}`) {
          return bad("Não autorizado", 401);
        }
        const fired = await tickDueImpulsos(db, env);
        return json({ ok: true, fired });
      }

      if (id === "vapid-public-key" && request.method === "GET") {
        const vapid = getVapidKeys(env);
        if (!vapid) {
          return bad("VAPID não configurado no servidor", 503);
        }
        return json({ publicKey: vapid.publicKey });
      }

      if (id === "subscribe" && request.method === "POST") {
        const user = await requireUser(db, request);
        if (user instanceof Response) return user;
        const body = await readJson<{
          endpoint?: string;
          keys?: { p256dh?: string; auth?: string };
        }>(request);
        if (
          !body?.endpoint?.trim() ||
          !body.keys?.p256dh?.trim() ||
          !body.keys?.auth?.trim()
        ) {
          return bad("Inscrição de push inválida");
        }
        const endpoint = body.endpoint.trim();
        const createdAt = new Date().toISOString();
        const subId = newId("psub");
        await db
          .prepare(`DELETE FROM push_subscriptions WHERE endpoint = ?`)
          .bind(endpoint)
          .run();
        await db
          .prepare(
            `INSERT INTO push_subscriptions
             (id, broker_email, endpoint, p256dh, auth, created_at)
             VALUES (?, ?, ?, ?, ?, ?)`,
          )
          .bind(
            subId,
            user.email,
            endpoint,
            body.keys.p256dh.trim(),
            body.keys.auth.trim(),
            createdAt,
          )
          .run();
        return json({ ok: true }, 201);
      }

      if (id === "subscribe" && request.method === "DELETE") {
        const user = await requireUser(db, request);
        if (user instanceof Response) return user;
        const body = await readJson<{ endpoint?: string }>(request);
        if (body?.endpoint?.trim()) {
          await db
            .prepare(
              `DELETE FROM push_subscriptions
               WHERE broker_email = ? AND endpoint = ?`,
            )
            .bind(user.email, body.endpoint.trim())
            .run();
        } else {
          await db
            .prepare(`DELETE FROM push_subscriptions WHERE broker_email = ?`)
            .bind(user.email)
            .run();
        }
        return json({ ok: true });
      }

      if (id === "pending" && request.method === "GET") {
        const user = await requireUser(db, request);
        if (user instanceof Response) return user;
        await tickDueImpulsos(db, env, user.email);
        const rows = await db
          .prepare(
            `SELECT id, title, body, kind, ref_id, url, created_at
             FROM notification_outbox
             WHERE broker_email = ? AND delivered_at IS NULL
             ORDER BY created_at ASC
             LIMIT 30`,
          )
          .bind(user.email)
          .all<{
            id: string;
            title: string;
            body: string;
            kind: string;
            ref_id: string | null;
            url: string | null;
            created_at: string;
          }>();
        const items = [];
        for (const row of rows.results ?? []) {
          const url = await resolveNotificationUrl(db, row);
          items.push({
            id: row.id,
            title: row.title,
            body: row.body,
            kind: row.kind,
            refId: row.ref_id ?? undefined,
            url,
            createdAt: row.created_at,
          });
        }
        return json(items);
      }

      if (id === "ack" && request.method === "POST") {
        const user = await requireUser(db, request);
        if (user instanceof Response) return user;
        const body = await readJson<{ ids?: string[] }>(request);
        const ids = (body?.ids ?? []).filter(Boolean);
        if (ids.length === 0) return json({ ok: true });
        const deliveredAt = new Date().toISOString();
        for (const nId of ids) {
          await db
            .prepare(
              `UPDATE notification_outbox
               SET delivered_at = ?
               WHERE id = ? AND broker_email = ?`,
            )
            .bind(deliveredAt, nId, user.email)
            .run();
        }
        return json({ ok: true });
      }

      if (id === "tick" && request.method === "POST") {
        const user = await requireUser(db, request);
        if (user instanceof Response) return user;
        const fired = await tickDueImpulsos(db, env, user.email);
        return json({ ok: true, fired });
      }
    }

    return bad(`Rota não encontrada: ${url.pathname}`, 404);
  } catch (error) {
    return bad(friendlyServerError(error), 500);
  }
};
