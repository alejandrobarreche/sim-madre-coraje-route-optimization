import { useEffect, useRef, useState } from "react";
import type { DailyPlan } from "../contracts/types";
import { fmtClock, fmtDuration, fmtKg, tripColor, tripKg } from "../lib/format";
import type { Leg } from "../lib/journey";

const MINUTES_PER_SECOND = 15;

function pct(minute: number, start: number, end: number): string {
  return `${((minute - start) / (end - start)) * 100}%`;
}

function describe(leg: Leg | null, minute: number, end: number | null, start: number): string {
  if (minute <= start) return "En la base, a punto de salir";
  if (!leg) return end !== null && minute >= end ? "Jornada terminada, camión descargado" : "En la base";
  if (leg.kind === "service") return `Vaciando ${leg.stopId ?? ""} · viaje ${leg.trip}`;
  if (leg.kind === "unload") return `Descargando en la base · viaje ${leg.trip}`;
  return `Conduciendo · viaje ${leg.trip}`;
}

/**
 * La jornada del vehículo: de 08:00 a 15:00, cada viaje, sus paradas, las descargas y la ventana de Centro,
 * con un reproductor que mueve el camión del mapa minuto a minuto.
 */
export function DayTimeline(props: {
  plan: DailyPlan;
  legs: Leg[];
  minute: number;
  current: Leg | null;
  onMinute: (minute: number) => void;
}) {
  const { plan, legs, minute, onMinute } = props;
  const ctx = plan.context;
  const start = ctx?.shift_start_min ?? 480;
  const shiftEnd = ctx?.shift_end_min ?? 900;
  const restricted = ctx?.restricted_end_min ?? 660;
  const end = plan.kpis.end_min ?? null;
  const capacity = ctx?.vehicle_capacity_kg ?? 0;
  const [playing, setPlaying] = useState(false);
  const minuteRef = useRef(minute);
  minuteRef.current = minute;

  useEffect(() => {
    if (!playing) return;
    let frame = 0;
    let last = performance.now();
    const stopAt = end ?? shiftEnd;
    const tick = (now: number) => {
      const next = Math.min(minuteRef.current + ((now - last) / 1000) * MINUTES_PER_SECOND, stopAt);
      last = now;
      onMinute(next);
      if (next >= stopAt) setPlaying(false);
      else frame = requestAnimationFrame(tick);
    };
    frame = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(frame);
  }, [playing, end, shiftEnd, onMinute]);

  const togglePlay = () => {
    if (!playing && end !== null && minute >= end) onMinute(start);
    setPlaying((p) => !p);
  };

  const hours = Array.from({ length: Math.floor((shiftEnd - start) / 60) + 1 }, (_, k) => start + k * 60);

  return (
    <div className="timeline">
      <div className="timeline-plot" aria-hidden>
        <div className="tl-window" style={{ left: 0, width: pct(restricted, start, shiftEnd) }}>
          <span>Centro hasta las {fmtClock(restricted)}</span>
        </div>
        {end !== null && (
          <div className="tl-free" style={{ left: pct(end, start, shiftEnd), right: 0 }}>
            <span>{fmtDuration(shiftEnd - end)} libres</span>
          </div>
        )}
        <div className="tl-track">
          {legs.map((leg) => (
            <span
              key={`${leg.kind}-${leg.trip}-${leg.t0}`}
              className={`tl-leg tl-${leg.kind}`}
              style={{
                left: pct(leg.t0, start, shiftEnd),
                width: pct(start + Math.max(leg.t1 - leg.t0, 0.6), start, shiftEnd),
                background: leg.kind === "unload" ? undefined : tripColor(leg.trip),
              }}
            />
          ))}
        </div>
        <div className="tl-cursor" style={{ left: pct(minute, start, shiftEnd) }} />
        <div className="tl-axis">
          {hours.map((h) => (
            <span key={h} style={{ left: pct(h, start, shiftEnd) }}>
              {h / 60} h
            </span>
          ))}
        </div>
      </div>

      <div className="tl-controls">
        <button
          type="button"
          className="button secondary small"
          onClick={togglePlay}
          aria-label={playing ? "Pausar la jornada" : "Reproducir la jornada"}
        >
          <svg viewBox="0 0 16 16" width="14" height="14" aria-hidden>
            {playing ? (
              <path d="M4.5 3h2.5v10H4.5zM9 3h2.5v10H9z" fill="currentColor" />
            ) : (
              <path d="M4.5 2.8v10.4L13 8z" fill="currentColor" />
            )}
          </svg>
          {playing ? "Pausa" : "Reproducir"}
        </button>
        <input
          type="range"
          min={start}
          max={end ?? shiftEnd}
          step={1}
          value={Math.round(minute)}
          onChange={(e) => {
            setPlaying(false);
            onMinute(Number(e.target.value));
          }}
          aria-label="Hora de la jornada"
          aria-valuetext={fmtClock(minute)}
        />
        <p className="tl-readout">
          <strong className="num">{fmtClock(minute)}</strong> {describe(props.current, minute, end, start)}
        </p>
      </div>

      <ul className="tl-loads" aria-label="Carga de cada viaje">
        {plan.trips.map((trip) => (
          <li key={trip.index}>
            <span className="tl-trip">
              <span className="dot" style={{ background: tripColor(trip.index) }} />
              Viaje {trip.index}
              <span className="faint num">
                {fmtClock(trip.start_min)}–{fmtClock(trip.end_min)}
              </span>
            </span>
            <span className="bar" aria-hidden>
              <span
                style={{
                  width: `${capacity ? Math.min(tripKg(trip) / capacity, 1) * 100 : 0}%`,
                  background: tripColor(trip.index),
                }}
              />
            </span>
            <span className="num tl-kg">
              {fmtKg(tripKg(trip))}
              <span className="faint"> / {fmtKg(capacity)} kg</span>
            </span>
          </li>
        ))}
      </ul>
    </div>
  );
}
