import { useMemo, useEffect } from "react";
import * as THREE from "three";
import { RoundedBoxGeometry } from "three/addons/geometries/RoundedBoxGeometry.js";
import { tunnels, localTunnelWalls, TUNNEL_CELL, TUNNEL_DEPTH, TUNNEL_HEIGHT, TUNNEL_HALF_WIDTH, RAMP_START, RAMP_END } from "./tunnels";

const palette = { earth: "#85715a", floor: "#635846", root: "#403c29", timber: "#61583e", light: "#efce88", shade: "#585342" };

type Part = { x: number; y: number; z: number; sx?: number; sy?: number; sz?: number };
function Batch({ items, geometry, material }: { items: Part[]; geometry: THREE.BufferGeometry; material: THREE.Material }) {
  const mesh = useMemo(() => {
    const mesh = new THREE.InstancedMesh(geometry, material, items.length);
    const transform = new THREE.Object3D();
    items.forEach((item, index) => {
      transform.position.set(item.x, item.y, item.z);
      transform.scale.set(item.sx ?? 1, item.sy ?? 1, item.sz ?? 1);
      transform.updateMatrix(); mesh.setMatrixAt(index, transform.matrix);
    });
    mesh.instanceMatrix.needsUpdate = true; mesh.computeBoundingSphere();
    mesh.castShadow = mesh.receiveShadow = true;
    return mesh;
  }, [items, geometry, material]);
  return <primitive object={mesh} />;
}

function earthMap() {
  const canvas = document.createElement("canvas");
  canvas.width = canvas.height = 256;
  const ctx = canvas.getContext("2d");
  if (ctx) {
    ctx.fillStyle = palette.earth; ctx.fillRect(0, 0, 256, 256);
    // Soil strata, pebble flecks and digging marks, not concrete blocks.
    for (let i = 0; i < 5200; i++) {
      ctx.globalAlpha = 0.12 + (i % 5) * 0.05;
      ctx.fillStyle = i % 3 ? palette.shade : palette.light;
      ctx.beginPath(); ctx.ellipse(i * 73 % 256, i * 109 % 256, 1 + i % 4, 0.5 + i % 2, i, 0, Math.PI * 2); ctx.fill();
    }
    ctx.strokeStyle = palette.root; ctx.globalAlpha = 0.2;
    for (let i = 0; i < 24; i++) {
      const y = i * 11;
      ctx.beginPath(); ctx.moveTo(0, y); ctx.bezierCurveTo(70, y + 9, 180, y - 8, 256, y + 2); ctx.stroke();
    }
    ctx.globalAlpha = 1;
  }
  const map = new THREE.CanvasTexture(canvas);
  map.wrapS = map.wrapT = THREE.RepeatWrapping; map.colorSpace = THREE.SRGBColorSpace;
  return map;
}

/** Open-bottom half vault, gently irregular like hand-dug earth. */
function earthVault() {
  const geo = new THREE.CylinderGeometry(TUNNEL_HALF_WIDTH, TUNNEL_HALF_WIDTH, TUNNEL_CELL, 18, 4, true, Math.PI / 2, Math.PI);
  geo.rotateX(Math.PI / 2);
  const positions = geo.getAttribute("position");
  for (let i = 0; i < positions.count; i++) {
    const x = positions.getX(i), y = positions.getY(i), z = positions.getZ(i);
    const ripple = Math.sin(z * 7 + x * 4) * Math.sin(Math.PI * (z / TUNNEL_CELL + 0.5)) * 0.045;
    positions.setXYZ(i, x * (1 + ripple), y * (1 + ripple), z);
  }
  geo.computeVertexNormals();
  return geo;
}

/** A roofed, narrow sloping approach rather than an open concrete trench. */
function rampShell() {
  const positions: number[] = [], uv: number[] = [], indices: number[] = [];
  const rings = 28, arc = 18;
  for (let ring = 0; ring <= rings; ring++) {
    const t = ring / rings, floor = -TUNNEL_DEPTH * t;
    const top = 2 + Math.min(t * 5, 1) * (TUNNEL_HEIGHT - 2);
    const z = RAMP_START + (RAMP_END - RAMP_START) * t;
    for (let j = 0; j <= arc + 2; j++) {
      const theta = Math.max(0, Math.min(arc, j - 1)) / arc * Math.PI;
      const x = Math.cos(theta) * TUNNEL_HALF_WIDTH;
      const y = j === 0 || j === arc + 2 ? floor : floor + top - TUNNEL_HALF_WIDTH + Math.sin(theta) * TUNNEL_HALF_WIDTH;
      positions.push(x, y, z); uv.push(j / (arc + 2) * 2, t * 10);
      if (ring < rings && j < arc + 2) {
        const a = ring * (arc + 3) + j, b = a + arc + 3;
        indices.push(a, b, a + 1, a + 1, b, b + 1);
      }
    }
  }
  const geo = new THREE.BufferGeometry();
  geo.setAttribute("position", new THREE.Float32BufferAttribute(positions, 3));
  geo.setAttribute("uv", new THREE.Float32BufferAttribute(uv, 2)); geo.setIndex(indices); geo.computeVertexNormals();
  return geo;
}

export function Tunnels() {
  const assets = useMemo(() => {
    const map = earthMap();
    const earth = new THREE.MeshStandardMaterial({ map, color: palette.earth, roughness: 1, emissive: palette.earth, emissiveIntensity: 0.22, side: THREE.DoubleSide });
    const floor = new THREE.MeshStandardMaterial({ map, color: palette.floor, roughness: 1, side: THREE.DoubleSide });
    const timber = new THREE.MeshStandardMaterial({ map, color: palette.timber, roughness: 0.98 });
    const light = new THREE.MeshStandardMaterial({ color: palette.light, emissive: palette.light, emissiveIntensity: 2 });
    const rootMat = new THREE.MeshStandardMaterial({ color: palette.root, roughness: 1 });
    const box = new RoundedBoxGeometry(1, 1, 1, 3, 0.12);
    const vault = earthVault(), shell = rampShell();
    const root = new THREE.TorusGeometry(0.22, 0.018, 4, 10, Math.PI * 1.25);
    const lamp = new THREE.SphereGeometry(0.06, 8, 6);
    const ramp = new THREE.BufferGeometry();
    const w = TUNNEL_HALF_WIDTH;
    ramp.setAttribute("position", new THREE.Float32BufferAttribute([-w,0,RAMP_START, w,0,RAMP_START, w,-TUNNEL_DEPTH,RAMP_END, -w,-TUNNEL_DEPTH,RAMP_END],3));
    ramp.setAttribute("uv", new THREE.Float32BufferAttribute([0,0,1,0,1,12,0,12],2));
    ramp.setIndex([0,2,1,0,3,2]); ramp.computeVertexNormals();
    return { map, earth, floor, timber, light, rootMat, box, vault, shell, root, lamp, ramp };
  }, []);
  useEffect(() => () => {
    assets.map.dispose();
    for (const material of [assets.earth, assets.floor, assets.timber, assets.light, assets.rootMat]) material.dispose();
    for (const geometry of [assets.box, assets.vault, assets.shell, assets.root, assets.lamp, assets.ramp]) geometry.dispose();
  }, [assets]);

  const wallHeight = TUNNEL_HEIGHT - TUNNEL_HALF_WIDTH;
  return <group>{tunnels.map(tunnel => <group key={tunnel.id} position={[tunnel.x, 0, tunnel.z]} rotation-y={tunnel.yaw}>
    <mesh geometry={assets.ramp} material={assets.floor} receiveShadow />
    <mesh geometry={assets.shell} material={assets.earth} receiveShadow />
    {/* A small timber-framed opening with an offset camouflage cover. */}
    {[-1, 1].map(side => <mesh key={side} position={[side * TUNNEL_HALF_WIDTH, 0.7, RAMP_START]} scale={[0.12,1.4,0.16]} geometry={assets.box} material={assets.timber} />)}
    <mesh position={[0,1.55,RAMP_START]} scale={[2.12,0.12,0.16]} geometry={assets.box} material={assets.timber} />
    <mesh position={[1.65,0.13,RAMP_START - 0.25]} rotation={[0.12,0.3,0.1]} scale={[1.15,0.14,1.5]} geometry={assets.box} material={assets.earth} />
    <group position={[0,-TUNNEL_DEPTH,0]}>
      <Batch items={localTunnelWalls(tunnel).map(wall => ({ x: wall.x, y: wallHeight / 2, z: wall.z, sx: wall.hx * 2, sy: wallHeight + 0.08, sz: wall.hz * 2 }))} geometry={assets.box} material={assets.earth} />
      <Batch items={tunnel.cells.map(cell => ({ ...cell, y: -0.07, sx: TUNNEL_CELL, sy: 0.2, sz: TUNNEL_CELL }))} geometry={assets.box} material={assets.floor} />
      <Batch items={tunnel.cells.map(cell => ({ ...cell, y: wallHeight }))} geometry={assets.vault} material={assets.earth} />
      <Batch items={tunnel.cells.filter((_, i) => i % 3 === 0).map(cell => ({ x: cell.x + 0.6, y: 2.05, z: cell.z }))} geometry={assets.root} material={assets.rootMat} />
      <Batch items={tunnel.rooms.map(room => ({ ...room, y: 1.8 }))} geometry={assets.lamp} material={assets.light} />
      {tunnel.rooms.map((room, index) => <group key={index} position={[room.x,0,room.z]}>
        <mesh position={[-0.95,0.8,-0.6]} scale={[0.1,1.6,0.1]} geometry={assets.box} material={assets.timber} />
        <mesh position={[0.95,0.8,-0.6]} scale={[0.1,1.6,0.1]} geometry={assets.box} material={assets.timber} />
        <mesh position={[0,1.65,-0.6]} scale={[2,0.1,0.1]} geometry={assets.box} material={assets.timber} />
      </group>)}
    </group>
    <pointLight position={[0, -3.5, -15]} color={palette.light} intensity={12} distance={18} decay={2} />
    <pointLight position={[0, -TUNNEL_DEPTH + 1.6, 10]} color={palette.light} intensity={16} distance={24} decay={2} />
    <pointLight position={[0, -TUNNEL_DEPTH + 1.6, 30]} color={palette.light} intensity={16} distance={24} decay={2} />
  </group>)}</group>;
}
