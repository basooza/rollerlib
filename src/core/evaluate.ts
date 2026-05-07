import { rollDice } from "./dice";
import { parseExpression, type Part } from "./expression";
import {
  type GeneratedObject,
  type ObjectTemplate,
  type EvaluatorLibrary,
  getDescription,
} from "./types";

let lastId = 0;
function nextId(): number {
  return ++lastId;
}

export type EvaluationNode =
  | { type: "text"; value: string }
  | { type: "dice"; expression: string; total: number }
  | { type: "lookup"; table: string; id: number; children: EvaluationNode[] }
  | { type: "complex_lookup"; count: number; table: string; id: number; children: EvaluationNode[][] }
  | { type: "template"; template: string; id: number; fields: Record<string, EvaluationNode[]>; description: EvaluationNode[] };


export function roll(library: EvaluatorLibrary, expression: string): string {
  const parts = parseExpression(expression);
  return formatPretty(evaluate(library, parts)).trim();
}

export interface EvaluationResult {
  nodes: EvaluationNode[];
}

export function evaluate(library: EvaluatorLibrary, parts: Part[], sourceTableName?: string): EvaluationResult {
  const nodes: EvaluationNode[] = [];
  for (const part of parts) {
    switch (part.type) {
      case "STRING":
        nodes.push({ type: "text", value: part.content });
        break;
      case "DICE_EXPRESSION":
        if (part.diceExpression) {
          nodes.push({ type: "dice", expression: part.diceExpression, total: rollDice(part.diceExpression) });
        }
        break;
      case "TABLE_REFERENCE":
        if (part.tableReference) {
          nodes.push(evaluateTableReference(library, part.tableReference, sourceTableName));
        }
        break;
      case "COMPLEX_EXPRESSION":
        if (part.diceExpression && part.tableReference) {
          nodes.push(evaluateComplexExpression(library, part.diceExpression, part.tableReference, sourceTableName));
        }
        break;
    }
  }
  return { nodes };
}

function evaluateTableReference(library: EvaluatorLibrary, tableReference: string, sourceTableName?: string): EvaluationNode {
  const resolvedRef = library.resolve(tableReference, sourceTableName);
  if (library.isTemplate(resolvedRef)) {
    const template = library.getTemplate(resolvedRef);
    return evaluateTemplate(library, template);
  } else {
    const expressionStr = library.draw(resolvedRef);
    const childParts = parseExpression(expressionStr, resolvedRef);
    const children = evaluate(library, childParts, resolvedRef).nodes;
    return { type: "lookup", table: tableReference, id: nextId(), children };
  }
}

function evaluateTemplate(library: EvaluatorLibrary, template: ObjectTemplate): EvaluationNode {
  const fields: Record<string, EvaluationNode[]> = {};
  const formattedFields: Record<string, string> = {};
  const id = nextId();

  for (const [fieldName, field] of Object.entries(template.fields)) {
    const fieldParts = parseExpression(field.expressionStr, template.name);
    const fieldNodes = evaluate(library, fieldParts, template.name).nodes;
    fields[fieldName] = fieldNodes;
    formattedFields[fieldName] = formatPretty(fieldNodes);
  }

  const obj: GeneratedObject = {
    id,
    kind: template.name,
    fields: formattedFields,
  };

  const descStr = getDescription(obj, template);
  const description: EvaluationNode[] = descStr
    ? [{ type: "text", value: descStr }]
    : [{ type: "text", value: `[${template.name} #${id}]` }];

  return { type: "template", template: template.name, id, fields, description };
}

function evaluateComplexExpression(library: EvaluatorLibrary, diceExpression: string, tableReference: string, sourceTableName?: string): EvaluationNode {
  const count = rollDice(diceExpression);
  if (count <= 0) {
    throw new Error(`Dice result is not positive: ${count}`);
  }

  if (count === 1) {
    return evaluateTableReference(library, tableReference, sourceTableName);
  }

  const children: EvaluationNode[][] = [];
  const resolvedRef = library.resolve(tableReference, sourceTableName);

  for (let i = 0; i < count; i++) {
    if (library.isTemplate(resolvedRef)) {
      const template = library.getTemplate(resolvedRef);
      children.push([evaluateTemplate(library, template)]);
    } else {
      const expressionStr = library.draw(resolvedRef);
      const childParts = parseExpression(expressionStr, resolvedRef);
      children.push(evaluate(library, childParts, resolvedRef).nodes);
    }
  }

  return { type: "complex_lookup", count, table: tableReference, id: nextId(), children };
}

export function formatPretty(nodes: EvaluationNode[] | EvaluationResult, depth = 0): string {
  const nodeList = "nodes" in nodes ? nodes.nodes : nodes;
  let result = "";
  for (const node of nodeList) {
    if (node.type === "text") {
      result += node.value;
    } else if (node.type === "dice") {
      result += String(node.total);
    } else if (node.type === "lookup") {
      result += formatPretty(node.children, depth);
    } else if (node.type === "complex_lookup") {
      result += `[${node.count}x ${node.table}]`;
      const nextDepth = depth + 1;
      for (const childList of node.children) {
        result += `\n${"  ".repeat(nextDepth)}${formatPretty(childList, nextDepth)}`;
      }
    } else if (node.type === "template") {
      result += formatPretty(node.description, depth);
    }
  }
  return result;
}

export function formatVerbose(nodes: EvaluationNode[] | EvaluationResult, depth = 0, currentId: string = "root"): string {
  const nodeList = "nodes" in nodes ? nodes.nodes : nodes;
  const padding = "  ".repeat(depth);

  let inlineText = "";
  for (const node of nodeList) {
    if (node.type === "text") inlineText += node.value;
    else if (node.type === "dice") inlineText += String(node.total);
    else if (node.type === "lookup") inlineText += `[${node.table} #${node.id}]`;
    else if (node.type === "complex_lookup") {
      const childIds = node.children.map((_, i) => `${node.id}.${i + 1}`);
      inlineText += `[${node.count}x ${node.table} #${childIds.join(", ")}]`;
    }
    else if (node.type === "template") inlineText += `[${node.template} #${node.id}]`;
  }

  let out = `${padding}${currentId.padStart(4)}: ${inlineText}\n`;

  for (const node of nodeList) {
    if (node.type === "lookup") {
      out += formatVerbose(node.children, depth + 1, String(node.id));
    } else if (node.type === "complex_lookup") {
      node.children.forEach((childNodes, i) => {
        out += formatVerbose(childNodes, depth + 1, `${node.id}.${i + 1}`);
      });
    } else if (node.type === "template") {
      for (const [key, fieldNodes] of Object.entries(node.fields)) {
        out += formatVerbose(fieldNodes, depth + 1, `${node.id}.${key}`);
      }
    }
  }

  return out;
}

export function extractObjects(nodes: EvaluationNode[] | EvaluationResult): GeneratedObject[] {
  const nodeList = "nodes" in nodes ? nodes.nodes : nodes;
  const objects: GeneratedObject[] = [];

  for (const node of nodeList) {
    if (node.type === "lookup") {
      objects.push(...extractObjects(node.children));
    } else if (node.type === "complex_lookup") {
      for (const child of node.children) {
        objects.push(...extractObjects(child));
      }
    } else if (node.type === "template") {
      const fields: Record<string, string> = {};
      for (const [key, fieldNodes] of Object.entries(node.fields)) {
        fields[key] = formatPretty(fieldNodes);
        objects.push(...extractObjects(fieldNodes));
      }
      objects.push({
        id: node.id,
        kind: node.template,
        fields,
      });
    }
  }

  return objects;
}