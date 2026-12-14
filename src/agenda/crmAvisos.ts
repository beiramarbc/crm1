import type { AgendaEvent } from "./AgendaContext";
import { isAgendaScheduledImpulso } from "../data/impulsos";

function messageFromTitle(title: string): string {
  const split = title.indexOf(": ");
  const message = split >= 0 ? title.slice(split + 2) : title;
  return message.replace(/…+$/u, "").trim();
}

/** Impulso que o corretor marcou na agenda, sem o contato automático nem o registro de envio. */
export function isBrokerScheduledEvent(event: Pick<AgendaEvent, "title">): boolean {
  return isAgendaScheduledImpulso({ message: messageFromTitle(event.title) });
}

function startOfDay(date: Date): Date {
  const next = new Date(date);
  next.setHours(0, 0, 0, 0);
  return next;
}

function formatWhen(iso: string): string {
  const date = new Date(iso);
  const day = startOfDay(date);
  const today = startOfDay(new Date());
  const diffDays = Math.round((day.getTime() - today.getTime()) / 86_400_000);
  const time = date.toLocaleTimeString("pt-BR", {
    hour: "2-digit",
    minute: "2-digit",
  });
  if (diffDays === 0) return `Hoje, ${time}`;
  if (diffDays === 1) return `Amanhã, ${time}`;
  const dateLabel = date.toLocaleDateString("pt-BR", {
    day: "2-digit",
    month: "2-digit",
  });
  return `${dateLabel}, ${time}`;
}

export function formatCrmAviso(event: AgendaEvent, brokerName?: string): string {
  const title = event.title.trim();
  const split = title.indexOf(": ");
  const client = split >= 0 ? title.slice(0, split).trim() : title;
  const message = split >= 0 ? title.slice(split + 2).trim() : "";
  const parts = [formatWhen(event.startsAt)];
  if (brokerName) parts.push(brokerName);
  parts.push(client);
  if (message) parts.push(message);
  return parts.join(", ");
}

/** Impulsos futuros da agenda, do mais próximo ao mais distante. */
export function upcomingBrokerAvisos(events: AgendaEvent[], now = Date.now()): AgendaEvent[] {
  const cutoff = now - 60_000;
  return [...events]
    .filter((event) => {
      const at = new Date(event.startsAt).getTime();
      return Number.isFinite(at) && at >= cutoff && isBrokerScheduledEvent(event);
    })
    .sort((a, b) => new Date(a.startsAt).getTime() - new Date(b.startsAt).getTime());
}
