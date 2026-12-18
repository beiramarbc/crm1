import {
  useEffect,
  useMemo,
  useRef,
  useState,
  type PointerEvent as ReactPointerEvent,
} from "react";
import { PaymentConditionBoard } from "./PaymentConditionBoard";
import {
  DEFAULT_VITRINE_INFO,
  PROPERTY_SECTIONS_META,
  normalizeVitrineInfo,
  paymentFromProperty,
  type Property,
  type PropertyZone,
} from "../data/properties";
import { whatsappUrl } from "../data/kanban";

const SWIPE_THRESHOLD_PX = 48;

function sortZoneProperties(items: Property[]) {
  return [...items].sort((a, b) => {
    const orderA = a.sortOrder ?? 0;
    const orderB = b.sortOrder ?? 0;
    if (orderA !== orderB) return orderA - orderB;
    return a.id.localeCompare(b.id);
  });
}

type VitrineShowcaseProps = {
  properties: Property[];
  initialZone?: PropertyZone;
  initialPropertyId?: string;
  brokerPhone?: string;
  onOpenProperty: (property: Property) => void;
  onZoneChange?: (zone: PropertyZone) => void;
  onActivePropertyChange?: (property: Property | null) => void;
  /** Corretor: dois botões abaixo do card (compartilhar + selecionar). */
  showBrokerActions?: boolean;
  selectedPropertyIds?: string[];
  onSelectedPropertyIdsChange?: (ids: string[]) => void;
  onShare?: () => void;
  backTo?: string;
  onBack?: () => void;
};

function LogoMark() {
  return (
    <svg viewBox="0 0 72 72" className="vitrine-logo__mark" aria-hidden="true">
      <path
        d="M20 16h14.8c7.2 0 11.8 3.6 11.8 9.2 0 3.5-1.9 6.2-5 7.7 4.1 1.3 6.8 4.5 6.8 9 0 6.3-5 10.3-13.2 10.3H20V16zm9.8 8.2v6.7h4.2c2.7 0 4.2-1.2 4.2-3.4s-1.5-3.3-4.1-3.3h-4.3zm0 14.6v7.3h5.2c3.1 0 5-1.4 5-3.7s-1.9-3.6-5.1-3.6h-5.1z"
        fill="currentColor"
      />
      <path
        d="M18 56c8.5-4 22-4 30.5 0M26 61c6-2.4 15-2.4 21 0"
        fill="none"
        stroke="currentColor"
        strokeWidth="2.2"
        strokeLinecap="round"
      />
    </svg>
  );
}

export function VitrineShowcase({
  properties,
  initialZone,
  initialPropertyId,
  brokerPhone,
  onOpenProperty,
  onZoneChange,
  onActivePropertyChange,
  showBrokerActions,
  selectedPropertyIds,
  onSelectedPropertyIdsChange,
  onShare,
  onBack,
}: VitrineShowcaseProps) {
  const zones = PROPERTY_SECTIONS_META;
  const focusProperty = useMemo(
    () =>
      initialPropertyId
        ? properties.find((item) => item.id === initialPropertyId)
        : undefined,
    [initialPropertyId, properties],
  );
  const [zone, setZone] = useState<PropertyZone>(
    focusProperty?.zone ?? initialZone ?? zones[0]?.id ?? "frente-mar",
  );
  const [index, setIndex] = useState(0);
  const [menuOpen, setMenuOpen] = useState(false);
  const [selecting, setSelecting] = useState(false);
  const selectedSet = useMemo(
    () => new Set(selectedPropertyIds ?? properties.map((item) => item.id)),
    [selectedPropertyIds, properties],
  );
  const focusedPropertyRef = useRef<string | null>(null);
  const pendingIndexRef = useRef<number | null>(null);
  const swipeRef = useRef<{
    pointerId: number;
    x: number;
    y: number;
    swiped: boolean;
  } | null>(null);
  const suppressClickRef = useRef(false);

  useEffect(() => {
    if (focusProperty?.zone) {
      setZone(focusProperty.zone);
      return;
    }
    if (initialZone) setZone(initialZone);
  }, [focusProperty?.zone, initialZone]);

  const zoneProperties = useMemo(
    () =>
      sortZoneProperties(properties.filter((item) => item.zone === zone)),
    [properties, zone],
  );

  const populatedZones = useMemo(
    () =>
      zones
        .map((item) => item.id)
        .filter((id) => properties.some((item) => item.zone === id)),
    [zones, properties],
  );

  const visibleZones = useMemo(
    () => zones.filter((item) => populatedZones.includes(item.id)),
    [zones, populatedZones],
  );

  const canNavigate = zoneProperties.length > 1 || populatedZones.length > 1;

  useEffect(() => {
    if (populatedZones.length === 0) return;
    if (populatedZones.includes(zone)) return;
    const fallback = populatedZones[0];
    setZone(fallback);
    onZoneChange?.(fallback);
  }, [populatedZones, zone, onZoneChange]);

  useEffect(() => {
    if (pendingIndexRef.current != null) {
      setIndex(pendingIndexRef.current);
      pendingIndexRef.current = null;
      focusedPropertyRef.current =
        focusProperty?.zone === zone ? focusProperty.id : null;
      return;
    }
    if (focusProperty?.zone === zone) {
      // Only snap once to the sent property; never fight user swipe/pager.
      if (focusedPropertyRef.current === focusProperty.id) return;
      const focusIndex = zoneProperties.findIndex(
        (item) => item.id === focusProperty.id,
      );
      setIndex(focusIndex >= 0 ? focusIndex : 0);
      focusedPropertyRef.current = focusProperty.id;
      return;
    }
    focusedPropertyRef.current = null;
    setIndex(0);
  }, [zone, zoneProperties, focusProperty]);

  const active = zoneProperties[index] ?? null;
  const info = normalizeVitrineInfo(active?.vitrine ?? DEFAULT_VITRINE_INFO);
  const payment = active ? paymentFromProperty(active) : null;

  useEffect(() => {
    onActivePropertyChange?.(active);
  }, [active, onActivePropertyChange]);

  const waHref = brokerPhone?.trim()
    ? whatsappUrl(brokerPhone.trim())
    : undefined;

  function selectZone(next: PropertyZone) {
    pendingIndexRef.current = null;
    setZone(next);
    onZoneChange?.(next);
    setMenuOpen(false);
  }

  function go(delta: number) {
    if (!canNavigate || delta === 0) return;
    const step = delta > 0 ? 1 : -1;
    const nextIndex = index + step;

    if (nextIndex >= 0 && nextIndex < zoneProperties.length) {
      setIndex(nextIndex);
      return;
    }

    if (populatedZones.length < 2) {
      if (zoneProperties.length < 2) return;
      setIndex(
        (index + step + zoneProperties.length) % zoneProperties.length,
      );
      return;
    }

    const currentPos = populatedZones.indexOf(zone);
    const basePos = currentPos >= 0 ? currentPos : 0;
    const nextZone =
      populatedZones[
        (basePos + step + populatedZones.length) % populatedZones.length
      ];
    const nextZoneProperties = sortZoneProperties(
      properties.filter((item) => item.zone === nextZone),
    );
    if (nextZoneProperties.length === 0) return;

    pendingIndexRef.current =
      step > 0 ? 0 : nextZoneProperties.length - 1;
    setZone(nextZone);
    onZoneChange?.(nextZone);
  }

  function onSwipePointerDown(event: ReactPointerEvent<HTMLElement>) {
    if (event.pointerType === "mouse" && event.button !== 0) return;
    swipeRef.current = {
      pointerId: event.pointerId,
      x: event.clientX,
      y: event.clientY,
      swiped: false,
    };
    suppressClickRef.current = false;
  }

  function onSwipePointerMove(event: ReactPointerEvent<HTMLElement>) {
    const start = swipeRef.current;
    if (!start || start.pointerId !== event.pointerId || start.swiped) return;
    const dx = event.clientX - start.x;
    const dy = event.clientY - start.y;
    if (Math.abs(dx) < SWIPE_THRESHOLD_PX) return;
    if (Math.abs(dx) <= Math.abs(dy)) return;
    // Deslize para a esquerda = próximo (›); para a direita = anterior (‹).
    start.swiped = true;
    suppressClickRef.current = true;
    go(dx < 0 ? 1 : -1);
  }

  function onSwipePointerEnd(event: ReactPointerEvent<HTMLElement>) {
    const start = swipeRef.current;
    if (!start || start.pointerId !== event.pointerId) return;
    swipeRef.current = null;
  }

  function onCoverClick() {
    if (suppressClickRef.current) {
      suppressClickRef.current = false;
      return;
    }
    if (active) onOpenProperty(active);
  }

  return (
    <div className="vitrine-shell">
      <header className="vitrine-top">
        <div className="vitrine-top__brand">
          {onBack ? (
            <button
              type="button"
              className="vitrine-icon-btn"
              aria-label="Voltar"
              onClick={onBack}
            >
              <svg viewBox="0 0 24 24" width="20" height="20" aria-hidden="true">
                <path
                  d="M15.5 5.5 9 12l6.5 6.5"
                  fill="none"
                  stroke="currentColor"
                  strokeWidth="2.2"
                  strokeLinecap="round"
                  strokeLinejoin="round"
                />
              </svg>
            </button>
          ) : null}
          <div className="vitrine-logo" aria-label="Beira Mar BC">
            <LogoMark />
            <span className="vitrine-logo__text">
              BEIRA MAR BC
              <small>IMOBILIÁRIA</small>
            </span>
          </div>
        </div>
        <div className="vitrine-top__actions">
          <button
            type="button"
            className="vitrine-icon-btn"
            aria-label="Menu"
            aria-expanded={menuOpen}
            onClick={() => setMenuOpen((open) => !open)}
          >
            <svg viewBox="0 0 24 24" width="20" height="20" aria-hidden="true">
              <path
                d="M4 7h16M4 12h16M4 17h16"
                fill="none"
                stroke="currentColor"
                strokeWidth="2"
                strokeLinecap="round"
              />
            </svg>
          </button>
          {waHref ? (
            <a
              className="vitrine-icon-btn vitrine-icon-btn--wa"
              href={waHref}
              target="_blank"
              rel="noreferrer"
              aria-label="WhatsApp"
            >
              <svg viewBox="0 0 24 24" width="18" height="18" aria-hidden="true">
                <path
                  fill="currentColor"
                  d="M12.04 2c-5.46 0-9.9 4.43-9.9 9.9 0 1.74.45 3.44 1.32 4.94L2 22l5.3-1.39a9.87 9.87 0 0 0 4.74 1.21h.01c5.46 0 9.9-4.44 9.9-9.9C22 6.44 17.5 2 12.04 2zm5.78 14.15c-.24.68-1.4 1.25-1.93 1.33-.5.07-1.13.1-1.82-.11-.42-.13-.96-.31-1.66-.61-2.92-1.26-4.82-4.2-4.96-4.4-.14-.19-1.15-1.53-1.15-2.92 0-1.39.73-2.07.99-2.36.26-.29.57-.36.76-.36h.55c.17 0 .41-.06.64.49.24.57.81 1.98.88 2.12.07.14.12.31.02.5-.1.19-.14.31-.28.48-.14.17-.3.38-.43.51-.14.14-.29.29-.12.57.17.28.75 1.24 1.61 2.01 1.11.99 2.04 1.3 2.33 1.44.29.14.45.12.62-.07.17-.19.72-.84.91-1.13.19-.28.39-.24.65-.14.26.1 1.66.78 1.95.93.29.14.48.21.55.33.07.12.07.68-.17 1.36z"
                />
              </svg>
            </a>
          ) : null}
        </div>
        {menuOpen ? (
          <div className="vitrine-menu" role="menu">
            {onBack ? (
              <button type="button" role="menuitem" onClick={onBack}>
                Voltar
              </button>
            ) : null}
            {visibleZones.map((item) => (
              <button
                key={item.id}
                type="button"
                role="menuitem"
                onClick={() => selectZone(item.id)}
              >
                {item.title}
              </button>
            ))}
          </div>
        ) : null}
      </header>

      <nav className="vitrine-zones" aria-label="Zonas">
        {visibleZones.map((item, i) => (
          <span key={item.id} className="vitrine-zones__wrap">
            <button
              type="button"
              className={`vitrine-zones__item${zone === item.id ? " is-active" : ""}`}
              onClick={() => selectZone(item.id)}
            >
              {item.title.toUpperCase()}
            </button>
            {i < visibleZones.length - 1 ? (
              <span className="vitrine-zones__sep" aria-hidden="true">
                |
              </span>
            ) : null}
          </span>
        ))}
      </nav>

      <main
        className="vitrine-main"
        onPointerDown={onSwipePointerDown}
        onPointerMove={onSwipePointerMove}
        onPointerUp={onSwipePointerEnd}
        onPointerCancel={onSwipePointerEnd}
      >
        {active ? (
          <>
            <button
              type="button"
              className="vitrine-cover"
              onClick={onCoverClick}
              aria-label={`Abrir ${active.name}`}
            >
              {active.teaserVideo ? (
                <video
                  key={active.teaserVideo}
                  className="vitrine-cover__media"
                  src={active.teaserVideo}
                  poster={active.image}
                  autoPlay
                  muted
                  loop
                  playsInline
                  preload="metadata"
                />
              ) : (
                <img
                  className="vitrine-cover__media"
                  src={active.image}
                  alt=""
                  draggable={false}
                />
              )}
            </button>

            {payment ? (
              <PaymentConditionBoard
                title={active.name}
                payment={payment}
                variant="panel"
              />
            ) : (
              <>
                <div className="vitrine-meta">
                  <h1 className="vitrine-meta__name">{active.name}</h1>
                  <p className="vitrine-meta__specs">
                    <span>{info.suites} suítes</span>
                    <span aria-hidden="true">·</span>
                    <span>{info.vagas} vagas</span>
                    <span aria-hidden="true">·</span>
                    <span>{info.areaM2} m²</span>
                  </p>
                </div>

                <div className="vitrine-bands" aria-label="Condições">
                  <div className="vitrine-band">
                    <span>Entrada</span>
                    <strong>{info.entrada}</strong>
                  </div>
                  <div className="vitrine-band">
                    <span>Mensais</span>
                    <strong>{info.mensais}</strong>
                  </div>
                  <div className="vitrine-band">
                    <span>Semestrais</span>
                    <strong>{info.semestrais}</strong>
                  </div>
                </div>
              </>
            )}

            <div className="vitrine-pager">
              <button
                type="button"
                className="vitrine-pager__arrow"
                aria-label="Imóvel anterior"
                onClick={() => go(-1)}
                disabled={!canNavigate}
              >
                ‹
              </button>
              <div className="vitrine-pager__dots" role="tablist" aria-label="Imóveis">
                {zoneProperties.map((property, i) => (
                  <button
                    key={property.id}
                    type="button"
                    role="tab"
                    aria-selected={i === index}
                    className={`vitrine-pager__dot${i === index ? " is-active" : ""}`}
                    aria-label={property.name}
                    onClick={() => setIndex(i)}
                  />
                ))}
              </div>
              <button
                type="button"
                className="vitrine-pager__arrow"
                aria-label="Próximo imóvel"
                onClick={() => go(1)}
                disabled={!canNavigate}
              >
                ›
              </button>
            </div>

          </>
        ) : (
          <p className="vitrine-empty">Nenhum imóvel nesta zona.</p>
        )}

        {showBrokerActions ? (
          <div className="vitrine-actions">
            <button
              type="button"
              className="vitrine-share"
              onClick={onShare}
              disabled={selectedSet.size === 0 || properties.length === 0}
            >
              Compartilhar vitrine
            </button>
            <button
              type="button"
              className={`vitrine-share vitrine-share--secondary${selecting ? " is-active" : ""}`}
              aria-expanded={selecting}
              onClick={() => setSelecting((open) => !open)}
            >
              Selecionar imóveis
              {selectedSet.size > 0 ? ` (${selectedSet.size})` : ""}
            </button>
          </div>
        ) : null}

        {showBrokerActions && selecting ? (
          <section
            className="vitrine-select"
            aria-label="Selecionar imóveis da vitrine"
          >
            <div className="vitrine-select__toolbar">
              <button
                type="button"
                className="vitrine-select__tool"
                onClick={() =>
                  onSelectedPropertyIdsChange?.(
                    properties.map((item) => item.id),
                  )
                }
              >
                Todos
              </button>
              <button
                type="button"
                className="vitrine-select__tool"
                onClick={() => onSelectedPropertyIdsChange?.([])}
              >
                Nenhum
              </button>
              <button
                type="button"
                className="vitrine-select__tool"
                onClick={() => setSelecting(false)}
              >
                Pronto
              </button>
            </div>
            <ul className="vitrine-select__list">
              {zones.map((zoneMeta) => {
                const items = sortZoneProperties(
                  properties.filter((item) => item.zone === zoneMeta.id),
                );
                if (items.length === 0) return null;
                return (
                  <li key={zoneMeta.id} className="vitrine-select__zone">
                    <p className="vitrine-select__zone-title">
                      {zoneMeta.title}
                    </p>
                    <ul>
                      {items.map((property) => {
                        const checked = selectedSet.has(property.id);
                        return (
                          <li key={property.id}>
                            <label className="vitrine-select__item">
                              <input
                                type="checkbox"
                                checked={checked}
                                onChange={() => {
                                  const next = new Set(selectedSet);
                                  if (checked) next.delete(property.id);
                                  else next.add(property.id);
                                  onSelectedPropertyIdsChange?.([...next]);
                                }}
                              />
                              <img src={property.image} alt="" />
                              <span>{property.name}</span>
                            </label>
                          </li>
                        );
                      })}
                    </ul>
                  </li>
                );
              })}
            </ul>
          </section>
        ) : null}
      </main>
    </div>
  );
}
