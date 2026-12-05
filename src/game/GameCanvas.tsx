import { useEffect } from "react";
import { Canvas, useFrame } from "@react-three/fiber";
import * as THREE from "three";
import { City } from "./City";
import { Tunnels } from "./Tunnels";
import { ZoneWalls } from "./Zones";
import { UberSystem } from "./Uber";
import { Player } from "./Player";
import { ZombieSystem } from "./Zombies";
import { Atmosphere, Station, Tracers, Pickups, MysteryBox, PerkMachines } from "./Effects";
import { HUD } from "./HUD";
import { controlPrefs, input, world } from "./world";
import { useGame, PERKS } from "./store";
import { useUi } from "./ui-store";
import { MultiplayerConnection, RemotePlayers } from "./Multiplayer";
import { tunnels, tunnelPoint, TUNNEL_DEPTH, RAMP_START } from "./tunnels";

function SceneReady() {
  useFrame(({ gl }) => {
    gl.domElement.parentElement?.setAttribute("data-scene-ready", "true");
    if (import.meta.env.DEV) gl.domElement.parentElement?.setAttribute("data-player-height", world.playerPos.y.toFixed(3));
  });
  return null;
}

function useInputBindings() {
  useEffect(() => {
    const onDown = (e: KeyboardEvent) => {
      input.keys.add(e.code);
      if (["ArrowUp", "ArrowDown", "ArrowLeft", "ArrowRight", "Space"].includes(e.code)) {
        e.preventDefault();
      }
      const g = useGame.getState();
      if (g.phase !== "playing") return;
      // ignore key auto-repeat for purchases so holding a key can't double-spend
      if (e.repeat && (e.code === "Digit1" || e.code === "Digit2" || e.code === "KeyE" || e.code === "KeyF")) return;
      if (e.code === "KeyR" && !g.reloading && g.ammo < g.weaponDef().mag && g.reserve > 0) {
        g.setReloading(true);
        world.reloadTimer = g.weaponDef().reload;
      }
      if (e.code === "Space") input.firing = true;
      const { zone, perk: nearPerk, gate: nearGate } = useUi.getState();
      const use = e.code === "Digit1" || e.code === "KeyE" || e.code === "KeyF";
      if (zone === "station") {
        if (e.code === "Digit1") g.buyAmmo();
        if (e.code === "Digit2") g.buyHeal();
      } else if (zone === "box") {
        if (use) g.buyBox();
      } else if (zone === "perks" && nearPerk) {
        if (use) g.buyPerk(nearPerk);
      } else if (zone === "gate" && nearGate >= 0) {
        if (use) g.openGate(nearGate);
      } else if (zone === "pap") {
        if (use) g.buyPap();
      }
    };
    const onUp = (e: KeyboardEvent) => {
      input.keys.delete(e.code);
      if (e.code === "Space") input.firing = false;
    };
    window.addEventListener("keydown", onDown);
    window.addEventListener("keyup", onUp);
    return () => {
      window.removeEventListener("keydown", onDown);
      window.removeEventListener("keyup", onUp);
    };
  }, []);
}

export function GameCanvas() {
  useInputBindings();

  useEffect(() => {
    if (!import.meta.env.DEV) return;
    // Reproducible graphical checks without changing published progression.
    const params = new URLSearchParams(window.location.search);
    const tunnel = tunnels[Number(params.get("tunnel")) - 1];
    if (!tunnel) return;
    return useGame.subscribe((state, previous) => {
      if (state.phase !== "playing" || previous.phase === "playing") return;
      const room = tunnel.rooms[Number(params.get("room")) - 1];
      const point = tunnelPoint(tunnel, room?.x ?? 0, room?.z ?? RAMP_START - 5);
      world.playerPos.set(point.x, room ? -TUNNEL_DEPTH : 0, point.z);
      world.yaw = tunnel.yaw + Math.PI;
    });
  }, []);

  useEffect(() => {
    const onBlur = () => {
      input.keys.clear();
      input.firing = false;
      input.moveX = 0;
      input.moveY = 0;
    };
    const onPointerLockChange = () => {
      if (!document.pointerLockElement) input.firing = false;
    };
    window.addEventListener("blur", onBlur);
    document.addEventListener("pointerlockchange", onPointerLockChange);
    return () => {
      window.removeEventListener("blur", onBlur);
      document.removeEventListener("pointerlockchange", onPointerLockChange);
    };
  }, []);

  return (
    <div className="fixed inset-0 bg-background">
      <div
        className="absolute inset-0 touch-none"
        onPointerDown={(e) => {
          const g = useGame.getState();
          if (g.phase !== "playing") return;
          if (e.pointerType === "mouse" && controlPrefs.mode === "pc") {
            if (!document.pointerLockElement) {
              e.currentTarget.requestPointerLock?.();
              return;
            }
            input.firing = true;
            return;
          }
          if (controlPrefs.mode !== "touch") return;
          (e.target as HTMLElement).setPointerCapture?.(e.pointerId);
        }}
        onPointerUp={() => {
          input.firing = false;
        }}
        onPointerMove={(e) => {
          if (useGame.getState().phase !== "playing") return;
          if (
            e.pointerType === "mouse" &&
            controlPrefs.mode === "pc" &&
            document.pointerLockElement
          ) {
            input.yawDelta += e.movementX;
            input.pitchDelta += e.movementY;
          }
        }}
      >
        <Canvas
          shadows
          dpr={[1, 1.7]}
          gl={{ antialias: true, powerPreference: "high-performance" }}
          camera={{ position: [0, 3, 6], fov: 68, near: 0.1, far: 300 }}
          onCreated={({ gl, scene }) => {
            gl.toneMapping = THREE.ACESFilmicToneMapping;
            gl.toneMappingExposure = 1.15;
            scene.background = new THREE.Color("#0b0e13");
            scene.fog = new THREE.FogExp2("#0b0e13", 0.013);
          }}
        >
          <Atmosphere />
          <City />
          <Tunnels />
          <ZoneWalls />
          <Station />
          <MysteryBox />
          <UberSystem />
          <PerkMachines />
          <Pickups />
          <Player />
          <RemotePlayers />
          <ZombieSystem />
          <Tracers />
          <SceneReady />
        </Canvas>
      </div>
      <HUD />
      <MultiplayerConnection />
    </div>
  );
}
