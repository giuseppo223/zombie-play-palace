import { useEffect } from "react";
import { input } from "./world";
import { useGame } from "./store";
import { bindings, PAD_ACTIONS } from "./controls";
import { performAction } from "./control-actions";

const dz = (v: number) => (Math.abs(v) < 0.15 ? 0 : v);

/** Standard PlayStation layout: sticks stay fixed, action buttons are configurable. */

export function useGamepad(enabled: boolean) {
  useEffect(() => {
    if (!enabled) return;
    let raf = 0;
    const prev: boolean[] = [];
    const tick = () => {
      raf = requestAnimationFrame(tick);
      const pad = Array.from(navigator.getGamepads?.() ?? []).find(Boolean);
      if (!pad || pad.mapping !== "standard" || useGame.getState().phase !== "playing") {
        input.moveX = input.moveY = input.aimX = input.aimY = 0; input.firing = false; input.keys.delete("PadSprint"); prev.fill(false); return;
      }
      input.moveX = dz(pad.axes[0] ?? 0);
      input.moveY = -dz(pad.axes[1] ?? 0);
      input.aimX = dz(pad.axes[2] ?? 0);
      input.aimY = dz(pad.axes[3] ?? 0);
      for (const action of PAD_ACTIONS) {
        const n = bindings.pad[action];
        const pressed = !!pad.buttons[n]?.pressed;
        if (action === "fire") input.firing = pressed;
        else if (action === "sprint") { if (pressed) input.keys.add("PadSprint"); else input.keys.delete("PadSprint"); }
        else if (pressed && !prev[n]) performAction(action);
        prev[n] = pressed;
      }
    };
    raf = requestAnimationFrame(tick);
    return () => {
      cancelAnimationFrame(raf);
      input.moveX = input.moveY = input.aimX = input.aimY = 0;
      input.firing = false;
      input.keys.delete("PadSprint");
    };
  }, [enabled]);
}
