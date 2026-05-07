#!/usr/bin/env bun
import { config } from "dotenv";
config({ path: ".env.local" });

import { cac } from "cac";
import { parseExpression } from "../core/expression";
import { evaluate, formatPretty, formatVerbose, extractObjects } from "../core/evaluate";
import { loadLibraryFromSources } from "../fs/loader";
import { validate } from "../core/validation";
import { generateAICompletion } from "../ai";
import { rollDice } from "../core/dice";
import { generatedObjectToString } from "../core/types";

function buildSources(args: Record<string, unknown>): string[] {
  if (args.source && Array.isArray(args.source)) {
    return args.source.map(String);
  } else if (args.source) {
    return [String(args.source)];
  }
  return [];
}

function parseCount(countStr: string): number {
  const asInt = Number.parseInt(countStr, 10);
  if (!Number.isNaN(asInt)) return asInt;
  return rollDice(countStr);
}

const cli = cac("roller");

cli
  .command("roll <expression>", "Roll an expression")
  .option("--source <path>", "Table source directory (can repeat)")
  .option("-v, --verbose", "Print verbose results")
  .option("--debug", "Print debug info")
  .option("-p, --prompt <name>", "Prompt file for AI completion")
  .option("--model <name>", "AI model to use")
  .action(async (expression: string, options: Record<string, unknown>) => {
    if (options.debug) console.debug = console.log;

    const sources = buildSources(options);
    let library;
    try {
      library = loadLibraryFromSources(sources);
    } catch (err: unknown) {
      console.error(`Error: ${err instanceof Error ? err.message : String(err)}`);
      process.exit(1);
    }
    validate(library);

    const parts = parseExpression(expression);
    const result = evaluate(library, parts);

    console.log(formatPretty(result));

    for (const obj of extractObjects(result)) {
      console.log(generatedObjectToString(obj));
    }

    if (options.verbose) {
      console.log(formatVerbose(result));
    }

    if (options.prompt) {
      if (!process.env.OPENROUTER_API_KEY) {
        console.error("Error: OPENROUTER_API_KEY environment variable is not set.");
        process.exit(1);
      }
      if (!options.model) {
        console.error("Error: model option is required.");
        process.exit(1);
      }
      try {
        const modelName = String(options.model);
        console.log(`\n--- AI Completion (${modelName}) ---`);
        const completion = await generateAICompletion(result, String(options.prompt), modelName);
        console.log(completion);
      } catch (err: unknown) {
        console.error(`AI generation failed: ${err instanceof Error ? err.message : String(err)}`);
      }
    }
  });

cli
  .command("pick [...values]", "Pick from inline values")
  .option("--count <count>", "Number of picks", { default: "1" })
  .option("--unique", "Ensure picked values are unique")
  .option("--seed <seed>", "Seed RNG for reproducible picks")
  .action((values: string[], options: Record<string, unknown>) => {
    if (options.seed) {
      // Seed isn't directly settable with Math.random, but we use a simple hash
      // For deterministic testing, use the seed to shuffle
      const seed = Number.parseInt(String(options.seed), 10);
      if (!Number.isNaN(seed)) {
        // Simple seeded random using mulberry32
        let state = seed;
        const seededRandom = () => {
          state |= 0;
          state = (state + 0x6d2b79f5) | 0;
          let t = Math.imul(state ^ (state >>> 15), 1 | state);
          t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
          return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
        };
        // Override Math.random for reproducibility
        const origRandom = Math.random;
        Math.random = seededRandom;
        try {
          return runPick(values, options);
        } finally {
          Math.random = origRandom;
        }
      }
    }
    return runPick(values, options);
  });

function runPick(values: string[], options: Record<string, unknown>): void {
  let count: number;
  try {
    count = parseCount(String(options.count));
  } catch {
    console.error(
      `Error: '${options.count}' is not a valid integer or dice expression`,
    );
    process.exit(1);
  }

  if (count < 1) {
    console.error(`Error: count must be >= 1, got ${count}`);
    process.exit(1);
  }

  if (options.unique && count > values.length) {
    console.error(
      `Error: cannot pick ${count} unique values from ${values.length} options`,
    );
    process.exit(1);
  }

  if (options.unique) {
    // Fisher-Yates shuffle then take first N
    const shuffled = [...values];
    for (let i = shuffled.length - 1; i > 0; i--) {
      const j = Math.floor(Math.random() * (i + 1));
      [shuffled[i], shuffled[j]] = [shuffled[j]!, shuffled[i]!];
    }
    for (let i = 0; i < count; i++) {
      console.log(shuffled[i]);
    }
  } else {
    for (let i = 0; i < count; i++) {
      console.log(values[Math.floor(Math.random() * values.length)]);
    }
  }
}

cli
  .command("list [directory]", "List available tables")
  .option("--source <path>", "Table source directory (can repeat)")
  .action((directory: string | undefined, options: Record<string, unknown>) => {
    const sources = buildSources(options);
    let library;
    try {
      library = loadLibraryFromSources(sources);
    } catch (err: unknown) {
      console.error(`Error: ${err instanceof Error ? err.message : String(err)}`);
      process.exit(1);
    }

    if (directory) {
      const details = library.getDirectoryDetails(directory);
      if (
        !details.description &&
        details.subdirectories.size === 0 &&
        details.tables.size === 0
      ) {
        console.error(`No content found in directory: ${directory}`);
        process.exit(1);
      }

      if (details.description) {
        console.log(`Directory: ${directory}`);
        console.log(`  ${details.description}`);
        console.log();
      }

      if (details.subdirectories.size > 0) {
        console.log("Subdirectories:");
        for (const [subdir, desc] of [
          ...details.subdirectories.entries(),
        ].sort()) {
          console.log(`  ${subdir}: ${desc}`);
        }
        console.log();
      }

      if (details.tables.size > 0) {
        console.log("Tables:");
        for (const [tableName, desc] of [...details.tables.entries()].sort()) {
          if (library.isDiscoverable(tableName)) {
            console.log(`  ${tableName}: ${desc}`);
          }
        }
      }
    } else {
      const descriptions = library.getDescriptions();

      console.log("Tables:");
      for (const tableName of [...descriptions.keys()].sort()) {
        if (library.isDiscoverable(tableName)) {
          console.log(`  ${tableName}: ${descriptions.get(tableName)}`);
        }
      }
    }
  });

cli.help();
cli.version("0.1.0");

// Default mode: if first arg is not a known command, treat as roll expression
const knownCommands = [
  "roll",
  "pick",
  "list",
  "--help",
  "--version",
  "-h",
  "-v",
];
const args = process.argv.slice(2);
if (args.length > 0 && !knownCommands.includes(args[0]!)) {
  args.unshift("roll");
}

cli.parse(["node", "roller", ...args], { run: true });
