import type {
  ContentItem,
  ContentKind,
  GeneratedObject,
  ObjectTemplate,
  SimpleTable,
  WeightedTable,
  WeightedTableRow,
  EvaluatorLibrary,
} from "./types";
import { rollDice } from "./dice";
import { roll } from "./evaluate";

export class Library implements EvaluatorLibrary {
  private simpleTables = new Map<string, SimpleTable>();
  private weightedTables = new Map<string, WeightedTable>();
  private templates = new Map<string, ObjectTemplate>();
  private items = new Map<string, ContentItem>();
  private directoryDescriptions = new Map<string, string>();
  private hidden = new Set<string>();

  roll(expression: string): string {
    return roll(this, expression);
  }

  registerSimpleTable(table: SimpleTable, description = "", hidden = false): void {
    this.simpleTables.set(table.name, table);
    this.items.set(table.name, {
      name: table.name,
      kind: "simple_table",
      description,
      hidden,
    });
    if (hidden) this.hidden.add(table.name);
  }

  registerWeightedTable(table: WeightedTable, description = "", hidden = false): void {
    this.weightedTables.set(table.name, table);
    this.items.set(table.name, {
      name: table.name,
      kind: "weighted_table",
      description,
      hidden,
    });
    if (hidden) this.hidden.add(table.name);
  }

  registerTemplate(template: ObjectTemplate, description = "", hidden = false): void {
    this.templates.set(template.name, template);
    this.items.set(template.name, {
      name: template.name,
      kind: "object_template",
      description,
      hidden,
    });
    if (hidden) this.hidden.add(template.name);
  }

  setDirectoryDescription(path: string, description: string): void {
    this.directoryDescriptions.set(path, description);
  }

  setItemDescription(name: string, description: string): void {
    const item = this.items.get(name);
    if (item) item.description = description;
  }

  setItemHidden(name: string, hidden: boolean): void {
    const item = this.items.get(name);
    if (item) {
      item.hidden = hidden;
      if (hidden) {
        this.hidden.add(name);
      } else {
        this.hidden.delete(name);
      }
    }
  }

  resolve(reference: string, source?: string | null): string {
    if (!source) return reference;

    if (reference.includes("/") && !reference.startsWith(".")) {
      return reference;
    }

    const sourceDir = source.includes("/") ? source.split("/").slice(0, -1).join("/") : "";

    if (reference.startsWith("./") || reference.startsWith("../")) {
      const segments = (sourceDir ? sourceDir.split("/") : []);
      const refSegments = reference.split("/");
      for (const seg of refSegments) {
        if (seg === "..") {
          if (segments.length > 0) segments.pop();
        } else if (seg !== ".") {
          segments.push(seg);
        }
      }
      return segments.join("/");
    }

    if (!reference.includes("/")) {
      return sourceDir ? `${sourceDir}/${reference}` : reference;
    }

    return reference;
  }

  draw(name: string): string {
    const simpleTable = this.simpleTables.get(name);
    if (simpleTable) {
      if (simpleTable.entries.length === 0) {
        throw new Error(`Table ${name} is empty`);
      }
      return simpleTable.entries[Math.floor(Math.random() * simpleTable.entries.length)]!;
    }

    const weightedTable = this.weightedTables.get(name);
    if (weightedTable) {
      return this.drawWeightedTable(weightedTable);
    }

    throw new Error(`Table ${name} not found`);
  }

  private drawWeightedTable(table: WeightedTable): string {
    const totalWeight = table.rows.reduce((sum, row) => sum + row.weight, 0);
    let randomWeight = Math.floor(Math.random() * totalWeight) + 1;
    let currentWeight = 0;
    for (const row of table.rows) {
      currentWeight += row.weight;
      if (randomWeight <= currentWeight) {
        return row.expressionStr;
      }
    }
    throw new Error(`Failed to draw from weighted table ${table.name}`);
  }

  getTemplate(name: string): ObjectTemplate {
    const template = this.templates.get(name);
    if (!template) throw new Error(`Object template not found: ${name}`);
    return template;
  }

  isTemplate(name: string): boolean {
    return this.templates.has(name);
  }

  isTable(name: string): boolean {
    return this.simpleTables.has(name) || this.weightedTables.has(name);
  }

  getKind(name: string): ContentKind | undefined {
    return this.items.get(name)?.kind;
  }

  listItems(): Map<string, ContentItem> {
    return new Map(this.items);
  }

  listDiscoverableItems(): Map<string, ContentItem> {
    const result = new Map<string, ContentItem>();
    for (const [name, item] of this.items) {
      if (!item.hidden) result.set(name, item);
    }
    return result;
  }

  getDescription(name: string): string {
    return this.items.get(name)?.description ?? "";
  }

  getDescriptions(): Map<string, string> {
    const result = new Map<string, string>();
    for (const [name, item] of this.items) {
      result.set(name, item.description);
    }
    return result;
  }

  getDirectoryDescription(path: string): string {
    return this.directoryDescriptions.get(path) ?? "";
  }

  getDirectoryDescriptions(): Map<string, string> {
    return new Map(this.directoryDescriptions);
  }

  getDirectoryDetails(directoryPath: string): {
    description: string;
    subdirectories: Map<string, string>;
    tables: Map<string, string>;
  } {
    const dirPath = directoryPath.replace(/\/$/, "");

    const subdirectories = new Map<string, string>();
    const tables = new Map<string, string>();

    for (const [subdirPath, description] of this.directoryDescriptions) {
      if (subdirPath === dirPath) continue;
      if (dirPath === "" || subdirPath.startsWith(dirPath + "/")) {
        subdirectories.set(subdirPath, description);
      }
    }

    for (const [name, item] of this.items) {
      if (dirPath === "" || name.startsWith(dirPath + "/")) {
        tables.set(name, item.description);
      }
    }

    return {
      description: this.directoryDescriptions.get(dirPath) ?? "",
      subdirectories,
      tables,
    };
  }

  isDiscoverable(name: string): boolean {
    if (!this.items.has(name)) {
      throw new Error(`Content item ${name} not found`);
    }
    return !this.hidden.has(name);
  }

  getAllNames(): Set<string> {
    return new Set(this.items.keys());
  }

  getTemplateNames(): Set<string> {
    return new Set(this.templates.keys());
  }

  getAllExpressionStrings(): Map<string, string[]> {
    const all = new Map<string, string[]>();

    for (const [name, table] of this.simpleTables) {
      all.set(name, [...table.entries]);
    }

    for (const [name, table] of this.weightedTables) {
      all.set(name, table.rows.map((r) => r.expressionStr));
    }

    for (const [name, template] of this.templates) {
      all.set(name, Object.values(template.fields).map((f) => f.expressionStr));
    }

    return all;
  }
}