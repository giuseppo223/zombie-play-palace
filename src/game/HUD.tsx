import { performAction } from "./control-actions";
import { ControlSettings } from "./ControlSettings";
import { bindings, parseBindings, keyLabel, PAD_BUTTONS } from "./controls";
import { useEffect, useRef, useState } from "react";
import { useGame, COST_AMMO, COST_HEAL, COST_BOX, WEAPONS, PERKS, PICKUP_LABEL } from "./store";
import { useUi } from "./ui-store";
import { resetWorld, controlPrefs, type ControlMode } from "./world";
import { useGamepad } from "./Gamepad";
import { TouchControls } from "./TouchControls";
import { gates, ZONE_NAMES } from "./zones";
import { ubers, KILLS_PER_UBER, COST_PAP } from "./uber";
import { MultiplayerLobby, TeamHUD } from "./Multiplayer";
import { useNetwork } from "./network-state";
import { Button } from "@/components/ui/button";
import { Eye, UserRound, Settings } from "lucide-react";
import { viewPrefs, lookPrefs, clampSensitivity, type Perspective } from "./perspective";
import { Slider } from "@/components/ui/slider";
import { Switch } from "@/components/ui/switch";
import { Dialog, DialogTrigger, DialogContent, DialogTitle, DialogDescription } from "@/components/ui/dialog";

function BuyRow({
  label,
  cost,
  hotkey,
  onBuy,
}: {
  label: string;
  cost: string;
  hotkey: string;
  onBuy: () => void;
}) {
  return (
    <button
      onClick={onBuy}
      className="flex w-full items-center justify-between gap-3 border border-border/60 bg-card/70 px-3 py-2 text-left backdrop-blur-sm transition-colors hover:border-accent hover:bg-card"
    >
      <span className="font-hud text-sm tracking-wide text-foreground">{label}</span>
      <span className="flex items-center gap-2">
        <span className="font-hud text-sm text-accent">{cost}</span>
        <span className="hidden rounded-sm bg-muted px-1.5 py-0.5 font-hud text-[10px] text-muted-foreground sm:inline">
          {hotkey}
        </span>
      </span>
    </button>
  );
}

export function HUD() {
  const g = useGame();
  const multiplayerRoom = useNetwork((s) => s.room);
  const zone = useUi((s) => s.zone);
  const nearPerk = useUi((s) => s.perk);
  const nearGate = useUi((s) => s.gate);
  const nearUber = useUi((s) => s.uber);
  const activeBoosts = (["instakill", "double", "speed"] as const).filter((k) => g.boosts[k] > 0);
  const [hurtPulse, setHurtPulse] = useState(0);
  const lastHealth = useRef(g.health);

  useEffect(() => {
    if (g.health < lastHealth.current) setHurtPulse(Date.now());
    lastHealth.current = g.health;
  }, [g.health]);

  useEffect(() => {
    if (!g.notice) return;
    const t = setTimeout(() => useGame.setState({ notice: "" }), 1600);
    return () => clearTimeout(t);
  }, [g.notice]);

  const [controlMode, setControlMode] = useState<ControlMode>(controlPrefs.mode);
  const [perspective, setPerspective] = useState<Perspective>(viewPrefs.perspective);
  const [verticalLook, setVerticalLook] = useState(lookPrefs.vertical);
  const [, refreshControls] = useState(0);
  const [sensitivity, setSensitivity] = useState(lookPrefs.sensitivity);
  useEffect(() => {
    try {
      const savedControls = parseBindings(JSON.parse(localStorage.getItem("zombie-controls") ?? "null"));
      Object.assign(bindings.pc, savedControls.pc); Object.assign(bindings.pad, savedControls.pad); refreshControls(n => n + 1);
      lookPrefs.vertical = localStorage.getItem("zombie-vertical-look") === "true";
      setVerticalLook(lookPrefs.vertical);
      const savedSensitivity = localStorage.getItem("zombie-look-sensitivity");
      lookPrefs.sensitivity = savedSensitivity === null ? 1 : clampSensitivity(Number(savedSensitivity));
      setSensitivity(lookPrefs.sensitivity);
    } catch { /* Storage can be unavailable in private browsers. */ }
  }, []);
  const [padConnected, setPadConnected] = useState(false);
  useGamepad(controlMode === "pad");
  useEffect(() => {
    const upd = () => setPadConnected(Array.from(navigator.getGamepads?.() ?? []).some(Boolean));
    upd();
    window.addEventListener("gamepadconnected", upd);
    window.addEventListener("gamepaddisconnected", upd);
    return () => {
      window.removeEventListener("gamepadconnected", upd);
      window.removeEventListener("gamepaddisconnected", upd);
    };
  }, []);

  const startGame = (mode: ControlMode = controlMode) => {
    controlPrefs.mode = mode;
    setControlMode(mode);
    resetWorld();
    g.start();
    // Only the touch layout requests fullscreen and landscape orientation.
    if (mode === "touch" && typeof window !== "undefined") {
      const el = document.documentElement;
      const fs = el.requestFullscreen?.({ navigationUI: "hide" });
      const lock = () => {
        const o = screen.orientation as ScreenOrientation & { lock?: (t: string) => Promise<void> };
        o.lock?.("landscape").catch(() => {});
      };
      if (fs) fs.then(lock).catch(lock);
      else lock();
    }
  };

  const lowHealth = g.health <= 35;
  const showTouchControls = g.phase === "playing" && controlMode === "touch";

  return (
    <div className="pointer-events-none fixed inset-0 z-10 select-none">
      {/* damage vignette */}
      <div
        key={hurtPulse}
        className={`absolute inset-0 bg-[radial-gradient(circle_at_center,transparent_45%,var(--blood-glow)_100%)] transition-opacity duration-500 ${
          g.phase === "playing" && (lowHealth || Date.now() - hurtPulse < 400)
            ? "opacity-90"
            : "opacity-0"
        }`}
      />

      {g.phase === "playing" && (
        <>
          <TeamHUD />
          {/* crosshair */}
          <div className="absolute left-1/2 top-1/2 -translate-x-1/2 -translate-y-1/2">
            <div className="relative h-6 w-6 opacity-70">
              <span className="absolute left-1/2 top-0 h-2 w-[2px] -translate-x-1/2 bg-accent" />
              <span className="absolute bottom-0 left-1/2 h-2 w-[2px] -translate-x-1/2 bg-accent" />
              <span className="absolute left-0 top-1/2 h-[2px] w-2 -translate-y-1/2 bg-accent" />
              <span className="absolute right-0 top-1/2 h-[2px] w-2 -translate-y-1/2 bg-accent" />
            </div>
          </div>

          {/* touch controls (mobile, no gamepad) */}
          {showTouchControls && <TouchControls />}

          {/* top left: points + round */}
          <div className="absolute left-4 top-4 space-y-1">
            <div className="font-grunge text-3xl leading-none text-accent drop-shadow-[0_2px_10px_var(--blood-glow)]">
              {g.points.toLocaleString("it-IT")}
            </div>
            <div className="font-hud text-xs uppercase tracking-[0.3em] text-muted-foreground">
              punti
            </div>
          </div>

          {/* top right: round */}
          <div className="absolute right-4 top-4 text-right">
            <div className="font-grunge text-3xl leading-none text-destructive">
              {String(g.round).padStart(2, "0")}
            </div>
            <div className="font-hud text-xs uppercase tracking-[0.3em] text-muted-foreground">
              round
            </div>
            <div className="mt-1 font-hud text-xs text-muted-foreground">
              rimasti {g.zombiesLeft}
            </div>
            <div className="mt-1 font-hud text-xs uppercase tracking-[0.2em] text-accent">
              {ZONE_NAMES[g.zoneId]}
            </div>
          </div>

          {/* boss health bar */}
          {g.bossHp >= 0 && (
            <div className="absolute left-1/2 top-4 w-72 -translate-x-1/2 sm:w-96">
              <div className="mb-1 text-center font-grunge text-sm uppercase tracking-[0.4em] text-destructive animate-pulse">
                Boss
              </div>
              <div className="h-2.5 w-full overflow-hidden border border-destructive/60 bg-background/70">
                <div
                  className="h-full bg-destructive transition-[width] duration-150"
                  style={{ width: `${Math.max(0, g.bossHp) * 100}%` }}
                />
              </div>
            </div>
          )}

          {/* bottom left: health */}
          <div className="absolute bottom-24 left-4 w-40 sm:bottom-6">
            <div className="h-2 w-full overflow-hidden bg-muted/70">
              <div
                className={`h-full transition-[width] duration-200 ${
                  lowHealth ? "bg-destructive" : "bg-primary"
                }`}
                style={{ width: `${g.health}%` }}
              />
            </div>
            <div className="mt-1 font-hud text-xs uppercase tracking-[0.2em] text-muted-foreground">
              vita {Math.round(g.health)}
            </div>
          </div>

          {/* bottom right: weapon */}
          <div
            className={`absolute right-4 text-right ${
              showTouchControls ? "bottom-48" : "bottom-24 sm:bottom-6"
            }`}
          >
            <div className="max-w-56 break-words font-hud text-sm uppercase tracking-[0.2em] text-muted-foreground">
              {g.weaponSlot === 0 && WEAPONS[g.weapon]?.rare && <span className="text-accent">RARA · </span>}{g.weaponDef().name}
              {g.weaponDef().ability && <span className="block text-accent">{g.weaponDef().ability}</span>}
            </div>
            <div className="font-grunge text-2xl leading-tight text-foreground">
              {g.weaponSlot === 1 ? "CORPO A CORPO · ∞" : g.reloading ? "RICARICA" : `${g.ammo} / ${g.reserve}`}
            </div>
            <div className="font-hud text-xs text-muted-foreground">
              uccisioni {g.kills}
            </div>
          </div>

          {!showTouchControls && <button
            className="pointer-events-auto absolute right-4 bottom-32 sm:bottom-20 border border-accent/70 bg-card/80 px-3 py-2 font-hud text-xs text-foreground"
            onClick={() => performAction("switch")} aria-label="Cambia arma"
          >{controlMode === "pad" ? PAD_BUTTONS[bindings.pad.switch] : keyLabel(bindings.pc.switch)} · Cambia arma</button>}

          {/* Überschnalle charge tracker */}
          <div
            className={`absolute right-4 space-y-1 text-right ${
              showTouchControls ? "bottom-72" : "bottom-44 sm:bottom-24"
            }`}
          >
            <div className="font-hud text-[10px] uppercase tracking-[0.3em] text-muted-foreground">
              überschnalle
            </div>
            <div className="flex justify-end gap-1.5">
              {g.uberCharges.map((c, i) => {
                const full = c >= KILLS_PER_UBER;
                return (
                  <div key={i} className="w-9">
                    <div className="h-1.5 w-full overflow-hidden border border-border/60 bg-background/70">
                      <div
                        className={full ? "h-full bg-accent" : "h-full bg-primary"}
                        style={{ width: `${Math.min(100, (c / KILLS_PER_UBER) * 100)}%` }}
                      />
                    </div>
                    <div
                      className={`font-hud text-[10px] ${full ? "text-accent" : "text-muted-foreground"}`}
                    >
                      {Math.min(c, KILLS_PER_UBER)}/{KILLS_PER_UBER}
                    </div>
                  </div>
                );
              })}
            </div>
            {g.papUnlocked && (
              <div className="font-grunge text-xs uppercase tracking-[0.2em] text-accent animate-pulse">
                pack-a-punch attivo
              </div>
            )}
          </div>


          {/* perks owned (above health bar) */}
          {g.perks.length > 0 && (
            <div className="absolute bottom-36 left-4 flex gap-1.5 sm:bottom-16">
              {g.perks.map((id) => {
                const p = PERKS.find((x) => x.id === id)!;
                return (
                  <div
                    key={id}
                    title={p.name}
                    className="flex h-8 w-8 items-center justify-center border border-border/60 bg-card/70 font-grunge text-sm"
                    style={{ color: p.color, boxShadow: `0 0 10px ${p.color}55` }}
                  >
                    {p.name[0]}
                  </div>
                );
              })}
            </div>
          )}

          {/* active boosts */}
          {activeBoosts.length > 0 && (
            <div className="absolute left-1/2 top-4 flex -translate-x-1/2 gap-3">
              {activeBoosts.map((k) => (
                <div key={k} className="text-center">
                  <div
                    className={`font-grunge text-base uppercase tracking-widest ${
                      g.boosts[k] <= 5 ? "animate-pulse text-destructive" : "text-accent"
                    }`}
                  >
                    {PICKUP_LABEL[k]}
                  </div>
                  <div className="font-hud text-xs text-muted-foreground">{g.boosts[k]}s</div>
                </div>
              ))}
            </div>
          )}

          {/* station buy panel */}
          {zone === "station" && (
            <div className="pointer-events-auto absolute left-1/2 top-1/2 w-64 -translate-x-1/2 translate-y-8 space-y-1.5">
              <div className="font-hud text-xs uppercase tracking-[0.3em] text-muted-foreground">
                stazione rifornimenti
              </div>
              <BuyRow
                label="Munizioni"
                cost={`${COST_AMMO}`}
                hotkey={controlMode === "pad" ? PAD_BUTTONS[bindings.pad.ammo] ?? "" : keyLabel(bindings.pc.ammo)}
                onBuy={() => g.buyAmmo()}
              />
              <BuyRow label="Cura" cost={`${COST_HEAL}`} hotkey={controlMode === "pad" ? PAD_BUTTONS[bindings.pad.heal] ?? "" : keyLabel(bindings.pc.heal)} onBuy={() => g.buyHeal()} />
            </div>
          )}

          {/* mystery box panel */}
          {zone === "box" && (
            <div className="pointer-events-auto absolute left-1/2 top-1/2 w-64 -translate-x-1/2 translate-y-8 space-y-1.5">
              <div className="font-hud text-xs uppercase tracking-[0.3em] text-muted-foreground">
                cassa misteriosa · {WEAPONS.length} armi
              </div>
              <BuyRow
                label="Arma casuale"
                cost={`${COST_BOX}`}
                hotkey={controlMode === "pad" ? PAD_BUTTONS[bindings.pad.use] ?? "" : keyLabel(bindings.pc.use)}
                onBuy={() => g.buyBox()}
              />
            </div>
          )}

          {/* Überschnalle panel */}
          {zone === "uber" &&
            (() => {
              const u = ubers[nearUber];
              if (!u) return null;
              const left = Math.max(0, KILLS_PER_UBER - u.charge);
              return (
                <div className="pointer-events-none absolute left-1/2 top-1/2 w-72 -translate-x-1/2 translate-y-8 space-y-1.5 text-center">
                  <div className="font-hud text-xs uppercase tracking-[0.3em] text-muted-foreground">
                    {u.name}
                  </div>
                  <div className="border border-border/60 bg-card/70 px-3 py-2 font-hud text-sm text-foreground">
                    {left > 0
                      ? `Uccidi ${left} zombie qui per caricarla`
                      : "Carica — torna al Pack-a-Punch"}
                  </div>
                </div>
              );
            })()}

          {/* pack-a-punch panel */}
          {zone === "pap" && (
            <div className="pointer-events-auto absolute left-1/2 top-1/2 w-72 -translate-x-1/2 translate-y-8 space-y-1.5">
              <div className="font-hud text-xs uppercase tracking-[0.3em] text-muted-foreground">
                pack-a-punch
              </div>
              {!g.papUnlocked ? (
                <div className="border border-destructive/50 bg-card/70 px-3 py-2 font-hud text-sm text-destructive">
                  Spento — carica tutte e 4 le Überschnalle
                </div>
              ) : g.upgraded ? (
                <div className="border border-border/60 bg-card/70 px-3 py-2 font-hud text-sm text-accent">
                  {g.weaponDef().name} — già potenziata
                </div>
              ) : (
                <BuyRow
                  label="Potenzia arma"
                  cost={`${COST_PAP}`}
                  hotkey={controlMode === "pad" ? PAD_BUTTONS[bindings.pad.use] ?? "" : keyLabel(bindings.pc.use)}
                  onBuy={() => g.buyPap()}
                />
              )}
            </div>
          )}

          {/* zone gate panel */}
          {zone === "gate" &&
            (() => {
              const gt = gates[nearGate];
              if (!gt) return null;
              const other = gt.a === g.zoneId ? gt.b : gt.a;
              return (
                <div className="pointer-events-auto absolute left-1/2 top-1/2 w-72 -translate-x-1/2 translate-y-8 space-y-1.5">
                  <div className="font-hud text-xs uppercase tracking-[0.3em] text-muted-foreground">
                    cancello → {ZONE_NAMES[other]}
                  </div>
                  {gt.openable ? (
                    <BuyRow label="Apri cancello" cost={`${gt.cost}`} hotkey={controlMode === "pad" ? PAD_BUTTONS[bindings.pad.use] ?? "" : keyLabel(bindings.pc.use)} onBuy={() => g.openGate(gt.id)} />
                  ) : (
                    <div className="border border-destructive/50 bg-card/70 px-3 py-2 font-hud text-sm tracking-wide text-destructive">
                      Saldato — non si apre. Cerca un altro passaggio.
                    </div>
                  )}
                </div>
              );
            })()}

          {/* single perk machine panel */}
          {zone === "perks" &&
            (() => {
              const p = PERKS.find((x) => x.id === nearPerk);
              if (!p) return null;
              const owned = g.perks.includes(p.id);
              return (
                <div className="pointer-events-auto absolute left-1/2 top-1/2 w-72 -translate-x-1/2 translate-y-8 space-y-1.5">
                  <div className="font-hud text-xs uppercase tracking-[0.3em] text-muted-foreground">
                    distributore perk
                  </div>
                  <BuyRow
                    label={owned ? `${p.name} ✓` : `${p.name} — ${p.desc}`}
                    cost={owned ? "attivo" : `${p.cost}`}
                    hotkey={controlMode === "pad" ? PAD_BUTTONS[bindings.pad.ammo] ?? "" : keyLabel(bindings.pc.ammo)}
                    onBuy={() => g.buyPerk(p.id)}
                  />
                </div>
              );
            })()}
        </>
      )}

      {g.phase === "menu" && (
        <div className="pointer-events-auto absolute inset-0 flex flex-col items-center overflow-y-auto bg-background/80 px-6 py-8 text-center backdrop-blur-sm">
          <div className="font-hud text-xs uppercase tracking-[0.5em] text-accent">
            sopravvivenza a ondate
          </div>
          <h1 className="mt-3 font-grunge text-5xl uppercase leading-none text-destructive drop-shadow-[0_0_30px_var(--blood-glow)] sm:text-7xl">
            Notte dei
            <br />
            Morti
          </h1>
          <p className="mt-5 max-w-sm font-hud text-sm text-muted-foreground">
            Round infiniti in una città enorme. Colpi alla testa valgono il doppio. Spendi punti alla
            stazione (munizioni, cure), alla cassa misteriosa ({WEAPONS.length} armi casuali) e ai
            distributori perk. Gli zombie possono lasciare boost: Insta-Kill, Punti Doppi, Nuke,
            Munizioni Max, Velocità.
          </p>
          <fieldset className="mt-5 w-full max-w-sm">
            <legend className="mb-2 w-full font-hud text-sm uppercase tracking-wide text-muted-foreground">Visuale</legend>
            <div className="grid grid-cols-2 gap-2">
              {(["first", "third"] as const).map((view) => (
                <Button
                  key={view}
                  variant={perspective === view ? "default" : "outline"}
                  aria-pressed={perspective === view}
                  className="h-12 px-2 font-hud text-base"
                  onClick={() => { viewPrefs.perspective = view; setPerspective(view); }}
                >
                  {view === "first" ? <Eye /> : <UserRound />}
                  {view === "first" ? "Prima persona" : "Terza persona"}
                </Button>
              ))}
            </div>
          </fieldset>
          <Dialog>
            <DialogTrigger asChild>
              <Button variant="outline" className="mt-4 font-hud"><Settings />Impostazioni</Button>
            </DialogTrigger>
            <DialogContent className="w-[calc(100%-2rem)] max-w-sm max-h-[85dvh] overflow-y-auto">
              <DialogTitle>Impostazioni</DialogTitle>
              <DialogDescription>Visuale</DialogDescription>
              <div className="flex items-center justify-between gap-4 py-3">
                <label htmlFor="vertical-look" className="font-hud text-base">Visuale su e giù</label>
                <Switch id="vertical-look" checked={verticalLook} onCheckedChange={(enabled) => {
                  lookPrefs.vertical = enabled;
                  setVerticalLook(enabled);
                  try { localStorage.setItem("zombie-vertical-look", String(enabled)); } catch { /* Keep the session setting. */ }
                }} />
              </div>
              <div className="space-y-3 pb-3">
                <div className="flex items-center justify-between gap-3 font-hud">
                  <span id="look-sensitivity-label">Sensibilità della visuale</span>
                  <output className="shrink-0 tabular-nums text-accent">{Math.round(sensitivity * 100)}%</output>
                </div>
                <Slider ref={(el) => el?.querySelector("[role=slider]")?.setAttribute("aria-labelledby", "look-sensitivity-label")} min={25} max={300} step={5} value={[Math.round(sensitivity * 100)]} onValueChange={(values) => {
                  const value = values[0];
                  if (value === undefined) return;
                  lookPrefs.sensitivity = clampSensitivity(value / 100);
                  setSensitivity(lookPrefs.sensitivity);
                  try { localStorage.setItem("zombie-look-sensitivity", String(lookPrefs.sensitivity)); } catch { /* Keep the session setting. */ }
                }} />
              </div>
              <ControlSettings onChange={() => refreshControls(n => n + 1)} />
            </DialogContent>
          </Dialog>
          {!multiplayerRoom && <div className="mt-5 flex flex-col gap-3 sm:flex-row">
            <button
              onClick={() => startGame("pad")}
              className="border border-accent/70 bg-accent/15 px-6 py-3 font-grunge text-lg uppercase tracking-[0.15em] text-foreground transition-colors hover:bg-accent/35"
            >
              Con controller PS
            </button>
            <button
              onClick={() => startGame("touch")}
              className="border border-destructive/70 bg-destructive/15 px-6 py-3 font-grunge text-lg uppercase tracking-[0.15em] text-foreground transition-colors hover:bg-destructive/35"
            >
              Senza controller
            </button>
            <button
              onClick={() => startGame("pc")}
              className="border border-primary/70 bg-primary/15 px-6 py-3 font-grunge text-lg uppercase tracking-[0.15em] text-foreground transition-colors hover:bg-primary/35"
            >
              Gioca su PC
            </button>
          </div>}
          <MultiplayerLobby onMode={(mode) => { controlPrefs.mode = mode; setControlMode(mode); }} />
          <div className="mt-3 font-hud text-xs uppercase tracking-[0.2em] text-accent">
            {padConnected ? "controller collegato" : "collega il controller e premi un tasto"}
          </div>
          <div className="mt-4 space-y-1 font-hud text-xs uppercase tracking-[0.2em] text-muted-foreground">
            <div>Controller: L muovi · R mira · {PAD_BUTTONS[bindings.pad.fire]} spara · {PAD_BUTTONS[bindings.pad.reload]} ricarica · {PAD_BUTTONS[bindings.pad.use]} usa/compra · {PAD_BUTTONS[bindings.pad.heal]} cura · {PAD_BUTTONS[bindings.pad.switch]} cambia arma</div>
            <div>Tastiera: {keyLabel(bindings.pc.forward)}/{keyLabel(bindings.pc.left)}/{keyLabel(bindings.pc.back)}/{keyLabel(bindings.pc.right)} muovi · mouse gira · {keyLabel(bindings.pc.fire)} spara · {keyLabel(bindings.pc.reload)} ricarica · {keyLabel(bindings.pc.use)} usa · {keyLabel(bindings.pc.switch)} cambia arma</div>
          </div>
        </div>
      )}

      {g.phase === "dead" && (
        <div className="pointer-events-auto absolute inset-0 flex flex-col items-center justify-center bg-background/85 px-6 text-center backdrop-blur-sm">
          <h2 className="font-grunge text-5xl uppercase text-destructive drop-shadow-[0_0_30px_var(--blood-glow)]">
            Sei morto
          </h2>
          <div className="mt-4 grid grid-cols-3 gap-6 font-hud">
            <div>
              <div className="text-2xl text-foreground">{g.round}</div>
              <div className="text-xs uppercase tracking-[0.2em] text-muted-foreground">round</div>
            </div>
            <div>
              <div className="text-2xl text-foreground">{g.kills}</div>
              <div className="text-xs uppercase tracking-[0.2em] text-muted-foreground">
                uccisioni
              </div>
            </div>
            <div>
              <div className="text-2xl text-accent">{g.score.toLocaleString("it-IT")}</div>
              <div className="text-xs uppercase tracking-[0.2em] text-muted-foreground">
                punteggio
              </div>
            </div>
          </div>
          <button
            onClick={() => { if (multiplayerRoom) useNetwork.setState({ room: null }); g.toMenu(); }}
            className="mt-8 border border-destructive/70 bg-destructive/15 px-8 py-3 font-grunge text-xl uppercase tracking-[0.2em] text-foreground transition-colors hover:bg-destructive/35"
          >
            {multiplayerRoom ? "Torna al menu" : "Scegli e riprova"}
          </button>
          <div className="mt-3 font-hud text-xs uppercase tracking-[0.2em] text-muted-foreground">
            record {g.best.toLocaleString("it-IT")}
          </div>
        </div>
      )}
    </div>
  );
}

