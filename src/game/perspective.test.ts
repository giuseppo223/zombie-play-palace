import { describe, expect, it } from "vitest";
import { cameraRig, viewPrefs } from "./perspective";

describe("starting perspective selection", () => {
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