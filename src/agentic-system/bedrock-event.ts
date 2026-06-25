import { ActionRequest, JsonObject } from "./types";
import { isRecord } from "./catalog";

interface BedrockParameter {
  name?: string;
  type?: string;
  value?: unknown;
}

export function parseActionGroupEvent(event: JsonObject): ActionRequest {
  const payload = {
    ...parametersToObject(asArray(event.parameters)),
    ...requestBodyToObject(event.requestBody)
  };
  const sessionAttributes = stringRecord(event.sessionAttributes);
  const correlationId =
    stringValue(payload.correlationId) ??
    sessionAttributes.correlationId ??
    stringValue(event.sessionId) ??
    "unknown-correlation";

  return {
    actionGroup: stringValue(event.actionGroup) ?? "",
    apiPath: stringValue(event.apiPath) ?? "",
    httpMethod: (stringValue(event.httpMethod) ?? "POST").toUpperCase(),
    payload,
    sessionId: stringValue(event.sessionId),
    inputText: stringValue(event.inputText),
    sessionAttributes,
    promptSessionAttributes: stringRecord(event.promptSessionAttributes),
    correlationId
  };
}

export function actionGroupResponse(request: ActionRequest, body: unknown, statusCode = 200): JsonObject {
  return {
    messageVersion: "1.0",
    response: {
      actionGroup: request.actionGroup,
      apiPath: request.apiPath,
      httpMethod: request.httpMethod.toLowerCase(),
      httpStatusCode: statusCode,
      responseBody: {
        "application/json": {
          body: JSON.stringify(body)
        }
      }
    },
    sessionAttributes: request.sessionAttributes,
    promptSessionAttributes: request.promptSessionAttributes
  };
}

export function parseFlowLambdaInput(event: JsonObject): unknown {
  const node = event.node;
  if (isRecord(node) && Array.isArray(node.inputs) && node.inputs.length > 0) {
    const firstInput = node.inputs[0];
    if (isRecord(firstInput) && "value" in firstInput) {
      return firstInput.value;
    }
  }
  return event;
}

function parametersToObject(parameters: unknown[]): JsonObject {
  const parsed: JsonObject = {};
  for (const item of parameters) {
    if (!isRecord(item)) {
      continue;
    }
    const parameter = item as BedrockParameter;
    if (!parameter.name) {
      continue;
    }
    parsed[parameter.name] = coerceValue(parameter.value, parameter.type);
  }
  return parsed;
}

function requestBodyToObject(requestBody: unknown): JsonObject {
  if (!isRecord(requestBody) || !isRecord(requestBody.content)) {
    return {};
  }
  const jsonMedia = requestBody.content["application/json"];
  const media = isRecord(jsonMedia) ? jsonMedia : Object.values(requestBody.content).find(isRecord);
  if (!isRecord(media)) {
    return {};
  }

  if ("body" in media) {
    if (typeof media.body === "string") {
      try {
        return JSON.parse(media.body) as JsonObject;
      } catch {
        return { body: media.body };
      }
    }
    if (isRecord(media.body)) {
      return media.body;
    }
  }

  if (Array.isArray(media.properties)) {
    return parametersToObject(media.properties);
  }
  if (isRecord(media.properties)) {
    return media.properties;
  }
  return {};
}

function coerceValue(value: unknown, valueType?: string): unknown {
  if (valueType === "number") {
    const parsed = Number(value);
    return Number.isNaN(parsed) ? value : parsed;
  }
  if (valueType === "integer") {
    const parsed = Number.parseInt(String(value), 10);
    return Number.isNaN(parsed) ? value : parsed;
  }
  if (valueType === "boolean") {
    return typeof value === "boolean" ? value : String(value).toLowerCase() === "true";
  }
  if (typeof value === "string" && ["{", "["].includes(value.charAt(0))) {
    try {
      return JSON.parse(value) as unknown;
    } catch {
      return value;
    }
  }
  return value;
}

function asArray(value: unknown): unknown[] {
  return Array.isArray(value) ? value : [];
}

function stringValue(value: unknown): string | undefined {
  return typeof value === "string" && value.length > 0 ? value : undefined;
}

function stringRecord(value: unknown): Record<string, string> {
  if (!isRecord(value)) {
    return {};
  }
  return Object.fromEntries(Object.entries(value).map(([key, item]) => [key, String(item)]));
}
