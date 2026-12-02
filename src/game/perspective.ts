export type Perspective = "first" | "third";

/** Local view selection is independent of controls and shared room state. */
export const viewPrefs: { perspective: Perspective } = { perspective: "third" };

export const lookPrefs = { vertical: false, sensitivity: 1 };
export function clampSensitivity(value: number) {
  return Number.isFinite(value) ? Math.max(0.25, Math.min(3, value)) : 1;
}
export function lookDelta(pointer: number, stick: number, dt: number, sensitivity = 1) {
  return (pointer * 0.0032 + Math.sign(stick) * Math.pow(Math.abs(stick), 1.6) * 3.6 * Math.min(dt, 0.05)) * clampSensitivity(sensitivity);
}
export const MAX_PITCH = Math.PI / 3;
/** Positive pointer/stick Y looks down; disabled vertical input stays level. */
export function stepPitch(pitch: number, pointerY: number, stickY: number, dt: number, enabled: boolean, sensitivity = 1) {
  if (!enabled) return 0;
  return Math.max(-MAX_PITCH, Math.min(MAX_PITCH, pitch - lookDelta(pointerY, stickY, dt, sensitivity)));
}

export function cameraRig(perspective: Perspective) {
  return perspective === "first"
    ? { back: 0, side: 0, height: 1.35, lookSide: 0, lookHeight: 1.35, showBody: false }
    : { back: 4.6, side: 0.9, height: 2.9, lookSide: 0.55, lookHeight: 1.5, showBody: true };
}