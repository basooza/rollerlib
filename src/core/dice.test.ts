import { describe, it, expect } from "vitest";
import { rollDice } from "../core/dice";

describe("rollDice", () => {
  it("rolls simple dice", () => {
    for (let i = 0; i < 100; i++) {
      const result = rollDice("2d6");
      expect(result).toBeGreaterThanOrEqual(2);
      expect(result).toBeLessThanOrEqual(12);
    }
  });

  it("handles positive modifier", () => {
    for (let i = 0; i < 100; i++) {
      const result = rollDice("2d6+3");
      expect(result).toBeGreaterThanOrEqual(5);
      expect(result).toBeLessThanOrEqual(15);
    }
  });

  it("handles negative modifier", () => {
    for (let i = 0; i < 100; i++) {
      const result = rollDice("2d6-3");
      expect(result).toBeGreaterThanOrEqual(-1);
      expect(result).toBeLessThanOrEqual(9);
    }
  });

  it("handles 1d4 boundaries", () => {
    for (let i = 0; i < 100; i++) {
      const result = rollDice("1d4");
      expect(result).toBeGreaterThanOrEqual(1);
      expect(result).toBeLessThanOrEqual(4);
    }
  });

  it("throws on invalid dice expression", () => {
    expect(() => rollDice("not_a_dice")).toThrow(
      "not_a_dice is not a valid dice expression",
    );
  });

  it("throws on malformed dice like 1d-1", () => {
    expect(() => rollDice("1d-1")).toThrow();
  });
});