export type PeriodId = "hoje" | "amanha" | "7" | "30" | "60";

export const PERIOD_OPTIONS: Array<{ id: PeriodId; label: string }> = [
  { id: "hoje", label: "Hoje" },
  { id: "amanha", label: "Amanhã" },
  { id: "7", label: "7 dias" },
  { id: "30", label: "30 dias" },
  { id: "60", label: "60 dias" },
];

const SAO_PAULO = "America/Sao_Paulo";

/** Dia civil em America/Sao_Paulo, no formato YYYY-MM-DD. */
export function saoPauloDay(date: Date): string {
  return new Intl.DateTimeFormat("en-CA", {
    timeZone: SAO_PAULO,
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).format(date);
}

function addDays(day: string, days: number): string {
  const [year, month, date] = day.split("-").map(Number);
  const next = new Date(Date.UTC(year, month - 1, date + days));
  return next.toISOString().slice(0, 10);
}

/** Inclusive calendar-day window for the selected period, in Sao Paulo. */
export function periodWindow(
  period: PeriodId,
  now = new Date(),
): { start: string; end: string } {
  const today = saoPauloDay(now);
  if (period === "hoje") {
    return { start: today, end: today };
  }
  if (period === "amanha") {
    const tomorrow = addDays(today, 1);
    return { start: tomorrow, end: tomorrow };
  }
  const days = period === "7" ? 7 : period === "30" ? 30 : 60;
  return { start: today, end: addDays(today, days) };
}

export function isImpulsoInPeriod(
  startsAt: string,
  period: PeriodId,
  now = new Date(),
): boolean {
  const instant = new Date(startsAt);
  if (Number.isNaN(instant.getTime())) return false;
  const day = saoPauloDay(instant);
  const { start, end } = periodWindow(period, now);
  return day >= start && day <= end;
}

/** Card aparece se o próximo impulso da agenda cai no período selecionado. */
export function isNextImpulsoCoveredByPeriod(
  nextStartsAt: string | null | undefined,
  period: PeriodId,
  now = new Date(),
): boolean {
  if (!nextStartsAt) return false;
  return isImpulsoInPeriod(nextStartsAt, period, now);
}

/**
 * Sem impulso da agenda (ex.: cliente recém-cadastrado), o card fica em Hoje
 * até agendar um novo impulso; com impulso, segue a data dele.
 */
export function isLeadVisibleInPeriod(
  nextAgendaStartsAt: string | null | undefined,
  period: PeriodId,
  now = new Date(),
): boolean {
  if (!nextAgendaStartsAt) return period === "hoje";
  return isNextImpulsoCoveredByPeriod(nextAgendaStartsAt, period, now);
}
