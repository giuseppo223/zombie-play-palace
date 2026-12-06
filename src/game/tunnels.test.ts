import { expect, it } from "vitest";
import * as THREE from "three";
import { tunnels, makeTunnels, localTunnelWalls, tunnelPoint, TUNNEL_CELL, TUNNEL_DEPTH, TUNNEL_HEIGHT, TUNNEL_HALF_WIDTH, RAMP_START, RAMP_END, groundHeight } from "./tunnels";
import { resolveCollisions, rayBlockDistance, buildings, props } from "./world";
import { nearWall, nearGate } from "./zones";

it("creates exactly two seeded entrances with six rooms in each tunnel", () => {
  expect(tunnels).toHaveLength(2);
  expect(makeTunnels(7142)).toEqual(tunnels);
  expect(makeTunnels(8120)).not.toEqual(tunnels);
  for (const tunnel of tunnels) expect(tunnel.rooms).toHaveLength(6);
});

it("connects every room to its entrance and leaves only one open mouth per tunnel", () => {
  for (const tunnel of tunnels) {
    const cells = new Set(tunnel.cells.map(cell => `${cell.x},${cell.z}`));
    const reached = new Set(["0,0"]), pending = [{ x: 0, z: 0 }];
    let perimeter = 0;
    for (const cell of tunnel.cells) for (const [dx, dz] of [[TUNNEL_CELL, 0], [-TUNNEL_CELL, 0], [0, TUNNEL_CELL], [0, -TUNNEL_CELL]] as const) {
      if (!cells.has(`${cell.x + dx},${cell.z + dz}`)) perimeter++;
    }
    while (pending.length) {
      const cell = pending.pop();
      if (!cell) break;
      for (const [dx, dz] of [[TUNNEL_CELL, 0], [-TUNNEL_CELL, 0], [0, TUNNEL_CELL], [0, -TUNNEL_CELL]] as const) {
        const next = { x: cell.x + dx, z: cell.z + dz }, key = `${next.x},${next.z}`;
        if (cells.has(key) && !reached.has(key)) { reached.add(key); pending.push(next); }
      }
    }
    expect(reached.size).toBe(cells.size);
    expect(localTunnelWalls(tunnel)).toHaveLength(perimeter - 1);
  }
});

it("keeps entrances, corridors and rooms traversable without crossing existing gates or city clutter", () => {
  for (const tunnel of tunnels) {
    for (const cell of tunnel.cells) {
      const point = tunnelPoint(tunnel, cell.x, cell.z);
      const pos = new THREE.Vector3(point.x, -TUNNEL_DEPTH, point.z), original = pos.clone();
      resolveCollisions(pos, 0.5);
      expect(pos.distanceTo(original)).toBeLessThan(0.001);
      expect(buildings.some(b => Math.abs(b.x - point.x) < b.w / 2 + 4 && Math.abs(b.z - point.z) < b.d / 2 + 4)).toBe(false);
      expect(props.some(p => Math.hypot(p.x - point.x, p.z - point.z) < 4)).toBe(false);
    }
    for (const cell of tunnel.cells) for (const other of tunnel.cells) {
      if (Math.abs(cell.x - other.x) + Math.abs(cell.z - other.z) !== TUNNEL_CELL) continue;
      for (let step = 0; step <= 8; step++) {
        const point = tunnelPoint(tunnel, cell.x + (other.x - cell.x) * step / 8, cell.z + (other.z - cell.z) * step / 8);
        const pos = new THREE.Vector3(point.x, -TUNNEL_DEPTH, point.z), original = pos.clone();
        resolveCollisions(pos, 0.5);
        expect(pos.distanceTo(original)).toBeLessThan(0.001);
      }
    }
  }
});

it("makes tunnel walls solid and stops ordinary shots while leaving the entrance open", () => {
  for (const tunnel of tunnels) {
    const wall = localTunnelWalls(tunnel)[0];
    if (!wall) throw new Error("Missing tunnel wall");
    const point = tunnelPoint(tunnel, wall.x, wall.z);
    const pos = new THREE.Vector3(point.x, -TUNNEL_DEPTH, point.z), original = pos.clone();
    resolveCollisions(pos, 0.5);
    expect(pos.distanceTo(original)).toBeGreaterThan(0.7);
    const inside = tunnelPoint(tunnel, 0, 0), outside = tunnelPoint(tunnel, 10, 0);
    expect(rayBlockDistance(inside.x, inside.z, (outside.x - inside.x) / 10, (outside.z - inside.z) / 10, 10, -TUNNEL_DEPTH + 1.35)).toBeLessThan(4.1);
    const approach = tunnelPoint(tunnel, 0, -10);
    expect(rayBlockDistance(approach.x, approach.z, (inside.x - approach.x) / 10, (inside.z - approach.z) / 10, 10, -TUNNEL_DEPTH + 1.35)).toBe(10);
  }
});

it("places all six rooms and low ceilings completely below the street", () => {
  expect(-TUNNEL_DEPTH + TUNNEL_HEIGHT).toBeLessThan(0);
  for (const tunnel of tunnels) for (const room of tunnel.rooms) {
    const point = tunnelPoint(tunnel, room.x, room.z);
    expect(groundHeight(point.x, point.z, -10)).toBe(-10);
    expect(groundHeight(point.x, point.z, 0)).toBe(0);
  }
});

it("uses small entrances and narrow passages while keeping their centres walkable", () => {
  expect(TUNNEL_CELL).toBeLessThanOrEqual(2);
  expect(TUNNEL_HEIGHT).toBeLessThanOrEqual(2.5);
  for (const tunnel of tunnels) {
    const outside = tunnelPoint(tunnel, TUNNEL_HALF_WIDTH + 0.1, (RAMP_START + RAMP_END) / 2);
    expect(groundHeight(outside.x, outside.z, 0)).toBe(0);
    const wall = localTunnelWalls(tunnel).find(w => w.x === TUNNEL_HALF_WIDTH && w.z === 0);
    expect(wall?.hx).toBe(0.3);
    expect(wall?.maxY).toBe(-7.5);
  }
});

it("walks down and back up both ramps continuously without teleporting through the street", () => {
  for (const tunnel of tunnels) {
    const entrance = tunnelPoint(tunnel, 0, RAMP_START);
    expect(nearWall(entrance.x, entrance.z, 5)).toBe(false);
    expect(nearGate(entrance.x, entrance.z, 5)).toBe(false);
    const pos = new THREE.Vector3(entrance.x, 0, entrance.z);
    for (let step = 0; step <= 96; step++) {
      const point = tunnelPoint(tunnel, 0, RAMP_START + (RAMP_END - RAMP_START) * step / 96);
      pos.x = point.x; pos.z = point.z;
      resolveCollisions(pos, 0.42);
      expect(pos.x).toBeCloseTo(point.x, 4); expect(pos.z).toBeCloseTo(point.z, 4);
      expect(pos.y).toBeCloseTo(-10 * step / 96, 4);
    }
    for (let step = 96; step >= 0; step--) {
      const point = tunnelPoint(tunnel, 0, RAMP_START + (RAMP_END - RAMP_START) * step / 96);
      pos.x = point.x; pos.z = point.z;
      resolveCollisions(pos, 0.42);
      expect(pos.y).toBeCloseTo(-10 * step / 96, 4);
    }
  }
});