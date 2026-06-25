import { Catalog } from "./catalog";
import { ActionRequest, DispatchResult, JsonObject, TaskResult, UseCase } from "./types";

const DOMAIN_ENDPOINT_ENV: Record<string, string> = {
  edd: "EDD_API_BASE_URL",
  xshipReport: "XSHIP_REPORT_API_BASE_URL",
  xshipDownload: "XSHIP_DOWNLOAD_API_BASE_URL",
  relationship: "RELATIONSHIP_API_BASE_URL"
};

export interface DomainApiClient {
  invoke(useCase: UseCase, operationId: string, payload: JsonObject, correlationId: string): Promise<TaskResult>;
}

export class HttpDomainApiClient implements DomainApiClient {
  constructor(private readonly timeoutMs = 20_000) {}

  async invoke(useCase: UseCase, operationId: string, payload: JsonObject, correlationId: string): Promise<TaskResult> {
    const startedAt = new Date().toISOString();
    const start = performance.now();
    const endpointEnvVar = DOMAIN_ENDPOINT_ENV[useCase.domainId];
    const endpoint = process.env[endpointEnvVar];
    const allowSimulated = (process.env.ALLOW_SIMULATED_API ?? "true").toLowerCase() === "true";

    if (!endpoint) {
      return taskResult(useCase, operationId, allowSimulated ? "SIMULATED" : "CONFIGURATION_REQUIRED", {
        message: "No domain API endpoint configured. Set the domain base URL environment variable for production.",
        endpointEnvVar,
        requestEcho: redactPayload(payload)
      }, [`${endpointEnvVar} is not configured`], startedAt, start);
    }

    const controller = new AbortController();
    const timeout = setTimeout(() => controller.abort(), this.timeoutMs);
    try {
      const response = await fetch(`${endpoint.replace(/\/$/, "")}${useCase.apiPath}`, {
        method: useCase.method,
        headers: {
          "content-type": "application/json",
          "x-correlation-id": correlationId,
          "x-use-case-id": useCase.id,
          "x-operation-id": operationId
        },
        body: JSON.stringify(payload),
        signal: controller.signal
      });
      const body = await response.text();
      const data = body ? (JSON.parse(body) as JsonObject) : {};
      return taskResult(
        useCase,
        operationId,
        response.ok ? "SUCCEEDED" : "FAILED",
        data,
        warningsFrom(data),
        startedAt,
        start
      );
    } catch (error) {
      return taskResult(
        useCase,
        operationId,
        "FAILED",
        { error: error instanceof Error ? error.message : String(error) },
        ["Domain API request failed"],
        startedAt,
        start
      );
    } finally {
      clearTimeout(timeout);
    }
  }
}

export class TaskDispatcher {
  constructor(
    private readonly catalog: Catalog,
    private readonly apiClient: DomainApiClient = new HttpDomainApiClient()
  ) {}

  async dispatch(request: ActionRequest): Promise<DispatchResult> {
    const useCase = this.catalog.resolveApiPath(request.apiPath);
    const payload: JsonObject = {
      ...request.payload,
      correlationId: request.correlationId,
      domainId: useCase.domainId,
      useCaseId: useCase.id,
      useCaseName: useCase.name
    };

    const taskResults: TaskResult[] = [];
    for (const stepId of useCase.orchestrationSteps) {
      taskResults.push(await this.invokeStep(useCase, stepId, payload, request.correlationId));
    }

    const status = taskResults.some((result) => result.status === "FAILED")
      ? "FAILED"
      : taskResults.some((result) => ["SIMULATED", "CONFIGURATION_REQUIRED"].includes(result.status))
        ? "PARTIAL"
        : "SUCCEEDED";

    return {
      correlationId: request.correlationId,
      domainId: useCase.domainId,
      useCaseId: useCase.id,
      useCaseName: useCase.name,
      orchestrationRequired: useCase.orchestrationRequired,
      orchestrationSteps: useCase.orchestrationSteps,
      taskResults,
      status
    };
  }

  private async invokeStep(
    rootUseCase: UseCase,
    stepId: string,
    payload: JsonObject,
    correlationId: string
  ): Promise<TaskResult> {
    const stepUseCase = resolveStep(this.catalog, rootUseCase, stepId);
    return this.apiClient.invoke(stepUseCase, stepId, {
      ...payload,
      rootUseCaseId: rootUseCase.id,
      stepId,
      operationId: stepUseCase.id === stepId ? stepUseCase.operationId : stepId
    }, correlationId);
  }
}

function resolveStep(catalog: Catalog, rootUseCase: UseCase, stepId: string): UseCase {
  try {
    return catalog.resolveUseCase(stepId);
  } catch {
    return rootUseCase;
  }
}

function taskResult(
  useCase: UseCase,
  operationId: string,
  status: TaskResult["status"],
  data: JsonObject,
  warnings: string[],
  startedAt: string,
  start: number
): TaskResult {
  return {
    domainId: useCase.domainId,
    useCaseId: useCase.id,
    operationId,
    apiPath: useCase.apiPath,
    status,
    data,
    warnings,
    startedAt,
    endedAt: new Date().toISOString(),
    durationMs: Math.round(performance.now() - start)
  };
}

function warningsFrom(data: JsonObject): string[] {
  const warnings = data.warnings;
  if (Array.isArray(warnings)) {
    return warnings.map(String);
  }
  return warnings === undefined ? [] : [String(warnings)];
}

function redactPayload(payload: JsonObject): JsonObject {
  const redacted = { ...payload };
  if (typeof redacted.requester === "object" && redacted.requester !== null && !Array.isArray(redacted.requester)) {
    redacted.requester = Object.fromEntries(
      Object.entries(redacted.requester).filter(
        ([key]) => !["token", "authorization", "secret", "password"].includes(key.toLowerCase())
      )
    );
  }
  return redacted;
}
