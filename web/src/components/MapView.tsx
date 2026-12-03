import "leaflet/dist/leaflet.css";
import { CircleMarker, MapContainer, Polyline, TileLayer, Tooltip } from "react-leaflet";
import type { ContainerState, DailyPlan, Network } from "../contracts/types";
import { fillColor, tripColor } from "../lib/format";
import { tokens } from "../styles/tokens";

const JEREZ: [number, number] = [36.69, -6.12];

function ContainerMarker({ c }: { c: ContainerState }) {
  const overflowRisk = (c.overflow_prob ?? 0) >= 0.5 || (c.fill_pct ?? 0) >= 100;
  return (
    <CircleMarker
      center={[c.lat, c.lon]}
      radius={c.selected ? 8 : 6}
      pathOptions={{
        color: overflowRisk
          ? tokens.color.fill.overflow
          : c.restricted
            ? tokens.color.neutral["900"]
            : "#fff",
        weight: overflowRisk ? 3 : c.restricted ? 2 : 1,
        dashArray: c.postponed ? "3 3" : undefined,
        fillColor: fillColor(c.fill_pct),
        fillOpacity: 0.95,
      }}
    >
      <Tooltip>
        <strong>{c.id}</strong> · {c.barrio}
        <br />
        {c.location_type}
        {c.restricted ? " · zona restringida 08–11" : ""}
        <br />
        Llenado: {c.fill_pct == null ? "sin dato" : `${c.fill_pct.toFixed(0)} % (${c.fill_source})`}
      </Tooltip>
    </CircleMarker>
  );
}

export function MapView({
  network,
  plan,
  containers,
}: {
  network: Network;
  plan: DailyPlan | null;
  containers: ContainerState[];
}) {
  const byId = new Map(containers.map((c) => [c.id, c]));
  const depot: [number, number] = [network.depot.lat, network.depot.lon];
  return (
    <MapContainer center={JEREZ} zoom={13} className="map" scrollWheelZoom>
      <TileLayer
        attribution='&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a>'
        url="https://tile.openstreetmap.org/{z}/{x}/{y}.png"
      />
      {plan?.trips.map((trip) => (
        <Polyline
          key={trip.index}
          positions={[
            depot,
            ...trip.stops.flatMap((s) => {
              const c = byId.get(s.container_id);
              return c ? [[c.lat, c.lon] as [number, number]] : [];
            }),
            depot,
          ]}
          pathOptions={{ color: tripColor(trip.index), weight: 4, opacity: 0.85 }}
        />
      ))}
      {containers.map((c) => (
        <ContainerMarker key={c.id} c={c} />
      ))}
      <CircleMarker
        center={depot}
        radius={10}
        pathOptions={{ color: "#fff", weight: 2, fillColor: tokens.color.brand.accent, fillOpacity: 1 }}
      >
        <Tooltip permanent direction="right">
          Base · Guadalcacín
        </Tooltip>
      </CircleMarker>
    </MapContainer>
  );
}
