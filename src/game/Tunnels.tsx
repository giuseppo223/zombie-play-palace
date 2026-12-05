import { useMemo, useEffect } from "react";
import * as THREE from "three";
import { RoundedBoxGeometry } from "three/addons/geometries/RoundedBoxGeometry.js";
import { tunnels, localTunnelWalls, TUNNEL_CELL, TUNNEL_DEPTH, RAMP_START, RAMP_END } from "./tunnels";

const palette = { concrete: "#777c76", floor: "#4b5351", steel: "#384742", light: "#eac98a", sign: "#233f38", lettering: "#e3e9d5" };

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

function concreteMap() {
  const canvas = document.createElement("canvas");
  canvas.width = canvas.height = 256;
  const ctx = canvas.getContext("2d");
  if (ctx) {
    ctx.fillStyle = palette.concrete;
    ctx.fillRect(0, 0, 256, 256);
    for (let i = 0; i < 4500; i++) {
      const grey = 75 + (i * 37 % 65);
      ctx.fillStyle = `rgba(${grey},${grey},${grey},0.3)`;
      ctx.fillRect(i * 73 % 256, i * 109 % 256, 2, 2);
    }
    ctx.strokeStyle = palette.steel;
    ctx.lineWidth = 2;
    for (let y = 0; y < 256; y += 64) {
      ctx.beginPath(); ctx.moveTo(0, y); ctx.lineTo(256, y); ctx.stroke();
      for (let x = (y % 128 ? 32 : 0); x < 256; x += 64) {
        ctx.beginPath(); ctx.moveTo(x, y); ctx.lineTo(x, y + 64); ctx.stroke();
      }
    }
  }
  const map = new THREE.CanvasTexture(canvas);
  map.wrapS = map.wrapT = THREE.RepeatWrapping;
  map.colorSpace = THREE.SRGBColorSpace;
  map.repeat.set(2, 1);
  return map;
}

function entranceSign(id: number) {
  const canvas = document.createElement("canvas"); canvas.width = 512; canvas.height = 128;
  const ctx = canvas.getContext("2d");
  if (ctx) {
    ctx.fillStyle = palette.sign; ctx.fillRect(0, 0, 512, 128);
    ctx.strokeStyle = palette.lettering; ctx.lineWidth = 6; ctx.strokeRect(8, 8, 496, 112);
    ctx.fillStyle = palette.lettering; ctx.font = "bold 48px sans-serif"; ctx.textAlign = "center";
    ctx.fillText(`TUNNEL ${id + 1}`, 256, 59);
    ctx.font = "24px sans-serif"; ctx.fillText("RIFUGIO SOTTERRANEO", 256, 98);
  }
  const map = new THREE.CanvasTexture(canvas); map.colorSpace = THREE.SRGBColorSpace; return map;
}

export function Tunnels() {
  const assets = useMemo(() => {
    const map = concreteMap();
    const concrete = new THREE.MeshStandardMaterial({ map, color: palette.concrete, roughness: 0.96, emissive: palette.steel, emissiveIntensity: 0.14, side: THREE.DoubleSide });
    const floor = new THREE.MeshStandardMaterial({ map, color: palette.floor, roughness: 0.72 });
    const steel = new THREE.MeshStandardMaterial({ color: palette.steel, roughness: 0.6, metalness: 0.7 });
    const light = new THREE.MeshStandardMaterial({ color: palette.light, emissive: palette.light, emissiveIntensity: 2 });
    const box = new RoundedBoxGeometry(1, 1, 1, 1, 0.04);
    // Half-cylinder vaults, not cubic roofs; ceiling clearance is seven metres.
    const vault = new THREE.CylinderGeometry(4, 4, TUNNEL_CELL, 20, 1, false, Math.PI / 2, Math.PI);
    vault.rotateX(Math.PI / 2);
    const rib = new THREE.TorusGeometry(3.94, 0.1, 5, 20, Math.PI);
    const pipe = new THREE.CylinderGeometry(0.09, 0.09, 8, 6);
    pipe.rotateX(Math.PI / 2);
    const signs = tunnels.map(t => entranceSign(t.id));
    const ramp = new THREE.BufferGeometry();
    ramp.setAttribute("position", new THREE.Float32BufferAttribute([-4,0,RAMP_START, 4,0,RAMP_START, 4,-TUNNEL_DEPTH,RAMP_END, -4,-TUNNEL_DEPTH,RAMP_END],3));
    ramp.setAttribute("uv", new THREE.Float32BufferAttribute([0,0,1,0,1,3,0,3],2));
    ramp.setIndex([0,2,1,0,3,2]); ramp.computeVertexNormals();
    return { map, concrete, floor, steel, light, box, vault, rib, pipe, signs, ramp };
  }, []);
  useEffect(() => () => {
    assets.map.dispose(); assets.signs.forEach(map => map.dispose());
    for (const material of [assets.concrete, assets.floor, assets.steel, assets.light]) material.dispose();
    for (const geometry of [assets.box, assets.vault, assets.rib, assets.pipe, assets.ramp]) geometry.dispose();
  }, [assets]);

  return <group>{tunnels.map(tunnel => <group key={tunnel.id} position={[tunnel.x, 0, tunnel.z]} rotation-y={tunnel.yaw}>
    <mesh geometry={assets.ramp} material={assets.floor} receiveShadow />
    {[-4,4].map(x => <mesh key={x} position={[x, -TUNNEL_DEPTH / 2 + 0.4, (RAMP_START + RAMP_END) / 2]} scale={[0.6,TUNNEL_DEPTH + 0.8,RAMP_END - RAMP_START]} geometry={assets.box} material={assets.concrete} />)}
    <group position={[0,-TUNNEL_DEPTH,0]}>
    <Batch items={localTunnelWalls(tunnel).map(wall => ({ x: wall.x, y: 1.5, z: wall.z, sx: wall.hx * 2, sy: 3, sz: wall.hz * 2 }))} geometry={assets.box} material={assets.concrete} />
    <Batch items={tunnel.cells.map(cell => ({ ...cell, y: -0.07, sx: 8, sy: 0.2, sz: 8 }))} geometry={assets.box} material={assets.floor} />
    <Batch items={tunnel.cells.map(cell => ({ ...cell, y: 3 }))} geometry={assets.vault} material={assets.concrete} />
    <Batch items={tunnel.cells.map(cell => ({ x: cell.x, y: 3, z: cell.z - 3.9 }))} geometry={assets.rib} material={assets.steel} />
    <Batch items={tunnel.cells.map(cell => ({ ...cell, y: 5.8, sx: 1.5, sy: 0.15, sz: 0.3 }))} geometry={assets.box} material={assets.light} />
    <Batch items={localTunnelWalls(tunnel).filter(wall => wall.hx < 1).map(wall => ({ x: wall.x + (wall.x > 0 ? -0.4 : 0.4), y: 2.5, z: wall.z }))} geometry={assets.pipe} material={assets.steel} />
    </group>
    <mesh position={[0, 2, RAMP_START - 0.3]} rotation-y={Math.PI}>
      <planeGeometry args={[4, 1]} /><meshBasicMaterial map={assets.signs[tunnel.id] ?? null} side={THREE.DoubleSide} />
    </mesh>
    <mesh position={[0, 0, RAMP_START]} geometry={assets.rib} material={assets.steel} />
    <pointLight position={[0, -3, -16]} color={palette.light} intensity={40} distance={30} decay={2} />
    <pointLight position={[0, -TUNNEL_DEPTH + 4, 18]} color={palette.light} intensity={55} distance={45} decay={2} />
    <pointLight position={[0, -TUNNEL_DEPTH + 4, 95]} color={palette.light} intensity={55} distance={65} decay={2} />
  </group>)}</group>;
}