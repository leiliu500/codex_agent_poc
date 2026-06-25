import { parseFlowLambdaInput } from "../agentic-system/bedrock-event";
import { isRecord } from "../agentic-system/catalog";
import { routeUserRequest } from "../agentic-system/router";

export async function handler(event: unknown): Promise<unknown> {
  const request = parseFlowLambdaInput(isRecord(event) ? event : {});
  if (!isRecord(request)) {
    throw new Error("Router Lambda expected an object request");
  }
  return routeUserRequest(request);
}
