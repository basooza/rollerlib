import { readFileSync } from "node:fs";
import { join } from "node:path";
import { generateText } from "ai";
import type { EvaluationResult } from "./core/evaluate";
import { extractObjects, formatPretty } from "./core/evaluate";
import { createOpenRouter } from '@openrouter/ai-sdk-provider';

export function buildPromptVariables(
  result: EvaluationResult,
): Record<string, string> {
  const variables: Record<string, string> = {
    RESULT_FIRST_LINE: formatPretty(result).split("\n")[0] ?? "",
  };

  for (const obj of extractObjects(result)) {
    for (const [fieldName, fieldValue] of Object.entries(obj.fields)) {
      variables[`${obj.kind}#${fieldName}`] = fieldValue;
    }
  }

  return variables;
}

export function populatePromptVariables(
  prompt: string,
  variables: Record<string, string>,
): string {
  for (const [key, value] of Object.entries(variables)) {
    prompt = prompt.replaceAll(`{${key}}`, value);
  }
  return prompt;
}

export function loadPromptTemplate(promptFile: string): string {
  // First try to load as a direct path
  try {
    return readFileSync(promptFile, "utf-8");
  } catch {
    // Fallback to prompts/ directory
    const promptPath = join("prompts", `${promptFile}.txt`);
    try {
      return readFileSync(promptPath, "utf-8");
    } catch {
      throw new Error(`Could not load prompt template '${promptFile}' from prompts/ directory or as a direct file path.`);
    }
  }
}

export async function generateAICompletion(
  result: EvaluationResult,
  promptTemplateName: string,
  model: string
): Promise<string> {
  const variables = buildPromptVariables(result);
  const promptTemplate = loadPromptTemplate(promptTemplateName);
  const populated = populatePromptVariables(promptTemplate, variables);

  const openrouter = createOpenRouter({
    apiKey: process.env.OPENROUTER_API_KEY,
  });

  const { text } = await generateText({
    model: openrouter.chat(model),
    system: "You are an expert worldbuilder and TTRPG designer.",
    prompt: populated,
  });

  return text;
}