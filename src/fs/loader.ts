import { readdirSync, readFileSync, statSync } from "node:fs";
import { join, relative, dirname } from "node:path";
import YAML from "yaml";
import { z } from "zod";
import { Library } from "../core/library";
import type {
  ObjectTemplate,
  WeightedTableRow,
} from "../core/types";

const TemplateFieldSchema = z.object({
  expression: z.string(),
  export: z.boolean().default(false),
});

const ObjectTemplateSchema = z.object({
  description_template: z.string().optional(),
  fields: z.record(z.string(), TemplateFieldSchema),
});

function walkDir(dir: string): string[] {
  const results: string[] = [];
  try {
    const entries = readdirSync(dir);
    for (const entry of entries) {
      const fullPath = join(dir, entry);
      try {
        const stat = statSync(fullPath);
        if (stat.isDirectory()) {
          results.push(...walkDir(fullPath));
        } else {
          results.push(fullPath);
        }
      } catch {
        // skip inaccessible files
      }
    }
  } catch {
    // skip inaccessible directories
  }
  return results;
}

function registerSimpleTable(
  filepath: string,
  directory: string,
  library: Library,
): void {
  const relPath = relative(directory, filepath).replace(/\\/g, "/");
  const tableName = relPath.replace(/\.txt$/, "");
  const raw = readFileSync(filepath, "utf-8");
  const entries = raw.split(/\r?\n/).filter((line) => line.length > 0);
  library.registerSimpleTable({ name: tableName, entries });
}

function registerWeightedTable(
  filepath: string,
  directory: string,
  library: Library,
): void {
  const relPath = relative(directory, filepath).replace(/\\/g, "/");
  const tableName = relPath.replace(/\.csv$/, "");
  const raw = readFileSync(filepath, "utf-8");
  const lines = raw.split(/\r?\n/).filter((line) => line.length > 0);
  if (lines.length === 0) return;

  const rows: WeightedTableRow[] = [];
  for (let i = 1; i < lines.length; i++) {
    const line = lines[i]!;
    const commaIdx = line.indexOf(",");
    if (commaIdx === -1) continue;
    const weightStr = line.substring(0, commaIdx);
    const expression = line.substring(commaIdx + 1);
    const weight = Number.parseInt(weightStr, 10);
    if (Number.isNaN(weight)) {
      throw new Error(`Invalid weighted table row in ${filepath}: ${line}`);
    }
    rows.push({ weight, expressionStr: expression });
  }

  library.registerWeightedTable({ name: tableName, rows });
}

function registerTemplate(
  filepath: string,
  directory: string,
  library: Library,
): void {
  const relPath = relative(directory, filepath).replace(/\\/g, "/");
  const templateName = relPath.replace(/\.ya?ml$/, "");
  const raw = readFileSync(filepath, "utf-8");
  const data = YAML.parse(raw);
  const parsed = ObjectTemplateSchema.parse(data);

  const fields: Record<string, { expressionStr: string; export: boolean }> = {};
  for (const [fieldName, fieldData] of Object.entries(parsed.fields)) {
    fields[fieldName] = {
      expressionStr: fieldData.expression,
      export: fieldData.export,
    };
  }

  const template: ObjectTemplate = {
    name: templateName,
    descriptionTemplate: parsed.description_template,
    fields,
  };

  library.registerTemplate(template);
}

function readManifest(
  filepath: string,
  directory: string,
  library: Library,
): void {
  const raw = readFileSync(filepath, "utf-8");
  const manifest = JSON.parse(raw);

  const relPath = relative(directory, filepath).replace(/\\/g, "/");
  let dirPath = dirname(relPath).replace(/\\/g, "/");
  if (dirPath === ".") dirPath = "";

  if (!manifest.description) {
    throw new Error(
      `MANIFEST.json at ${filepath} is missing required directory-level 'description' field`,
    );
  }

  library.setDirectoryDescription(dirPath, manifest.description);

  if (!manifest.tables) return;

  for (const [tableName, tableInfo] of Object.entries(manifest.tables) as [string, { description?: string; hidden?: boolean }][]) {
    const fullTableName = dirPath ? `${dirPath}/${tableName}` : tableName;

    if (typeof tableInfo.description === "string") {
      library.setItemDescription(fullTableName, tableInfo.description);
    }

    if (tableInfo.hidden) {
      library.setItemHidden(fullTableName, true);
    }
  }
}

export function loadLibrary(directory: string): Library {
  return loadLibraryFromSources([directory]);
}

export function loadLibraryFromSources(directories: string[]): Library {
  const library = new Library();

  for (const directory of directories) {
    const stat = statSync(directory, { throwIfNoEntry: false });
    if (!stat) {
      throw new Error(`Source directory not found: ${directory}`);
    }
    if (!stat.isDirectory()) {
      throw new Error(`Source path is not a directory: ${directory}`);
    }

    const allFiles = walkDir(directory);
    const manifests: string[] = [];

    for (const filepath of allFiles) {
      const fileName = filepath.split(/[/\\]/).pop()!;
      if (fileName === "MANIFEST.json") {
        manifests.push(filepath);
      } else if (fileName.endsWith(".txt") && fileName !== "DESCRIPTIONS.txt") {
        registerSimpleTable(filepath, directory, library);
      } else if (fileName.endsWith(".csv")) {
        registerWeightedTable(filepath, directory, library);
      } else if (fileName.endsWith(".yaml") || fileName.endsWith(".yml")) {
        try {
          registerTemplate(filepath, directory, library);
        } catch (err) {
          console.error(`Error loading YAML template ${filepath}:`, err);
        }
      }
    }

    for (const manifestPath of manifests) {
      readManifest(manifestPath, directory, library);
    }
  }

  return library;
}