export type Perspective = "first" | "third";

/** Local view selection is independent of controls and shared room state. */
export const viewPrefs: { perspective: Perspective } = { perspective: "third" };

export function cameraRig(perspective: Perspective) {
  return perspective === "first"
    ? { back: 0, side: 0, height: 1.35, lookSide: 0, lookHeight: 1.35, showBody: false }
    : { back: 4.6, side: 0.9, height: 2.9, lookSide: 0.55, lookHeight: 1.5, showBody: true };
}