export type ContentKind = "simple_table" | "weighted_table" | "object_template";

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