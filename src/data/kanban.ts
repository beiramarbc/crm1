export type LeadTag = {
  label: string;
  tone: "demo" | "hot" | "neutral" | "muted";
};

export type LeadHistoryEntry = {
  id: string;
  at: string;
  kind:
    | "presentation_sent"
    | "presentation_opened"
    | "tab_view"
    | "vitrine_sent"
    | "vitrine_opened";
  summary: string;
  propertyId?: string;
  propertyName?: string;
  tabId?: string;
  seconds?: number;
};

export type LeadTemperature = "quente" | "morno" | "frio";

export type Lead = {
  id: number;
  brokerEmail?: string;
  name: string;
  source: string;
  tags: LeadTag[];
  phone: string;
  location?: string;
  interest?: string;
  value?: string;
  note?: string;
  temperature?: LeadTemperature;
  columnId: ColumnId;
  history: LeadHistoryEntry[];
};

export type ColumnId =
  | "novos-leads"
  | "em-atendimento"
  | "follow-up"
  | "buscar-opcoes"
  | "call"
  | "visita"
  | "fechamento";

export type KanbanColumn = {
  id: ColumnId;
  title: string;
  color: string;
};

export const KANBAN_COLUMNS: KanbanColumn[] = [
  { id: "novos-leads", title: "Novos leads", color: "#f08a24" },
  { id: "em-atendimento", title: "Em atendimento", color: "#2f7cf6" },
  { id: "follow-up", title: "Follow up", color: "#7b5cff" },
  { id: "buscar-opcoes", title: "Buscar opções", color: "#2fbf5b" },
  { id: "call", title: "Call", color: "#2cb8a8" },
  { id: "visita", title: "Visita", color: "#f29a2e" },
  { id: "fechamento", title: "Fechamento", color: "#e23b6b" },
];

function lead(
  partial: Omit<Lead, "history" | "tags"> & {
    tags?: LeadTag[];
    history?: LeadHistoryEntry[];
  },
): Lead {
  return {
    ...partial,
    tags: partial.tags ?? [],
    history: partial.history ?? [],
  };
}

export const SAMPLE_LEADS: Lead[] = [
  lead({
    id: 109,
    name: "Sofia Ribeiro",
    source: "Site",
    tags: [{ label: "Demo UltraView", tone: "demo" }],
    phone: "+55 (99) 00200003",
    location: "Balneário Camboriú",
    interest: "Studio mobiliado",
    value: "R$ 420,00",
    columnId: "novos-leads",
  }),
  lead({
    id: 108,
    name: "Lucas Andrade",
    source: "Google Ads",
    tags: [{ label: "Apresentação", tone: "neutral" }],
    phone: "+55 (47) 98812-4410",
    location: "Itajaí",
    interest: "Investimento lançamento",
    value: "R$ 780.000,00",
    note: "Pediu opções até R$ 900 mil.",
    columnId: "novos-leads",
  }),
  lead({
    id: 107,
    name: "Camila Duarte",
    source: "Instagram Ads",
    tags: [{ label: "Demo UltraView", tone: "demo" }],
    phone: "+55 (47) 99100-2211",
    location: "Balneário Camboriú",
    interest: "3 suítes vista mar",
    value: "R$ 2.450.000,00",
    columnId: "novos-leads",
  }),
  lead({
    id: 106,
    name: "Rafael Nunes",
    source: "WhatsApp",
    tags: [{ label: "Quente", tone: "hot" }],
    phone: "+55 (11) 97455-8800",
    location: "Praia Brava",
    interest: "Cobertura duplex",
    value: "R$ 4.200.000,00",
    note: "Quer visita ainda esta semana.",
    columnId: "novos-leads",
  }),
  lead({
    id: 104,
    name: "Helena Costa",
    source: "Indicação",
    tags: [{ label: "Demo UltraView", tone: "demo" }],
    phone: "+55 (47) 99661-3344",
    location: "Barra Norte",
    interest: "Apartamento família",
    value: "R$ 1.150.000,00",
    columnId: "novos-leads",
  }),
  lead({
    id: 98,
    name: "Eduardo Pires",
    source: "Manual",
    tags: [{ label: "Apresentação", tone: "neutral" }],
    phone: "+55 (48) 99122-7788",
    location: "Itapema",
    interest: "Studio investimento",
    value: "R$ 560.000,00",
    columnId: "novos-leads",
  }),
  lead({
    id: 95,
    name: "Juliana Mendes",
    source: "Meta Ads",
    tags: [{ label: "Demo UltraView", tone: "demo" }],
    phone: "+55 (47) 98877-1122",
    location: "Balneário Camboriú",
    interest: "2 dormitórios mobiliado",
    value: "R$ 980.000,00",
    columnId: "novos-leads",
  }),
  lead({
    id: 101,
    name: "Ana Beatriz Lima",
    source: "Instagram Ads",
    tags: [{ label: "Demo UltraView", tone: "demo" }],
    phone: "+55 (99) 00100001",
    location: "Balneário Camboriú",
    interest: "2 dormitórios vista mar",
    value: "R$ 890,00",
    columnId: "novos-leads",
  }),
  lead({
    id: 88,
    name: "Bozzano Jr",
    source: "Manual",
    tags: [{ label: "Quente", tone: "hot" }],
    phone: "+55 (11) 961964001",
    location: "Praia Brava",
    interest: "Moradia Italian",
    value: "R$ 6.000.000,00",
    note: "Conhece os empreendimentos da FG...",
    columnId: "em-atendimento",
  }),
  lead({
    id: 97,
    name: "Carla Fonseca",
    source: "Site",
    tags: [{ label: "Demo UltraView", tone: "demo" }],
    phone: "+55 (47) 99901-5566",
    location: "Balneário Camboriú",
    interest: "Apartamento 3 suítes",
    value: "R$ 1.890.000,00",
    note: "Retornar na segunda-feira.",
    columnId: "follow-up",
  }),
  lead({
    id: 94,
    name: "Thiago Barbosa",
    source: "Google Ads",
    tags: [{ label: "Apresentação", tone: "neutral" }],
    phone: "+55 (47) 98444-9090",
    location: "Itajaí",
    interest: "Sala comercial",
    value: "R$ 720.000,00",
    columnId: "follow-up",
  }),
  lead({
    id: 91,
    name: "Beatriz Almeida",
    source: "WhatsApp",
    tags: [{ label: "Quente", tone: "hot" }],
    phone: "+55 (11) 97777-2211",
    location: "Praia Brava",
    interest: "Cobertura com piscina",
    value: "R$ 5.400.000,00",
    note: "Aguardando retorno do marido.",
    columnId: "follow-up",
  }),
  lead({
    id: 89,
    name: "Paulo Henrique",
    source: "Indicação",
    tags: [{ label: "Demo UltraView", tone: "demo" }],
    phone: "+55 (47) 99118-3344",
    location: "Barra Sul",
    interest: "Studio lançamento",
    value: "R$ 640.000,00",
    columnId: "follow-up",
  }),
  lead({
    id: 105,
    name: "Mariana Souza",
    source: "Meta Ads",
    tags: [{ label: "Demo UltraView", tone: "demo" }],
    phone: "+55 (99) 00100005",
    location: "Balneário Camboriú",
    interest: "Apartamento família",
    value: "R$ 1,50",
    note: "Pronto para morar",
    columnId: "buscar-opcoes",
  }),
  lead({
    id: 103,
    name: "Fernanda Rocha",
    source: "Indicação",
    tags: [{ label: "Demo UltraView", tone: "demo" }],
    phone: "+55 (47) 98800-1212",
    location: "Balneário Camboriú",
    interest: "2 dormitórios",
    value: "R$ 1.200.000,00",
    columnId: "call",
  }),
  lead({
    id: 100,
    name: "Patricia Altmann Loos",
    source: "WhatsApp",
    tags: [{ label: "Apresentação", tone: "neutral" }],
    phone: "+55 (47) 99955-7788",
    location: "Balneário Camboriú",
    interest: "Apartamento Skyline",
    value: "R$ 2.100.000,00",
    note: "Patricia ficou de marcar visita no Skyline.",
    columnId: "call",
  }),
  lead({
    id: 99,
    name: "Marcos Plasnox",
    source: "Manual",
    tags: [{ label: "Demo UltraView", tone: "demo" }],
    phone: "+55 (47) 99123-4567",
    location: "Balneário Camboriú",
    interest: "Apartamento família",
    value: "R$ 3.200.000,00",
    note: "3 suítes 2 vagas no mínimo...",
    columnId: "visita",
  }),
  lead({
    id: 92,
    name: "Teste 10",
    source: "WhatsApp",
    tags: [{ label: "Quente", tone: "hot" }],
    phone: "+55 (99) 00000010",
    location: "Itajaí",
    interest: "Studio",
    value: "R$ 450.000,00",
    columnId: "visita",
  }),
  lead({
    id: 76,
    name: "Civenil",
    source: "WhatsApp",
    tags: [{ label: "Demo UltraView", tone: "demo" }],
    phone: "+55 (47) 98765-4321",
    location: "Praia Brava",
    interest: "Apartamento vista mar",
    value: "R$ 1.780.000,00",
    columnId: "visita",
  }),
  lead({
    id: 74,
    name: "Renata Oliveira",
    source: "Site",
    tags: [{ label: "Apresentação", tone: "neutral" }],
    phone: "+55 (47) 99600-8899",
    location: "Barra Norte",
    interest: "Cobertura",
    value: "R$ 4.800.000,00",
    note: "Visita agendada para sábado 10h.",
    columnId: "visita",
  }),
  lead({
    id: 71,
    name: "Gustavo Lima",
    source: "Google Ads",
    tags: [{ label: "Demo UltraView", tone: "demo" }],
    phone: "+55 (11) 95555-6677",
    location: "Itapema",
    interest: "Casa condomínio",
    value: "R$ 2.950.000,00",
    columnId: "visita",
  }),
  lead({
    id: 68,
    name: "Larissa Prado",
    source: "Instagram Ads",
    tags: [{ label: "Quente", tone: "hot" }],
    phone: "+55 (47) 99333-2211",
    location: "Balneário Camboriú",
    interest: "Studio mobiliado",
    value: "R$ 690.000,00",
    columnId: "visita",
  }),
  lead({
    id: 65,
    name: "Diego Martins",
    source: "Indicação",
    tags: [{ label: "Demo UltraView", tone: "demo" }],
    phone: "+55 (47) 98811-0099",
    location: "Praia Brava",
    interest: "3 suítes",
    value: "R$ 2.300.000,00",
    note: "Comparando dois empreendimentos.",
    columnId: "visita",
  }),
];

export function contactLabel(count: number): string {
  return count === 1 ? "1 contato" : `${count} contatos`;
}

export function impulsoLabel(count: number): string {
  if (count === 1) return "1 impulso";
  return `${count} impulsos`;
}

export function whatsappUrl(phone: string): string {
  const digits = phone.replace(/\D/g, "");
  return `https://wa.me/${digits}`;
}

/** Link nativo para a folha “Ligar” do iPhone. */
export function telUrl(phone: string): string {
  const digits = phone.replace(/\D/g, "");
  if (!digits) return "";
  if (digits.startsWith("55")) return `tel:+${digits}`;
  if (digits.length === 10 || digits.length === 11) return `tel:+55${digits}`;
  return `tel:${digits}`;
}
