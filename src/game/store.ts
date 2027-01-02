import { create } from "zustand";
import { world } from "./world";
import { gates, ZONE_NAMES, refreshGateCosts } from "./zones";
import { COST_PAP } from "./uber";
import { isGuest, queueCommand } from "./network-state";
import { RARE_WEAPONS, rollBoxWeapon, papPowerFor, PAP_ABILITY, type WeaponPower } from "./rare-weapons";

export type Phase = "menu" | "playing" | "dead";

export type WeaponDef = {
  name: string;
  mag: number;
  damage: number;
  fireRate: number; // seconds between shots
  reload: number;
  spread: number;
  auto: boolean;
  /** reserve magazines given when acquired */
  mags: number;
  /** number of projectiles per trigger pull (shotguns) */
  pellets?: number;
  /** allows ray to pass through multiple zombies */
  pierce?: boolean;
  melee?: boolean;
  range?: number;
  rare?: boolean;
  power?: WeaponPower;
  ability?: string;
};

export const WEAPONS: WeaponDef[] = [
  { name: "M1911", mag: 12, damage: 1, fireRate: 0.26, reload: 1.4, spread: 0.012, auto: false, mags: 8 },
  { name: "Python .357", mag: 6, damage: 3.2, fireRate: 0.42, reload: 1.9, spread: 0.008, auto: false, mags: 8 },
  { name: "Olympia", mag: 2, damage: 1.2, fireRate: 0.5, reload: 1.6, spread: 0.07, auto: false, mags: 12, pellets: 6 },
  { name: "SPAS-12", mag: 8, damage: 1.1, fireRate: 0.55, reload: 2.3, spread: 0.06, auto: false, mags: 6, pellets: 7 },
  { name: "MP-40", mag: 32, damage: 1, fireRate: 0.09, reload: 1.7, spread: 0.03, auto: true, mags: 6 },
  { name: "PPSh-41", mag: 71, damage: 0.9, fireRate: 0.06, reload: 2.4, spread: 0.04, auto: true, mags: 4 },
  { name: "Thompson", mag: 30, damage: 1.15, fireRate: 0.085, reload: 1.8, spread: 0.028, auto: true, mags: 6 },
  { name: "AK-74u", mag: 30, damage: 1.3, fireRate: 0.08, reload: 1.9, spread: 0.032, auto: true, mags: 6 },
  { name: "M14", mag: 8, damage: 2.8, fireRate: 0.2, reload: 1.6, spread: 0.01, auto: false, mags: 10 },
  { name: "STG-44", mag: 30, damage: 1.6, fireRate: 0.1, reload: 2, spread: 0.022, auto: true, mags: 6 },
  { name: "Galil", mag: 35, damage: 1.7, fireRate: 0.095, reload: 2.1, spread: 0.02, auto: true, mags: 6 },
  { name: "FN FAL", mag: 20, damage: 3, fireRate: 0.16, reload: 1.9, spread: 0.012, auto: false, mags: 8 },
  { name: "HK21", mag: 125, damage: 1.5, fireRate: 0.1, reload: 3.6, spread: 0.035, auto: true, mags: 3 },
  { name: "RPK", mag: 100, damage: 1.6, fireRate: 0.09, reload: 3.2, spread: 0.032, auto: true, mags: 3 },
  { name: "Barrett M82", mag: 10, damage: 9, fireRate: 0.75, reload: 2.8, spread: 0.004, auto: false, mags: 4, pierce: true },
  { name: "Ray Gun", mag: 20, damage: 7, fireRate: 0.22, reload: 2.2, spread: 0.01, auto: false, mags: 6 },
  { name: "Wunderwaffe", mag: 3, damage: 40, fireRate: 0.9, reload: 3, spread: 0.01, auto: false, mags: 6, pierce: true },
  { name: "Thundergun", mag: 2, damage: 25, fireRate: 1, reload: 3.4, spread: 0.12, auto: false, mags: 6, pellets: 10, pierce: true },
  // --- special wonder weapons ---
  { name: "Ray Gun Mk II", mag: 21, damage: 9, fireRate: 0.12, reload: 2.4, spread: 0.008, auto: false, mags: 6, pellets: 3 },
  { name: "Raggio Congelante", mag: 40, damage: 2.4, fireRate: 0.05, reload: 2.6, spread: 0.02, auto: true, mags: 4, pierce: true },
  { name: "Lanciafiamme", mag: 80, damage: 1.2, fireRate: 0.04, reload: 3, spread: 0.09, auto: true, mags: 3, pellets: 3, pierce: true },
  { name: "Balestra Esplosiva", mag: 3, damage: 30, fireRate: 0.8, reload: 2.6, spread: 0.01, auto: false, mags: 8, pellets: 4, pierce: true },
  { name: "Minigun Death Machine", mag: 200, damage: 1.8, fireRate: 0.035, reload: 4, spread: 0.04, auto: true, mags: 2 },
  { name: "Bastone del Fulmine", mag: 12, damage: 14, fireRate: 0.3, reload: 2.2, spread: 0.02, auto: false, mags: 5, pellets: 2, pierce: true },
  { name: "Arco del Lupo", mag: 1, damage: 60, fireRate: 0.6, reload: 1, spread: 0.002, auto: false, mags: 30, pierce: true },
  { name: "Scavenger", mag: 2, damage: 45, fireRate: 1.1, reload: 2.8, spread: 0.003, auto: false, mags: 8, pellets: 3, pierce: true },
  { name: "Wave Gun", mag: 8, damage: 18, fireRate: 0.35, reload: 2.5, spread: 0.05, auto: false, mags: 6, pellets: 5, pierce: true },
  { name: "Disintegratore", mag: 30, damage: 6, fireRate: 0.08, reload: 2.8, spread: 0.015, auto: true, mags: 4, pierce: true },
  ...RARE_WEAPONS,
];

export const SHOVEL: WeaponDef = { name: "Pala", mag: 0, damage: 4, fireRate: 0.7, reload: 0, spread: 0, auto: false, mags: 0, melee: true, range: 2.6 };
export const SHOVEL_ID = WEAPONS.length;

export type PerkId = "jugger" | "speed" | "doubletap" | "stamin" | "revive" | "deadshot" | "vulture" | "cherry" | "mule" | "phd" | "widow" | "pop" | "blood" | "scavenger" | "precision" | "breach" | "timeslip";
export const PERKS: { id: PerkId; name: string; desc: string; cost: number; color: string }[] = [
  { id: "jugger", name: "Juggernog", desc: "Vita massima 200", cost: 2500, color: "#c2413c" },
  { id: "speed", name: "Speed Cola", desc: "Ricarica 2x più veloce", cost: 3000, color: "#4fa66b" },
  { id: "doubletap", name: "Double Tap", desc: "Cadenza di fuoco +40%", cost: 2000, color: "#e8c07a" },
  { id: "stamin", name: "Stamin-Up", desc: "Corsa più veloce", cost: 2000, color: "#e0c94a" },
  { id: "revive", name: "Quick Revive", desc: "Rigenera 4 vita al secondo", cost: 1500, color: "#6fb3d9" },
  { id: "deadshot", name: "Deadshot", desc: "Colpi alla testa danno x2", cost: 2000, color: "#8a8f99" },
  { id: "vulture", name: "Vulture Aid", desc: "+30% punti per colpi e uccisioni", cost: 3000, color: "#9c6b3a" },
  { id: "cherry", name: "Electric Cherry", desc: "Ricaricare rilascia una scossa elettrica", cost: 2000, color: "#4fd1e8" },
  { id: "mule", name: "Mule Kick", desc: "Caricatore +50%", cost: 2500, color: "#5e8f3a" },
  { id: "phd", name: "PhD Flopper", desc: "Danno subito -35%", cost: 2500, color: "#b04fc2" },
  { id: "widow", name: "Widow's Wine", desc: "Zombie vicini rallentati del 50%", cost: 3000, color: "#3a3a52" },
  { id: "pop", name: "Elemental Pop", desc: "Danno dei colpi +25%", cost: 3000, color: "#e8743a" },
  { id: "blood", name: "Blood Sip", desc: "Ogni uccisione cura 3 vita", cost: 3000, color: "#e05b80" },
  { id: "scavenger", name: "Scavenger Soda", desc: "Ogni uccisione dà 2 munizioni di riserva", cost: 2500, color: "#91b879" },
  { id: "precision", name: "Focus Fizz", desc: "Dispersione dei colpi dimezzata", cost: 2000, color: "#72b7c5" },
  { id: "breach", name: "Piercing Punch", desc: "I proiettili attraversano gli zombie", cost: 4000, color: "#e0a65c" },
  { id: "timeslip", name: "Time Tonic", desc: "Boost temporanei durano il 50% in più", cost: 3500, color: "#c7cbd8" },
];

export type PickupKind = "maxammo" | "instakill" | "double" | "nuke" | "speed";
export const PICKUP_LABEL: Record<PickupKind, string> = {
  maxammo: "MUNIZIONI MAX",
  instakill: "INSTA-KILL",
  double: "PUNTI DOPPI",
  nuke: "NUKE",
  speed: "VELOCITÀ",
};

export const COST_AMMO = 500;
export const COST_HEAL = 1000;
export const COST_BOX = 950;

type Boosts = { instakill: number; double: number; speed: number };

type GameState = {
  phase: Phase;
  health: number;
  maxHealth: number;
  ammo: number;
  reserve: number;
  reloading: boolean;
  round: number;
  kills: number;
  points: number;
  score: number;
  best: number;
  weapon: number;
  weaponSlot: 0 | 1;
  switchWeapon: () => void;
  zombiesLeft: number;
  roundBanner: number;
  notice: string;
  perks: PerkId[];
  boosts: Boosts;
  /** boss health 0..1, -1 when no boss alive */
  bossHp: number;
  setBossHp: (n: number) => void;
  weaponDef: (slot?: 0 | 1) => WeaponDef;
  start: () => void;
  die: () => void;
  toMenu: () => void;
  damage: (n: number) => void;
  heal: (n: number) => void;
  spendAmmo: () => void;
  setReloading: (r: boolean) => void;
  finishReload: () => void;
  addHit: (points: number) => void;
  addKill: (points: number) => void;
  setRound: (w: number) => void;
  setZombiesLeft: (n: number) => void;
  tickBanner: (d: number) => void;
  buyAmmo: () => void;
  buyHeal: () => void;
  buyPerk: (id: PerkId) => void;
  buyBox: () => void;
  /** current zone index (0..12) for the HUD */
  zoneId: number;
  gatesOpened: number;
  setZoneId: (z: number) => void;
  openGate: (id: number) => void;
  applyPickup: (k: PickupKind) => void;
  syncBoosts: (b: Boosts) => void;
  /** charge of the 4 Überschnalle, mirrored for the HUD */
  uberCharges: number[];
  /** true when all 4 buckles are charged and Pack-a-Punch is live */
  papUnlocked: boolean;
  /** current weapon has been Pack-a-Punched */
  upgraded: boolean;
  syncUbers: (c: number[], unlocked: boolean) => void;
  buyPap: () => void;
};

export const useGame = create<GameState>((set, get) => ({
  phase: "menu",
  health: 100,
  maxHealth: 100,
  ammo: WEAPONS[0]!.mag,
  reserve: 96,
  reloading: false,
  round: 1,
  kills: 0,
  points: 500,
  score: 0,
  best: 0,
  weapon: 0,
  weaponSlot: 0,
  zombiesLeft: 0,
  roundBanner: 0,
  notice: "",
  perks: [],
  boosts: { instakill: 0, double: 0, speed: 0 },
  bossHp: -1,
  switchWeapon: () => {
    const s = get();
    if (s.phase !== "playing") return;
    world.reloadTimer = 0;
    world.muzzle = 0;
    set({ weaponSlot: s.weaponSlot === 0 ? 1 : 0, reloading: false });
  },
  setBossHp: (bossHp) => set({ bossHp }),
  zoneId: 0,
  gatesOpened: 0,
  setZoneId: (zoneId) => set({ zoneId }),
  openGate: (id) => {
    const s = get();
    const gate = gates[id];
    if (!gate || gate.open) return;
    if (isGuest()) { queueCommand({ kind: 'gate', index: id, points: s.points }); return; }
        if (s.points < gate.cost) return set({ notice: "Punti insufficienti" });
    const purchaseCost = gate.cost;
    gate.open = true;
    refreshGateCosts();
    set({
      points: Math.max(0, s.points - purchaseCost),
      gatesOpened: s.gatesOpened + 1,
      notice: `Cancello aperto: ${ZONE_NAMES[gate.a === s.zoneId ? gate.b : gate.a]}`,
    });
    world.shake = Math.max(world.shake, 0.4);
  },
  uberCharges: [0, 0, 0, 0],
  papUnlocked: false,
  upgraded: false,
  syncUbers: (uberCharges, papUnlocked) => {
    const s = get();
    if (papUnlocked && !s.papUnlocked) {
      set({ notice: "PACK-A-PUNCH ATTIVO!" });
      world.shake = Math.max(world.shake, 0.7);
    }
    set({ uberCharges, papUnlocked });
  },
  buyPap: () => {
    const s = get();
    if (s.weaponSlot === 1) return set({ notice: "Seleziona l’arma da fuoco per potenziarla" });
    if (!s.papUnlocked) return set({ notice: "Carica prima le 4 Überschnalle" });
    if (s.upgraded) return set({ notice: "Arma già potenziata" });
    if (s.points < COST_PAP) return set({ notice: "Punti insufficienti" });
    const base = WEAPONS[s.weapon] ?? WEAPONS[0]!;
    set({
      points: Math.max(0, s.points - COST_PAP),
      upgraded: true,
      ammo: Math.round(base.mag * 1.5),
      reserve: Math.round(base.mag * 1.5) * (base.mags + 2),
      reloading: false,
      notice: `${base.name} potenziata!${papPowerFor(s.weapon, base.rare) ? ` ${PAP_ABILITY[papPowerFor(s.weapon, base.rare) ?? "chain"]}` : ""}`,
    });
    world.reloadTimer = 0;
    world.shake = Math.max(world.shake, 0.5);
  },
  weaponDef: (slot) => {
    const s = get();
    if ((slot ?? s.weaponSlot) === 1) return SHOVEL;
    const base = WEAPONS[s.weapon] ?? WEAPONS[0]!;
    const up = s.upgraded
      ? {
          ...base,
          name: `${base.name} Ultra`,
          damage: base.damage * 2.5,
          mag: Math.round(base.mag * 1.5),
          spread: base.spread * 0.7,
          pierce: true,
          ...(() => {
            const power = base.power ?? papPowerFor(s.weapon, base.rare);
            return power ? { power, ability: base.ability ?? PAP_ABILITY[power] } : {};
          })(),
        }
      : base;
    if (s.perks.length === 0) return up;
    return {
      ...up,
      fireRate: s.perks.includes("doubletap") ? up.fireRate * 0.7 : up.fireRate,
      reload: s.perks.includes("speed") ? up.reload * 0.5 : up.reload,
      mag: s.perks.includes("mule") ? Math.round(up.mag * 1.5) : up.mag,
      spread: s.perks.includes("precision") ? up.spread * 0.5 : up.spread,
      pierce: up.pierce || s.perks.includes("breach"),
    };
  },
  start: () =>
    set({
      phase: "playing",
      health: 100,
      maxHealth: 100,
      ammo: WEAPONS[0]!.mag,
      reserve: 96,
      reloading: false,
      round: 1,
      kills: 0,
      points: 500,
      score: 0,
      weapon: 0,
      weaponSlot: 0,
      zombiesLeft: 0,
      roundBanner: 2.5,
      notice: "",
      perks: [],
      boosts: { instakill: 0, double: 0, speed: 0 },
      bossHp: -1,
      zoneId: 0,
      gatesOpened: 0,
      uberCharges: [0, 0, 0, 0],
      papUnlocked: false,
      upgraded: false,
    }),
  die: () => set({ phase: "dead", best: Math.max(get().best, get().score) }),
  toMenu: () => set({ phase: "menu" }),
  damage: (n) => {
    if (get().perks.includes("phd")) n *= 0.65;
    const h = Math.max(0, get().health - n);
    set({ health: h });
    if (h <= 0 && get().phase === "playing") get().die();
  },
  heal: (n) => set({ health: Math.min(get().maxHealth, get().health + n) }),
  spendAmmo: () => { if (get().weaponSlot === 0) set({ ammo: Math.max(0, get().ammo - 1) }); },
  setReloading: (reloading) => set({ reloading }),
  finishReload: () => {
    const s = get();
    if (s.weaponSlot === 1) return set({ reloading: false });
    const need = s.weaponDef().mag - s.ammo;
    const take = Math.min(need, s.reserve);
    set({ ammo: s.ammo + take, reserve: s.reserve - take, reloading: false });
  },
  addHit: (points) => {
    let p = world.boost.double > 0 ? points * 2 : points;
    if (get().perks.includes("vulture")) p = Math.round(p * 1.3);
    set({ points: get().points + p, score: get().score + p });
  },
  addKill: (points) => {
    let p = world.boost.double > 0 ? points * 2 : points;
    if (get().perks.includes("vulture")) p = Math.round(p * 1.3);
    const s = get();
    set({ kills: s.kills + 1, points: s.points + p, score: s.score + p,
      health: s.perks.includes("blood") && s.health > 0 ? Math.min(s.maxHealth, s.health + 3) : s.health,
      reserve: s.reserve + (s.perks.includes("scavenger") ? 2 : 0),
    });
  },
  setRound: (round) => set({ round, roundBanner: 2.5 }),
  setZombiesLeft: (zombiesLeft) => set({ zombiesLeft }),
  tickBanner: (d) => {
    const s = get();
    if (s.roundBanner > 0) set({ roundBanner: Math.max(0, s.roundBanner - d) });
  },
  buyAmmo: () => {
    const s = get();
    if (s.points < COST_AMMO) return set({ notice: "Punti insufficienti" });
    set({
      points: Math.max(0, s.points - COST_AMMO),
      reserve: s.reserve + s.weaponDef(0).mag * 3,
      notice: "Munizioni acquistate",
    });
  },
  buyHeal: () => {
    const s = get();
    if (s.points < COST_HEAL) return set({ notice: "Punti insufficienti" });
    if (s.health >= s.maxHealth) return set({ notice: "Sei già al massimo" });
    set({ points: Math.max(0, s.points - COST_HEAL), health: s.maxHealth, notice: "Cura completata" });
  },
  buyPerk: (id) => {
    const s = get();
    const perk = PERKS.find((p) => p.id === id);
    if (!perk) return;
    if (s.perks.includes(id)) return set({ notice: "Perk già attivo" });
    if (s.points < perk.cost) return set({ notice: "Punti insufficienti" });
    const maxHealth = id === "jugger" ? 200 : s.maxHealth;
    set({
      points: Math.max(0, s.points - perk.cost),
      perks: [...s.perks, id],
      maxHealth,
      health: id === "jugger" ? Math.min(maxHealth, s.health + 100) : s.health,
      notice: `${perk.name} attivo`,
    });
  },
  buyBox: () => {
    const s = get();
    if (s.points < COST_BOX) return set({ notice: "Punti insufficienti" });
    const next = rollBoxWeapon(WEAPONS, s.weapon, s.round);
    const w = WEAPONS[next];
    if (!w) return;
    set({
      points: Math.max(0, s.points - COST_BOX),
      weapon: next,
      weaponSlot: 0,
      upgraded: false,
      ammo: w.mag,
      reserve: w.mag * w.mags,
      reloading: false,
      notice: `Cassa misteriosa: ${w.name}!`,
    });
    world.reloadTimer = 0;
  },
  applyPickup: (k) => {
    const s = get();
    const w = s.weaponDef(0);
    if (k === "maxammo") set({ ammo: w.mag, reserve: w.mag * w.mags, reloading: false });
    const duration = s.perks.includes("timeslip") ? 1.5 : 1;
    if (k === "instakill") world.boost.instakill = 25 * duration;
    if (k === "double") world.boost.double = 30 * duration;
    if (k === "speed") world.boost.speed = 20 * duration;
    if (k === "nuke") {
      let n = 0;
      world.zombies.forEach((z) => {
        if (z.active && z.dying === 0) {
          if (z.boss) {
            // bosses only take a chunk from a nuke
            z.hp = Math.max(1, z.hp - z.maxHp * 0.3);
            z.hitFlash = 1;
            return;
          }
          z.dying = 0.001;
          n++;
        }
      });
      const p = 400 + n * 50;
      set({ kills: s.kills + n, points: s.points + p, score: s.score + p });
      world.shake = 1;
    }
    set({ notice: PICKUP_LABEL[k] });
  },
  syncBoosts: (boosts) => set({ boosts }),
}));
