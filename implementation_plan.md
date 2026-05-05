# Roller: Comprehensive TypeScript & Bun Rewrite Plan

This document provides a complete, scratch-to-finish plan for migrating the Roller project from Python to a TypeScript and Bun-based ecosystem. It covers all necessary features, technical specifications, and testing strategies.

## User Review Required

> [!IMPORTANT]
> Please review the **Object Template Definition** syntax (using YAML) and the **Library API Design** (specifically the async `evaluateWithAI` method) to ensure they meet your expectations before we proceed to execution.

## 1. Feature Requirements

The rewritten Roller must support:
*   **Dice Expressions:** Parsing and rolling standard dice notation (e.g., `1d4`, `2d6+1`, `1d3-1`).
*   **Table References:** Resolving nested table lookups syntax (e.g., `[undead/zombies]`, `[./relative_table]`).
*   **Complex Expressions:** Resolving "roll and pick N" syntax (e.g., `[1d4 test/fruit]`).
*   **Object Templates (YAML):** Replacing `.pbtxt` with YAML files that define structured output objects with multiple evaluated fields.
*   **Multi-Source Loading:** Loading tables from multiple source directories. Later directories override tables with the same path/name from earlier directories.
*   **Manifests (`MANIFEST.json`):** Parsing directory manifests to establish table descriptions and visibility.
*   **CLI Functionality:** A complete command-line interface supporting `roll`, `list`, and `pick` commands. No default tables directory will be loaded; users must specify `--source` or the CLI will only have access to inline tables.
*   **AI Integration:** An optional second step that operates on the output of `evaluate()`. Using the Vercel AI SDK (`ai`), it can process evaluation results asynchronously via LLM based on user-provided prompt templates.
*   **Dropped Features:** Character generation (`chargen`) and PDF ingestion are explicitly excluded.

---

## 2. Structured Data Handling (Object Templates)

Object Templates will be migrated from Protocol Buffers (`.pbtxt`) to **YAML**. We will use `yaml` for parsing and `zod` for strict runtime schema validation.

### Example YAML Format (`tables/buildings/tavern.yaml`)
```yaml
description_template: "You enter the {name}, famous for its {specialty}."
fields:
  name:
    expression: "[tavern/names]"
    export: true
  specialty:
    expression: "[tavern/specialties]"
  patrons:
    expression: "[1d4 tavern/patron_types]"
```

### Zod Schema Definition
```typescript
import { z } from "zod";

export const TemplateFieldSchema = z.object({
  expression: z.string(),
  export: z.boolean().default(false),
});

export const ObjectTemplateSchema = z.object({
  description_template: z.string().optional(),
  fields: z.record(z.string(), TemplateFieldSchema),
});

export type ObjectTemplateData = z.infer<typeof ObjectTemplateSchema>;
```

---

## 3. Core Architecture & Data Models

The system will use a strict separation between parsing, evaluation, content loading, and the CLI.

### Data Models (`src/core/types.ts`)
```typescript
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
  kind: string; // The template name
  fields: Record<string, string>;
  getDescription(template: ObjectTemplate): string | undefined;
}
```

### Expression Parsing (`src/core/expression.ts`)
We will port the Python regex-based tokenizer. Rather than building an AST right away, the parser splits the string into a flat list of `Part` objects.

**Regex Patterns:**
*   `TABLE_REFERENCE_PATTERN`: `/\[([a-zA-Z0-9/_.]+)\]/`
*   `COMPLEX_EXPRESSION_PATTERN`: `/\[(\d+d\d+(?:[+-]\d+)?) ([a-zA-Z0-9/_.]+)\]/`
*   `COMBINED_PATTERN`: Combination of the above two.
*   `DICE_PATTERN`: `/\b(\d+d\d+(?:[+-]\d+)?)\b/`

**Part Types:**
```typescript
export type PartType = "STRING" | "DICE_EXPRESSION" | "TABLE_REFERENCE" | "COMPLEX_EXPRESSION";

export interface Part {
  content: string; // The raw string (e.g. "[1d4 tables/fruit]")
  type: PartType;
  diceExpression?: string;
  tableReference?: string;
}
```

### Evaluation (`src/core/evaluate.ts`)
We will refactor the evaluation engine to use a clean AST (Abstract Syntax Tree) paradigm, completely separating data generation from string formatting.

**Evaluation Node AST:**
```typescript
export type EvaluationNode =
  | { type: "text"; value: string }
  | { type: "dice"; expression: string; total: number }
  | { type: "lookup"; table: string; id: number; children: EvaluationNode[] }
  | { type: "complex_lookup"; count: number; table: string; id: number; children: EvaluationNode[][] }
  | { type: "template"; template: string; id: number; fields: Record<string, EvaluationNode[]>; description: EvaluationNode[] };
```

`evaluate(library, parts)` will return an `EvaluationResult` containing the root `EvaluationNode[]`.

We will provide separate, pure functions to process this AST:
*   `formatPretty(nodes: EvaluationNode[]): string` - Recursively builds the human-readable string with proper indentation for complex lookups.
*   `formatVerbose(nodes: EvaluationNode[]): string` - Recursively builds the trace format (`[table #id]`).
*   `extractObjects(nodes: EvaluationNode[]): GeneratedObject[]` - Traverses the AST and extracts all instantiated objects.

### The Library API (`src/core/library.ts`)
The `RollerLibrary` acts as the single source of truth for loaded content and provides methods for evaluation.

```typescript
export class RollerLibrary {
  constructor() {}
  
  public loadFromSources(sources: string[]): void { /* Reads files, merges tables */ }
  
  public evaluate(expression: string): EvaluationResult { /* Returns AST */ }
}
```

### AI API (`src/ai.ts`)
AI generation is an optional, standalone second step that operates on the `EvaluationResult`. API users can call it in sequence with `evaluate()`.

```typescript
export async function generateAICompletion(
  result: EvaluationResult,
  promptTemplateName: string,
  modelName: string
): Promise<string> {
  // 1. Load the prompt template from `prompts/{promptTemplateName}.txt`.
  // 2. Perform variable substitution using the evaluation result.
  // 3. Send the prompt to the LLM using Vercel AI SDK (`ai`) and the requested model.
  // 4. Return the completion.
}
```

---

## 4. CLI Implementation (`src/cli/index.ts`)

We will use the `cac` library to build the CLI interface.

**Global Options:**
*   `--source <path>`: Can be passed multiple times (Array). No default source directory is loaded.

**Commands:**
1.  **Default (Roll):** `roller "1d4" [options]` or `roller "2d6" -p osr_prompt`
    *   Evaluates the expression.
    *   If `-p <prompt>` is provided, calls the standalone AI API `generateAICompletion()` using the resulting AST.
    *   If `-v` (verbose) is provided, prints the AST via `formatVerbose()`.
2.  **List:** `roller list [dir]`
    *   Lists loaded tables and their descriptions based on `MANIFEST.json`.
3.  **Pick:** `roller pick [values...] --count <count> --unique --seed <seed>`
    *   Picks values from the provided inline array.

---

## 5. Implementation Phases

1.  **Project Scaffold:** Bun init, install dependencies (`cac`, `yaml`, `zod`, `ai`, `@ai-sdk/openai`). Set up Vitest.
2.  **Core Types & Dice Math:** Implement `core/types.ts` and `core/dice.ts`.
3.  **Parser:** Implement `core/expression.ts` utilizing the regex tokenization.
4.  **Loader & Merging:** Implement `fs/loader.ts`. Parse YAML templates using Zod. Implement multi-source directory merging logic.
5.  **Evaluator AST Refactor:** Completely rewrite `evaluate.ts` to output `EvaluationNode[]`. Implement the pure formatting functions (`formatPretty`, `formatVerbose`).
6.  **AI Module:** Implement the standalone `generateAICompletion` method using the Vercel AI SDK (`ai`).
7.  **CLI Updates:** Wire up the AST formatting and the new AI step. Ensure no default `--source` is loaded unless provided.

---

## 6. Testing Strategy

Tests will be written using **Vitest** and placed alongside source files (e.g., `dice.test.ts`).

### Required Test Cases:

**1. Dice Parsing & Math:**
*   `1d4` boundaries (must be >=1 and <=4).
*   `2d6+1` handles addition.
*   `1d20-2` handles subtraction.
*   Throws on invalid dice strings (e.g. `1d-1`).

**2. Expression Tokenization:**
*   `"A simple string"` -> `[STRING]`
*   `"Roll 1d4 damage"` -> `[STRING, DICE_EXPRESSION, STRING]`
*   `"The [monsters/orcs] attacks!"` -> `[STRING, TABLE_REFERENCE, STRING]`
*   `"You see [2d4 animals/cats]."` -> `[STRING, COMPLEX_EXPRESSION, STRING]`

**3. Content Loading & Merging:**
*   Loads `.txt` as `SimpleTable`.
*   Loads `.csv` as `WeightedTable`, correctly parsing integer weights.
*   Loads `.yaml` as `ObjectTemplate` and validates against Zod schema.
*   Fails gracefully (with error logs) on malformed YAML.
*   **Merge logic:** If source A defines `items/sword.txt` and source B defines `items/sword.txt`, the library must contain source B's version.

**4. Evaluation Logic:**
*   Evaluates deeply nested table references without crashing.
*   Complex expressions correctly evaluate N times. `[1 animals/cats]` vs `[3 animals/cats]`.
*   Complex expressions involving 1d1 properly fall back to a single flat result without nesting indentations.
*   Object Templates format output using the `description_template` if provided, and expose fields correctly.

**5. Inline Pick Logic:**
*   `pick(["a", "b"], { count: "2d1" })` returns two items.
*   `pick(["a", "b", "c"], { count: 3, unique: true })` returns permutations without replacements.
