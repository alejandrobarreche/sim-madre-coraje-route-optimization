import { useEffect, useState } from "react";
import type { Scenario, Waste } from "../contracts/types";

export type View = "plan" | "conductor" | "comparar";
export type Route = { view: View; scenario: Scenario; waste: Waste };

const VIEWS: View[] = ["plan", "conductor", "comparar"];

/** `#/conductor?s=S1&w=ACE`: cada vista tiene su URL, así se puede enlazar la hoja del conductor. */
export function parseHash(hash: string): Route {
  const [path = "", query = ""] = hash.replace(/^#\/?/, "").split("?");
  const params = new URLSearchParams(query);
  const view = VIEWS.includes(path as View) ? (path as View) : "plan";
  const scenario: Scenario = params.get("s") === "S2" ? "S2" : "S1";
  const waste: Waste = params.get("w") === "ACE" ? "ACE" : "TEX";
  return { view, scenario, waste };
}

export function toHash(route: Route): string {
  return `#/${route.view}?s=${route.scenario}&w=${route.waste}`;
}

export function useRoute(): [Route, (next: Partial<Route>) => void] {
  const [route, setRoute] = useState(() => parseHash(window.location.hash));
  useEffect(() => {
    const onChange = () => setRoute(parseHash(window.location.hash));
    window.addEventListener("hashchange", onChange);
    return () => window.removeEventListener("hashchange", onChange);
  }, []);
  const navigate = (next: Partial<Route>) => {
    window.location.hash = toHash({ ...route, ...next });
  };
  return [route, navigate];
}
