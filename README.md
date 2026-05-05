# Roller

A random table roller and generator for TTRPGs. Supports dice expressions, table references, complex expressions, object templates, and AI integration.

## Install

```bash
bun install
```

## Quick Start

```bash
bun run src/cli/index.ts "2d6+1"                              # Roll dice
bun run src/cli/index.ts "[bread]" --source test_data/tables        # Roll on a table
bun run src/cli/index.ts "You find [1d4 fruit]" --source test_data/tables # Complex: roll dice, draw N entries
bun run src/cli/index.ts list                                 # List available tables
bun run src/cli/index.ts pick apple banana cherry             # Pick from inline values
bun run src/cli/index.ts "[items/sword]" --source ./base --source ./world  # Multi-source
```

## Expression Syntax

- **Dice**: `1d4`, `2d10+1`, `1d3-1`
- **Table refs**: `[undead/Zombies]`, `[food/Cheese]`
- **Relative refs**: `[first_part]` or `[./first_part]` resolve relative to source table's dir
- **Complex**: `[1d4 undead/Zombies]` rolls N then draws that many entries
- **Object templates**: `[buildings/Tavern]` (YAML-based, see below)

## Commands

### Roll (default)

```bash
bun run src/cli/index.ts "2d6+1"
bun run src/cli/index.ts -v "2d6+1"                           # Verbose output
bun run src/cli/index.ts "The party encounters [2d6-1 monsters/orcs] orcs!"
bun run src/cli/index.ts "[items/potions/random_potion]" -p osr_potion  # AI completion
```

### Pick

```bash
bun run src/cli/index.ts pick apple banana cherry             # Pick one
bun run src/cli/index.ts pick a b c d e --count 3             # Pick 3
bun run src/cli/index.ts pick a b c d e --count 1d4 --unique  # Pick 1-4 unique
bun run src/cli/index.ts pick yes no --seed 42                # Reproducible
```

### List

```bash
bun run src/cli/index.ts list                                 # List all tables
bun run src/cli/index.ts list nomicon/languages               # List a directory
bun run src/cli/index.ts list --source ./world                # List from a source
```

## Content

Content lives in `tables/` as simple tables, weighted tables, or object templates.

### Simple Tables (`.txt`)

```
hearty rye
pillowy white bread
tangy sourdough
```

### Weighted Tables (`.csv`)

```csv
weight,expression
1,feather
9999999,a chonky boi
```

### Object Templates (`.yaml`)

```yaml
description_template: "You enter the {name}, famous for its {specialty}."
fields:
  name:
    expression: "[tavern/names]"
    export: true
  specialty:
    expression: "[tavern/specialties]"
```

### Manifests (`MANIFEST.json`)

```json
{
  "description": "Creature tables for the Ironlands.",
  "tables": {
    "orcs": { "description": "Orc variants" },
    "secret": { "description": "Hidden table", "hidden": true }
  }
}
```

## AI Integration

Prompt files in `prompts/` (`.txt`) or direct file paths. Variables: `{RESULT_FIRST_LINE}` and `{object_name#field_name}` for exported fields.

```bash
bun run src/cli/index.ts "[bread]" --source test_data/tables -p test_data/osr_prompt.txt
```

## Multi-Source Loading

Later sources override earlier ones:

```bash
bun run src/cli/index.ts "[monsters/orcs]" --source ./base --source ./world
```

## Project Structure

```
src/
  core/         # dice, expression parsing, evaluation, types, validation, library
  fs/           # filesystem loader (txt, csv, yaml)
  cli/          # CLI interface (cac)
  ai.ts         # prompt variable substitution and template loading
tables/         # table data
prompts/        # AI prompt templates
```

## Test

```bash
bun test
```

## Tech

Bun, TypeScript, cac (CLI), yaml + zod (templates), vitest (testing).