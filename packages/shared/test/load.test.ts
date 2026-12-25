import { describe, expect, it } from "vitest";
import { loadLine } from "../src/load";

describe("loadLine", () => {
  it("has room below the load mark", () => {
    expect(loadLine(79, 100)).toEqual({ left: 21, share: 0.79, state: "room" });
  });
  it("is tight from the load mark until the last seat", () => {
    expect(loadLine(80, 100).state).toBe("tight");
    expect(loadLine(99, 100).state).toBe("tight");
  });
  it("is full with no seat left, also when there are no seats at all", () => {
    expect(loadLine(100, 100).state).toBe("full");
    expect(loadLine(0, 0)).toEqual({ left: 0, share: 0, state: "full" });
  });
  it("never goes past the ends", () => {
    expect(loadLine(101, 100)).toEqual({ left: 0, share: 1, state: "full" });
    expect(loadLine(-1, 100).share).toBe(0);
  });
});
