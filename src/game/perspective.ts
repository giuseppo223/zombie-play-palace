export type Perspective = "first" | "third";

/** Local view selection is independent of controls and shared room state. */
export const viewPrefs: { perspective: Perspective } = { perspective: "third" };

export const lookPrefs = { vertical: false };
export const MAX_PITCH = Math.PI / 3;
/** Positive pointer/stick Y looks down; disabled vertical input stays level. */
export function stepPitch(pitch: number, pointerY: number, stickY: number, dt: number, enabled: boolean) {
  if (!enabled) return 0;
  const stick = Math.sign(stickY) * Math.pow(Math.abs(stickY), 1.6);
  return Math.max(-MAX_PITCH, Math.min(MAX_PITCH, pitch - pointerY * 0.0032 - stick * 3.6 * Math.min(dt, 0.05)));
}

export function cameraRig(perspective: Perspective) {
  return perspective === "first"
    ? { back: 0, side: 0, height: 1.35, lookSide: 0, lookHeight: 1.35, showBody: false }
    : { back: 4.6, side: 0.9, height: 2.9, lookSide: 0.55, lookHeight: 1.5, showBody: true };
}