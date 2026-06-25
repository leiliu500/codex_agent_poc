import { AnalyticsProcessor } from "../agentic-system/analytics";
import { parseFlowLambdaInput } from "../agentic-system/bedrock-event";
import { isRecord } from "../agentic-system/catalog";
import { ReportPublisher } from "../agentic-system/reports";

export async function handler(event: unknown): Promise<unknown> {
  const input = parseFlowLambdaInput(isRecord(event) ? event : {});
  const analyticsResult = new AnalyticsProcessor().process(input);
  return new ReportPublisher().publish(analyticsResult);
}
