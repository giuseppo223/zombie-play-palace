import { expect, it } from "vitest";
import * as THREE from "three";
import { tunnels, makeTunnels, localTunnelWalls, tunnelPoint, TUNNEL_CELL } from "./tunnels";
import { resolveCollisions, rayBlockDistance, buildings, props } from "./world";
import { nearWall, nearGate } from "./zones";

it("creates exactly two seeded entrances with three rooms in each tunnel", () => {
  expect(tunnels).toHaveLength(2);
  expect(makeTunnels(7142)).toEqual(tunnels);
  expect(makeTunnels(8120)).not.toEqual(tunnels);
  for (const tunnel of tunnels) expect(tunnel.rooms).toHaveLength(3);
});

it("connects every room to its entrance and leaves only one open mouth per tunnel", () => {
  for (const tunnel of tunnels) {
    const cells = new Set(tunnel.cells.map(cell => `${cell.x},${cell.z}`));
    const reached = new Set(["0,0"]), pending = [{ x: 0, z: 0 }];
    let perimeter = 0;
    for (const cell of tunnel.cells) for (const [dx, dz] of [[8, 0], [-8, 0], [0, 8], [0, -8]] as const) {
      if (!cells.has(`${cell.x + dx},${cell.z + dz}`)) perimeter++;
    }
    while (pending.length) {
      const cell = pending.pop();
      if (!cell) break;
      for (const [dx, dz] of [[8, 0], [-8, 0], [0, 8], [0, -8]] as const) {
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
    for (const cell of [{ x: 0, z: -8 }, ...tunnel.cells]) {
      const point = tunnelPoint(tunnel, cell.x, cell.z);
      expect(nearWall(point.x, point.z, 5)).toBe(false);
      expect(nearGate(point.x, point.z, 5)).toBe(false);
      const pos = new THREE.Vector3(point.x, 0, point.z), original = pos.clone();
      resolveCollisions(pos, 0.5);
      expect(pos.distanceTo(original)).toBeLessThan(0.001);
      expect(buildings.some(b => Math.abs(b.x - point.x) < b.w / 2 + 4 && Math.abs(b.z - point.z) < b.d / 2 + 4)).toBe(false);
      expect(props.some(p => Math.hypot(p.x - point.x, p.z - point.z) < 4)).toBe(false);
    }
    for (const cell of tunnel.cells) for (const other of tunnel.cells) {
      if (Math.abs(cell.x - other.x) + Math.abs(cell.z - other.z) !== TUNNEL_CELL) continue;
      for (let step = 0; step <= 8; step++) {
        const point = tunnelPoint(tunnel, cell.x + (other.x - cell.x) * step / 8, cell.z + (other.z - cell.z) * step / 8);
        const pos = new THREE.Vector3(point.x, 0, point.z), original = pos.clone();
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
    const pos = new THREE.Vector3(point.x, 0, point.z), original = pos.clone();
    resolveCollisions(pos, 0.5);
    expect(pos.distanceTo(original)).toBeGreaterThan(0.7);
    const inside = tunnelPoint(tunnel, 0, 0), outside = tunnelPoint(tunnel, 10, 0);
    expect(rayBlockDistance(inside.x, inside.z, (outside.x - inside.x) / 10, (outside.z - inside.z) / 10, 10)).toBeLessThan(4.1);
    const approach = tunnelPoint(tunnel, 0, -10);
    expect(rayBlockDistance(approach.x, approach.z, (inside.x - approach.x) / 10, (inside.z - approach.z) / 10, 10)).toBe(10);
  }
});