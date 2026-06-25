export type JsonObject = Record<string, unknown>;

export interface UseCase {
  domainId: string;
  domainName: string;
  domainAgent: string;
  id: string;
  name: string;
  description: string;
  keywords: string[];
  requiredParameters: string[];
  optionalParameters: string[];
  operationId: string;
  apiPath: string;
  method: string;
  analyticsProfile: string;
  reportTemplate: string;
  orchestrationRequired: boolean;
  orchestrationSteps: string[];
}

export interface RoutingDecision {
  useCase: UseCase;
  confidence: number;
  missingParameters: string[];
}

export interface RoutingPayload {
  domainId: string;
  domainName: string;
  domainAgent: string;
  useCaseId: string;
  useCaseName: string;
  operationId: string;
  apiPath: string;
  method: string;
  confidence: number;
  missingParameters: string[];
  orchestrationRequired: boolean;
  orchestrationSteps: string[];
  analyticsProfile: string;
  reportTemplate: string;
}

export interface ActionRequest {
  actionGroup: string;
  apiPath: string;
  httpMethod: string;
  payload: JsonObject;
  sessionId?: string;
  inputText?: string;
  sessionAttributes: Record<string, string>;
  promptSessionAttributes: Record<string, string>;
  correlationId: string;
}

export interface TaskResult {
  domainId: string;
  useCaseId: string;
  operationId: string;
  apiPath: string;
  status: "SUCCEEDED" | "FAILED" | "SIMULATED" | "CONFIGURATION_REQUIRED";
  data: JsonObject;
  warnings: string[];
  startedAt: string;
  endedAt: string;
  durationMs: number;
}

export interface DispatchResult {
  correlationId: string;
  domainId: string;
  useCaseId: string;
  useCaseName: string;
  orchestrationRequired: boolean;
  orchestrationSteps: string[];
  taskResults: TaskResult[];
  status: "SUCCEEDED" | "FAILED" | "PARTIAL";
}

export interface AnalyticsResult {
  correlationId?: string;
  domainId?: string;
  useCaseId?: string;
  useCaseName?: string;
  status: "complete" | "partial" | "failed";
  metrics: Record<string, number>;
  findings: string[];
  dataQuality: {
    warnings: string[];
    failedOperations: string[];
    simulatedOperations: string[];
  };
  rawResults: TaskResult[];
}
