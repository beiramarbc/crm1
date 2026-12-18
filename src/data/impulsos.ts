/** Só impulsos criados na agenda — exclui cadastro automático e registros de compartilhamento. */
export function isAgendaScheduledImpulso(row: {
  message: string;
}): boolean {
  const message = row.message.trim();
  if (message === "Próximo contato" || message === "Novo cliente") return false;
  if (message.startsWith("Apresentação compartilhada:")) return false;
  if (message.startsWith("Vitrine compartilhada:")) return false;
  return true;
}

/** Próximo impulso futuro da agenda (mais cedo a partir de agora). */
export function nextAgendaImpulso<T extends { startsAt: string }>(
  rows: T[],
  now = new Date(),
): T | null {
  const nowMs = now.getTime();
  const upcoming = rows
    .filter((row) => {
      const at = new Date(row.startsAt).getTime();
      return Number.isFinite(at) && at >= nowMs;
    })
    .sort(
      (a, b) =>
        new Date(a.startsAt).getTime() - new Date(b.startsAt).getTime(),
    );
  return upcoming[0] ?? null;
}
