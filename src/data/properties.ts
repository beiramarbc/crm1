export type PropertyZone = "frente-mar" | "quadra-mar" | "segunda-quadra";

export type PropertyTabId =
  | "empreendimento"
  | "apartamento"
  | "localizacao"
  | "condicao";

export type PropertyMedia = {
  kind: "image" | "video";
  src: string;
};

export type PropertyTabContent = {
  id: PropertyTabId;
  title: string;
  media: PropertyMedia;
  text: string;
};

export type PropertyVitrineInfo = {
  suites: string;
  vagas: string;
  areaM2: string;
  entrada: string;
  mensais: string;
  semestrais: string;
  /** Linha DADOS preenchida pelo corretor. */
  dados?: string;
  /** Bloco REFORÇOS. */
  reforcos?: string;
  /** Bloco VALOR FINAL. */
  valorFinal?: string;
  /** true quando o cadastro gravou a condição de pagamento. */
  paymentSet?: boolean;
};

export type PropertyPayment = {
  dados: string;
  entrada: string;
  mensais: string;
  reforcos: string;
  valorFinal: string;
};

export const EMPTY_PAYMENT: PropertyPayment = {
  dados: "",
  entrada: "",
  mensais: "",
  reforcos: "",
  valorFinal: "",
};

export const PAYMENT_FIELD_DEFS: {
  key: keyof PropertyPayment;
  label: string;
  placeholder: string;
}[] = [
  {
    key: "dados",
    label: "DADOS",
    placeholder: "Ex.: 3 suítes · 2 vagas · 142 m²",
  },
  { key: "entrada", label: "ENTRADA", placeholder: "Ex.: R$ 250 mil" },
  { key: "mensais", label: "MENSAIS", placeholder: "Ex.: 48x R$ 8.900" },
  { key: "reforcos", label: "REFORÇOS", placeholder: "Ex.: 4x R$ 45 mil" },
  { key: "valorFinal", label: "VALOR FINAL", placeholder: "Ex.: R$ 1.890.000" },
];

export type Property = {
  id: string;
  name: string;
  zone: PropertyZone;
  image: string;
  tabs: PropertyTabContent[];
  /** Ordem na galeria da zona (menor = mais à esquerda / cima). */
  sortOrder?: number;
  /** URL do vídeo teaser (armazenado fora do D1). */
  teaserVideo?: string;
  /** Dados exibidos na vitrine. */
  vitrine?: PropertyVitrineInfo;
};

export const DEFAULT_VITRINE_INFO: PropertyVitrineInfo = {
  suites: "3",
  vagas: "2",
  areaM2: "120",
  entrada: "R$ 250 mil",
  mensais: "R$ 8.900",
  semestrais: "R$ 45 mil",
};

function clipPaymentText(value: unknown): string {
  return typeof value === "string" ? value.trim().slice(0, 160) : "";
}

export function normalizeVitrineInfo(
  raw: unknown,
): PropertyVitrineInfo {
  const data =
    raw && typeof raw === "object" ? (raw as Record<string, unknown>) : {};
  const paymentSet = data.paymentSet === true;
  const pick = (key: "suites" | "vagas" | "areaM2" | "entrada" | "mensais" | "semestrais") => {
    const value = data[key];
    return typeof value === "string" && value.trim()
      ? value.trim()
      : DEFAULT_VITRINE_INFO[key];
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

export function paymentFromProperty(property: {
  vitrine?: PropertyVitrineInfo | null;
}): PropertyPayment | null {
  const info = property.vitrine;
  if (!info?.paymentSet) return null;
  return {
    dados: info.dados?.trim() ?? "",
    entrada: info.entrada?.trim() ?? "",
    mensais: info.mensais?.trim() ?? "",
    reforcos: info.reforcos?.trim() ?? "",
    valorFinal: info.valorFinal?.trim() ?? "",
  };
}

export function paymentSummary(payment: PropertyPayment): string {
  const lines = [
    payment.dados.trim() ? `DADOS: ${payment.dados.trim()}` : "",
    payment.entrada.trim() ? `ENTRADA: ${payment.entrada.trim()}` : "",
    payment.mensais.trim() ? `MENSAIS: ${payment.mensais.trim()}` : "",
    payment.reforcos.trim() ? `REFORÇOS: ${payment.reforcos.trim()}` : "",
    payment.valorFinal.trim() ? `VALOR FINAL: ${payment.valorFinal.trim()}` : "",
  ].filter(Boolean);
  return lines.join("\n");
}

export function paymentHasText(payment: PropertyPayment): boolean {
  return Object.values(payment).some((value) => value.trim().length > 0);
}

export type PropertySectionMeta = {
  id: PropertyZone;
  title: string;
};

export const PROPERTY_TAB_DEFS: { id: PropertyTabId; title: string }[] = [
  { id: "empreendimento", title: "Empreendimento" },
  { id: "apartamento", title: "Apartamento" },
  { id: "localizacao", title: "Localização" },
  { id: "condicao", title: "Condição de pagamento" },
];

export const ZONE_LABELS: Record<PropertyZone, string> = {
  "frente-mar": "Frente Mar",
  "quadra-mar": "Quadra Mar",
  "segunda-quadra": "2ª Quadra",
};

export const PROPERTY_SECTIONS_META: PropertySectionMeta[] = [
  { id: "frente-mar", title: ZONE_LABELS["frente-mar"] },
  { id: "quadra-mar", title: ZONE_LABELS["quadra-mar"] },
  { id: "segunda-quadra", title: ZONE_LABELS["segunda-quadra"] },
];

const SAMPLE_IMAGES = {
  brickell: "/properties/brickell.jpg",
  vila: "/properties/vila-lavanda.jpg",
  ocean: "/properties/ocean-tower.jpg",
  horizon: "/properties/horizon-bay.jpg",
  atlantico: "/properties/atlantico.jpg",
  nautica: "/properties/nautica.jpg",
  jardins: "/properties/jardins.jpg",
} as const;

function buildTabs(
  name: string,
  cover: string,
  extras: [string, string, string],
): PropertyTabContent[] {
  const [apt, loc, pay] = extras;
  return [
    {
      id: "empreendimento",
      title: "Empreendimento",
      media: { kind: "image", src: cover },
      text: `${name} é um empreendimento de alto padrão em Balneário Camboriú, com arquitetura contemporânea, áreas de lazer completas e vista privilegiada.`,
    },
    {
      id: "apartamento",
      title: "Apartamento",
      media: { kind: "image", src: apt },
      text: `Plantas generosas, acabamento premium e living integrado. Ideal para moradia ou investimento com ótima liquidez.`,
    },
    {
      id: "localizacao",
      title: "Localização",
      media: { kind: "image", src: loc },
      text: `Localização estratégica perto da praia, comércio e serviços. Fácil acesso às principais vias da cidade.`,
    },
    {
      id: "condicao",
      title: "Condição de pagamento",
      media: { kind: "image", src: pay },
      text: `Entrada facilitada, parcelas durante a obra e saldo na entrega. Consulte o corretor para simulação personalizada.`,
    },
  ];
}

function sampleProperty(
  id: string,
  name: string,
  zone: PropertyZone,
  cover: string,
): Property {
  return {
    id,
    name,
    zone,
    image: cover,
    tabs: buildTabs(name, cover, [
      SAMPLE_IMAGES.vila,
      SAMPLE_IMAGES.ocean,
      SAMPLE_IMAGES.brickell,
    ]),
  };
}

export const SAMPLE_PROPERTIES: Property[] = (
  ["frente-mar", "quadra-mar", "segunda-quadra"] as PropertyZone[]
).flatMap((zone) => [
  sampleProperty(`${zone}-1`, "Brickell", zone, SAMPLE_IMAGES.brickell),
  sampleProperty(`${zone}-2`, "Vila Lavanda", zone, SAMPLE_IMAGES.vila),
  sampleProperty(`${zone}-3`, "Ocean Tower", zone, SAMPLE_IMAGES.ocean),
  sampleProperty(`${zone}-4`, "Horizon Bay", zone, SAMPLE_IMAGES.horizon),
  sampleProperty(`${zone}-5`, "Residencial Atlântico", zone, SAMPLE_IMAGES.atlantico),
  sampleProperty(`${zone}-6`, "Torre Náutica", zone, SAMPLE_IMAGES.nautica),
  sampleProperty(`${zone}-7`, "Jardins do Mar", zone, SAMPLE_IMAGES.jardins),
]);

export function emptyTabsFromCover(cover: string): PropertyTabContent[] {
  return PROPERTY_TAB_DEFS.map((tab) => ({
    id: tab.id,
    title: tab.title,
    media: { kind: "image", src: cover },
    text: "",
  }));
}
