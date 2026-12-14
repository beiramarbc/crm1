import {
  createContext,
  useContext,
  useEffect,
  useMemo,
  useState,
  type ReactNode,
} from "react";
import { api } from "../api/client";

export type UserRole = "gerente" | "corretor";

export type AuthUser = {
  firstName: string;
  lastName: string;
  email: string;
  phone: string;
  role: UserRole;
  personality: string;
  photoUrl?: string;
  canCreateProperty: boolean;
};

type AuthContextValue = {
  user: AuthUser | null;
  loading: boolean;
  isGerente: boolean;
  login: (email: string, password: string) => Promise<void>;
  adminLogin: (email: string, password: string) => Promise<void>;
  signup: (data: {
    firstName: string;
    lastName: string;
    email: string;
    phone: string;
    password: string;
  }) => Promise<void>;
  adminSignup: (data: {
    firstName: string;
    lastName: string;
    email: string;
    phone: string;
    password: string;
  }) => Promise<void>;
  logout: () => Promise<void>;
  updateProfile: (input: {
    firstName: string;
    phone: string;
    personality: string;
    photoData?: string | null;
    photoMime?: string | null;
  }) => Promise<void>;
};

const AuthContext = createContext<AuthContextValue | null>(null);

function normalizeUser(raw: Partial<AuthUser> & { email: string }): AuthUser {
  const role = raw.role === "gerente" ? "gerente" : "corretor";
  return {
    firstName: raw.firstName ?? "",
    lastName: raw.lastName ?? "",
    email: raw.email,
    phone: raw.phone ?? "",
    role,
    personality: raw.personality ?? "",
    photoUrl: raw.photoUrl || undefined,
    canCreateProperty:
      role === "gerente" || raw.canCreateProperty !== false,
  };
}

export function AuthProvider({ children }: { children: ReactNode }) {
  const [user, setUser] = useState<AuthUser | null>(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    let cancelled = false;
    (async () => {
      try {
        const { user: me } = await api.me();
        if (!cancelled) setUser(normalizeUser(me));
      } catch {
        if (!cancelled) setUser(null);
      } finally {
        if (!cancelled) setLoading(false);
      }
    })();
    return () => {
      cancelled = true;
    };
  }, []);

  const value = useMemo<AuthContextValue>(
    () => ({
      user,
      loading,
      isGerente: user?.role === "gerente",
      async login(email, password) {
        const { user: next } = await api.login(email, password);
        setUser(normalizeUser(next));
      },
      async adminLogin(email, password) {
        const { user: next } = await api.adminLogin(email, password);
        setUser(normalizeUser(next));
      },
      async signup(data) {
        const { user: next } = await api.signup(data);
        setUser(normalizeUser(next));
      },
      async adminSignup(data) {
        const { user: next } = await api.adminSignup(data);
        setUser(normalizeUser(next));
      },
      async logout() {
        try {
          await api.logout();
        } catch {
          // limpa sessão local mesmo se a API falhar
        }
        setUser(null);
      },
      async updateProfile(input) {
        const { user: next } = await api.updateProfile(input);
        setUser(normalizeUser(next));
      },
    }),
    [user, loading],
  );

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}

export function useAuth() {
  const ctx = useContext(AuthContext);
  if (!ctx) {
    throw new Error("useAuth deve ser usado dentro de AuthProvider");
  }
  return ctx;
}

export function roleLabel(role: UserRole): string {
  return role === "gerente" ? "Gerente" : "Corretor";
}
