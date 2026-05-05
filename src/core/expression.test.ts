import { describe, it, expect } from "vitest";
import { parseExpression } from "../core/expression";

describe("parseExpression", () => {
  it("parses simple string", () => {
    const parts = parseExpression("This is a simple string.");
    expect(parts).toEqual([
      { content: "This is a simple string.", type: "STRING" },
    ]);
  });

  it("parses dice expression in text", () => {
    const parts = parseExpression("Roll 1d4 damage.");
    expect(parts).toEqual([
      { content: "Roll ", type: "STRING" },
      { content: "1d4", type: "DICE_EXPRESSION", diceExpression: "1d4" },
      { content: " damage.", type: "STRING" },
    ]);
  });

  it("parses table reference", () => {
    const parts = parseExpression("Find a [monsters/Goblins] in the cave.");
    expect(parts).toEqual([
      { content: "Find a ", type: "STRING" },
      {
        content: "[monsters/Goblins]",
        type: "TABLE_REFERENCE",
        tableReference: "monsters/Goblins",
      },
      { content: " in the cave.", type: "STRING" },
    ]);
  });

  it("parses complex expression", () => {
    const parts = parseExpression("Fight [1d4 monsters/Goblins] today.");
    expect(parts).toEqual([
      { content: "Fight ", type: "STRING" },
      {
        content: "[1d4 monsters/Goblins]",
        type: "COMPLEX_EXPRESSION",
        diceExpression: "1d4",
        tableReference: "monsters/Goblins",
      },
      { content: " today.", type: "STRING" },
    ]);
  });

  it("parses combined expression", () => {
    const parts = parseExpression(
      "Meet [2d6-1 people/Villagers] or maybe a [heroes/Wizard].",
    );
    expect(parts).toEqual([
      { content: "Meet ", type: "STRING" },
      {
        content: "[2d6-1 people/Villagers]",
        type: "COMPLEX_EXPRESSION",
        diceExpression: "2d6-1",
        tableReference: "people/Villagers",
      },
      { content: " or maybe a ", type: "STRING" },
      {
        content: "[heroes/Wizard]",
        type: "TABLE_REFERENCE",
        tableReference: "heroes/Wizard",
      },
      { content: ".", type: "STRING" },
    ]);
  });

  it("parses relative path with ../", () => {
    const parts = parseExpression("Check [../other_table] for results.");
    expect(parts).toEqual([
      { content: "Check ", type: "STRING" },
      {
        content: "[../other_table]",
        type: "TABLE_REFERENCE",
        tableReference: "../other_table",
      },
      { content: " for results.", type: "STRING" },
    ]);
  });

  it("parses relative path with ./", () => {
    const parts = parseExpression("Use [./same_dir_table] here.");
    expect(parts).toEqual([
      { content: "Use ", type: "STRING" },
      {
        content: "[./same_dir_table]",
        type: "TABLE_REFERENCE",
        tableReference: "./same_dir_table",
      },
      { content: " here.", type: "STRING" },
    ]);
  });

  it("parses complex expression with relative path", () => {
    const parts = parseExpression("Roll [2d6 ../parent/table] times.");
    expect(parts).toEqual([
      { content: "Roll ", type: "STRING" },
      {
        content: "[2d6 ../parent/table]",
        type: "COMPLEX_EXPRESSION",
        diceExpression: "2d6",
        tableReference: "../parent/table",
      },
      { content: " times.", type: "STRING" },
    ]);
  });

  it("parses multiple expressions mixed", () => {
    const parts = parseExpression(
      "Roll 1d6 for damage and find a [monsters/Goblins].",
    );
    expect(parts).toEqual([
      { content: "Roll ", type: "STRING" },
      { content: "1d6", type: "DICE_EXPRESSION", diceExpression: "1d6" },
      { content: " for damage and find a ", type: "STRING" },
      {
        content: "[monsters/Goblins]",
        type: "TABLE_REFERENCE",
        tableReference: "monsters/Goblins",
      },
      { content: ".", type: "STRING" },
    ]);
  });

  it("parses plain text with no special patterns", () => {
    const parts = parseExpression(
      "Just a plain sentence without any special patterns.",
    );
    expect(parts).toEqual([
      {
        content: "Just a plain sentence without any special patterns.",
        type: "STRING",
      },
    ]);
  });

  it("parses complex expression with underscores", () => {
    const parts = parseExpression("[2d6 unbalanced_table]");
    expect(parts).toHaveLength(1);
    expect(parts[0]).toEqual({
      content: "[2d6 unbalanced_table]",
      type: "COMPLEX_EXPRESSION",
      diceExpression: "2d6",
      tableReference: "unbalanced_table",
    });
  });
});