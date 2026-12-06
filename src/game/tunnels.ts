/** Seeded narrow earthen tunnels shared by solo and co-op browsers. */
export const TUNNEL_CELL = 2;
export const TUNNEL_HEIGHT = 2.5;
export const TUNNEL_HALF_WIDTH = TUNNEL_CELL / 2;
export const TUNNEL_WALL = 0.6;
export const TUNNEL_DEPTH = 10;
export const RAMP_START = -28;
export const RAMP_END = -TUNNEL_HALF_WIDTH;
export type TunnelCell = { x: number; z: number; room: boolean };
export type Tunnel = { id: number; x: number; z: number; yaw: number; cells: TunnelCell[]; rooms: { x: number; z: number }[] };
export type TunnelWall = { x: number; z: number; hx: number; hz: number; rot: number; minY: number; maxY: number };

function random(seed: number) {
  const v = Math.sin(seed * 127.1 + 311.7) * 43758.5453;
  return v - Math.floor(v);
}

export function tunnelPoint(tunnel: Tunnel, x: number, z: number) {
  const c = Math.cos(tunnel.yaw), s = Math.sin(tunnel.yaw);
  return { x: tunnel.x + x * c + z * s, z: tunnel.z - x * s + z * c };
}

export function makeTunnels(seed = 7142): Tunnel[] {
  return [0, 1].map(id => {
    const angle = 0.58 + random(seed + id) * 0.24 + id * Math.PI;
    const radius = 64 + random(seed + 20 + id) * 8;
    const side = random(seed + 40 + id) > 0.5 ? 1 : -1;
    const cells = new Map<string, TunnelCell>();
    const add = (x: number, z: number, room: boolean) => {
      const key = `${x},${z}`;
      cells.set(key, { x: x * TUNNEL_CELL, z: z * TUNNEL_CELL, room: room || (cells.get(key)?.room ?? false) });
    };
    const rooms: { x: number; z: number }[] = [];
    for (let z = 0; z <= 18; z++) {
      const bend = z >= 3 && z <= 5 ? side : 0;
      add(bend, z, false);
      if (z === 3) add(0, z, false);
      if (z === 6) add(side, z, false);
    }
    for (const [index, z] of [1, 4, 7, 10, 13, 16].entries()) {
      const direction = index % 2 === 0 ? -side : side;
      const spine = z === 4 ? side : 0;
      for (let dx = 1; dx <= 2; dx++) for (let dz = 0; dz <= 1; dz++) add(spine + dx * direction, z + dz, true);
      rooms.push({ x: (spine + direction * 1.5) * TUNNEL_CELL, z: (z + 0.5) * TUNNEL_CELL });
    }
    return { id, x: Math.cos(angle) * radius, z: Math.sin(angle) * radius, yaw: Math.PI / 2 - angle, cells: [...cells.values()], rooms };
  });
}

export const tunnels = makeTunnels();

export function localTunnelWalls(tunnel: Tunnel): TunnelWall[] {
  const occupied = new Set(tunnel.cells.map(cell => `${cell.x},${cell.z}`));
  const result: TunnelWall[] = [];
  for (const cell of tunnel.cells) for (const [dx, dz] of [[1, 0], [-1, 0], [0, 1], [0, -1]] as const) {
    if (occupied.has(`${cell.x + dx * TUNNEL_CELL},${cell.z + dz * TUNNEL_CELL}`)) continue;
    // Exactly one open mouth per tunnel, facing back towards the courtyard.
    if (cell.x === 0 && cell.z === 0 && dz === -1) continue;
    result.push({ x: cell.x + dx * TUNNEL_CELL / 2, z: cell.z + dz * TUNNEL_CELL / 2,
      hx: dx ? TUNNEL_WALL / 2 : TUNNEL_CELL / 2 + TUNNEL_WALL / 2,
      hz: dz ? TUNNEL_WALL / 2 : TUNNEL_CELL / 2 + TUNNEL_WALL / 2, rot: 0, minY: -TUNNEL_DEPTH, maxY: -TUNNEL_DEPTH + TUNNEL_HEIGHT });
  }
  return result;
}

export const tunnelWalls: TunnelWall[] = tunnels.flatMap(tunnel => localTunnelWalls(tunnel).map(wall => ({
  ...wall, ...tunnelPoint(tunnel, wall.x, wall.z), rot: tunnel.yaw,
})));
export const rampWalls: TunnelWall[] = tunnels.flatMap(tunnel => [-1, 1].map(side => ({
  ...tunnelPoint(tunnel, side * TUNNEL_HALF_WIDTH, (RAMP_START + RAMP_END) / 2),
  hx: TUNNEL_WALL / 2, hz: (RAMP_END - RAMP_START) / 2,
  rot: tunnel.yaw, minY: -TUNNEL_DEPTH, maxY: 0.8,
})));

export function tunnelLocal(tunnel: Tunnel, x: number, z: number) {
  const c = Math.cos(tunnel.yaw), s = Math.sin(tunnel.yaw);
  const dx = x - tunnel.x, dz = z - tunnel.z;
  return { x: dx * c - dz * s, z: dx * s + dz * c };
}

export function tunnelAt(x: number, z: number) {
  return tunnels.find(tunnel => {
    const point = tunnelLocal(tunnel, x, z);
    return tunnel.cells.some(cell => Math.abs(point.x - cell.x) <= TUNNEL_HALF_WIDTH + 0.01 && Math.abs(point.z - cell.z) <= TUNNEL_HALF_WIDTH + 0.01);
  });
}

/** The street over a bunker remains walkable; only its ramp changes levels. */
export function groundHeight(x: number, z: number, previousY = 0) {
  for (const tunnel of tunnels) {
    const p = tunnelLocal(tunnel, x, z);
    if (Math.abs(p.x) < TUNNEL_HALF_WIDTH && p.z >= RAMP_START && p.z <= RAMP_END) {
      return -TUNNEL_DEPTH * (p.z - RAMP_START) / (RAMP_END - RAMP_START);
    }
  }
  return previousY < -0.5 ? -TUNNEL_DEPTH : 0;
}

export function tunnelSpawn(x: number, z: number, seed: number) {
  const tunnel = tunnelAt(x, z);
  if (!tunnel) return null;
  const candidates = tunnel.cells.filter(cell => {
    const point = tunnelPoint(tunnel, cell.x, cell.z);
    return Math.hypot(point.x - x, point.z - z) >= 12;
  });
  const cell = candidates[Math.floor(random(seed) * candidates.length)];
  return cell ? { ...tunnelPoint(tunnel, cell.x, cell.z), y: -TUNNEL_DEPTH } : null;
}

/** Reserve both the interior and its approach from city props and buildings. */
export function nearTunnel(x: number, z: number, margin = 0) {
  return tunnels.some(tunnel => {
    const c = Math.cos(tunnel.yaw), s = Math.sin(tunnel.yaw);
    const dx = x - tunnel.x, dz = z - tunnel.z;
    const lx = dx * c - dz * s, lz = dx * s + dz * c;
    if (Math.abs(lx) < TUNNEL_CELL / 2 + margin && lz > RAMP_START - 8 - margin && lz < 0) return true;
    return tunnel.cells.some(cell => Math.abs(lx - cell.x) <= TUNNEL_CELL / 2 + margin && Math.abs(lz - cell.z) <= TUNNEL_CELL / 2 + margin);
  });
}