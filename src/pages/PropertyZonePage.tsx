import {
  useEffect,
  useMemo,
  useRef,
  useState,
  type PointerEvent as ReactPointerEvent,
} from "react";
import { Link, Navigate, useNavigate, useParams } from "react-router-dom";
import { useAuth } from "../auth/AuthContext";
import { BrokerBottomNav } from "../components/BrokerBottomNav";
import {
  ZONE_LABELS,
  type Property,
  type PropertyZone,
} from "../data/properties";
import { useProperties } from "../properties/PropertiesContext";

const LONG_PRESS_MS = 280;
const MOVE_CANCEL_PX = 8;

function isZone(value: string | undefined): value is PropertyZone {
  return (
    value === "frente-mar" ||
    value === "quadra-mar" ||
    value === "segunda-quadra"
  );
}

function PropertyTileName({ name }: { name: string }) {
  const parts = name.trim().split(/\s+/).filter(Boolean);
  if (parts.length <= 1) {
    return <h3 className="imoveis-tile__name">{name}</h3>;
  }
  const splitAt = parts.length === 2 ? 1 : Math.ceil(parts.length / 2);
  return (
    <h3 className="imoveis-tile__name">
      <span>{parts.slice(0, splitAt).join(" ")}</span>
      <br />
      <span>{parts.slice(splitAt).join(" ")}</span>
    </h3>
  );
}

function moveIdToIndex(ids: string[], dragId: string, index: number): string[] {
  const from = ids.indexOf(dragId);
  if (from < 0 || index < 0 || index >= ids.length || from === index) {
    return ids;
  }
  const next = ids.slice();
  next.splice(from, 1);
  next.splice(index, 0, dragId);
  return next;
}

/** Índice do slot da galeria mais próximo do ponteiro (placeholder mantém o espaço). */
function slotIndexFromPoint(x: number, y: number): number | null {
  const slots = document.querySelectorAll(".imoveis-gallery__slot");
  if (slots.length === 0) return null;
  let bestIndex: number | null = null;
  let bestDist = Number.POSITIVE_INFINITY;
  slots.forEach((slot, index) => {
    if (!(slot instanceof HTMLElement)) return;
    const anchor =
      slot.querySelector<HTMLElement>(".imoveis-tile-placeholder.is-active") ??
      slot.querySelector<HTMLElement>("[data-property-id]") ??
      slot;
    const rect = anchor.getBoundingClientRect();
    if (rect.width <= 0 || rect.height <= 0) return;
    const cx = rect.left + rect.width / 2;
    const cy = rect.top + rect.height / 2;
    const dist = Math.hypot(x - cx, y - cy);
    if (dist < bestDist) {
      bestDist = dist;
      bestIndex = index;
    }
  });
  return bestIndex;
}

type SortablePropertyTileProps = {
  property: Property;
  draggingId: string | null;
  chooseMode: boolean;
  onDragStart: (id: string) => void;
  onDragHover: (slotIndex: number) => void;
  onDragEnd: () => void;
  onOpen: (id: string) => void;
};

function SortablePropertyTile({
  property,
  draggingId,
  chooseMode,
  onDragStart,
  onDragHover,
  onDragEnd,
  onOpen,
}: SortablePropertyTileProps) {
  const tileRef = useRef<HTMLDivElement>(null);
  const pressTimer = useRef<number | null>(null);
  const startPoint = useRef({ x: 0, y: 0 });
  const grabOffset = useRef({ x: 0, y: 0 });
  const pointerIdRef = useRef<number | null>(null);
  const didDragRef = useRef(false);
  const draggingRef = useRef(false);
  const movedTooFarRef = useRef(false);
  const listeningRef = useRef(false);
  const detachRef = useRef<(() => void) | null>(null);
  const [dragging, setDragging] = useState(false);
  const callbacksRef = useRef({ onDragStart, onDragHover, onDragEnd, onOpen });
  callbacksRef.current = { onDragStart, onDragHover, onDragEnd, onOpen };
  const chooseModeRef = useRef(chooseMode);
  chooseModeRef.current = chooseMode;
  const propertyIdRef = useRef(property.id);
  propertyIdRef.current = property.id;
  const isThisDragging = draggingId === property.id;

  useEffect(() => {
    return () => {
      if (pressTimer.current != null) {
        window.clearTimeout(pressTimer.current);
      }
      detachRef.current?.();
      document.body.classList.remove("imoveis-gallery-dragging");
    };
  }, []);

  function clearPressTimer() {
    if (pressTimer.current != null) {
      window.clearTimeout(pressTimer.current);
      pressTimer.current = null;
    }
  }

  function beginDrag(clientX: number, clientY: number) {
    const tile = tileRef.current;
    if (!tile || draggingRef.current) return;
    const rect = tile.getBoundingClientRect();
    grabOffset.current = {
      x: clientX - rect.left,
      y: clientY - rect.top,
    };
    didDragRef.current = true;
    draggingRef.current = true;
    setDragging(true);
    document.body.classList.add("imoveis-gallery-dragging");
    callbacksRef.current.onDragStart(propertyIdRef.current);
    tile.style.width = `${rect.width}px`;
    tile.style.left = `${rect.left}px`;
    tile.style.top = `${rect.top}px`;
  }

  function finishDrag() {
    clearPressTimer();
    detachRef.current?.();
    detachRef.current = null;
    const tile = tileRef.current;
    if (tile) {
      tile.style.width = "";
      tile.style.left = "";
      tile.style.top = "";
    }
    document.body.classList.remove("imoveis-gallery-dragging");
    const wasDragging = didDragRef.current;
    pointerIdRef.current = null;
    draggingRef.current = false;
    didDragRef.current = false;
    setDragging(false);
    if (wasDragging) callbacksRef.current.onDragEnd();
  }

  function onPointerDown(event: ReactPointerEvent<HTMLDivElement>) {
    if (event.button !== 0) return;
    pointerIdRef.current = event.pointerId;
    didDragRef.current = false;
    draggingRef.current = false;
    movedTooFarRef.current = false;
    startPoint.current = { x: event.clientX, y: event.clientY };
    const { clientX, clientY } = event;
    clearPressTimer();
    detachRef.current?.();

    const onMove = (moveEvent: Event) => {
      const point = moveEvent as PointerEvent | MouseEvent;
      if (
        "pointerId" in point &&
        pointerIdRef.current != null &&
        point.pointerId !== pointerIdRef.current
      ) {
        return;
      }
      if (!draggingRef.current) {
        const dx = point.clientX - startPoint.current.x;
        const dy = point.clientY - startPoint.current.y;
        if (Math.hypot(dx, dy) > MOVE_CANCEL_PX) {
          movedTooFarRef.current = true;
          clearPressTimer();
        }
        return;
      }
      if (moveEvent.cancelable) moveEvent.preventDefault();
      const tile = tileRef.current;
      if (!tile) return;
      tile.style.left = `${point.clientX - grabOffset.current.x}px`;
      tile.style.top = `${point.clientY - grabOffset.current.y}px`;
      const slotIndex = slotIndexFromPoint(point.clientX, point.clientY);
      if (slotIndex != null) {
        callbacksRef.current.onDragHover(slotIndex);
      }
    };

    const onUp = (upEvent: Event) => {
      const point = upEvent as PointerEvent | MouseEvent;
      if (
        "pointerId" in point &&
        pointerIdRef.current != null &&
        point.pointerId !== pointerIdRef.current
      ) {
        return;
      }
      const wasDragging = didDragRef.current;
      const movedTooFar = movedTooFarRef.current;
      finishDrag();
      if (wasDragging || movedTooFar) return;
      callbacksRef.current.onOpen(propertyIdRef.current);
    };

    window.addEventListener("pointermove", onMove, {
      passive: false,
      capture: true,
    });
    window.addEventListener("pointerup", onUp, { capture: true });
    window.addEventListener("pointercancel", onUp, { capture: true });
    // Fallback para ambientes que só emitem mousemove.
    window.addEventListener("mousemove", onMove as EventListener, {
      passive: false,
      capture: true,
    });
    window.addEventListener("mouseup", onUp as EventListener, { capture: true });
    listeningRef.current = true;
    detachRef.current = () => {
      window.removeEventListener("pointermove", onMove, true);
      window.removeEventListener("pointerup", onUp, true);
      window.removeEventListener("pointercancel", onUp, true);
      window.removeEventListener("mousemove", onMove as EventListener, true);
      window.removeEventListener("mouseup", onUp as EventListener, true);
      listeningRef.current = false;
    };

    if (chooseModeRef.current) return;
    pressTimer.current = window.setTimeout(() => {
      beginDrag(clientX, clientY);
    }, LONG_PRESS_MS);
  }

  return (
    <div
      ref={tileRef}
      className={`imoveis-tile imoveis-tile--sortable${
        dragging || isThisDragging ? " is-dragging" : ""
      }`}
      data-property-id={property.id}
      role="button"
      tabIndex={0}
      aria-label={
        chooseMode
          ? `Editar ${property.name}`
          : `Abrir ${property.name}. Pressione e arraste para reordenar.`
      }
      onPointerDown={onPointerDown}
      onKeyDown={(event) => {
        if (event.key === "Enter" || event.key === " ") {
          event.preventDefault();
          onOpen(property.id);
        }
      }}
    >
      <img className="imoveis-tile__photo" src={property.image} alt="" />
      <PropertyTileName name={property.name} />
    </div>
  );
}

export function PropertyZonePage() {
  const params = useParams();
  const zoneParam = params.zoneId;
  const navigate = useNavigate();
  const { user, loading: authLoading } = useAuth();
  const { propertiesByZone, reorderZone } = useProperties();
  const [draggingId, setDraggingId] = useState<string | null>(null);
  const [orderedIds, setOrderedIds] = useState<string[]>([]);
  const [picking, setPicking] = useState(false);
  const [error, setError] = useState("");
  const dragOriginRef = useRef<string[]>([]);
  const draggingIdRef = useRef<string | null>(null);
  const orderedIdsRef = useRef<string[]>([]);

  const zoneOk = isZone(zoneParam);
  const zoneId: PropertyZone | null = zoneOk ? zoneParam : null;
  const properties = zoneId ? propertiesByZone(zoneId) : [];
  const propertyById = useMemo(() => {
    const map = new Map<string, Property>();
    for (const property of properties) map.set(property.id, property);
    return map;
  }, [properties]);

  const serverOrderKey = properties
    .map((property) => `${property.id}:${property.sortOrder ?? 0}`)
    .join("|");

  useEffect(() => {
    if (draggingIdRef.current) return;
    if (!serverOrderKey) {
      setOrderedIds([]);
      orderedIdsRef.current = [];
      return;
    }
    const ids = serverOrderKey.split("|").map((part) => part.split(":")[0]);
    setOrderedIds(ids);
    orderedIdsRef.current = ids;
  }, [serverOrderKey]);

  if (authLoading) return null;
  if (!user) return <Navigate to="/login" replace />;
  if (!zoneId) return <Navigate to="/imoveis" replace />;

  const canEdit = user.canCreateProperty;

  const title = ZONE_LABELS[zoneId];
  const activeZone = zoneId;
  const visibleIds =
    orderedIds.length > 0
      ? orderedIds
      : properties.map((property) => property.id);

  function handleDragStart(id: string) {
    setError("");
    draggingIdRef.current = id;
    setDraggingId(id);
    dragOriginRef.current = orderedIdsRef.current.slice();
  }

  function handleDragHover(slotIndex: number) {
    const dragId = draggingIdRef.current;
    if (!dragId) return;
    setOrderedIds((current) => {
      const next = moveIdToIndex(current, dragId, slotIndex);
      orderedIdsRef.current = next;
      return next;
    });
  }

  async function handleDragEnd() {
    const nextIds = orderedIdsRef.current.slice();
    const prevIds = dragOriginRef.current;
    draggingIdRef.current = null;
    setDraggingId(null);
    const unchanged =
      nextIds.length === prevIds.length &&
      nextIds.every((id, index) => id === prevIds[index]);
    if (unchanged) return;
    try {
      await reorderZone(activeZone, nextIds);
    } catch (err) {
      orderedIdsRef.current = prevIds;
      setOrderedIds(prevIds);
      setError(
        err instanceof Error
          ? err.message
          : "Não foi possível salvar a nova ordem.",
      );
    }
  }

  return (
    <div className="imoveis-shell">
      <header className="imoveis-header imoveis-header--zone">
        <Link to="/imoveis" className="imoveis-back" aria-label="Voltar">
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
        </Link>
        <h1 className="imoveis-header__greeting imoveis-header__greeting--center">
          {title}
        </h1>
        {canEdit ? (
          <button
            type="button"
            className={`imoveis-header__edit${picking ? " is-on" : ""}`}
            aria-pressed={picking}
            onClick={() => setPicking((current) => !current)}
          >
            {picking ? "Cancelar" : "Editar"}
          </button>
        ) : (
          <span className="imoveis-header__spacer" />
        )}
      </header>

      <main className="imoveis-main imoveis-main--gallery">
        {picking ? (
          <p className="imoveis-gallery-pick">Toque no imóvel para editar</p>
        ) : null}
        <section
          className="imoveis-section imoveis-section--gallery"
          aria-label={title}
        >
          <div className={`imoveis-gallery${picking ? " is-picking" : ""}`}>
            <Link
              to={`/imoveis/novo?zona=${activeZone}`}
              className="imoveis-tile imoveis-tile--novo"
            >
              <span className="imoveis-tile__photo imoveis-tile__photo--novo">
                <span className="imoveis-tile__plus" aria-hidden="true">
                  +
                </span>
                <span className="imoveis-tile__novo-label">Novo</span>
              </span>
              <span
                className="imoveis-tile__name imoveis-tile__name--spacer"
                aria-hidden="true"
              >
                &nbsp;
              </span>
            </Link>
            {visibleIds.map((id) => {
              const property = propertyById.get(id);
              if (!property) return null;
              return (
                <div key={property.id} className="imoveis-gallery__slot">
                  <div
                    className={`imoveis-tile imoveis-tile-placeholder${
                      draggingId === property.id ? " is-active" : ""
                    }`}
                    aria-hidden="true"
                  >
                    <span className="imoveis-tile__photo" />
                    <span className="imoveis-tile__name imoveis-tile__name--spacer">
                      &nbsp;
                    </span>
                  </div>
                  <SortablePropertyTile
                    key={property.id}
                    property={property}
                    draggingId={draggingId}
                    chooseMode={picking}
                    onDragStart={handleDragStart}
                    onDragHover={handleDragHover}
                    onDragEnd={() => void handleDragEnd()}
                    onOpen={(propertyId) =>
                      navigate(
                        picking
                          ? `/imoveis/${propertyId}/editar`
                          : `/imoveis/${propertyId}`,
                      )
                    }
                  />
                </div>
              );
            })}
          </div>
          {error ? (
            <p className="auth-error" role="alert">
              {error}
            </p>
          ) : null}
        </section>
      </main>

      <BrokerBottomNav active="imoveis" />
    </div>
  );
}
