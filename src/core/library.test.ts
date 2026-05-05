import { describe, it, expect } from "vitest";
import { Library } from "../core/library";
import type { SimpleTable } from "../core/types";

describe("Library", () => {
  let library: Library;
  const tableName = "test_table";

  function setup() {
    library = new Library();
    const table: SimpleTable = { name: tableName, entries: ["a", "b"] };
    library.registerSimpleTable(table);
  }

  it("setItemHidden true hides item", () => {
    setup();
    expect(library.isDiscoverable(tableName)).toBe(true);

    library.setItemHidden(tableName, true);

    expect(library.isDiscoverable(tableName)).toBe(false);
  });

  it("setItemHidden false unhides item", () => {
    setup();
    library.setItemHidden(tableName, true);
    expect(library.isDiscoverable(tableName)).toBe(false);

    library.setItemHidden(tableName, false);

    expect(library.isDiscoverable(tableName)).toBe(true);
  });

  it("setItemHidden on nonexistent item does not throw", () => {
    setup();
    library.setItemHidden("nonexistent", true);
  });

  it("setItemHidden is idempotent", () => {
    setup();
    library.setItemHidden(tableName, true);
    library.setItemHidden(tableName, true);
    expect(library.isDiscoverable(tableName)).toBe(false);

    library.setItemHidden(tableName, false);
    library.setItemHidden(tableName, false);
    expect(library.isDiscoverable(tableName)).toBe(true);
  });
});