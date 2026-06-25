import { actionGroupResponse, parseActionGroupEvent } from "../agentic-system/bedrock-event";
import { Catalog, isRecord } from "../agentic-system/catalog";
import { TaskDispatcher } from "../agentic-system/dispatcher";

export async function handler(event: unknown): Promise<unknown> {
  const request = parseActionGroupEvent(isRecord(event) ? event : {});
  const result = await new TaskDispatcher(Catalog.load()).dispatch(request);
  return actionGroupResponse(request, result, result.status === "FAILED" ? 500 : 200);
}
