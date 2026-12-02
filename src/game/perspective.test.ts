import { describe, expect, it } from "vitest";
import { cameraRig, viewPrefs, stepPitch, MAX_PITCH, lookDelta, clampSensitivity } from "./perspective";

describe("starting perspective selection", () => {
  it("scales horizontal and vertical look sensitivity for mouse, touch and controller", () => {
    expect(lookDelta(100, 0, 0.05, 2)).toBe(0.64);
    expect(lookDelta(160, 0, 0.05, 0.5)).toBe(0.256);
    expect(lookDelta(0, 1, 0.05, 2)).toBeCloseTo(0.36);
    expect(stepPitch(0, 100, 0, 0.05, true, 2)).toBe(-0.64);
    expect(stepPitch(0, 100, 0, 0.05, false, 2)).toBe(0);
  });
  it("limits saved sensitivity to the slider range with a safe default", () => {
    expect(clampSensitivity(0)).toBe(0.25);
    expect(clampSensitivity(10)).toBe(3);
    expect(clampSensitivity(NaN)).toBe(1);
  });
  it("keeps vertical view level when the setting is off", () => {
    expect(stepPitch(0.5, 100, 1, 0.05, false)).toBe(0);
  });
  it("looks up and down from mouse, touch and controller with the same signs", () => {
    expect(stepPitch(0, -100, 0, 0.05, true)).toBe(0.32);
    expect(stepPitch(0, 100, 0, 0.05, true)).toBe(-0.32);
    expect(stepPitch(0, -160, 0, 0.05, true)).toBe(0.512);
    expect(stepPitch(0, 0, -1, 0.05, true)).toBeCloseTo(0.18);
    expect(stepPitch(0, 0, 1, 0.05, true)).toBeCloseTo(-0.18);
  });
  it("caps vertical view to prevent flipping the camera", () => {
    expect(stepPitch(0, -10000, 0, 0.05, true)).toBe(MAX_PITCH);
    expect(stepPitch(0, 10000, 0, 0.05, true)).toBe(-MAX_PITCH);
  });
  it("places first person at the player's eye with no chase offset or visible body", () => {
    const rig = cameraRig("first");
    expect(rig.back).toBe(0);
    expect(rig.side).toBe(0);
    expect(rig.height).toBe(rig.lookHeight);
    expect(rig.lookSide).toBe(0);
    expect(rig.showBody).toBe(false);
  });
  it("keeps third person behind the visible player", () => {
    const rig = cameraRig("third");
    expect(rig.back).toBeGreaterThan(0);
    expect(rig.height).toBeGreaterThan(rig.lookHeight);
    expect(rig.showBody).toBe(true);
  });
  it("can select either perspective independently for each new game", () => {
    for (const perspective of ["first", "third", "first"] as const) {
      viewPrefs.perspective = perspective;
      expect(cameraRig(viewPrefs.perspective).showBody).toBe(perspective === "third");
    }
    viewPrefs.perspective = "third";
  });
});