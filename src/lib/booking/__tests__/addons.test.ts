import { describe, expect, it } from "vitest";
import { addonAllowedFor, addonServiceIds } from "../addons";

describe("addonServiceIds", () => {
  it("reads plain ids and populated docs", () => {
    expect(addonServiceIds({ services: ["perm", { id: "beard" }, null, { id: null }] })).toEqual([
      "perm",
      "beard",
    ]);
  });

  it("treats a missing list as empty", () => {
    expect(addonServiceIds({})).toEqual([]);
    expect(addonServiceIds({ services: null })).toEqual([]);
  });
});

describe("addonAllowedFor", () => {
  it("offers an unrestricted add-on with every service", () => {
    expect(addonAllowedFor({ services: [] }, "haircut")).toBe(true);
    expect(addonAllowedFor({}, "perm")).toBe(true);
  });

  it("offers a restricted add-on only with its services", () => {
    const haircut = { services: ["perm"] };
    expect(addonAllowedFor(haircut, "perm")).toBe(true);
    expect(addonAllowedFor(haircut, "haircut")).toBe(false);
  });
});
