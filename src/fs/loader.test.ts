import { describe, it, expect, vi } from "vitest";
import { randomUUID } from "node:crypto";
import { writeFileSync, mkdirSync, rmSync } from "node:fs";
import { join } from "node:path";
import { Library } from "../core/library";
import { loadLibrary, loadLibraryFromSources } from "../fs/loader";

function tmpDir(): string {
  const path = join(process.cwd(), ".tmp", randomUUID());
  mkdirSync(path, { recursive: true });
  return path;
}

describe("loader - simple tables (txt)", () => {
  it("loads a simple table from .txt", () => {
    const dir = tmpDir();
    writeFileSync(join(dir, "MANIFEST.json"), JSON.stringify({ description: "Test" }));
    writeFileSync(join(dir, "test_table.txt"), "entry1\nentry2\n");

    const lib = loadLibrary(dir);
    expect(lib.draw("test_table")).toMatch(/^entry[12]$/);
    rmSync(dir, { recursive: true, force: true });
  });
});

describe("loader - weighted tables (csv)", () => {
  it("loads weighted table with correct integer weights", () => {
    const dir = tmpDir();
    writeFileSync(join(dir, "MANIFEST.json"), JSON.stringify({ description: "Test" }));
    writeFileSync(
      join(dir, "weights.csv"),
      "weight,expression\n1,rare\n10,common\n",
    );

    const lib = loadLibrary(dir);
    const results = new Set<string>();
    for (let i = 0; i < 50; i++) {
      results.add(lib.draw("weights"));
    }
    expect(results.has("common")).toBe(true);
    rmSync(dir, { recursive: true, force: true });
  });

  it("fails on invalid weight", () => {
    const dir = tmpDir();
    writeFileSync(join(dir, "MANIFEST.json"), JSON.stringify({ description: "Test" }));
    writeFileSync(
      join(dir, "bad.csv"),
      "weight,expression\nabc,thing\n",
    );

    expect(() => loadLibrary(dir)).toThrow("Invalid weighted table row");
    rmSync(dir, { recursive: true, force: true });
  });
});

describe("loader - object templates (yaml)", () => {
  it("loads yaml template and validates schema", () => {
    const dir = tmpDir();
    writeFileSync(join(dir, "MANIFEST.json"), JSON.stringify({ description: "Test" }));
    writeFileSync(
      join(dir, "tavern.yaml"),
      'description_template: "You enter the {name}."\nfields:\n  name:\n    expression: "[tavern/names]"\n    export: true\n  specialty:\n    expression: "[tavern/specialties]"\n',
    );

    const lib = loadLibrary(dir);
    expect(lib.isTemplate("tavern")).toBe(true);
    const tpl = lib.getTemplate("tavern");
    expect(tpl.descriptionTemplate).toBe("You enter the {name}.");
    expect(tpl.fields.name?.export).toBe(true);
    rmSync(dir, { recursive: true, force: true });
  });

  it("fails with error log on malformed yaml", () => {
    // malformed YAML should not crash the loader
    const consoleSpy = vi.spyOn(console, "error").mockImplementation(() => {});
    const dir = tmpDir();
    writeFileSync(join(dir, "MANIFEST.json"), JSON.stringify({ description: "Test" }));
    writeFileSync(join(dir, "bad.yaml"), ":: not: valid: yaml: [[");

    const lib = loadLibrary(dir);
    expect(lib.isTemplate("bad")).toBe(false);
    expect(consoleSpy).toHaveBeenCalled();
    consoleSpy.mockRestore();
    rmSync(dir, { recursive: true, force: true });
  });
});

describe("loader - multi-source merging", () => {
  it("later source overrides earlier", () => {
    const dir1 = tmpDir();
    const dir2 = tmpDir();
    writeFileSync(join(dir1, "MANIFEST.json"), JSON.stringify({ description: "S1" }));
    writeFileSync(join(dir1, "sword.txt"), "entry_from_source1");
    writeFileSync(join(dir2, "MANIFEST.json"), JSON.stringify({ description: "S2" }));
    writeFileSync(join(dir2, "sword.txt"), "entry_from_source2");

    const lib = loadLibraryFromSources([dir1, dir2]);
    expect(lib.draw("sword")).toBe("entry_from_source2");
    rmSync(dir1, { recursive: true, force: true });
    rmSync(dir2, { recursive: true, force: true });
  });

  it("unique tables from both sources available", () => {
    const dir1 = tmpDir();
    const dir2 = tmpDir();
    writeFileSync(join(dir1, "MANIFEST.json"), JSON.stringify({ description: "S1" }));
    writeFileSync(join(dir1, "only1.txt"), "entry1");
    writeFileSync(join(dir2, "MANIFEST.json"), JSON.stringify({ description: "S2" }));
    writeFileSync(join(dir2, "only2.txt"), "entry2");

    const lib = loadLibraryFromSources([dir1, dir2]);
    expect(lib.draw("only1")).toBe("entry1");
    expect(lib.draw("only2")).toBe("entry2");
    rmSync(dir1, { recursive: true, force: true });
    rmSync(dir2, { recursive: true, force: true });
  });

  it("nonexistent source throws", () => {
    const dir1 = tmpDir();
    writeFileSync(join(dir1, "MANIFEST.json"), JSON.stringify({ description: "S1" }));
    writeFileSync(join(dir1, "test.txt"), "test_entry");

    expect(() => loadLibraryFromSources([dir1, "/nonexistent/path"])).toThrow(
      "Source directory not found",
    );
    rmSync(dir1, { recursive: true, force: true });
  });

  it("empty sources list produces empty library", () => {
    const lib = loadLibraryFromSources([]);
    expect(lib.getAllNames().size).toBe(0);
  });
});

describe("loader - manifest", () => {
  it("missing directory description throws", () => {
    const dir = tmpDir();
    writeFileSync(
      join(dir, "MANIFEST.json"),
      JSON.stringify({ tables: { t: { description: "d" } } }),
    );
    writeFileSync(join(dir, "t.txt"), "e");

    expect(() => loadLibrary(dir)).toThrow("missing required directory-level 'description' field");
    rmSync(dir, { recursive: true, force: true });
  });
});