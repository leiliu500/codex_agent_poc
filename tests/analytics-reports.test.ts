import test from "node:test";
import assert from "node:assert/strict";
import { AnalyticsProcessor } from "../src/agentic-system/analytics";
import { ReportPublisher } from "../src/agentic-system/reports";

test("analytics marks simulated results partial", () => {
  const result = new AnalyticsProcessor().process({
    correlationId: "corr-1",
    domainId: "edd",
    useCaseId: "eddSummaryReport",
    useCaseName: "eddSummaryReport",
    taskResults: [
      {
        operationId: "eddSummaryReport",
        status: "SIMULATED",
        warnings: ["EDD_API_BASE_URL is not configured"],
        durationMs: 3
      }
    ]
  });

  assert.equal(result.status, "partial");
  assert.equal(result.metrics.taskCount, 1);
  assert.deepEqual(result.dataQuality.simulatedOperations, ["eddSummaryReport"]);
});

test("report publisher returns inline markdown report", async () => {
  const published = await new ReportPublisher().publish({
    correlationId: "corr-1",
    domainId: "xshipReport",
    useCaseId: "XShipFee",
    useCaseName: "XShipFee",
    status: "complete",
    metrics: { taskCount: 3 },
    findings: ["All tasks completed without warnings."],
    dataQuality: {
      warnings: [],
      failedOperations: [],
      simulatedOperations: []
    },
    rawResults: []
  });

  assert.equal((published.delivery as { mode: string }).mode, "inline");
  assert.equal((published.report as { format: string }).format, "markdown");
  assert.match((published.report as { content: string }).content, /# XShipFee/);
});
