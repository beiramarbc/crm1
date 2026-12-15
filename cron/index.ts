export interface Env {
  CRON_SECRET: string;
  CRM_CRON_URL: string;
}

/** Acorda o CRM a cada minuto para enviar o push do impulso no horário. */
export default {
  async scheduled(
    _controller: ScheduledController,
    env: Env,
    ctx: ExecutionContext,
  ): Promise<void> {
    ctx.waitUntil(tick(env));
  },
};

async function tick(env: Env): Promise<void> {
  const url = env.CRM_CRON_URL?.trim();
  const secret = env.CRON_SECRET?.trim();
  if (!url || !secret) {
    throw new Error("CRM_CRON_URL ou CRON_SECRET ausente");
  }
  const res = await fetch(url, {
    method: "POST",
    headers: { authorization: `Bearer ${secret}` },
  });
  if (!res.ok) {
    throw new Error(`impulso cron ${res.status}`);
  }
}
