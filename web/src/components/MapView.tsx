import L from "leaflet";
import "leaflet/dist/leaflet.css";
import { useEffect, useMemo } from "react";
import {
  CircleMarker,
  MapContainer,
  Marker,
  Polygon,
  Polyline,
  TileLayer,
  Tooltip,
  useMap,
} from "react-leaflet";
import type { ContainerState, DailyPlan, Depot, Stop } from "../contracts/types";
import { fillColor, fmtClock, fmtKg, fmtPct, tripColor, tripInk } from "../lib/format";
import type { LatLng } from "../lib/journey";
import { tokens } from "../styles/tokens";

const SATURATED = 99.95;

function FitBounds({ points }: { points: LatLng[] }) {
  const map = useMap();
  const key = points.map((p) => p.join(",")).join(";");
  // biome-ignore lint/correctness/useExhaustiveDependencies: se reencuadra solo si cambian los puntos
  useEffect(() => {
    if (points.length) map.fitBounds(L.latLngBounds(points), { padding: [28, 28], maxZoom: 15 });
  }, [map, key]);
  return null;
}

/** Envolvente convexa (cadena monótona) de los contenedores de Centro, agrandada un 25 % desde su centro. */
function zone(points: LatLng[]): LatLng[] {
  if (points.length < 3) return [];
  const sorted = [...points].sort((a, b) => a[1] - b[1] || a[0] - b[0]);
  const cross = (o: LatLng, a: LatLng, b: LatLng) =>
    (a[1] - o[1]) * (b[0] - o[0]) - (a[0] - o[0]) * (b[1] - o[1]);
  const half = (pts: LatLng[]) => {
    const out: LatLng[] = [];
    for (const p of pts) {
      while (out.length >= 2 && cross(out[out.length - 2] as LatLng, out[out.length - 1] as LatLng, p) <= 0) {
        out.pop();
      }
      out.push(p);
    }
    return out.slice(0, -1);
  };
  const hull = [...half(sorted), ...half([...sorted].reverse())];
  const c: LatLng = [
    hull.reduce((s, p) => s + p[0], 0) / hull.length,
    hull.reduce((s, p) => s + p[1], 0) / hull.length,
  ];
  return hull.map((p) => [c[0] + (p[0] - c[0]) * 1.25, c[1] + (p[1] - c[1]) * 1.25]);
}

const zoneIcon = L.divIcon({
  className: "zone-label",
  html: "<span>Centro · acceso 08:00–11:00</span>",
  iconSize: [180, 16],
  iconAnchor: [90, 34],
});

const truckIcon = L.divIcon({
  className: "truck-marker",
  html: '<svg viewBox="0 0 24 24" width="22" height="22"><circle cx="12" cy="12" r="11" fill="#1E1D1A"/><path d="M6 9h7v6H6zM13 11h3l2 2v2h-5z" fill="#fff"/></svg>',
  iconSize: [22, 22],
  iconAnchor: [11, 11],
});

function stopIcon(order: number, trip: number) {
  return L.divIcon({
    className: "stop-badge",
    html: `<span style="background:${tripColor(trip)};color:${tripInk(trip)}">${order}</span>`,
    iconSize: [20, 20],
    iconAnchor: [-4, 24],
  });
}

function ContainerMarker(props: { c: ContainerState; stop?: Stop; trip?: number; collected: boolean }) {
  const { c, stop, trip, collected } = props;
  const full = (c.fill_pct ?? 0) >= SATURATED;
  const onRoute = stop !== undefined;
  return (
    <CircleMarker
      center={[c.lat, c.lon]}
      radius={onRoute ? 8 : 6}
      pathOptions={{
        color:
          full && !collected ? tokens.color.fill.overflow : onRoute ? tokens.color.neutral["900"] : "#ffffff",
        weight: full && !collected ? 3 : onRoute ? 2 : 1.5,
        fillColor: collected ? tokens.color.fill["0"] : fillColor(c.fill_pct),
        fillOpacity: 1,
        dashArray: c.postponed ? "3 3" : undefined,
      }}
    >
      <Tooltip direction="top" offset={[0, -6]}>
        <strong>{c.id}</strong> · {c.barrio}
        <br />
        {c.location_type}
        {c.restricted ? " · Centro, acceso de 08:00 a 11:00" : ""}
        <br />
        {c.fill_pct == null
          ? "Sin estimación"
          : `${c.fill_source === "measured" ? "Medido" : "Estimado"} ${Math.round(c.fill_pct)} %` +
            (c.fill_pct_low != null && c.fill_pct_high != null
              ? ` (${Math.round(c.fill_pct_low)}–${Math.round(c.fill_pct_high)} %)`
              : "")}
        {c.overflow_prob != null && (
          <>
            <br />
            P(desborde antes de la siguiente ruta) {fmtPct(c.overflow_prob)}
          </>
        )}
        {stop && (
          <>
            <br />
            Viaje {trip} · parada {stop.order} · {fmtClock(stop.arrival_min)} · {fmtKg(stop.expected_kg)} kg
          </>
        )}
        {c.postponed && (
          <>
            <br />
            Aplazado: no cabe hoy
          </>
        )}
      </Tooltip>
    </CircleMarker>
  );
}

export function MapView(props: {
  depot: Depot;
  containers: ContainerState[];
  centro: LatLng[];
  plan: DailyPlan | null;
  truck: LatLng | null;
  collected: Set<string>;
}) {
  const { depot, containers, plan, truck, collected } = props;
  const base = useMemo<LatLng>(() => [depot.lat, depot.lon], [depot]);
  const coords = useMemo(
    () => new Map(containers.map((c) => [c.id, [c.lat, c.lon] as LatLng])),
    [containers],
  );
  const stops = useMemo(() => {
    const out = new Map<string, { stop: Stop; trip: number }>();
    for (const trip of plan?.trips ?? [])
      for (const stop of trip.stops) out.set(stop.container_id, { stop, trip: trip.index });
    return out;
  }, [plan]);
  const points = useMemo(
    () => [base, ...containers.map((c) => [c.lat, c.lon] as LatLng)],
    [base, containers],
  );
  const centroZone = useMemo(() => zone(props.centro), [props.centro]);

  return (
    <MapContainer center={base} zoom={13} className="map" scrollWheelZoom={false} zoomControl>
      <TileLayer
        attribution='&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a>'
        url="https://tile.openstreetmap.org/{z}/{x}/{y}.png"
      />
      <FitBounds points={points} />
      {centroZone.length > 0 && (
        <Polygon
          positions={centroZone}
          pathOptions={{ color: tokens.color.brand.primary, weight: 1, opacity: 0.5, fillOpacity: 0.06 }}
        />
      )}
      {centroZone.length > 0 && (
        <Marker
          position={[
            Math.max(...centroZone.map((p) => p[0])),
            centroZone.reduce((s, p) => s + p[1], 0) / centroZone.length,
          ]}
          icon={zoneIcon}
          interactive={false}
        />
      )}
      {plan?.trips.map((trip) => (
        <Polyline
          key={trip.index}
          positions={
            [
              base,
              ...trip.stops.flatMap((s) => {
                const at = coords.get(s.container_id);
                return at ? [at] : [];
              }),
              base,
            ] as LatLng[]
          }
          pathOptions={{ color: tripColor(trip.index), weight: 3.5, opacity: 0.9 }}
        />
      ))}
      {containers.map((c) => {
        const hit = stops.get(c.id);
        return (
          <ContainerMarker
            key={c.id}
            c={c}
            stop={hit?.stop}
            trip={hit?.trip}
            collected={collected.has(c.id)}
          />
        );
      })}
      {[...stops.entries()].map(([id, { stop, trip }]) => {
        const at = coords.get(id);
        return at ? (
          <Marker key={`n-${id}`} position={at} icon={stopIcon(stop.order, trip)} interactive={false} />
        ) : null;
      })}
      <CircleMarker
        center={base}
        radius={9}
        pathOptions={{
          color: tokens.color.brand.primary,
          weight: 2,
          fillColor: tokens.color.brand.accent,
          fillOpacity: 1,
        }}
      >
        <Tooltip direction="left" offset={[-10, 0]} permanent className="base-label">
          Base · Guadalcacín
        </Tooltip>
      </CircleMarker>
      {truck && <Marker position={truck} icon={truckIcon} interactive={false} zIndexOffset={1000} />}
    </MapContainer>
  );
}
