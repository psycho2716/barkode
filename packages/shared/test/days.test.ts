import { describe, expect, it } from "vitest";
import { daysLabel } from "../src/days";

describe("daysLabel", () => {
  it("names the whole week and its two halves", () => {
    expect(daysLabel([1, 2, 3, 4, 5, 6, 7])).toBe("Every day");
    expect(daysLabel([5, 4, 3, 2, 1])).toBe("Weekdays");
    expect(daysLabel([7, 6])).toBe("Weekends");
  });
  it("lists other choices in week order", () => {
    expect(daysLabel([5, 1, 3])).toBe("Mon, Wed, Fri");
    expect(daysLabel([7])).toBe("Sun");
  });
});
