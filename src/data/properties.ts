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
};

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

export function normalizeVitrineInfo(
  raw: unknown,
): PropertyVitrineInfo {
  const data =
    raw && typeof raw === "object" ? (raw as Record<string, unknown>) : {};
  const pick = (key: keyof PropertyVitrineInfo) => {
    const value = data[key];
    return typeof value === "string" && value.trim()
      ? value.trim()
      : DEFAULT_VITRINE_INFO[key];
  };
  return {
    suites: pick("suites"),
    vagas: pick("vagas"),
    areaM2: pick("areaM2"),
    entrada: pick("entrada"),
    mensais: pick("mensais"),
    semestrais: pick("semestrais"),
  };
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
  brickell: "/properties/brickell.svg",
  vila: "/properties/vila-lavanda.svg",
  ocean: "/properties/ocean-tower.svg",
  horizon: "/properties/horizon-bay.svg",
  atlantico: "/properties/atlantico.svg",
  nautica: "/properties/nautica.svg",
  jardins: "/properties/jardins.svg",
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
