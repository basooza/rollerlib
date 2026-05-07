import { describe, it, expect } from "vitest";
import { Library } from "../core/library";
import { parseExpression } from "../core/expression";
import { roll, evaluate, formatPretty, formatVerbose } from "../core/evaluate";
import { loadLibrary } from "../fs/loader";

describe("evaluate", () => {
  it("evaluates a simple string expression", () => {
    const lib = new Library();
    const parts = parseExpression("hello world");
    const result = evaluate(lib, parts);
    const resultStr = formatPretty(result);
    expect(resultStr).toBe("hello world");
  });

  it("evaluates dice expression", () => {
    const lib = new Library();
    const parts = parseExpression("Roll 1d4 damage");
    const result = evaluate(lib, parts);
    const resultStr = formatPretty(result);
    expect(resultStr).toMatch(/^Roll \d damage$/);
  });
});

describe("evaluate with test tables", () => {
  it("evaluates table reference", () => {
    const lib = loadLibrary("test_data/tables");
    const parts = parseExpression("[bread]");
    const result = evaluate(lib, parts);
    const resultStr = formatPretty(result);
    expect(["hearty rye", "pillowy white bread", "tangy sourdough"]).toContain(
      resultStr,
    );
  });

  it("evaluates nested table references", () => {
    const lib = loadLibrary("test_data/tables");
    const parts = parseExpression("[breakfast]");
    const result = evaluate(lib, parts);
    const resultStr = formatPretty(result);
    expect(resultStr.length).toBeGreaterThan(0);
  });

  it("evaluates complex expression", () => {
    const lib = loadLibrary("test_data/tables");
    const parts = parseExpression("[1d1 fruit]");
    const result = evaluate(lib, parts);
    // With 1d1 we should get exactly 1 child, flat result
    expect(result.nodes.length).toBeGreaterThanOrEqual(1);
    expect(formatPretty(result).length).toBeGreaterThan(0);
  });

  it("complex expression with 1d1 falls back to flat result", () => {
    const lib = loadLibrary("test_data/tables");
    const parts = parseExpression("[1d1 cheese]");
    const result = evaluate(lib, parts);
    // 1d1=1, so it should not create indented multi-line output, it should evaluate to a normal lookup
    expect(result.nodes[0]?.type).toBe("lookup");
  });
});

describe("formatVerbose", () => {
  it("prints result tree without crashing", () => {
    const lib = loadLibrary("test_data/tables");
    const parts = parseExpression("[bread]");
    const result = evaluate(lib, parts);

    const output = formatVerbose(result);
    expect(output).toContain("#");
    expect(output).toContain("bread");
  });
});

describe("roll", () => {
  it("rolls a simple string", () => {
    const lib = new Library();
    expect(roll(lib, "hello")).toBe("hello");
  });

  it("rolls dice", () => {
    const lib = new Library();
    // 1d1 is guaranteed to be 1
    expect(roll(lib, "1d1")).toBe("1");
  });

  it("rolls a table reference", () => {
    const lib = loadLibrary("test_data/tables");
    const result = roll(lib, "[bread]");
    expect(["hearty rye", "pillowy white bread", "tangy sourdough"]).toContain(
      result,
    );
  });

  it("rolls a complex expression", () => {
    const lib = loadLibrary("test_data/tables");
    const result = roll(lib, "[1d1 bread]");
    expect(["hearty rye", "pillowy white bread", "tangy sourdough"]).toContain(
      result,
    );
  });

  it("rolls an empty string", () => {
    const lib = new Library();
    expect(roll(lib, "")).toBe("");
  });

  it("throws on missing table", () => {
    const lib = new Library();
    expect(() => roll(lib, "[missing]")).toThrow("Table missing not found");
  });
});