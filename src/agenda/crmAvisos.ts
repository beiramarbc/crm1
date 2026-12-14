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
