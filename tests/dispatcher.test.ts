import test from "node:test";
import assert from "node:assert/strict";
import * as path from "node:path";
import { actionGroupResponse, parseActionGroupEvent } from "../src/agentic-system/bedrock-event";
import { Catalog } from "../src/agentic-system/catalog";
import { DomainApiClient, TaskDispatcher } from "../src/agentic-system/dispatcher";
import { JsonObject, TaskResult, UseCase } from "../src/agentic-system/types";

const catalog = Catalog.load(path.join(process.cwd(), "config", "use_cases.json"));

class FakeApiClient implements DomainApiClient {
  readonly operations: string[] = [];

  async invoke(useCase: UseCase, operationId: string, payload: JsonObject, correlationId: string): Promise<TaskResult> {
    this.operations.push(operationId);
    return {
      domainId: useCase.domainId,
      useCaseId: useCase.id,
      operationId,
      apiPath: useCase.apiPath,
      status: "SUCCEEDED",
      data: { operationId, correlationId, payloadUseCaseId: payload.useCaseId },
      warnings: [],
      startedAt: "2026-06-25T00:00:00.000Z",
      endedAt: "2026-06-25T00:00:00.000Z",
      durationMs: 1
    };
  }
}

test("dispatches orchestration steps in catalog order", async () => {
  const client = new FakeApiClient();
  const dispatcher = new TaskDispatcher(catalog, client);
  const request = parseActionGroupEvent({
    actionGroup: "EddActions",
    apiPath: "/edd/summary/export",
    httpMethod: "post",
    sessionId: "session-1",
    requestBody: {
      content: {
        "application/json": {
          properties: [
            { name: "requester", type: "object", value: "{\"userId\":\"u-1\"}" },
            { name: "period", type: "string", value: "2026-Q1" },
            { name: "format", type: "string", value: "csv" }
          ]
        }
      }
    }
  });

  const result = await dispatcher.dispatch(request);

  assert.equal(result.status, "SUCCEEDED");
  assert.equal(result.useCaseId, "eddExportSummaryReport");
  assert.deepEqual(client.operations, ["eddSummaryReport", "eddExportSummaryReport"]);
});

test("builds Bedrock action group response shape", () => {
  const request = parseActionGroupEvent({
    actionGroup: "RelationshipActions",
    apiPath: "/relationship/xshi-file/aba",
    httpMethod: "post",
    sessionId: "session-1"
  });

  const response = actionGroupResponse(request, { status: "ok" });

  assert.equal(response.messageVersion, "1.0");
  assert.equal((response.response as { actionGroup: string }).actionGroup, "RelationshipActions");
  assert.ok((response.response as { responseBody: Record<string, unknown> }).responseBody["application/json"]);
});
