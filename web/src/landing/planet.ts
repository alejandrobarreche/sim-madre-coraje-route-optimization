import * as THREE from "three";
import type { ContainerState, DailyPlan, Waste } from "../contracts/types";
import { buildLegs, collectedBy, type LatLng, type Leg, momentAt } from "../lib/journey";
import { MAP_HALF_KM, toKm } from "./geo";
import { palette } from "./palette";

/**
 * Jerez como un planeta pequeño: la red se envuelve sobre la esfera con una proyección azimutal
 * equidistante centrada en la red, así distancias y rumbos desde el centro se conservan.
 */
const R = 10;
const KM_PER_RAD = 8.4; // el contenedor más lejano (4,2 km) queda a 0,5 rad del polo
const LIFT = 0.07;

export type PlanetData = {
  depot: LatLng;
  containers: ContainerState[];
  plans: Partial<Record<Waste, DailyPlan>>;
};

export type PlanetView = {
  /** 0 en la portada; 1 al terminar de bajar por ella. */
  hero: number;
  /** 0–1 dentro de la escena de la ruta, o null fuera de ella. */
  route: number | null;
  waste: Waste;
  minute: number;
};

function surfaceNormal(lat: number, lon: number): THREE.Vector3 {
  const [x, y] = toKm(lat, lon);
  const phi = Math.hypot(x, y) / KM_PER_RAD;
  const theta = Math.atan2(y, x);
  return new THREE.Vector3(Math.sin(phi) * Math.cos(theta), Math.cos(phi), -Math.sin(phi) * Math.sin(theta));
}

const VERTEX = /* glsl */ `
  varying vec3 vN;
  varying vec3 vWN;
  varying vec3 vWorld;
  void main() {
    vN = normal;
    vWN = normalize(mat3(modelMatrix) * normal);
    vec4 world = modelMatrix * vec4(position, 1.0);
    vWorld = world.xyz;
    gl_Position = projectionMatrix * viewMatrix * world;
  }
`;

const FRAGMENT = /* glsl */ `
  uniform sampler2D uRoads;
  uniform vec3 uLight;
  uniform vec3 uBase;
  uniform vec3 uRoad;
  uniform vec3 uRim;
  uniform float uKmPerRad;
  uniform float uHalf;
  uniform float uDay;
  varying vec3 vN;
  varying vec3 vWN;
  varying vec3 vWorld;
  void main() {
    vec3 n = normalize(vN);
    float phi = acos(clamp(n.y, -1.0, 1.0));
    float theta = atan(-n.z, n.x);
    float r = phi * uKmPerRad;
    vec2 uv = vec2(cos(theta), sin(theta)) * r / (2.0 * uHalf) + 0.5;
    float roads = 0.0;
    if (uv.x > 0.0 && uv.x < 1.0 && uv.y > 0.0 && uv.y < 1.0) roads = texture2D(uRoads, uv).r;
    roads *= 1.0 - smoothstep(uHalf * 0.7, uHalf * 0.98, r);
    vec3 wn = normalize(vWN);
    float diffuse = max(dot(wn, normalize(uLight)), 0.0);
    float rim = pow(1.0 - max(dot(wn, normalize(cameraPosition - vWorld)), 0.0), 4.0);
    vec3 color = uBase * (0.18 + 0.82 * diffuse) * (0.7 + 0.6 * uDay);
    color += uRoad * roads * (0.35 + 0.3 * diffuse) * (1.0 - 0.45 * uDay);
    color += uRim * rim * 0.22;
    gl_FragColor = vec4(color, 1.0);
    #include <tonemapping_fragment>
    #include <colorspace_fragment>
  }
`;

type TripGeometry = { mesh: THREE.Mesh; segments: number; indexCount: number; trip: number };
type WasteLayer = {
  bars: THREE.InstancedMesh;
  ids: string[];
  heights: number[];
  colors: THREE.Color[];
  trips: TripGeometry[];
  legs: Leg[];
  plan: DailyPlan | null;
};

const ease = (t: number) => t * t * (3 - 2 * t);
const lerp = (a: number, b: number, t: number) => a + (b - a) * t;
const clamp01 = (t: number) => Math.min(Math.max(t, 0), 1);

function fillColor(fill: number | null | undefined): THREE.Color {
  if (fill === null || fill === undefined) return new THREE.Color(palette.empty);
  if (fill >= 99.95) return new THREE.Color(palette.accent);
  if (fill >= 75) return new THREE.Color(palette.ink);
  if (fill >= 50) return new THREE.Color(palette.fill50);
  if (fill >= 25) return new THREE.Color(palette.fill25);
  return new THREE.Color(palette.empty);
}

function barHeight(fill: number | null | undefined): number {
  return 0.12 + (1.1 * Math.min(fill ?? 0, 100)) / 100;
}

export class PlanetScene {
  private renderer: THREE.WebGLRenderer;
  private scene = new THREE.Scene();
  private camera = new THREE.PerspectiveCamera(34, 1, 0.1, 200);
  private planet = new THREE.Group();
  private sphereMaterial: THREE.ShaderMaterial;
  private layers: Partial<Record<Waste, WasteLayer>> = {};
  private truck: THREE.Mesh;
  private depotNormal = new THREE.Vector3(0, 1, 0);
  private depot: LatLng = [0, 0];
  private view: PlanetView = { hero: 0, route: null, waste: "TEX", minute: 480 };
  private intro = 0;
  private introStart = 0;
  private spin = 0;
  private frame = 0;
  private last = 0;
  private running = false;
  private reduced: boolean;
  private matrix = new THREE.Matrix4();
  private up = new THREE.Vector3(0, 1, 0);
  private containerCoords = new Map<string, THREE.Vector3>();

  constructor(
    private canvas: HTMLCanvasElement,
    roads: THREE.Texture,
  ) {
    this.reduced = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    this.renderer = new THREE.WebGLRenderer({
      canvas,
      antialias: true,
      alpha: true,
      powerPreference: "high-performance",
    });
    this.renderer.setPixelRatio(Math.min(window.devicePixelRatio, 1.75));
    this.renderer.toneMapping = THREE.ACESFilmicToneMapping;
    this.renderer.toneMappingExposure = 1.05;
    // opaco: debajo está el mapa fijo de la ruta, que solo se ve sin WebGL
    this.renderer.setClearColor(palette.ground, 1);

    roads.anisotropy = this.renderer.capabilities.getMaxAnisotropy();
    roads.colorSpace = THREE.NoColorSpace;
    this.sphereMaterial = new THREE.ShaderMaterial({
      vertexShader: VERTEX,
      fragmentShader: FRAGMENT,
      uniforms: {
        uRoads: { value: roads },
        uLight: { value: new THREE.Vector3(-0.55, 0.75, 0.6) },
        uBase: { value: new THREE.Color(palette.planet) },
        uRoad: { value: new THREE.Color(palette.street) },
        uRim: { value: new THREE.Color(palette.rim) },
        uKmPerRad: { value: KM_PER_RAD },
        uHalf: { value: MAP_HALF_KM },
        uDay: { value: 0 },
      },
    });
    const segments = window.innerWidth < 760 ? 128 : 224;
    this.planet.add(new THREE.Mesh(new THREE.SphereGeometry(R, segments, segments), this.sphereMaterial));
    this.scene.add(this.planet);

    this.scene.add(new THREE.AmbientLight(0xffffff, 1.6));
    const key = new THREE.DirectionalLight(0xffffff, 1.4);
    key.position.set(-6, 9, 8);
    this.scene.add(key);

    this.truck = new THREE.Mesh(
      new THREE.SphereGeometry(0.17, 24, 24),
      new THREE.MeshBasicMaterial({ color: palette.accent }),
    );
    this.truck.visible = false;
    this.planet.add(this.truck);
  }

  setData(data: PlanetData) {
    this.depot = data.depot;
    this.depotNormal = surfaceNormal(data.depot[0], data.depot[1]);
    this.addDepot();
    for (const c of data.containers) this.containerCoords.set(c.id, surfaceNormal(c.lat, c.lon));
    const coords = new Map<string, LatLng>(data.containers.map((c) => [c.id, [c.lat, c.lon]]));
    for (const waste of ["TEX", "ACE"] as const) {
      const containers = data.containers.filter((c) => c.waste === waste);
      const plan = data.plans[waste] ?? null;
      this.layers[waste] = this.buildLayer(containers, plan, coords, waste);
    }
    this.apply();
  }

  private addDepot() {
    const group = new THREE.Group();
    const ring = new THREE.Mesh(
      new THREE.TorusGeometry(0.42, 0.075, 12, 96, Math.PI * 2 * (132 / 170)),
      new THREE.MeshBasicMaterial({ color: palette.ink }),
    );
    ring.rotation.set(-Math.PI / 2, 0, (-60 * Math.PI) / 180);
    const dot = new THREE.Mesh(
      new THREE.CylinderGeometry(0.15, 0.15, 0.04, 32),
      new THREE.MeshBasicMaterial({ color: palette.accent }),
    );
    group.add(ring, dot);
    group.position.copy(this.depotNormal).multiplyScalar(R + 0.03);
    group.quaternion.setFromUnitVectors(this.up, this.depotNormal);
    this.planet.add(group);
  }

  private buildLayer(
    containers: ContainerState[],
    plan: DailyPlan | null,
    coords: Map<string, LatLng>,
    waste: Waste,
  ): WasteLayer {
    const radius = waste === "TEX" ? 0.085 : 0.065;
    const geometry = new THREE.CylinderGeometry(radius, radius, 1, 14);
    geometry.translate(0, 0.5, 0);
    const bars = new THREE.InstancedMesh(
      geometry,
      new THREE.MeshBasicMaterial({ color: 0xffffff }),
      containers.length,
    );
    const heights = containers.map((c) => barHeight(c.fill_pct));
    const colors = containers.map((c) => fillColor(c.fill_pct));
    colors.forEach((color, i) => {
      bars.setColorAt(i, color);
    });
    this.planet.add(bars);

    const trips: TripGeometry[] = [];
    let legs: Leg[] = [];
    if (plan) {
      legs = buildLegs(plan, coords, this.depot);
      for (const trip of plan.trips) {
        const stops = trip.stops.map((s) => coords.get(s.container_id)).filter((p): p is LatLng => !!p);
        const path = [this.depot, ...stops, this.depot];
        const perSegment = 24;
        const points: THREE.Vector3[] = [];
        for (let s = 0; s < path.length - 1; s++) {
          const a = surfaceNormal(...(path[s] as LatLng));
          const b = surfaceNormal(...(path[s + 1] as LatLng));
          for (let k = 0; k < perSegment; k++) {
            const t = k / perSegment;
            const arc = Math.sin(Math.PI * t) * 0.18 * a.distanceTo(b);
            points.push(
              a
                .clone()
                .lerp(b, t)
                .normalize()
                .multiplyScalar(R + LIFT + arc),
            );
          }
        }
        points.push(surfaceNormal(...this.depot).multiplyScalar(R + LIFT));
        const curve = new THREE.CatmullRomCurve3(points, false, "centripetal");
        const tube = new THREE.TubeGeometry(curve, points.length * 3, 0.045, 8, false);
        const mesh = new THREE.Mesh(
          tube,
          new THREE.MeshBasicMaterial({ color: trip.index === 1 ? palette.trip1 : palette.trip2 }),
        );
        this.planet.add(mesh);
        trips.push({
          mesh,
          segments: path.length - 1,
          indexCount: tube.index?.count ?? 0,
          trip: trip.index,
        });
      }
    }
    return { bars, ids: containers.map((c) => c.id), heights, colors, trips, legs, plan };
  }

  /** Fracción dibujada de cada viaje a esa hora, por tramos de igual longitud en la geometría. */
  private tripProgress(layer: WasteLayer, trip: TripGeometry, minute: number): number {
    const tripLegs = layer.legs.filter((l) => l.trip === trip.trip);
    const drives = tripLegs.filter((l) => l.kind === "drive");
    const first = tripLegs[0];
    if (!first || minute <= first.t0) return 0;
    let done = 0;
    for (const [i, leg] of drives.entries()) {
      if (minute >= leg.t1) done = i + 1;
      else if (minute > leg.t0) return (i + (minute - leg.t0) / (leg.t1 - leg.t0)) / trip.segments;
      else return done / trip.segments;
    }
    return 1;
  }

  setView(view: Partial<PlanetView>) {
    this.view = { ...this.view, ...view };
    if (!this.running) this.render();
  }

  private apply() {
    const { route, waste, minute } = this.view;
    const inRoute = route !== null;
    for (const key of ["TEX", "ACE"] as const) {
      const layer = this.layers[key];
      if (!layer) continue;
      const visible = !inRoute || key === waste;
      const collected = inRoute && key === waste ? collectedBy(layer.legs, minute) : new Set<string>();
      layer.ids.forEach((id, i) => {
        const c = this.containerMatrix(layer, i, visible, collected.has(id));
        layer.bars.setMatrixAt(i, c);
        layer.bars.setColorAt(
          i,
          collected.has(id) ? new THREE.Color(palette.empty) : (layer.colors[i] as THREE.Color),
        );
      });
      layer.bars.instanceMatrix.needsUpdate = true;
      if (layer.bars.instanceColor) layer.bars.instanceColor.needsUpdate = true;
      for (const trip of layer.trips) {
        const show = inRoute && key === waste;
        trip.mesh.visible = show;
        if (show) {
          const f = this.tripProgress(layer, trip, minute);
          // múltiplos de 3: un triángulo entero cada vez
          trip.mesh.geometry.setDrawRange(0, Math.floor((trip.indexCount * f) / 3) * 3);
        }
      }
    }
    const layer = this.layers[waste];
    if (inRoute && layer?.plan) {
      const at = momentAt(layer.legs, minute, this.depot);
      const n = surfaceNormal(at.position[0], at.position[1]);
      this.truck.position.copy(n.multiplyScalar(R + LIFT + 0.16));
      this.truck.visible = minute > 480;
    } else {
      this.truck.visible = false;
    }
  }

  private containerMatrix(layer: WasteLayer, i: number, visible: boolean, collected: boolean) {
    const id = layer.ids[i] ?? "";
    const container = this.containerCoords.get(id);
    const n = container ?? this.up;
    // en la ruta las columnas se acortan para que se lean los recorridos
    const scale = this.view.route === null ? 1 : 0.45;
    const height = visible
      ? (collected ? 0.06 : (layer.heights[i] ?? 0.1) * scale) * (0.15 + 0.85 * ease(this.intro))
      : 0;
    const q = new THREE.Quaternion().setFromUnitVectors(this.up, n);
    return this.matrix.compose(
      n.clone().multiplyScalar(R - 0.02),
      q,
      new THREE.Vector3(1, Math.max(height, 0.0001), 1),
    );
  }

  private placeCamera() {
    const { hero, route } = this.view;
    const wide = this.canvas.clientWidth / Math.max(this.canvas.clientHeight, 1);
    const phone = wide < 0.8;
    // portada: Jerez asoma en el horizonte del planeta, abajo a la derecha, y al bajar se inclina hacia la cámara
    const tilt = lerp(0.4, 0.9, ease(hero));
    const pole = new THREE.Vector3(0.16, Math.cos(tilt), Math.sin(tilt)).normalize();
    const q = new THREE.Quaternion().setFromUnitVectors(this.up, pole);
    const spinQ = new THREE.Quaternion().setFromAxisAngle(this.up, this.spin);
    this.planet.quaternion.copy(q).multiply(spinQ);

    const rise = 1 - ease(this.intro);
    const heroPos = phone
      ? new THREE.Vector3(0.6, -11.4 - rise * 6 + hero * 2, 0)
      : new THREE.Vector3(4.4, -10.4 - rise * 6 + hero * 2.4, 0);
    const heroCam = new THREE.Vector3(0, 0, phone ? 31 : 23.5 - hero * 3);
    const heroTarget = new THREE.Vector3(0, 0, 0);

    if (route === null) {
      this.planet.position.copy(heroPos);
      this.camera.position.copy(heroCam);
      this.camera.up.set(0, 1, 0);
      this.camera.lookAt(heroTarget);
      return;
    }
    // ruta: la cámara baja sobre la red con el norte arriba y la deja a la derecha del texto
    const routePole = new THREE.Vector3(0.16, Math.cos(0.9), Math.sin(0.9)).normalize();
    const routeQ = new THREE.Quaternion().setFromUnitVectors(this.up, routePole);
    this.planet.position.set(0, 0, 0);
    this.planet.quaternion.copy(routeQ);
    const center = routePole.clone().multiplyScalar(R);
    const north = new THREE.Vector3(0, 0, -1).applyQuaternion(routeQ);
    const east = new THREE.Vector3(1, 0, 0).applyQuaternion(routeQ);
    // de -1 a 0 la sección entra en pantalla y la cámara baja; de 0 a 1 avanza el reloj
    const settle = ease(clamp01(route + 1));
    const distance = lerp(30, phone ? 25 : 19, settle);
    const lean = lerp(0.8, 0.3, settle);
    const target = center
      .clone()
      .add(east.clone().multiplyScalar(phone ? 0 : -1.2))
      .add(north.clone().multiplyScalar(phone ? 4.4 : 0.3));
    const position = target
      .clone()
      .add(routePole.clone().multiplyScalar(Math.cos(lean) * distance))
      .add(north.clone().multiplyScalar(-Math.sin(lean) * distance));
    this.camera.position.copy(position);
    this.camera.up.copy(north);
    this.camera.lookAt(target);
  }

  resize() {
    const w = this.canvas.clientWidth;
    const h = this.canvas.clientHeight;
    if (!w || !h) return;
    this.renderer.setSize(w, h, false);
    this.camera.aspect = w / h;
    this.camera.updateProjectionMatrix();
    this.render();
  }

  private render() {
    const day = this.sphereMaterial.uniforms.uDay;
    if (day) day.value = this.view.route === null ? 0 : clamp01((this.view.minute - 480) / 420);
    this.placeCamera();
    this.apply();
    this.renderer.render(this.scene, this.camera);
  }

  start() {
    if (this.running) return;
    this.running = true;
    this.last = performance.now();
    const tick = (now: number) => {
      if (!this.running) return;
      const dt = Math.min((now - this.last) / 1000, 0.05);
      this.last = now;
      if (!this.introStart) this.introStart = now;
      // por reloj y no por fotogramas: en un equipo lento la entrada dura lo mismo
      if (this.intro < 1) this.intro = this.reduced ? 1 : Math.min((now - this.introStart) / 1200, 1);
      if (!this.reduced && this.view.route === null) this.spin += dt * 0.035;
      this.render();
      this.frame = requestAnimationFrame(tick);
    };
    this.frame = requestAnimationFrame(tick);
  }

  stop() {
    this.running = false;
    cancelAnimationFrame(this.frame);
  }

  dispose() {
    this.stop();
    this.renderer.dispose();
  }
}

export function loadRoadsTexture(url: string): Promise<THREE.Texture> {
  return new THREE.TextureLoader().loadAsync(url).then((t) => {
    t.generateMipmaps = true;
    t.minFilter = THREE.LinearMipmapLinearFilter;
    return t;
  });
}
