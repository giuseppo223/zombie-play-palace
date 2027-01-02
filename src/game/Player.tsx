import { pcMovement } from "./controls";
import { RoundedGeometry, OrganicGeometry } from "./ModelGeometry";
import { useMemo, useRef } from "react";
import { useFrame, useThree } from "@react-three/fiber";
import * as THREE from "three";
import { world, input, resolveCollisions, forward, controlPrefs, rayBlockDistance, type Zombie } from "./world";

/** touch devices playing without a pad get auto-aim while firing (no look stick) */
let coarsePointer: boolean | null = null;
function touchAutoAim() {
  if (coarsePointer === null) {
    coarsePointer =
      typeof window !== "undefined" && !!window.matchMedia?.("(pointer: coarse)").matches;
  }
  return coarsePointer && controlPrefs.mode === "touch";
}
import { gates, zoneAt } from "./zones";
import { ubers, feedKill, allUbersCharged, uberCharged, PAP_POS, UBER_RADIUS } from "./uber";
import { useGame, SHOVEL_ID, type PickupKind, type PerkId } from "./store";
import { useUi, STATION_POS, BOX_POS, PERK_POSITIONS, type Zone } from "./ui-store";
import { isGuest, queueCommand } from "./network-state";
import { planPowerHits } from "./rare-weapons";
import { cameraRig, viewPrefs, lookPrefs, stepPitch, lookDelta } from "./perspective";
import { nearTunnel } from "./tunnels";

const SPEED = 6.4;
const DROP_CHANCE = 0.045;
const DROP_KINDS: PickupKind[] = ["maxammo", "instakill", "double", "nuke", "speed"];

const SKIN = "#c9a98a";
const JACKET = "#33413a";
const JACKET_DARK = "#26302b";
const PANTS = "#242a30";
const BOOT = "#15181b";
const VEST = "#3d3427";
const STRAP = "#1c1a17";
const METAL = "#14181c";

function tryDrop(pos: THREE.Vector3) {
  if (Math.random() > DROP_CHANCE) return;
  const slot = world.pickups.find((p) => !p.active);
  if (!slot) return;
  slot.active = true;
  slot.kind = DROP_KINDS[Math.floor(Math.random() * DROP_KINDS.length)]!;
  slot.pos.copy(pos);
  slot.life = 30;
}

const lerp = (a: number, b: number, t: number) => a + (b - a) * t;

export function Player() {
  const shovelSelected = useGame(s => s.weaponSlot === 1);
  const group = useRef<THREE.Group>(null);
  const body = useRef<THREE.Group>(null);
  const head = useRef<THREE.Group>(null);
  const gun = useRef<THREE.Group>(null);
  const armR = useRef<THREE.Group>(null);
  const armL = useRef<THREE.Group>(null);
  const foreR = useRef<THREE.Group>(null);
  const foreL = useRef<THREE.Group>(null);
  const flash = useRef<THREE.PointLight>(null);
  const hipL = useRef<THREE.Group>(null);
  const hipR = useRef<THREE.Group>(null);
  const kneeL = useRef<THREE.Group>(null);
  const kneeR = useRef<THREE.Group>(null);

  const torchTarget = useMemo(() => new THREE.Object3D(), []);
  const anim = useRef({ moveBlend: 0, lean: 0, recoil: 0, reloadT: 0 });
  const wasReloading = useRef(false);
  const lastCameraMode = useRef("");
  const camera = useThree((st) => st.camera);

  const v = useMemo(
    () => ({
      fwd: new THREE.Vector3(),
      right: new THREE.Vector3(),
      move: new THREE.Vector3(),
      camPos: new THREE.Vector3(),
      look: new THREE.Vector3(),
      origin: new THREE.Vector3(),
      dir: new THREE.Vector3(),
      tmp: new THREE.Vector3(),
    }),
    [],
  );

  function fireRay(g: ReturnType<typeof useGame.getState>, def: ReturnType<typeof g.weaponDef>) {
    // aim along the real 3D crosshair line of the camera (includes pitch and shoulder offset)
    camera.getWorldDirection(v.dir);
    v.origin.copy(camera.position);
    // touch: aim the shot at the nearest zombie in front, without turning the camera
    if (!def.melee && touchAutoAim()) {
      // only snap to a zombie that is already almost under the crosshair and visible
      v.tmp.set(v.dir.x, 0, v.dir.z).normalize();
      let best: Zombie | null = null;
      let bestD2 = 38 * 38;
      for (const z of world.zombies) {
        if (!z.active || z.dying > 0 || (z.pos.y < -3) !== (world.playerPos.y < -3)) continue;
        const dx = z.pos.x - world.playerPos.x;
        const dz = z.pos.z - world.playerPos.z;
        const d2 = dx * dx + dz * dz;
        if (d2 >= bestD2) continue;
        const d = Math.sqrt(d2) || 1;
        if ((dx * v.tmp.x + dz * v.tmp.z) / d < 0.985) continue; // ~10° cone
        if (rayBlockDistance(world.playerPos.x, world.playerPos.z, dx / d, dz / d, d, world.playerPos.y + 1.35) < d - 0.6) continue;
        bestD2 = d2;
        best = z;
      }
      if (best) {
        v.origin.copy(world.playerPos).setY(world.playerPos.y + 1.35);
        v.dir.set(best.pos.x - v.origin.x, best.pos.y + (1.0 * best.scale) - v.origin.y, best.pos.z - v.origin.z).normalize();
      }
    }
    v.dir.x += (Math.random() - 0.5) * def.spread * 2;
    v.dir.z += (Math.random() - 0.5) * def.spread * 2;
    v.dir.normalize();
    const hLen = Math.hypot(v.dir.x, v.dir.z) || 1e-6;
    const hx = v.dir.x / hLen;
    const hz = v.dir.z / hLen;
    const slope = v.dir.y / hLen; // height change per metre along the ground
    // ground distance from the ray origin to the player (camera sits behind the player in third person)
    const startS = Math.max(0, (world.playerPos.x - v.origin.x) * hx + (world.playerPos.z - v.origin.z) * hz);
    const sx = v.origin.x + hx * startS;
    const sz = v.origin.z + hz * startS;
    // normal shots stop at walls, closed gates and solid objects
    const reach = def.range ?? 70;
    let maxS = startS + (def.rare ? reach : rayBlockDistance(sx, sz, hx, hz, reach, v.origin.y + slope * startS, slope));
    // the shot also ends where it hits the ground
    if (slope < -1e-4) maxS = Math.min(maxS, (v.origin.y - world.playerPos.y) / -slope);

    const hits: { t: number; z: Zombie; head: boolean }[] = [];
    for (const z of world.zombies) {
      if (!z.active || z.dying > 0 || (z.pos.y < -3) !== (world.playerPos.y < -3)) continue;
      if (def.melee && z.pos.distanceTo(world.playerPos) > reach) continue;
      const t = (z.pos.x - v.origin.x) * hx + (z.pos.z - v.origin.z) * hz;
      if (t < startS - 0.6 || t > maxS) continue;
      const lateral = Math.hypot(z.pos.x - (v.origin.x + hx * t), z.pos.z - (v.origin.z + hz * t));
      const rayY = v.origin.y + slope * t;
      const bodyR = (z.boss ? 0.55 : 0.42) * z.scale;
      const headR = 0.24 * z.scale;
      const headY = z.pos.y + (z.boss ? 1.8 : 1.63) * z.scale;
      const bodyTop = z.pos.y + (z.boss ? 1.7 : 1.4) * z.scale;
      if (lateral < headR + 0.04 && Math.abs(rayY - headY) < headR + 0.06) hits.push({ t, z, head: true });
      else if (lateral < bodyR && rayY > z.pos.y && rayY < bodyTop) hits.push({ t, z, head: false });
    }
    hits.sort((a, b) => a.t - b.t);
    const targets = def.pierce && !def.melee ? hits : hits.slice(0, 1);

    const tracer = world.tracers.find((tr) => tr.life <= 0);
    const endT = def.pierce ? maxS : hits[0] ? hits[0].t : maxS;
    if (tracer && !def.melee) {
      tracer.life = 0.09;
      tracer.power = def.power;
      tracer.from.set(world.playerPos.x + hx * 0.8, world.playerPos.y + 1.35, world.playerPos.z + hz * 0.8);
      tracer.to.set(v.origin.x + hx * endT, Math.max(world.playerPos.y + 0.05, v.origin.y + slope * endT), v.origin.z + hz * endT);
    }

    for (const h of targets) {
      const z = h.z;
      let dmg = def.damage * (h.head ? (g.perks.includes("deadshot") ? 5 : 2.5) : 1) * (g.perks.includes("pop") ? 1.25 : 1);
      if (world.boost.instakill > 0) dmg = z.boss ? z.maxHp * 0.08 : 999;
      if (isGuest()) { queueCommand({ kind: 'hit', index: world.zombies.indexOf(z), damage: dmg, head: h.head, weapon: def.melee ? SHOVEL_ID : g.weapon, upgraded: !def.melee && g.upgraded }); continue; }
      const powerHits = planPowerHits(def.power, z, world.zombies, dmg);
      for (const hit of powerHits) {
      const victim = hit.zombie;
      if (!victim.active || victim.dying > 0) continue;
      victim.hp -= hit.damage;
      victim.hitFlash = 1;
      if (def.power === "drain" && g.health > 0) useGame.getState().heal(4);
      if (def.power === "repulse") {
        v.tmp.copy(victim.pos).sub(world.playerPos).normalize();
        victim.pos.addScaledVector(v.tmp, victim.boss ? 0.6 : 3);
        resolveCollisions(victim.pos, victim.boss ? 0.8 : 0.42);
      }
      if (!hit.primary) {
        const arc = world.tracers.find(t => t.life <= 0);
        if (arc) { arc.life = 0.09; arc.power = def.power; arc.from.copy(z.pos).setY(z.pos.y + 1.35); arc.to.copy(victim.pos).setY(victim.pos.y + 1.35); }
      }
      if (victim.hp <= 0) {
        victim.dying = 0.001;
        if (victim.boss) {
          g.addKill(1500);
          world.shake = 1;
          useGame.setState({ notice: "BOSS ABBATTUTO" });
          tryDrop(victim.pos);
          tryDrop(victim.pos);
        } else {
          g.addKill(h.head && hit.primary ? 160 : 90);
          tryDrop(victim.pos);
        }
        // souls feed the nearest Überschnalle
        const u = feedKill(victim.pos);
        if (u) {
          const g2 = useGame.getState();
          const charged = allUbersCharged();
          g2.syncUbers(
            ubers.map((x) => x.charge),
            charged,
          );
          if (uberCharged(u) && !charged) useGame.setState({ notice: `${u.name} carica!` });
        }
      } else {
        g.addHit(h.head && hit.primary ? 40 : 15);
      }
      }
    }
  }

  function shoot() {
    const g = useGame.getState();
    const def = g.weaponDef();
    if (g.reloading) return;
    if (!def.melee && g.ammo <= 0) {
      if (g.reserve > 0) {
        g.setReloading(true);
        world.reloadTimer = def.reload;
      }
      return;
    }
    g.spendAmmo();
    world.fireCd = def.fireRate;
    world.muzzle = def.melee ? 0 : 1;
    anim.current.recoil = 1;
    world.shake = Math.min(1, world.shake + (def.pellets ? 0.45 : 0.25));
    for (let i = 0; i < (def.pellets ?? 1); i++) fireRay(g, def);
  }

  useFrame(({ camera, gl }, rawDelta) => {
    const delta = Math.min(rawDelta, 0.05);
    const g = useGame.getState();
    const playing = g.phase === "playing";
    const perspective = playing ? viewPrefs.perspective : "third";
    const rig = cameraRig(perspective);
    gl.domElement.parentElement?.setAttribute("data-perspective", perspective);
    if (body.current) body.current.visible = rig.showBody;
    if (hipL.current) hipL.current.visible = rig.showBody;
    if (hipR.current) hipR.current.visible = rig.showBody;

    world.yaw -= lookDelta(input.yawDelta, playing && controlPrefs.mode === "pad" ? input.aimX : 0, delta, lookPrefs.sensitivity);
    input.yawDelta = 0;
    world.pitch = stepPitch(world.pitch, input.pitchDelta, playing && controlPrefs.mode === "pad" ? input.aimY : 0, delta, playing && lookPrefs.vertical, lookPrefs.sensitivity);
    input.pitchDelta = 0;


    forward(world.yaw, v.fwd);
    v.right.set(-v.fwd.z, 0, v.fwd.x);

    let moveLen = 0;
    let strafe = 0;
    let sprinting = false;

    if (playing) {
      const k = input.keys;
      let mx = input.moveX;
      let my = input.moveY;
      const keyboard = pcMovement(k);
      if (controlPrefs.mode === "pc") { mx += keyboard.x; my += keyboard.y; }
      const len = Math.hypot(mx, my);
      if (len > 1) {
        mx /= len;
        my /= len;
      }
      moveLen = Math.min(1, len);
      strafe = mx;
      let sprint = (controlPrefs.mode === "pc" ? keyboard.sprint : k.has("PadSprint")) ? 1.35 : 1;
      sprinting = sprint > 1 && moveLen > 0;
      if (g.perks.includes("stamin")) sprint *= 1.18;
      if (world.boost.speed > 0) sprint *= 1.3;
      v.move.set(0, 0, 0).addScaledVector(v.fwd, my).addScaledVector(v.right, mx);
      world.playerPos.addScaledVector(v.move, SPEED * sprint * delta);
      resolveCollisions(world.playerPos, 0.42);
      world.playerBob += moveLen * delta * (sprint > 1 ? 12 : 8.5);

      if (world.reloadTimer > 0) {
        world.reloadTimer -= delta;
        if (world.reloadTimer <= 0) g.finishReload();
      } else if (!g.weaponDef().melee && g.ammo <= 0 && g.reserve > 0 && !g.reloading) {
        g.setReloading(true);
        world.reloadTimer = g.weaponDef().reload;
      }

      // Quick Revive: steady health regeneration
      if (g.perks.includes("revive") && g.health > 0 && g.health < g.maxHealth) g.heal(4 * delta);

      // Electric Cherry: a shock around the player every time a reload starts
      if (g.reloading && !wasReloading.current && g.perks.includes("cherry")) {
        world.shake = Math.max(world.shake, 0.35);
        for (const z of world.zombies) {
          if (z.dying > 0 || z.pos.distanceTo(world.playerPos) > 5) continue;
          if (isGuest()) { queueCommand({ kind: 'hit', index: world.zombies.indexOf(z), damage: z.boss ? z.maxHp * 0.05 : 4 + g.round * 0.6, head: false }); continue; }
          z.hp -= z.boss ? z.maxHp * 0.05 : 4 + g.round * 0.6;
          z.hitFlash = 1;
          if (z.hp <= 0) {
            z.dying = 0.001;
            g.addKill(z.boss ? 1500 : 70);
            const c = feedKill(z.pos);
            if (c) useGame.getState().syncUbers(ubers.map((u) => u.charge), allUbersCharged());
          }
        }
      }
      wasReloading.current = g.reloading;

      world.fireCd -= delta;
      const def = g.weaponDef();
      if (input.firing && world.fireCd <= 0) {
        shoot();
        if (!def.auto) input.firing = false;
      }

      const px = world.playerPos.x;
      const pz = world.playerPos.z;
      let zone: Zone = null;
      let perk: PerkId | null = null;
      let gateId = -1;
      let uberId = -1;
      if (Math.hypot(px - STATION_POS.x, pz - STATION_POS.z) < 4) zone = "station";
      else if (Math.hypot(px - BOX_POS.x, pz - BOX_POS.z) < 4) zone = "box";
      else if (Math.hypot(px - PAP_POS.x, pz - PAP_POS.z) < 4) zone = "pap";
      else {
        for (const s of PERK_POSITIONS) {
          if (Math.hypot(px - s.x, pz - s.z) < 3.5) {
            zone = "perks";
            perk = s.id;
            break;
          }
        }
        if (!zone) {
          for (const u of ubers) {
            if (Math.hypot(px - u.x, pz - u.z) < UBER_RADIUS) {
              zone = "uber";
              uberId = u.id;
              break;
            }
          }
        }
        if (!zone) {
          for (const gt of gates) {
            if (!gt.open && Math.hypot(px - gt.x, pz - gt.z) < 4.2) {
              zone = "gate";
              gateId = gt.id;
              break;
            }
          }
        }
      }
      const ustate = useUi.getState();
      if (
        zone !== ustate.zone ||
        perk !== ustate.perk ||
        gateId !== ustate.gate ||
        uberId !== ustate.uber
      )
        ustate.setZone(zone, perk, gateId, uberId);
      const zid = zoneAt(px, pz);
      if (zid !== g.zoneId) g.setZoneId(zid);

      for (const p of world.pickups) {
        if (!p.active) continue;
        p.life -= delta;
        if (p.life <= 0) {
          p.active = false;
          continue;
        }
        if (Math.hypot(px - p.pos.x, pz - p.pos.z) < 1.3) {
          if (isGuest()) { queueCommand({ kind: 'pickup', index: world.pickups.indexOf(p) }); p.active = false; continue; }
          p.active = false;
          g.applyPickup(p.kind);
        }
      }

      const b = world.boost;
      b.instakill = Math.max(0, b.instakill - delta);
      b.double = Math.max(0, b.double - delta);
      b.speed = Math.max(0, b.speed - delta);
      const ui = g.boosts;
      const ci = Math.ceil(b.instakill);
      const cd = Math.ceil(b.double);
      const cs = Math.ceil(b.speed);
      if (ci !== ui.instakill || cd !== ui.double || cs !== ui.speed) {
        g.syncBoosts({ instakill: ci, double: cd, speed: cs });
      }

      g.tickBanner(delta);
    }

    world.muzzle = Math.max(0, world.muzzle - delta * 8);
    world.hurt = Math.max(0, world.hurt - delta * 1.6);
    world.shake = Math.max(0, world.shake - delta * 2.2);

    // ---------- character animation ----------
    const a = anim.current;
    const t = performance.now() * 0.001;
    const k = 1 - Math.exp(-10 * delta);
    a.moveBlend = lerp(a.moveBlend, moveLen, k);
    a.lean = lerp(a.lean, strafe * 0.12, k);
    a.recoil = Math.max(0, a.recoil - delta * (g.weaponDef().melee ? 3.5 : 9));
    const reloading = g.reloading;
    a.reloadT = lerp(a.reloadT, reloading ? 1 : 0, 1 - Math.exp(-8 * delta));
    const hurt = world.hurt;

    const gr = group.current;
    if (gr) {
      const cycle = world.playerBob;
      const bob = Math.abs(Math.sin(cycle)) * 0.06 * a.moveBlend;
      const breathe = Math.sin(t * 1.6) * 0.008 * (1 - a.moveBlend);
      gr.position.set(world.playerPos.x, world.playerPos.y + bob + breathe, world.playerPos.z);
      gr.rotation.y = world.yaw;

      // torso lean forward when running, sideways on strafe, flinch when hurt
      if (body.current) {
        body.current.rotation.x = a.moveBlend * (sprinting ? 0.22 : 0.1) + hurt * 0.15;
        body.current.rotation.z = -a.lean;
        body.current.rotation.y = Math.sin(cycle) * 0.06 * a.moveBlend;
      }
      if (head.current) {
        head.current.rotation.x = -a.moveBlend * 0.08 + Math.sin(t * 1.6) * 0.02;
        head.current.rotation.z = a.lean * 0.5;
      }

      // legs: hip swing + knee bend, tiny idle settle
      const swing = Math.sin(cycle) * 0.65 * a.moveBlend;
      const kneeA = Math.max(0, Math.sin(cycle + 0.9)) * 0.9 * a.moveBlend;
      const kneeB = Math.max(0, Math.sin(cycle + Math.PI + 0.9)) * 0.9 * a.moveBlend;
      if (hipL.current) hipL.current.rotation.x = swing;
      if (hipR.current) hipR.current.rotation.x = -swing;
      if (kneeL.current) kneeL.current.rotation.x = kneeA;
      if (kneeR.current) kneeR.current.rotation.x = kneeB;

      // arms: two-handed aim pose, recoil kick, reload dips the gun and moves the left hand
      const rec = a.recoil * a.recoil;
      const rl = a.reloadT;
      if (gun.current) {
        gun.current.rotation.x = g.weaponDef().melee ? -0.25 - Math.sin(a.recoil * Math.PI * 2) * 0.9 : -0.05 - rec * 0.28 + rl * 0.55;
        gun.current.rotation.z = rl * -0.35;
        gun.current.position.z = -0.1 + rec * 0.08 + rl * 0.1;
        gun.current.position.y = (perspective === "first" ? 1.05 : 1.3) - rl * 0.15;
      }
      if (armR.current) armR.current.rotation.x = -1.35 - rec * 0.25 + rl * 0.6 + Math.sin(cycle) * 0.05 * a.moveBlend;
      if (armL.current) armL.current.rotation.x = -1.2 - rec * 0.2 + rl * 0.2;
      if (foreR.current) foreR.current.rotation.x = -0.35 - rec * 0.2;
      if (foreL.current) {
        foreL.current.rotation.x = -0.75 + rl * -0.6 + Math.sin(t * 14) * 0.25 * rl;
        foreL.current.rotation.y = rl * 0.6;
      }
    }
    if (flash.current) flash.current.intensity = world.muzzle * 70;

    // ---------- locally selected camera ----------
    const shake = world.shake * 0.12;
    v.camPos.copy(world.playerPos).addScaledVector(v.fwd, -rig.back).addScaledVector(v.right, rig.side);
    v.camPos.y = world.playerPos.y + rig.height;
    if (perspective === "third" && world.playerPos.y < -0.5 && nearTunnel(world.playerPos.x, world.playerPos.z, 2)) {
      v.camPos.y = world.playerPos.y + 1.7;
      const dx = v.camPos.x - world.playerPos.x, dz = v.camPos.z - world.playerPos.z;
      const distance = Math.hypot(dx, dz);
      if (distance > 0) {
        const clear = Math.max(0.2, rayBlockDistance(world.playerPos.x, world.playerPos.z, dx / distance, dz / distance, distance, world.playerPos.y + 1.35) - 0.35);
        v.camPos.x = world.playerPos.x + dx * clear / distance;
        v.camPos.z = world.playerPos.z + dz * clear / distance;
      }
      // Keep the shoulder camera below low earthen ceilings and inside tight corners.
      camera.position.copy(v.camPos);
    }
    v.camPos.x += (Math.random() - 0.5) * shake;
    v.camPos.y += (Math.random() - 0.5) * shake;
    const cameraMode = `${g.phase}:${perspective}`;
    if (perspective === "first" || lastCameraMode.current !== cameraMode) camera.position.copy(v.camPos);
    else camera.position.lerp(v.camPos, 1 - Math.exp(-14 * delta));
    lastCameraMode.current = cameraMode;
    v.look.copy(world.playerPos).addScaledVector(v.fwd, 10).addScaledVector(v.right, rig.lookSide);
    v.look.y = world.playerPos.y + rig.lookHeight;
    camera.lookAt(v.look);
    camera.rotateX(world.pitch);
    gl.domElement.parentElement?.setAttribute("data-view-pitch", world.pitch.toFixed(3));
  });

  return (
    <group ref={group}>
      {/* ===== upper body (pivots at hips) ===== */}
      <group ref={body} position={[0, 0.82, 0]}>
        {/* torso / jacket */}
        <mesh position={[0, 0.34, 0]} castShadow>
          <OrganicGeometry args={[0.5, 0.62, 0.3]} />
          <meshStandardMaterial color={JACKET} roughness={0.85} />
        </mesh>
        {/* tactical vest */}
        <mesh position={[0, 0.36, 0.05]} castShadow>
          <RoundedGeometry args={[0.44, 0.44, 0.3]} />
          <meshStandardMaterial color={VEST} roughness={0.95} />
        </mesh>
        {/* vest pouches */}
        {[-0.13, 0, 0.13].map((x) => (
          <mesh key={x} position={[x, 0.25, -0.2]} castShadow>
            <RoundedGeometry args={[0.1, 0.12, 0.08]} />
            <meshStandardMaterial color={STRAP} roughness={0.95} />
          </mesh>
        ))}
        {/* shoulder pads */}
        <mesh position={[-0.31, 0.58, 0]} castShadow>
          <RoundedGeometry args={[0.18, 0.12, 0.3]} />
          <meshStandardMaterial color={JACKET_DARK} roughness={0.9} />
        </mesh>
        <mesh position={[0.31, 0.58, 0]} castShadow>
          <RoundedGeometry args={[0.18, 0.12, 0.3]} />
          <meshStandardMaterial color={JACKET_DARK} roughness={0.9} />
        </mesh>
        {/* belt */}
        <mesh position={[0, 0.02, 0]}>
          <RoundedGeometry args={[0.52, 0.08, 0.32]} />
          <meshStandardMaterial color={STRAP} roughness={0.7} />
        </mesh>
        {/* backpack */}
        <mesh position={[0, 0.32, 0.25]} castShadow>
          <RoundedGeometry args={[0.38, 0.46, 0.2]} />
          <meshStandardMaterial color="#4a3f2f" roughness={0.95} />
        </mesh>
        <mesh position={[0, 0.5, 0.36]} castShadow>
          <RoundedGeometry args={[0.3, 0.12, 0.06]} />
          <meshStandardMaterial color={STRAP} roughness={0.95} />
        </mesh>

        {/* head + neck */}
        <group ref={head} position={[0, 0.66, 0]}>
          <mesh position={[0, 0.03, 0]}>
            <OrganicGeometry args={[0.14, 0.1, 0.14]} />
            <meshStandardMaterial color={SKIN} roughness={0.9} />
          </mesh>
          <mesh position={[0, 0.22, 0]} castShadow>
            <OrganicGeometry args={[0.28, 0.3, 0.28]} />
            <meshStandardMaterial color={SKIN} roughness={0.9} />
          </mesh>
          {/* eyes */}
          <mesh position={[-0.06, 0.25, -0.145]}>
            <RoundedGeometry args={[0.05, 0.03, 0.01]} />
            <meshStandardMaterial color="#111" />
          </mesh>
          <mesh position={[0.06, 0.25, -0.145]}>
            <RoundedGeometry args={[0.05, 0.03, 0.01]} />
            <meshStandardMaterial color="#111" />
          </mesh>
          {/* beard stubble */}
          <mesh position={[0, 0.12, -0.12]}>
            <RoundedGeometry args={[0.24, 0.1, 0.06]} />
            <meshStandardMaterial color="#5a4638" roughness={1} />
          </mesh>
          {/* beanie */}
          <mesh position={[0, 0.4, 0.01]} castShadow>
            <OrganicGeometry args={[0.32, 0.14, 0.32]} />
            <meshStandardMaterial color="#5a2a2a" roughness={1} />
          </mesh>
          <mesh position={[0, 0.33, 0.01]}>
            <OrganicGeometry args={[0.33, 0.05, 0.33]} />
            <meshStandardMaterial color="#6f3535" roughness={1} />
          </mesh>
          {/* nose and ears */}
          <mesh position={[0, 0.23, -0.16]}><OrganicGeometry args={[0.065, 0.08, 0.08]} /><meshStandardMaterial color={SKIN} /></mesh>
          {[-0.15, 0.15].map(x => <mesh key={x} position={[x, 0.22, 0]}><OrganicGeometry args={[0.06, 0.1, 0.06]} /><meshStandardMaterial color={SKIN} /></mesh>)}
          {/* headset */}
          <mesh position={[0.15, 0.24, 0]}>
            <RoundedGeometry args={[0.04, 0.1, 0.1]} />
            <meshStandardMaterial color={METAL} roughness={0.5} metalness={0.5} />
          </mesh>
        </group>

        {/* right arm (trigger hand) */}
        <group ref={armR} position={[0.32, 0.56, 0]}>
          <mesh position={[0, -0.16, 0]} castShadow>
            <OrganicGeometry args={[0.15, 0.34, 0.16]} />
            <meshStandardMaterial color={JACKET} roughness={0.85} />
          </mesh>
          <group ref={foreR} position={[0, -0.32, 0]}>
            <mesh position={[0, -0.16, 0]} castShadow>
              <OrganicGeometry args={[0.13, 0.32, 0.14]} />
              <meshStandardMaterial color={JACKET_DARK} roughness={0.85} />
            </mesh>
            <mesh position={[0, -0.36, 0]} castShadow>
              <OrganicGeometry args={[0.12, 0.12, 0.12]} />
              <meshStandardMaterial color="#2a2624" roughness={0.9} />
            </mesh>
          </group>
        </group>

        {/* left arm (support hand) */}
        <group ref={armL} position={[-0.32, 0.56, 0]}>
          <mesh position={[0, -0.16, 0]} castShadow>
            <OrganicGeometry args={[0.15, 0.34, 0.16]} />
            <meshStandardMaterial color={JACKET} roughness={0.85} />
          </mesh>
          <group ref={foreL} position={[0, -0.32, 0]}>
            <mesh position={[0, -0.16, 0]} castShadow>
              <OrganicGeometry args={[0.13, 0.32, 0.14]} />
              <meshStandardMaterial color={JACKET_DARK} roughness={0.85} />
            </mesh>
            <mesh position={[0, -0.36, 0]} castShadow>
              <OrganicGeometry args={[0.12, 0.12, 0.12]} />
              <meshStandardMaterial color="#2a2624" roughness={0.9} />
            </mesh>
          </group>
        </group>
      </group>

      {/* weapon (held in front at chest height) */}
      <group ref={gun} position={[0.2, 1.3, -0.1]}>
        {shovelSelected ? <group>
          <mesh position={[0, 0, -0.5]} rotation={[Math.PI / 2, 0, 0]} castShadow>
            <cylinderGeometry args={[0.035, 0.045, 0.95, 12]} />
            <meshStandardMaterial color="#735339" roughness={0.9} />
          </mesh>
          <mesh position={[0, 0, -1.08]} castShadow>
            <OrganicGeometry args={[0.32, 0.065, 0.4]} />
            <meshStandardMaterial color="#899397" metalness={0.8} roughness={0.45} />
          </mesh>
          <mesh position={[0, 0, 0.02]} rotation={[Math.PI / 2, 0, 0]}>
            <torusGeometry args={[0.1, 0.025, 8, 16]} />
            <meshStandardMaterial color={METAL} metalness={0.5} roughness={0.6} />
          </mesh>
        </group> : <group>
        <mesh position={[0, 0, -0.55]} castShadow>
          <RoundedGeometry args={[0.09, 0.14, 0.8]} />
          <meshStandardMaterial color={METAL} roughness={0.4} metalness={0.8} />
        </mesh>
        <mesh position={[0, -0.02, -1.05]} castShadow>
          <RoundedGeometry args={[0.05, 0.05, 0.3]} />
          <meshStandardMaterial color="#0d1013" roughness={0.3} metalness={0.9} />
        </mesh>
        <mesh position={[0, -0.16, -0.5]} castShadow>
          <RoundedGeometry args={[0.07, 0.2, 0.09]} />
          <meshStandardMaterial color="#2a2624" roughness={0.9} />
        </mesh>
        <mesh position={[0, -0.12, -0.28]} castShadow>
          <RoundedGeometry args={[0.07, 0.14, 0.08]} />
          <meshStandardMaterial color="#2a2624" roughness={0.9} />
        </mesh>
        <mesh position={[0, 0.08, -0.12]} castShadow>
          <RoundedGeometry args={[0.08, 0.12, 0.3]} />
          <meshStandardMaterial color="#3a3128" roughness={0.9} />
        </mesh>
        <mesh position={[0, 0.1, -0.6]}>
          <RoundedGeometry args={[0.03, 0.05, 0.08]} />
          <meshStandardMaterial color={METAL} roughness={0.4} metalness={0.8} />
        </mesh>
        </group>}
        <pointLight ref={flash} position={[0, 0, -1.3]} color="#ffd28a" distance={12} decay={2} intensity={0} />
      </group>

      {/* ===== legs: hip -> knee chains ===== */}
      <group ref={hipL} position={[-0.14, 0.82, 0]}>
        <mesh position={[0, -0.2, 0]} castShadow>
          <OrganicGeometry args={[0.2, 0.42, 0.22]} />
          <meshStandardMaterial color={PANTS} roughness={0.95} />
        </mesh>
        <group ref={kneeL} position={[0, -0.4, 0]}>
          <mesh position={[0, -0.18, 0]} castShadow>
            <OrganicGeometry args={[0.18, 0.36, 0.2]} />
            <meshStandardMaterial color={PANTS} roughness={0.95} />
          </mesh>
          <mesh position={[0, -0.38, -0.03]} castShadow>
            <RoundedGeometry args={[0.2, 0.1, 0.3]} />
            <meshStandardMaterial color={BOOT} roughness={0.7} />
          </mesh>
        </group>
      </group>
      <group ref={hipR} position={[0.14, 0.82, 0]}>
        <mesh position={[0, -0.2, 0]} castShadow>
          <OrganicGeometry args={[0.2, 0.42, 0.22]} />
          <meshStandardMaterial color={PANTS} roughness={0.95} />
        </mesh>
        <group ref={kneeR} position={[0, -0.4, 0]}>
          <mesh position={[0, -0.18, 0]} castShadow>
            <OrganicGeometry args={[0.18, 0.36, 0.2]} />
            <meshStandardMaterial color={PANTS} roughness={0.95} />
          </mesh>
          <mesh position={[0, -0.38, -0.03]} castShadow>
            <RoundedGeometry args={[0.2, 0.1, 0.3]} />
            <meshStandardMaterial color={BOOT} roughness={0.7} />
          </mesh>
        </group>
      </group>

      {/* torch beam */}
      <primitive object={torchTarget} position={[0, 0.5, -14]} />
      <spotLight
        position={[0, 1.5, -0.2]}
        target={torchTarget}
        angle={0.55}
        penumbra={0.65}
        intensity={110}
        distance={34}
        decay={1.6}
        color="#dfe7ef"
      />
      <pointLight position={[1.1, 2.4, 1.6]} intensity={9} distance={9} decay={2} color="#9fb4c8" />
      <pointLight position={[-1.2, 1.4, -1.4]} intensity={5} distance={7} decay={2} color="#c9d4c5" />
    </group>
  );
}
