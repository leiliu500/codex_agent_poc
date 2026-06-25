import { AnalyticsProcessor } from "../agentic-system/analytics";
import { parseFlowLambdaInput } from "../agentic-system/bedrock-event";
import { isRecord } from "../agentic-system/catalog";

export async function handler(event: unknown): Promise<unknown> {
  return new AnalyticsProcessor().process(parseFlowLambdaInput(isRecord(event) ? event : {}));
}
