import { describe, it, expect, beforeEach, afterEach, vi } from "vitest";
import { Library } from "../core/library";
import type {
  SimpleTable,
  WeightedTable,
  WeightedTableRow,
  ObjectTemplate,
} from "../core/types";
import {
  validate,
  ValidationException,
  ValidationReport,
  type ValidationErrorKind,
} from "../core/validation";

describe("validation", () => {
  let library: Library;
  let consoleSpy: any;

  beforeEach(() => {
    library = new Library();
    consoleSpy = vi.spyOn(console, "error").mockImplementation(() => {});
  });

  afterEach(() => {
    consoleSpy.mockRestore();
  });

  it("validates a valid simple library", () => {
    library.registerSimpleTable(
      { name: "table1", entries: ["entry1", "entry2"] },
      "Table 1 description",
    );
    library.registerSimpleTable(
      { name: "table2", entries: ["[table1]", "entry3"] },
      "Table 2 description",
    );

    const report = validate(library, false);
    expect(report.hasErrors()).toBe(false);
    expect(report.hasWarnings()).toBe(false);
  });

  it("validates weighted table references", () => {
    library.registerSimpleTable(
      { name: "table2", entries: ["entry2"] },
      "Table 2 description",
    );

    const rows: WeightedTableRow[] = [
      { weight: 1, expressionStr: "entry1" },
      { weight: 2, expressionStr: "[table2]" },
    ];
    library.registerWeightedTable(
      { name: "weighted_table", rows },
      "Weighted table description",
    );

    const report = validate(library, false);
    expect(report.hasErrors()).toBe(false);
  });

  it("validates template fields", () => {
    library.registerSimpleTable(
      { name: "table1", entries: ["entry1"] },
      "Table 1 description",
    );

    const template: ObjectTemplate = {
      name: "template1",
      fields: {
        field1: { expressionStr: "[table1]", export: false },
        field2: { expressionStr: "literal", export: false },
      },
    };
    library.registerTemplate(template, "Template description");

    const report = validate(library, false);
    expect(report.hasErrors()).toBe(false);
  });

  it("warns on missing descriptions", () => {
    library.registerSimpleTable(
      { name: "table1", entries: ["entry1"] },
      "",
    );
    library.registerSimpleTable(
      { name: "table2", entries: ["entry2"] },
      "Table 2 description",
    );

    const report = validate(library, false);
    expect(report.hasErrors()).toBe(false);
    expect(report.hasWarnings()).toBe(true);
    expect(report.warnings.length).toBeGreaterThanOrEqual(1);
    expect(report.warnings[0]!.kind).toBe("missing_description");
  });

  it("errors on missing reference in simple table", () => {
    library.registerSimpleTable(
      { name: "table1", entries: ["[non_existent_table]"] },
      "Table 1 description",
    );

    expect(() => validate(library, false)).toThrow(ValidationException);
  });

  it("errors on missing reference in weighted table", () => {
    const rows: WeightedTableRow[] = [
      { weight: 1, expressionStr: "[non_existent_table]" },
    ];
    library.registerWeightedTable(
      { name: "weighted", rows },
      "description",
    );

    expect(() => validate(library, false)).toThrow(ValidationException);
  });

  it("errors on missing reference in template", () => {
    const template: ObjectTemplate = {
      name: "template1",
      fields: {
        field1: { expressionStr: "[non_existent_table]", export: false },
      },
    };
    library.registerTemplate(template, "Template description");

    let caught: ValidationException | null = null;
    try {
      validate(library, false);
    } catch (e) {
      if (e instanceof ValidationException) caught = e;
      else throw e;
    }
    expect(caught).not.toBeNull();
    expect(caught!.report.errors[0]!.location).toBe("template:template1");
  });

  it("exit_on_error causes system exit", () => {
    library.registerSimpleTable(
      { name: "table1", entries: ["[non_existent_table]"] },
      "Table 1 description",
    );

    const origExit = process.exit;
    let exitCode = 0;
    process.exit = (code?: number) => {
      exitCode = code ?? 0;
      throw new Error("process.exit called");
    };
    try {
      expect(() => validate(library, true)).toThrow("process.exit called");
      expect(exitCode).toBe(1);
    } finally {
      process.exit = origExit;
    }
  });

  it("validates complex expression references", () => {
    library.registerSimpleTable(
      { name: "table1", entries: ["entry1"] },
      "Table 1 description",
    );
    library.registerSimpleTable(
      { name: "table2", entries: ["[2d6 table1]"] },
      "Table 2 description",
    );

    const report = validate(library, false);
    expect(report.hasErrors()).toBe(false);

    library.registerSimpleTable(
      { name: "table3", entries: ["[2d6 non_existent]"] },
      "Table 3 description",
    );

    let caught: ValidationException | null = null;
    try {
      validate(library, false);
    } catch (e) {
      if (e instanceof ValidationException) caught = e;
      else throw e;
    }
    expect(caught).not.toBeNull();
    const foundError = caught!.report.errors.some(
      (e) => e.location === "table3" && e.sourceReference === "non_existent",
    );
    expect(foundError).toBe(true);
  });

  it("validates relative references", () => {
    library.registerSimpleTable(
      { name: "dir/table1", entries: ["entry1"] },
      "Table 1",
    );
    library.registerSimpleTable(
      { name: "dir/table2", entries: ["[./table1]"] },
      "Table 2",
    );

    const report = validate(library, false);
    expect(report.hasErrors()).toBe(false);

    library.registerSimpleTable(
      { name: "dir/table3", entries: ["[./non_existent]"] },
      "Table 3",
    );

    let caught: ValidationException | null = null;
    try {
      validate(library, false);
    } catch (e) {
      if (e instanceof ValidationException) caught = e;
      else throw e;
    }
    expect(caught).not.toBeNull();
    const foundError = caught!.report.errors.some(
      (e) =>
        e.location === "dir/table3" &&
        e.resolvedReference === "dir/non_existent",
    );
    expect(foundError).toBe(true);
  });
});