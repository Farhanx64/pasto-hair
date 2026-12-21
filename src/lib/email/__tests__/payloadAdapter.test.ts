import { describe, expect, it } from "vitest";
import { parseFrom } from "../payloadAdapter";

describe("parseFrom", () => {
  it("reads a name and address", () => {
    expect(parseFrom("Pasto Hair <bookings@example.com>")).toEqual({ name: "Pasto Hair", address: "bookings@example.com" });
  });
  it("reads a quoted name", () => {
    expect(parseFrom('"Pasto" <a@example.com>')).toEqual({ name: "Pasto", address: "a@example.com" });
  });
  it("takes a bare address", () => {
    expect(parseFrom("a@example.com")).toEqual({ name: "Pasto Hair", address: "a@example.com" });
  });
  it("handles a missing value", () => {
    expect(parseFrom(undefined)).toEqual({ name: "Pasto Hair", address: "" });
  });
});
