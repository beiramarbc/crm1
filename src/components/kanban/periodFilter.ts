export type PeriodId = "hoje" | "amanha" | "7" | "30" | "60";

export const PERIOD_OPTIONS: Array<{ id: PeriodId; label: string }> = [
  { id: "hoje", label: "Hoje" },
  { id: "amanha", label: "Amanhã" },
  { id: "7", label: "7 dias" },
  { id: "30", label: "30 dias" },
  { id: "60", label: "60 dias" },
];

function startOfDay(date: Date): Date {
  const d = new Date(date);
  d.setHours(0, 0, 0, 0);
  return d;
}

function addDays(date: Date, days: number): Date {
  const d = new Date(date);
  d.setDate(d.getDate() + days);
  return d;
}

/** Inclusive calendar-day window for the selected period. */
export function periodWindow(
  period: PeriodId,
  now = new Date(),
): { start: Date; end: Date } {
  const today = startOfDay(now);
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
  const day = startOfDay(new Date(startsAt));
  if (Number.isNaN(day.getTime())) return false;
  const { start, end } = periodWindow(period, now);
  return day.getTime() >= start.getTime() && day.getTime() <= end.getTime();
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
