import type { AgendaEvent } from "../agenda/AgendaContext";
import type { AuthUser } from "../auth/AuthContext";
import type { PresentationSession, TabVisit } from "../crm/PresentationsContext";
import type { VitrineSession, VitrineVisit } from "../crm/VitrinesContext";
import type { Lead, LeadHistoryEntry } from "../data/kanban";
import type {
  Property,
  PropertyPayment,
  PropertyTabContent,
  PropertyZone,
} from "../data/properties";

export type AdminBroker = AuthUser & {
  invitePending: boolean;
  accessUrl?: string;
};

export type AdminStats = {
  period: string;
  startDay: string;
  endDay: string;
  indicators: {
    novosClientes: { count: number; percent: number };
    impulsosGerados: { count: number; percent: number };
    linksRastreaveis: { count: number; percent: number };
  };
  byBroker: Array<{
    email: string;
    name: string;
    novosClientes: number;
    impulsosGerados: number;
    linksRastreaveis: number;
  }>;
  evolution: Array<{
    email: string;
    name: string;
    points: Array<{
      period: string;
      label: string;
      novosClientes: number;
      impulsosGerados: number;
      linksRastreaveis: number;
    }>;
  }>;
};

async function putMediaPart(
  key: string,
  uploadId: string,
  partNumber: number,
  chunk: Blob,
): Promise<{ partNumber: number; etag: string }> {
  const url =
    `/api/media/uploads/${encodeURIComponent(key)}/parts/${partNumber}` +
    `?uploadId=${encodeURIComponent(uploadId)}`;
  let lastError: Error | null = null;
  for (let attempt = 0; attempt < 2; attempt += 1) {
    try {
      const response = await fetch(url, {
        method: "PUT",
        credentials: "include",
        headers: { "content-type": "application/octet-stream" },
        body: chunk,
      });
      const data = (await response.json().catch(() => ({}))) as {
        partNumber?: number;
        etag?: string;
        error?: string;
      };
      if (!response.ok || !data.etag) {
        lastError = new Error(
          data.error || `Não foi possível enviar o arquivo (${response.status}).`,
        );
        if (response.status < 500) break;
        continue;
      }
      return { partNumber: data.partNumber ?? partNumber, etag: data.etag };
    } catch (error) {
      lastError =
        error instanceof Error
          ? error
          : new Error("Não foi possível enviar o arquivo. Tente novamente.");
    }
  }
  throw lastError ?? new Error("Não foi possível enviar o arquivo. Tente novamente.");
}

async function request<T>(path: string, init?: RequestInit): Promise<T> {
  const response = await fetch(`/api/${path}`, {
    credentials: "include",
    headers: {
      "content-type": "application/json",
      ...(init?.headers ?? {}),
    },
    ...init,
  });
  const data = (await response.json().catch(() => ({}))) as T & {
    error?: string;
  };
  if (!response.ok) {
    throw new Error(data.error || `Falha na API (${response.status})`);
  }
  return data;
}

export const api = {
  health(): Promise<{ ok: boolean }> {
    return request("health");
  },

  me(): Promise<{ user: AuthUser }> {
    return request("auth/me");
  },

  login(email: string, password: string): Promise<{ user: AuthUser }> {
    return request("auth/login", {
      method: "POST",
      body: JSON.stringify({ email, password }),
    });
  },

  signup(input: {
    firstName: string;
    lastName: string;
    email: string;
    phone: string;
    password: string;
  }): Promise<{ user: AuthUser }> {
    return request("auth/signup", {
      method: "POST",
      body: JSON.stringify(input),
    });
  },

  adminLogin(email: string, password: string): Promise<{ user: AuthUser }> {
    return request("admin/login", {
      method: "POST",
      body: JSON.stringify({ email, password }),
    });
  },

  adminSignup(input: {
    firstName: string;
    lastName: string;
    email: string;
    phone: string;
    password: string;
  }): Promise<{ user: AuthUser }> {
    return request("admin/signup", {
      method: "POST",
      body: JSON.stringify(input),
    });
  },

  logout(): Promise<{ ok: boolean }> {
    return request("auth/logout", { method: "POST", body: "{}" });
  },

  updateProfile(input: {
    firstName: string;
    phone: string;
    personality: string;
    photoData?: string | null;
    photoMime?: string | null;
  }): Promise<{ user: AuthUser }> {
    return request("profile", {
      method: "PATCH",
      body: JSON.stringify(input),
    });
  },

  listBrokers(): Promise<AdminBroker[]> {
    return request("brokers");
  },

  createBroker(input: {
    firstName: string;
    lastName?: string;
    email: string;
    phone: string;
    password: string;
    canCreateProperty?: boolean;
  }): Promise<{
    broker: AdminBroker;
    accessUrl: string;
    login: string;
    password: string;
  }> {
    return request("brokers", {
      method: "POST",
      body: JSON.stringify(input),
    });
  },

  updateBroker(
    email: string,
    input: {
      firstName?: string;
      lastName?: string;
      phone?: string;
      canCreateProperty?: boolean;
    },
  ): Promise<{ broker: AdminBroker }> {
    return request(`brokers/${encodeURIComponent(email)}`, {
      method: "PATCH",
      body: JSON.stringify(input),
    });
  },

  deleteBroker(email: string): Promise<{ ok: boolean }> {
    return request(`brokers/${encodeURIComponent(email)}`, {
      method: "DELETE",
    });
  },

  inviteBroker(email: string): Promise<{
    broker: AdminBroker;
    accessUrl: string;
    login: string;
    password: string;
  }> {
    return request(`brokers/${encodeURIComponent(email)}/invite`, {
      method: "POST",
      body: "{}",
    });
  },

  getInvite(token: string): Promise<{
    email: string;
    firstName: string;
    lastName: string;
  }> {
    return request(`invite/${encodeURIComponent(token)}`);
  },

  acceptInvite(
    token: string,
    email: string,
    password: string,
  ): Promise<{ user: AuthUser }> {
    return request(`invite/${encodeURIComponent(token)}`, {
      method: "POST",
      body: JSON.stringify({ email, password }),
    });
  },

  adminStats(periodo: string = "hoje"): Promise<AdminStats> {
    return request(`admin/stats?periodo=${encodeURIComponent(periodo)}`);
  },

  listProperties(): Promise<Property[]> {
    return request("properties");
  },

  async uploadPropertyMedia(file: File): Promise<{ url: string }> {
    const started = await request<{
      key: string;
      uploadId: string;
      partSize: number;
    }>("media/uploads", {
      method: "POST",
      body: JSON.stringify({
        fileName: file.name,
        contentType: file.type || "",
        size: file.size,
      }),
    });
    const partSize =
      started.partSize > 0 && started.partSize <= 8 * 1024 * 1024
        ? started.partSize
        : 8 * 1024 * 1024;
    const parts: Array<{ partNumber: number; etag: string }> = [];
    const total = Math.max(1, Math.ceil(file.size / partSize));
    try {
      for (let index = 0; index < total; index += 1) {
        const start = index * partSize;
        const chunk = file.slice(start, Math.min(file.size, start + partSize));
        const partNumber = index + 1;
        const uploaded = await putMediaPart(
          started.key,
          started.uploadId,
          partNumber,
          chunk,
        );
        parts.push(uploaded);
      }
      const done = await request<{ url: string }>(
        `media/uploads/${encodeURIComponent(started.key)}/complete`,
        {
          method: "POST",
          body: JSON.stringify({ uploadId: started.uploadId, parts }),
        },
      );
      if (!done.url) {
        throw new Error("Não foi possível enviar o arquivo. Tente novamente.");
      }
      return done;
    } catch (error) {
      await fetch(
        `/api/media/uploads/${encodeURIComponent(started.key)}/abort`,
        {
          method: "POST",
          credentials: "include",
          headers: { "content-type": "application/json" },
          body: JSON.stringify({ uploadId: started.uploadId }),
        },
      ).catch(() => undefined);
      throw error;
    }
  },

  createProperty(input: {
    name: string;
    zone: PropertyZone;
    image: string;
    teaserVideo?: string | null;
    tabs: PropertyTabContent[];
    payment?: PropertyPayment;
  }): Promise<Property> {
    return request("properties", {
      method: "POST",
      body: JSON.stringify(input),
    });
  },

  updateProperty(
    id: string,
    input: {
      name: string;
      image: string;
      teaserVideo?: string | null;
      tabs: PropertyTabContent[];
      payment?: PropertyPayment;
    },
  ): Promise<Property> {
    return request(`properties/${encodeURIComponent(id)}`, {
      method: "PATCH",
      body: JSON.stringify(input),
    });
  },

  reorderProperties(
    zone: PropertyZone,
    orderedIds: string[],
  ): Promise<Property[]> {
    return request("properties/reorder", {
      method: "PUT",
      body: JSON.stringify({ zone, orderedIds }),
    });
  },

  listLeads(brokerEmail?: string | null): Promise<Lead[]> {
    const q = brokerEmail
      ? `?broker=${encodeURIComponent(brokerEmail)}`
      : "";
    return request(`leads${q}`);
  },

  createLead(input: {
    name: string;
    phone: string;
    campaign: string;
    columnId?: string;
    brokerEmail?: string | null;
  }): Promise<Lead> {
    return request("leads", {
      method: "POST",
      body: JSON.stringify(input),
    });
  },

  updateLead(
    leadId: number,
    input: {
      note?: string;
      columnId?: string;
      temperature?: "quente" | "morno" | "frio" | null;
    },
  ): Promise<Lead> {
    return request(`leads/${leadId}`, {
      method: "PATCH",
      body: JSON.stringify(input),
    });
  },

  updateLeadNote(leadId: number, note: string): Promise<Lead> {
    return this.updateLead(leadId, { note });
  },

  updateLeadColumn(leadId: number, columnId: string): Promise<Lead> {
    return this.updateLead(leadId, { columnId });
  },

  updateLeadTemperature(
    leadId: number,
    temperature: "quente" | "morno" | "frio",
  ): Promise<Lead> {
    return this.updateLead(leadId, { temperature });
  },

  deleteLead(leadId: number): Promise<{ ok: boolean }> {
    return request(`leads/${leadId}`, { method: "DELETE" });
  },

  appendLeadHistory(
    leadId: number,
    entry: Omit<LeadHistoryEntry, "id" | "at"> & { at?: string },
  ): Promise<LeadHistoryEntry> {
    return request(`leads/${leadId}/history`, {
      method: "POST",
      body: JSON.stringify(entry),
    });
  },

  listAgenda(brokerEmail?: string | null): Promise<AgendaEvent[]> {
    const q = brokerEmail
      ? `?broker=${encodeURIComponent(brokerEmail)}`
      : "";
    return request(`agenda${q}`);
  },

  createAgendaEvent(input: {
    leadId: number;
    name: string;
    phone: string;
    campaign: string;
    startsAt?: string;
  }): Promise<AgendaEvent> {
    return request("agenda", {
      method: "POST",
      body: JSON.stringify(input),
    });
  },

  listImpulsos(leadId?: number, brokerEmail?: string | null): Promise<
    Array<{
      id: string;
      leadId?: number;
      startsAt: string;
      message: string;
      presentationLink?: string;
      mediaKind?: string;
      mediaName?: string;
      mediaUrl?: string;
      agendaEventId?: string;
      createdAt: string;
    }>
  > {
    const params = new URLSearchParams();
    if (typeof leadId === "number") params.set("leadId", String(leadId));
    if (brokerEmail) params.set("broker", brokerEmail);
    const qs = params.toString();
    const query = qs ? `impulsos?${qs}` : "impulsos";
    return request(query);
  },

  createImpulso(input: {
    startsAt: string;
    message: string;
    leadId?: number | null;
    presentationLink?: string;
    mediaKind?: "photo" | "video" | null;
    mediaName?: string;
    mediaMime?: string;
    mediaData?: string;
  }): Promise<{
    id: string;
    leadId?: number;
    startsAt: string;
    message: string;
    presentationLink?: string;
    mediaKind?: string;
    mediaName?: string;
    mediaUrl?: string;
    agendaEventId?: string;
  }> {
    return request("impulsos", {
      method: "POST",
      body: JSON.stringify(input),
    });
  },

  updateImpulso(
    impulsoId: string,
    input: {
      startsAt?: string;
      message?: string;
      presentationLink?: string | null;
    },
  ): Promise<{
    id: string;
    leadId?: number;
    startsAt: string;
    message: string;
    presentationLink?: string;
    mediaKind?: string;
    mediaName?: string;
    mediaUrl?: string;
    agendaEventId?: string;
    createdAt: string;
  }> {
    return request(`impulsos/${encodeURIComponent(impulsoId)}`, {
      method: "PATCH",
      body: JSON.stringify(input),
    });
  },

  deleteImpulso(impulsoId: string): Promise<{ ok: boolean }> {
    return request(`impulsos/${encodeURIComponent(impulsoId)}`, {
      method: "DELETE",
    });
  },

  listPresentations(): Promise<
    Array<PresentationSession & { visits?: TabVisit[] }>
  > {
    return request("presentations");
  },

  createPresentation(input: {
    propertyId: string;
    propertyName: string;
    leadId: number;
    leadName: string;
    brokerPhone: string;
  }): Promise<PresentationSession> {
    return request("presentations", {
      method: "POST",
      body: JSON.stringify(input),
    });
  },

  getPresentation(token: string): Promise<{
    session: PresentationSession;
    property: Property | null;
    properties?: Property[];
    visits: TabVisit[];
  }> {
    return request(`presentations/${encodeURIComponent(token)}`);
  },

  markPresentationOpened(token: string): Promise<PresentationSession> {
    return request(`presentations/${encodeURIComponent(token)}/open`, {
      method: "POST",
      body: "{}",
    });
  },

  updatePresentation(
    token: string,
    input: { propertyName: string; propertyId?: string },
  ): Promise<PresentationSession> {
    return request(`presentations/${encodeURIComponent(token)}`, {
      method: "PATCH",
      body: JSON.stringify(input),
    });
  },

  deletePresentation(token: string): Promise<{ ok: boolean }> {
    return request(`presentations/${encodeURIComponent(token)}`, {
      method: "DELETE",
    });
  },

  recordPresentationVisit(
    token: string,
    tabId: string,
    seconds: number,
  ): Promise<TabVisit> {
    return request(`presentations/${encodeURIComponent(token)}/visits`, {
      method: "POST",
      body: JSON.stringify({ tabId, seconds }),
    });
  },

  listVitrines(): Promise<Array<VitrineSession & { visits?: VitrineVisit[] }>> {
    return request("vitrines");
  },

  createVitrine(input: {
    leadId: number;
    leadName: string;
    brokerPhone: string;
    zone?: PropertyZone | null;
    propertyIds: string[];
  }): Promise<VitrineSession> {
    return request("vitrines", {
      method: "POST",
      body: JSON.stringify(input),
    });
  },

  getVitrine(token: string): Promise<{
    session: VitrineSession;
    properties: Property[];
    visits: VitrineVisit[];
  }> {
    return request(`vitrines/${encodeURIComponent(token)}`);
  },

  markVitrineOpened(token: string): Promise<VitrineSession> {
    return request(`vitrines/${encodeURIComponent(token)}/open`, {
      method: "POST",
      body: "{}",
    });
  },

  recordVitrineVisit(
    token: string,
    input: { propertyId?: string | null; zone?: string | null; seconds: number },
  ): Promise<VitrineVisit> {
    return request(`vitrines/${encodeURIComponent(token)}/visits`, {
      method: "POST",
      body: JSON.stringify(input),
    });
  },

  deleteVitrine(token: string): Promise<{ ok: boolean }> {
    return request(`vitrines/${encodeURIComponent(token)}`, {
      method: "DELETE",
    });
  },
};
