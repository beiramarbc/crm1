import type { ReactNode } from "react";
import {
  PAYMENT_FIELD_DEFS,
  paymentFromProperty,
  type Property,
  type PropertyPayment,
} from "../data/properties";
import { TextField } from "./TextField";

const BLOCKS: { key: keyof PropertyPayment; label: string }[] = [
  { key: "entrada", label: "ENTRADA" },
  { key: "mensais", label: "MENSAIS" },
  { key: "reforcos", label: "REFORÇOS" },
  { key: "valorFinal", label: "VALOR FINAL" },
];

function shown(value: string): string {
  const text = value.trim();
  return text || "—";
}

export function PaymentConditionBoard({
  title,
  payment,
  variant,
}: {
  title: string;
  payment: PropertyPayment;
  variant: "overlay" | "panel";
}) {
  return (
    <div
      className={`pay-board pay-board--${variant}`}
      aria-label="Condição de pagamento"
    >
      <h2 className="pay-board__title">{title.trim() || "Imóvel"}</h2>
      <p className="pay-board__dados">
        <span>DADOS</span>
        <strong>{shown(payment.dados)}</strong>
      </p>
      <div className="pay-board__grid">
        {BLOCKS.map((block) => (
          <div key={block.key} className="pay-board__block">
            <span>{block.label}</span>
            <strong>{shown(payment[block.key])}</strong>
          </div>
        ))}
      </div>
    </div>
  );
}

export function FichaPaymentSlot({
  property,
  tabId,
  fallback = null,
}: {
  property: Property;
  tabId: string;
  fallback?: ReactNode;
}) {
  const payment = tabId === "condicao" ? paymentFromProperty(property) : null;
  if (!payment) return <>{fallback}</>;
  return (
    <div className="ficha-content ficha-content--pay">
      <PaymentConditionBoard
        title={property.name}
        payment={payment}
        variant="overlay"
      />
    </div>
  );
}

function scrollFieldIntoView(el: HTMLElement) {
  const scroller = el.closest(".new-property");
  if (!(scroller instanceof HTMLElement)) return;
  window.setTimeout(() => {
    const field = el.getBoundingClientRect();
    const box = scroller.getBoundingClientRect();
    const margin = 12;
    if (field.bottom > box.bottom - margin) {
      scroller.scrollBy({
        top: field.bottom - (box.bottom - margin),
        behavior: "smooth",
      });
    } else if (field.top < box.top + margin) {
      scroller.scrollBy({
        top: field.top - (box.top + margin),
        behavior: "smooth",
      });
    }
  }, 280);
}

export function PaymentFields({
  value,
  onChange,
}: {
  value: PropertyPayment;
  onChange: (next: PropertyPayment) => void;
}) {
  return (
    <div className="new-property__payment">
      {PAYMENT_FIELD_DEFS.map((field) => (
        <TextField
          key={field.key}
          id={`payment-${field.key}`}
          label={field.label}
          placeholder={field.placeholder}
          value={value[field.key]}
          enterKeyHint="next"
          onChange={(event) =>
            onChange({ ...value, [field.key]: event.target.value })
          }
          onFocus={(event) => scrollFieldIntoView(event.currentTarget)}
        />
      ))}
    </div>
  );
}
