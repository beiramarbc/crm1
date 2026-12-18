import {
  buildPushPayload,
  type PushSubscription as WebPushSubscription,
  type VapidKeys,
} from "@block65/webcrypto-web-push";

export type PushEnv = {
  VAPID_PUBLIC_KEY?: string;
  VAPID_PRIVATE_KEY?: string;
  VAPID_SUBJECT?: string;
};

export type StoredSubscription = {
  endpoint: string;
  p256dh: string;
  auth: string;
};

export function getVapidKeys(env: PushEnv): VapidKeys | null {
  const publicKey = env.VAPID_PUBLIC_KEY?.trim();
  const privateKey = env.VAPID_PRIVATE_KEY?.trim();
  if (!publicKey || !privateKey) return null;
  return {
    subject: env.VAPID_SUBJECT?.trim() || "mailto:maicon@beiramarbc.com.br",
    publicKey,
    privateKey,
  };
}

export async function enqueueBrokerNotification(
  db: D1Database,
  input: {
    brokerEmail: string;
    title: string;
    body: string;
    kind: string;
    refId?: string | null;
    url?: string | null;
  },
): Promise<string> {
  const id = `nout-${crypto.randomUUID().replace(/-/g, "")}`;
  const createdAt = new Date().toISOString();
  await db
    .prepare(
      `INSERT INTO notification_outbox
       (id, broker_email, title, body, kind, ref_id, url, created_at, delivered_at)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, NULL)`,
    )
    .bind(
      id,
      input.brokerEmail.toLowerCase(),
      input.title,
      input.body,
      input.kind,
      input.refId ?? null,
      input.url ?? null,
      createdAt,
    )
    .run();
  return id;
}

export async function sendWebPushToBroker(
  db: D1Database,
  env: PushEnv,
  brokerEmail: string,
  message: {
    title: string;
    body: string;
    kind: string;
    url?: string;
    outboxId?: string;
  },
): Promise<number> {
  const vapid = getVapidKeys(env);
  if (!vapid) return 0;

  const rows = await db
    .prepare(
      `SELECT endpoint, p256dh, auth FROM push_subscriptions WHERE broker_email = ?`,
    )
    .bind(brokerEmail.toLowerCase())
    .all<StoredSubscription>();

  const payloadJson = JSON.stringify({
    id: message.outboxId,
    title: message.title,
    body: message.body,
    kind: message.kind,
    data: {
      url: message.url || "/inicio",
      tag: "beiramar-single",
      outboxId: message.outboxId,
    },
  });

  let sent = 0;
  for (const row of rows.results ?? []) {
    const subscription: WebPushSubscription = {
      endpoint: row.endpoint,
      expirationTime: null,
      keys: { p256dh: row.p256dh, auth: row.auth },
    };
    try {
      const init = await buildPushPayload(
        { data: payloadJson, options: { ttl: 60 * 60 * 12, urgency: "high" } },
        subscription,
        vapid,
      );
      const res = await fetch(row.endpoint, init);
      if (res.status === 404 || res.status === 410) {
        await db
          .prepare(`DELETE FROM push_subscriptions WHERE endpoint = ?`)
          .bind(row.endpoint)
          .run();
      } else if (res.ok || res.status === 201) {
        sent += 1;
      }
    } catch {
      /* endpoint offline / invalid — keep subscription for retry */
    }
  }
  return sent;
}

export async function notifyBroker(
  db: D1Database,
  env: PushEnv,
  input: {
    brokerEmail: string;
    title: string;
    body: string;
    kind: string;
    refId?: string | null;
    url?: string;
  },
): Promise<void> {
  const outboxId = await enqueueBrokerNotification(db, input);
  await sendWebPushToBroker(db, env, input.brokerEmail, {
    title: input.title,
    body: input.body,
    kind: input.kind,
    url: input.url,
    outboxId,
  });
}

/** Resolve o deep link do histórico quando a outbox antiga não tem url. */
export async function resolveNotificationUrl(
  db: D1Database,
  row: { kind: string; ref_id: string | null; url?: string | null },
): Promise<string> {
  if (row.url?.trim()) return row.url.trim();

  if (row.kind === "presentation_opened" && row.ref_id) {
    const presentation = await db
      .prepare(`SELECT lead_id FROM presentations WHERE token = ?`)
      .bind(row.ref_id)
      .first<{ lead_id: number }>();
    if (presentation?.lead_id) {
      return `/inicio/lead/${presentation.lead_id}`;
    }
  }

  if (row.kind === "impulso_due" && row.ref_id) {
    const impulso = await db
      .prepare(`SELECT lead_id FROM impulsos WHERE id = ?`)
      .bind(row.ref_id)
      .first<{ lead_id: number | null }>();
    if (impulso?.lead_id) {
      return `/inicio/lead/${impulso.lead_id}`;
    }
  }

  return "/inicio";
}

/**
 * Impulso de agenda, com data e horário escolhidos.
 * Cadastro automático e registro de compartilhamento não são lembrete.
 */
function isScheduledReminder(message: string): boolean {
  const text = message.trim();
  if (!text) return false;
  if (text === "Próximo contato" || text === "Novo cliente") return false;
  if (text.startsWith("Apresentação compartilhada:")) return false;
  if (text.startsWith("Vitrine compartilhada:")) return false;
  return true;
}

/** Dispara avisos de impulsos já vencidos e ainda não notificados. */
export async function tickDueImpulsos(
  db: D1Database,
  env: PushEnv,
  brokerEmail?: string,
): Promise<number> {
  const nowDate = new Date();
  const now = nowDate.toISOString();
  // Não dispara o histórico antigo no primeiro minuto do relógio.
  // Um atraso de até 12 horas ainda chega; o horário futuro espera a hora certa.
  const notBefore = new Date(nowDate.getTime() - 12 * 60 * 60 * 1000).toISOString();
  const reminderSql = `
         AND TRIM(i.message) NOT IN ('Próximo contato', 'Novo cliente')
         AND i.message NOT LIKE 'Apresentação compartilhada:%'
         AND i.message NOT LIKE 'Vitrine compartilhada:%'`;
  const sql = brokerEmail
    ? `SELECT i.id, i.broker_email, i.message, i.lead_id, l.name AS lead_name
       FROM impulsos i
       LEFT JOIN leads l ON l.id = i.lead_id
       WHERE i.notified_at IS NULL
         AND i.starts_at <= ?
         AND i.starts_at >= ?
         AND i.broker_email = ?
         ${reminderSql}
       ORDER BY i.starts_at ASC
       LIMIT 40`
    : `SELECT i.id, i.broker_email, i.message, i.lead_id, l.name AS lead_name
       FROM impulsos i
       LEFT JOIN leads l ON l.id = i.lead_id
       WHERE i.notified_at IS NULL
         AND i.starts_at <= ?
         AND i.starts_at >= ?
         ${reminderSql}
       ORDER BY i.starts_at ASC
       LIMIT 40`;

  const stmt = db.prepare(sql);
  const rows = brokerEmail
    ? await stmt.bind(now, notBefore, brokerEmail.toLowerCase()).all<{
        id: string;
        broker_email: string;
        message: string;
        lead_id: number | null;
        lead_name: string | null;
      }>()
    : await stmt.bind(now, notBefore).all<{
        id: string;
        broker_email: string;
        message: string;
        lead_id: number | null;
        lead_name: string | null;
      }>();

  let count = 0;
  for (const row of rows.results ?? []) {
    if (!isScheduledReminder(row.message)) continue;
    const leadName = row.lead_name?.trim() || "Cliente";
    const action = row.message?.trim() || "Impulso agendado";
    await notifyBroker(db, env, {
      brokerEmail: row.broker_email,
      title: leadName,
      body: action,
      kind: "impulso_due",
      refId: row.id,
      url: row.lead_id ? `/inicio/lead/${row.lead_id}` : "/inicio",
    });
    await db
      .prepare(`UPDATE impulsos SET notified_at = ? WHERE id = ?`)
      .bind(now, row.id)
      .run();
    count += 1;
  }
  return count;
}
