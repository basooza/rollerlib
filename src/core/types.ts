export type ContentKind = "simple_table" | "weighted_table" | "object_template";

/**
 * This interface defines the set of operations required by the evaluation engine
 * to resolve references and draw data from a content library (Library).
 *
 * This interface exists to decouple the execution logic (in evaluate.ts) from the
 * concrete storage implementation (in library.ts), preventing circular dependencies.
 *
 * It contains methods like `draw` and `resolve` because evaluation needs to
 * recursively fetch new expressions from the library as it processes a template or table.
 */
export interface EvaluatorLibrary {
  /** Resolves a relative table reference to an absolute path. */
  resolve(reference: string, source?: string | null): string;
  /** Checks if a name refers to an object template. */
  isTemplate(name: string): boolean;
  /** Retrieves a template definition by name. */
  getTemplate(name: string): ObjectTemplate;
  /** Draws a random entry from a simple or weighted table. */
  draw(name: string): string;
}

export interface ContentItem {
  name: string;
  kind: ContentKind;
  description: string;
  hidden: boolean;
}

export interface WeightedTableRow {
  weight: number;
  expressionStr: string;
}

export interface SimpleTable {
  name: string;
  entries: string[];
}

export interface WeightedTable {
  name: string;
  rows: WeightedTableRow[];
}

export interface ObjectTemplate {
  name: string;
  descriptionTemplate?: string;
  fields: Record<string, { expressionStr: string; export: boolean }>;
}

export interface GeneratedObject {
  id: number;
  kind: string;
  fields: Record<string, string>;
}

export function getDescription(obj: GeneratedObject, template: ObjectTemplate): string | undefined {
  if (!template.descriptionTemplate) return undefined;
  let description = template.descriptionTemplate;
  for (const [fieldName, value] of Object.entries(obj.fields)) {
    description = description.replaceAll(`{${fieldName}}`, value);
  }
  return description;
}

export function generatedObjectToString(obj: GeneratedObject): string {
  let result = `#${obj.id} ${obj.kind} {\n`;
  for (const [fieldName, value] of Object.entries(obj.fields)) {
    result += ` -${fieldName}: ${value}\n`;
  }
  result += "}";
  return result;
}