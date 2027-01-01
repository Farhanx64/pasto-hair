import { describe, it, expect, vi } from "vitest";

vi.mock("payload", () => ({}));

import { parseAddonIds } from "../request";

describe("parseAddonIds", () => {
  it("reads every repeated addonIds param", () => {
    expect(parseAddonIds(new URLSearchParams("addonIds=a&addonIds=b"))).toEqual(["a", "b"]);
  });

  it("still reads one comma-separated value", () => {
    expect(parseAddonIds(new URLSearchParams("addonIds=a,%20b"))).toEqual(["a", "b"]);
  });

  it("drops blanks and duplicates", () => {
    expect(parseAddonIds(new URLSearchParams("addonIds=a&addonIds=&addonIds=a"))).toEqual(["a"]);
  });

  it("returns nothing without the param", () => {
    expect(parseAddonIds(new URLSearchParams("date=2026-12-20"))).toEqual([]);
  });
});
