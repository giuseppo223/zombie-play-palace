import * as THREE from "three";
import { collideWalls, nearGate, nearWall, resetGates, MAP_SCALE, R_OUTER, walls, gates, WALL_T, type Seg } from "./zones";
import { resetUbers } from "./uber";
import type { BossKind } from "./bosses";
import type { PerkId } from "./store";
import type { WeaponPower } from "./rare-weapons";
import { nearTunnel, tunnelWalls, rampWalls, groundHeight } from "./tunnels";

export type Zombie = {
  active: boolean;
  pos: THREE.Vector3;
  hp: number;
  maxHp: number;
  speed: number;
  phase: number;
  facing: number;
  hitFlash: number;
  dying: number; // 0 = alive, >0 = death animation timer
  attackCd: number;
  scale: number;
  /** damage dealt per hit */
  damage: number;
  boss: boolean;
  bossKind: BossKind;
  abilityCd: number;
  abilityWindup: number;
  chargeTime: number;
  chargeX: number;
  chargeZ: number;
  /** seconds spent far away in another zone (walls in the way) */
  stuck: number;
};

export type Tracer = {
  life: number;
  power?: WeaponPower | undefined;
  from: THREE.Vector3;
  to: THREE.Vector3;
};

export type Pickup = {
  active: boolean;
  kind: "maxammo" | "instakill" | "double" | "nuke" | "speed";
  pos: THREE.Vector3;
  life: number;
};

export type Obstacle = { x: number; z: number; hx: number; hz: number; rot?: number; minY?: number; maxY?: number };

export const ARENA_RADIUS = R_OUTER;
const S = MAP_SCALE;
export const MAX_ZOMBIES = 40;
export const MAX_TRACERS = 24;
export const MAX_PICKUPS = 6;

export const input = {
  /** movement vector from keyboard or virtual stick, -1..1 */
  moveX: 0,
  moveY: 0,
  keys: new Set<string>(),
  firing: false,
  /** accumulated yaw delta from pointer / touch drag */
  yawDelta: 0,
  pitchDelta: 0,
  /** continuous aim from the gamepad right stick, -1..1 (positive = turn right) */
  aimX: 0,
  aimY: 0,
};

export type ControlMode = "touch" | "pad" | "pc";

/** control scheme selected from the main menu */
export const controlPrefs: { mode: ControlMode } = { mode: "pc" };

export const world = {
  yaw: 0,
  pitch: 0,
  playerPos: new THREE.Vector3(0, 0, 0),
  playerVel: new THREE.Vector3(),
  playerBob: 0,
  muzzle: 0,
  shake: 0,
  hurt: 0,
  spawnTimer: 0,
  waveRemaining: 0,
  waveSpawned: 0,
  betweenWaves: 0,
  reloadTimer: 0,
  fireCd: 0,
  /** temporary power-up timers (seconds) */
  boost: { instakill: 0, double: 0, speed: 0 },
  zombies: [] as Zombie[],
  tracers: [] as Tracer[],
  pickups: [] as Pickup[],
  obstacles: [] as Obstacle[],
};

for (let i = 0; i < MAX_ZOMBIES; i++) {
  world.zombies.push({
    active: false,
    pos: new THREE.Vector3(),
    hp: 3,
    maxHp: 3,
    speed: 2,
    phase: 0,
    facing: 0,
    hitFlash: 0,
    dying: 0,
    attackCd: 0,
    scale: 1,
    damage: 9,
    boss: false,
    bossKind: "brute",
    abilityCd: 0,
    abilityWindup: 0,
    chargeTime: 0,
    chargeX: 0,
    chargeZ: 0,
    stuck: 0,
  });
}

for (let i = 0; i < MAX_TRACERS; i++) {
  world.tracers.push({ life: 0, from: new THREE.Vector3(), to: new THREE.Vector3() });
}

for (let i = 0; i < MAX_PICKUPS; i++) {
  world.pickups.push({ active: false, kind: "maxammo", pos: new THREE.Vector3(), life: 0 });
}

/** Deterministic pseudo-random so the city layout is stable across renders. */
export function rand(seed: number) {
  const x = Math.sin(seed * 127.1 + 311.7) * 43758.5453;
  return x - Math.floor(x);
}

export type Building = {
  x: number;
  z: number;
  w: number;
  d: number;
  h: number;
  tint: number;
};

/** Points of interest kept clear of buildings/props. */
export const POI = {
  station: { x: 11 * S, z: 11 * S },
  /** mystery box sits in the first unlockable zone (east quarter) */
  box: { x: 36 * S, z: 31 * S },
  /** pack-a-punch in the central square */
  pap: { x: -8 * S, z: -6 * S },
  uberA: { x: Math.cos((28 * Math.PI) / 180) * 52 * S, z: Math.sin((28 * Math.PI) / 180) * 52 * S },
  uberB: { x: Math.cos((118 * Math.PI) / 180) * 56 * S, z: Math.sin((118 * Math.PI) / 180) * 56 * S },
  uberC: { x: Math.cos((212 * Math.PI) / 180) * 85 * S, z: Math.sin((212 * Math.PI) / 180) * 85 * S },
  uberD: { x: Math.cos((303 * Math.PI) / 180) * 90 * S, z: Math.sin((303 * Math.PI) / 180) * 90 * S },
};

/** Seeded random positions stay identical for every player in a room. */
export const PERK_SPOTS: { id: PerkId; x: number; z: number }[] =
  (() => {
    const ids = ["jugger", "speed", "doubletap", "stamin", "revive", "deadshot", "vulture", "cherry", "mule", "phd", "widow", "pop", "blood", "scavenger", "precision", "breach", "timeslip"] as const;
    let seed = 909;
    const out: { id: (typeof ids)[number]; x: number; z: number }[] = [];
    ids.forEach((id, i) => {
      for (let t = 0; t < 200; t++) {
        const a = (i / ids.length) * Math.PI * 2 + rand(seed++) * 0.4;
        const r = 12 * S + rand(seed++) * (ARENA_RADIUS - 20 * S);
        const x = Math.cos(a) * r;
        const z = Math.sin(a) * r;
        if (nearWall(x, z, 12) || nearGate(x, z, 12) || nearTunnel(x, z, 12)) continue;
        if (Object.values(POI).some((p) => Math.hypot(x - p.x, z - p.z) < 15)) continue;
        if (out.some((p) => Math.hypot(x - p.x, z - p.z) < 80)) continue;
        out.push({ id, x, z });
        return;
      }
      out.push({ id, x: Math.cos(i) * 60, z: Math.sin(i) * 60 });
    });
    return out;
  })();

function nearPoi(x: number, z: number, r: number) {
  if (nearTunnel(x, z, r)) return true;
  if (Object.values(POI).some((p) => Math.hypot(x - p.x, z - p.z) < r)) return true;
  if (nearGate(x, z, r + 1)) return true;
  return PERK_SPOTS.some((p) => Math.hypot(x - p.x, z - p.z) < r);
}

export const buildings: Building[] = (() => {
  const list: Building[] = [];
  let seed = 1;
  // rings of blocks every 16m out to the edge, density following the circumference
  const ringCount = Math.floor((ARENA_RADIUS - 30) / 16);
  for (let ring = 0; ring < ringCount; ring++) {
    const radius = 26 + ring * 16;
    const count = Math.max(8, Math.floor((Math.PI * 2 * radius) / 30));
    for (let i = 0; i < count; i++) {
      const a = (i / count) * Math.PI * 2 + (rand(seed++) * 0.25 * 30) / radius;
      const r = radius + rand(seed++) * 6;
      const w = 5 + rand(seed++) * 5;
      const d = 5 + rand(seed++) * 5;
      const h = 7 + rand(seed++) * 26 + Math.min(28, ring * 0.5);
      const x = Math.cos(a) * r;
      const z = Math.sin(a) * r;
      const tint = rand(seed++);
      if (Math.hypot(x, z) < 19) continue;
      if (nearPoi(x, z, 9) || nearWall(x, z, 7)) continue;
      list.push({ x, z, w, d, h, tint });
    }
  }
  return list;
})();

world.obstacles = buildings.map((b) => ({ x: b.x, z: b.z, hx: b.w / 2, hz: b.d / 2 }));
world.obstacles.push(...tunnelWalls, ...rampWalls);

/** Props scattered around the street level (crates, barrels, cars). */
export type Prop = { kind: "car" | "barrel" | "crate"; x: number; z: number; rot: number };

export const props: Prop[] = (() => {
  const list: Prop[] = [];
  let seed = 500;
  for (let i = 0; i < 100 * S * 6; i++) {
    const a = rand(seed++) * Math.PI * 2;
    const r = 8 + rand(seed++) * (ARENA_RADIUS - 12);
    const x = Math.cos(a) * r;
    const z = Math.sin(a) * r;
    const k = rand(seed++);
    const rot = rand(seed++) * Math.PI * 2;
    if (nearPoi(x, z, 5) || nearWall(x, z, 3)) continue;
    list.push({ kind: k < 0.3 ? "car" : k < 0.65 ? "barrel" : "crate", x, z, rot });
  }
  return list;
})();

props.forEach((p) => {
  if (p.kind === "car") world.obstacles.push({ x: p.x, z: p.z, hx: 1.0, hz: 2.2, rot: p.rot });
  else if (p.kind === "crate") world.obstacles.push({ x: p.x, z: p.z, hx: 0.45, hz: 0.45, rot: p.rot });
  else world.obstacles.push({ x: p.x, z: p.z, hx: 0.45, hz: 0.45 });
});

// street lamps (shared with City.tsx)
export const LAMP_RINGS = [
  { r: 20, n: 10, every: 2 },
  ...[58, 96, 160, 240, 330, 430, 540, 660, 780, 900, 1020, 1120].map((r) => ({ r, n: Math.floor(r / 4), every: 99 })),
];
LAMP_RINGS.forEach(({ r, n }, ri) => {
  for (let i = 0; i < n; i++) {
    const a = (i / n) * Math.PI * 2 + ri * 0.3;
    const x = Math.cos(a) * r, z = Math.sin(a) * r;
    if (!nearTunnel(x, z, 1)) world.obstacles.push({ x, z, hx: 0.15, hz: 0.15 });
  }
});

// machines and devices: station, box, Pack-a-Punch, Überschnalle, perk machines
for (const [k, p] of Object.entries(POI)) {
  const h = k.startsWith("uber") ? 0.7 : 1.0;
  world.obstacles.push({ x: p.x, z: p.z, hx: h, hz: h });
}
PERK_SPOTS.forEach((p) => world.obstacles.push({ x: p.x, z: p.z, hx: 0.65, hz: 0.65 }));

/** Push a circle of `radius` out of every obstacle and keep it inside the arena. */
const CELL = 16;
let grid: Map<number, Obstacle[]> | null = null;
let gridSize = 0;
const cellKey = (cx: number, cz: number) => (cx + 1000) * 4096 + (cz + 1000);
function getGrid() {
  if (grid && gridSize === world.obstacles.length) return grid;
  grid = new Map();
  gridSize = world.obstacles.length;
  for (const o of world.obstacles) {
    const k = cellKey(Math.floor(o.x / CELL), Math.floor(o.z / CELL));
    let arr = grid.get(k);
    if (!arr) grid.set(k, (arr = []));
    arr.push(o);
  }
  return grid;
}

export function resolveCollisions(pos: THREE.Vector3, radius: number) {
  if (pos.y > -0.5) collideWalls(pos, radius);
  const g = getGrid();
  const cx0 = Math.floor(pos.x / CELL);
  const cz0 = Math.floor(pos.z / CELL);
  for (let gx = cx0 - 1; gx <= cx0 + 1; gx++) for (let gz = cz0 - 1; gz <= cz0 + 1; gz++) {
  const cell = g.get(cellKey(gx, gz));
  if (!cell) continue;
  for (const o of cell) {
    if (pos.y + 1.8 < (o.minY ?? 0) || pos.y >= (o.maxY ?? Infinity)) continue;
    const wx = pos.x - o.x;
    const wz = pos.z - o.z;
    const reach = Math.max(o.hx, o.hz) + radius + 0.5;
    if (wx > reach || wx < -reach || wz > reach || wz < -reach) continue;
    // move into the obstacle's local (rotated) frame
    const c = o.rot ? Math.cos(o.rot) : 1;
    const sn = o.rot ? Math.sin(o.rot) : 0;
    let dx = wx * c - wz * sn;
    let dz = wx * sn + wz * c;
    const ox = o.hx + radius - Math.abs(dx);
    const oz = o.hz + radius - Math.abs(dz);
    if (ox > 0 && oz > 0) {
      if (ox < oz) dx += Math.sign(dx || 1) * ox;
      else dz += Math.sign(dz || 1) * oz;
      pos.x = o.x + dx * c + dz * sn;
      pos.z = o.z - dx * sn + dz * c;
    }
  }
  }
  const d = Math.hypot(pos.x, pos.z);
  if (d > ARENA_RADIUS) {
    pos.x = (pos.x / d) * ARENA_RADIUS;
    pos.z = (pos.z / d) * ARENA_RADIUS;
  }
  pos.y = groundHeight(pos.x, pos.z, pos.y);
}

export function resetWorld() {
  resetGates();
  resetUbers();
  world.yaw = 0;
  world.pitch = 0;
  input.pitchDelta = 0;
  input.aimY = 0;
  world.playerPos.set(0, 0, 0);
  world.playerVel.set(0, 0, 0);
  world.spawnTimer = 0;
  world.waveRemaining = 0;
  world.waveSpawned = 0;
  world.betweenWaves = 1.5;
  world.reloadTimer = 0;
  world.fireCd = 0;
  world.hurt = 0;
  world.shake = 0;
  world.boost.instakill = 0;
  world.boost.double = 0;
  world.boost.speed = 0;
  world.zombies.forEach((z) => {
    z.active = false;
    z.dying = 0;
    z.bossKind = "brute";
    z.abilityCd = 0;
    z.abilityWindup = 0;
    z.chargeTime = 0;
  });
  world.tracers.forEach((t) => (t.life = 0));
  world.pickups.forEach((p) => (p.active = false));
}

export function forward(yaw: number, out: THREE.Vector3) {
  return out.set(-Math.sin(yaw), 0, -Math.cos(yaw));
}

function raySeg(ox: number, oz: number, dx: number, dz: number, s: Seg, pad: number) {
  // treat the wall as a thick line: intersect with its centre line, shortened by pad
  const ex = s.bx - s.ax;
  const ez = s.bz - s.az;
  const den = dx * ez - dz * ex;
  if (Math.abs(den) < 1e-9) return Infinity;
  const t = ((s.ax - ox) * ez - (s.az - oz) * ex) / den;
  const u = ((s.ax - ox) * dz - (s.az - oz) * dx) / den;
  if (t < 0 || u < 0 || u > 1) return Infinity;
  return Math.max(0, t - pad);
}

/** Distance along a flat ray until it hits a wall, closed gate or solid obstacle. */
export function rayBlockDistance(ox: number, oz: number, dx: number, dz: number, maxT: number, originY = 1.35, slope = 0) {
  let best = maxT;
  if (originY >= 0) {
    for (const s of walls) best = Math.min(best, raySeg(ox, oz, dx, dz, s, WALL_T / 2));
    for (const g of gates) if (!g.open) best = Math.min(best, raySeg(ox, oz, dx, dz, g.seg, WALL_T / 2));
  }
  const g = getGrid();
  const ex = ox + dx * best;
  const ez = oz + dz * best;
  const x0 = Math.floor(Math.min(ox, ex) / CELL) - 1;
  const x1 = Math.floor(Math.max(ox, ex) / CELL) + 1;
  const z0 = Math.floor(Math.min(oz, ez) / CELL) - 1;
  const z1 = Math.floor(Math.max(oz, ez) / CELL) + 1;
  for (let gx = x0; gx <= x1; gx++) for (let gz = z0; gz <= z1; gz++) {
    const cell = g.get(cellKey(gx, gz));
    if (!cell) continue;
    for (const o of cell) {
      if (o.hx < 0.3 && o.hz < 0.3) continue; // thin lamp poles
      const c = o.rot ? Math.cos(o.rot) : 1;
      const sn = o.rot ? Math.sin(o.rot) : 0;
      const wx = ox - o.x;
      const wz = oz - o.z;
      const lx = wx * c - wz * sn;
      const lz = wx * sn + wz * c;
      const ldx = dx * c - dz * sn;
      const ldz = dx * sn + dz * c;
      let tmin = 0;
      let tmax = best;
      let ok = true;
      const minY = o.minY ?? 0, maxY = o.maxY ?? 100;
      for (const [p, d, h] of [[lx, ldx, o.hx], [lz, ldz, o.hz], [originY - (minY + maxY) / 2, slope, (maxY - minY) / 2]] as const) {
        if (Math.abs(d) < 1e-9) {
          if (p < -h || p > h) ok = false;
        } else {
          let ta = (-h - p) / d;
          let tb = (h - p) / d;
          if (ta > tb) [ta, tb] = [tb, ta];
          tmin = Math.max(tmin, ta);
          tmax = Math.min(tmax, tb);
        }
      }
      if (ok && tmin <= tmax && tmin > 0) best = Math.min(best, tmin);
    }
  }
  return best;
}
