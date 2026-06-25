import { AnalyticsResult, DispatchResult, JsonObject, TaskResult } from "./types";

export class AnalyticsProcessor {
  process(payload: unknown): AnalyticsResult {
    const taskBundle = coercePayload(payload);
    const taskResults = normalizeTaskResults(taskBundle.taskResults ?? taskBundle.task_results);
    const warnings = taskResults.flatMap((result) => result.warnings);
    const failed = taskResults.filter((result) => result.status === "FAILED");
    const simulated = taskResults.filter((result) => result.status === "SIMULATED");

    return {
      correlationId: stringValue(taskBundle.correlationId ?? taskBundle.correlation_id),
      domainId: stringValue(taskBundle.domainId ?? taskBundle.domain_id),
      useCaseId: stringValue(taskBundle.useCaseId ?? taskBundle.use_case_id),
      useCaseName: stringValue(taskBundle.useCaseName ?? taskBundle.use_case_name),
      status: failed.length > 0 ? "failed" : simulated.length > 0 || warnings.length > 0 ? "partial" : "complete",
      metrics: {
        taskCount: taskResults.length,
        successfulTaskCount: taskResults.filter((result) => result.status === "SUCCEEDED").length,
        failedTaskCount: failed.length,
        simulatedTaskCount: simulated.length,
        warningCount: warnings.length,
        totalDurationMs: taskResults.reduce((total, result) => total + result.durationMs, 0)
      },
      findings: findings(taskBundle, taskResults, warnings, failed, simulated),
      dataQuality: {
        warnings,
        failedOperations: failed.map((result) => result.operationId),
        simulatedOperations: simulated.map((result) => result.operationId)
      },
      rawResults: taskResults
    };
  }
}

export function coercePayload(payload: unknown): JsonObject {
  if (typeof payload === "string") {
    try {
      return JSON.parse(payload) as JsonObject;
    } catch {
      return { rawResponse: payload, taskResults: [] };
    }
  }
  if (typeof payload === "object" && payload !== null && !Array.isArray(payload)) {
    const record = payload as JsonObject;
    if (typeof record.agentResponse === "string") {
      return coercePayload(record.agentResponse);
    }
    return record;
  }
  return { taskResults: [] };
}

function normalizeTaskResults(value: unknown): TaskResult[] {
  return Array.isArray(value) ? (value as TaskResult[]) : [];
}

function findings(
  taskBundle: JsonObject,
  taskResults: TaskResult[],
  warnings: string[],
  failed: TaskResult[],
  simulated: TaskResult[]
): string[] {
  const useCase = stringValue(taskBundle.useCaseName ?? taskBundle.use_case_name) ?? "requested use case";
  const result = [`Processed ${taskResults.length} task result(s) for ${useCase}.`];
  if (failed.length > 0) {
    result.push(`${failed.length} task(s) failed and require retry or investigation.`);
  }
  if (simulated.length > 0) {
    result.push("One or more domain API endpoints are not configured; simulated task results were returned.");
  }
  if (warnings.length > 0) {
    result.push(`${warnings.length} warning(s) were produced during execution.`);
  }
  if (failed.length === 0 && simulated.length === 0 && warnings.length === 0) {
    result.push("All tasks completed without warnings.");
  }
  return result;
}

function stringValue(value: unknown): string | undefined {
  return typeof value === "string" ? value : undefined;
}
