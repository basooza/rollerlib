import { Library } from "./library";
import { parseExpression } from "./expression";

export type ValidationErrorKind =
  | "collision"
  | "missing_reference"
  | "manifest_mismatch"
  | "missing_description";

export interface ValidationError {
  kind: ValidationErrorKind;
  location: string;
  details: string;
  sourceReference?: string;
  resolvedReference?: string;
}

export class ValidationReport {
  errors: ValidationError[] = [];
  warnings: ValidationError[] = [];

  addError(error: ValidationError): void {
    this.errors.push(error);
  }

  addWarning(warning: ValidationError): void {
    this.warnings.push(warning);
  }

  hasErrors(): boolean {
    return this.errors.length > 0;
  }

  hasWarnings(): boolean {
    return this.warnings.length > 0;
  }

  printReport(): void {
    if (this.warnings.length > 0) {
      console.error(`\n=== Validation Warnings (${this.warnings.length}) ===`);
      for (const warning of this.warnings) {
        console.error(`  WARNING: [${warning.kind}] ${warning.location}: ${warning.details}`);
      }
    }
    if (this.errors.length > 0) {
      console.error(`\n=== Validation Errors (${this.errors.length}) ===`);
      for (const error of this.errors) {
        let msg = `  ERROR: [${error.kind}] ${error.location}: ${error.details}`;
        if (error.sourceReference && error.resolvedReference) {
          msg += ` ('${error.sourceReference}' -> '${error.resolvedReference}')`;
        } else if (error.sourceReference) {
          msg += ` ('${error.sourceReference}')`;
        }
        console.error(msg);
      }
    }
  }
}

export class ValidationException extends Error {
  report: ValidationReport;
  constructor(report: ValidationReport) {
    super(`Validation failed with ${report.errors.length} error(s)`);
    this.report = report;
  }
}

export function validate(library: Library, exitOnError = true): ValidationReport {
  const report = new ValidationReport();

  validateDescriptions(library, report);
  validateExpressions(library, report);

  if (report.hasErrors()) {
    report.printReport();
    if (exitOnError) {
      process.exit(1);
    }
    throw new ValidationException(report);
  }

  if (report.hasWarnings()) {
    report.printReport();
  }

  return report;
}

function validateDescriptions(library: Library, report: ValidationReport): void {
  const allNames = library.getAllNames();
  const descriptions = library.getDescriptions();

  for (const name of allNames) {
    if (!descriptions.has(name) || !descriptions.get(name)) {
      report.addWarning({
        kind: "missing_description",
        location: name,
        details: "Table/template has no description in MANIFEST.json",
      });
    }
  }
}

function validateExpressions(library: Library, report: ValidationReport): void {
  const allRefTargets = library.getAllNames();
  const allExpressions = library.getAllExpressionStrings();

  for (const [name, expressions] of allExpressions) {
    for (const expressionStr of expressions) {
      const location = library.isTemplate(name) ? `template:${name}` : name;
      const parts = parseExpression(expressionStr, name);

      for (const part of parts) {
        if (part.tableReference) {
          const resolvedRef = library.resolve(part.tableReference, name);
          if (!allRefTargets.has(resolvedRef)) {
            report.addError({
              kind: "missing_reference",
              location,
              details: "Invalid table/template reference",
              sourceReference: part.tableReference,
              resolvedReference: resolvedRef,
            });
          }
        }
      }
    }
  }
}