import { randomUUID } from "node:crypto";
import { Catalog, isRecord } from "./catalog";
import { JsonObject } from "./types";

export function routeUserRequest(request: JsonObject, catalog = Catalog.load()): JsonObject {
  const question = extractQuestion(request);
  const correlationId = String(request.correlationId ?? randomUUID());
  const decision = catalog.classify(question, request);
  const routing = catalog.toRoutingPayload(decision);

  const sessionAttributes: Record<string, string> = {
    correlationId,
    domainId: routing.domainId,
    useCaseId: routing.useCaseId,
    orchestrationRequired: String(routing.orchestrationRequired),
    routing: JSON.stringify(routing)
  };

  if (isRecord(request.requester)) {
    sessionAttributes.requester = JSON.stringify(request.requester);
  }

  return {
    correlationId,
    routing,
    agentPrompt: buildAgentPrompt(question, request, routing),
    sessionAttributes,
    requiresUserInput: routing.missingParameters.length > 0
  };
}

function extractQuestion(request: JsonObject): string {
  for (const key of ["question", "prompt", "inputText", "text"]) {
    const value = request[key];
    if (typeof value === "string" && value.trim()) {
      return value;
    }
  }
  throw new Error("Request must include question, prompt, inputText, or text");
}

function buildAgentPrompt(question: string, request: JsonObject, routing: JsonObject): string {
  return [
    "Execute the selected business use case.",
    `User question: ${question}`,
    `Domain: ${routing.domainName} (${routing.domainId})`,
    `Use case: ${routing.useCaseName} (${routing.useCaseId})`,
    `Operation: ${routing.operationId} ${routing.method} ${routing.apiPath}`,
    `Orchestration required: ${routing.orchestrationRequired}`,
    `Orchestration steps: ${Array.isArray(routing.orchestrationSteps) ? routing.orchestrationSteps.join(", ") : ""}`,
    `Missing parameters: ${
      Array.isArray(routing.missingParameters) && routing.missingParameters.length > 0
        ? routing.missingParameters.join(", ")
        : "none"
    }`,
    "Request payload JSON:",
    JSON.stringify(request)
  ].join("\n");
}
