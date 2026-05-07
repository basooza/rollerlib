const TABLE_REFERENCE_PATTERN = /\[([a-zA-Z0-9/_.]+)\]/;
const COMPLEX_EXPRESSION_PATTERN = /\[(\d+d\d+(?:[+-]\d+)?) ([a-zA-Z0-9/_.]+)\]/;
const COMBINED_PATTERN = new RegExp(
  `(${TABLE_REFERENCE_PATTERN.source}|${COMPLEX_EXPRESSION_PATTERN.source})`,
  "g"
);
const DICE_PATTERN = /\b(\d+d\d+(?:[+-]\d+)?)\b/g;

export type PartType = "STRING" | "DICE_EXPRESSION" | "TABLE_REFERENCE" | "COMPLEX_EXPRESSION";

export interface Part {
  content: string;
  type: PartType;
  diceExpression?: string;
  tableReference?: string;
}

export function parseExpression(content: string, _sourceTableName?: string): Part[] {
  const parts: Part[] = [];
  let remaining = content;

  while (remaining.length > 0) {
    COMBINED_PATTERN.lastIndex = 0;
    const match = COMBINED_PATTERN.exec(remaining);
    if (!match) {
      parts.push({ content: remaining, type: "STRING" });
      break;
    }

    if (match.index > 0) {
      parts.push({ content: remaining.substring(0, match.index), type: "STRING" });
    }

    const matchedText = match[0]!;
    if (matchedText.includes(" ")) {
      parts.push({
        content: matchedText,
        type: "COMPLEX_EXPRESSION",
        diceExpression: match[3],
        tableReference: match[4],
      });
    } else {
      parts.push({
        content: matchedText,
        type: "TABLE_REFERENCE",
        tableReference: match[2],
      });
    }

    remaining = remaining.substring(match.index + matchedText.length);
  }

  const result: Part[] = [];
  for (const part of parts) {
    if (part.type === "STRING") {
      let strRemaining = part.content;
      while (strRemaining.length > 0) {
        DICE_PATTERN.lastIndex = 0;
        const diceMatch = DICE_PATTERN.exec(strRemaining);
        if (!diceMatch) {
          result.push({ content: strRemaining, type: "STRING" });
          break;
        }
        if (diceMatch.index > 0) {
          result.push({ content: strRemaining.substring(0, diceMatch.index), type: "STRING" });
        }
        result.push({
          content: diceMatch[0]!,
          type: "DICE_EXPRESSION",
          diceExpression: diceMatch[0],
        });
        strRemaining = strRemaining.substring(diceMatch.index + diceMatch[0]!.length);
      }
    } else {
      result.push(part);
    }
  }

  return result;
}

export function isCollapsible(parts: Part[]): boolean {
  return parts.every((p) => p.type === "STRING" || p.type === "DICE_EXPRESSION");
}