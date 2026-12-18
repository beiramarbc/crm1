export const BROKER_TONES = {
  vinicius: "vinicius",
  suellen: "suellen",
  bruno: "bruno",
} as const;

export type BrokerTone = keyof typeof BROKER_TONES;

/** Cor fixa do corretor na agenda do admin. Nome fora da tabela não tem cor. */
export function toneForBrokerName(firstName: string): BrokerTone | null {
  const key = firstName
    .trim()
    .toLowerCase()
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "");
  if (key in BROKER_TONES) return key as BrokerTone;
  return null;
}
