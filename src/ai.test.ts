import { describe, it, expect } from "vitest";
import { Library } from "./core/library";
import { parseExpression } from "./core/expression";
import { evaluate, formatPretty } from "./core/evaluate";
import { buildPromptVariables, loadPromptTemplate, populatePromptVariables } from "./ai";

describe("buildPromptVariables", () => {
  it("extracts RESULT_FIRST_LINE", () => {
    const lib = new Library();
    lib.registerSimpleTable(
      { name: "test", entries: ["foo"] },
      "desc",
    );

    const parts = parseExpression("foo bar");
    const result = evaluate(lib, parts);

    const vars = buildPromptVariables(result);
    expect(vars.RESULT_FIRST_LINE).toBe("foo bar");
  });
});

describe("populatePromptVariables", () => {
  it("replaces placeholders", () => {
    const result = populatePromptVariables("Hello {NAME}", { NAME: "World" });
    expect(result).toBe("Hello World");
  });

  it("handles multiple replacements", () => {
    const result = populatePromptVariables("{A} and {B}", {
      A: "apples",
      B: "oranges",
    });
    expect(result).toBe("apples and oranges");
  });
});

describe("loadPromptTemplate", () => {
  it("loads a prompt file", () => {
    const content = loadPromptTemplate("test");
    expect(content).toBeDefined();
    expect(content.length).toBeGreaterThan(0);
  });
});