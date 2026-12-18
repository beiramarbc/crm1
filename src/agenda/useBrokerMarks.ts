import { useEffect, useState } from "react";
import { api } from "../api/client";
import { useAuth } from "../auth/AuthContext";
import { toneForBrokerName, type BrokerTone } from "./brokerColors";

export type BrokerMark = {
  name: string;
  tone: BrokerTone | null;
};

/** Nome e cor dos corretores, para o admin. Corretores fora da tabela ficam sem cor. */
export function useBrokerMarks(): Record<string, BrokerMark> {
  const { isGerente } = useAuth();
  const [marks, setMarks] = useState<Record<string, BrokerMark>>({});

  useEffect(() => {
    if (!isGerente) {
      setMarks({});
      return;
    }
    let cancelled = false;
    void api
      .listBrokers()
      .then((rows) => {
        if (cancelled) return;
        const next: Record<string, BrokerMark> = {};
        for (const row of rows) {
          const email = row.email.trim().toLowerCase();
          if (!email) continue;
          next[email] = {
            name: row.firstName.trim() || email,
            tone: toneForBrokerName(row.firstName),
          };
        }
        setMarks(next);
      })
      .catch(() => {
        if (!cancelled) setMarks({});
      });
    return () => {
      cancelled = true;
    };
  }, [isGerente]);

  return marks;
}
