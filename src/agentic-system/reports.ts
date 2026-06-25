import { AnalyticsResult, JsonObject } from "./types";

export class ReportRenderer {
  render(analyticsResult: AnalyticsResult): JsonObject {
    const title = analyticsResult.useCaseName ?? analyticsResult.useCaseId ?? "Report";
    const lines = [
      `# ${title}`,
      "",
      `- Status: ${analyticsResult.status}`,
      `- Domain: ${analyticsResult.domainId ?? "unknown"}`,
      `- Use case: ${analyticsResult.useCaseId ?? "unknown"}`,
      `- Correlation ID: ${analyticsResult.correlationId ?? "unknown"}`,
      "",
      "## Findings",
      ...analyticsResult.findings.map((finding) => `- ${finding}`),
      "",
      "## Metrics",
      ...Object.entries(analyticsResult.metrics).map(([key, value]) => `- ${key}: ${value}`)
    ];

    if (analyticsResult.dataQuality.warnings.length > 0) {
      lines.push("", "## Data Quality Warnings");
      lines.push(...analyticsResult.dataQuality.warnings.map((warning) => `- ${warning}`));
    }

    return {
      format: "markdown",
      content: lines.join("\n"),
      generatedAt: new Date().toISOString()
    };
  }
}

export class ReportPublisher {
  constructor(private readonly renderer = new ReportRenderer()) {}

  async publish(analyticsResult: AnalyticsResult): Promise<JsonObject> {
    const report = this.renderer.render(analyticsResult);
    const callbackUrl = process.env.REPORT_CALLBACK_URL;
    if (callbackUrl) {
      await this.postCallback(callbackUrl, analyticsResult, report);
    }

    return {
      correlationId: analyticsResult.correlationId,
      domainId: analyticsResult.domainId,
      useCaseId: analyticsResult.useCaseId,
      status: analyticsResult.status,
      delivery: {
        mode: callbackUrl ? "callback" : "inline",
        target: callbackUrl ?? "flow-response",
        deliveredAt: new Date().toISOString()
      },
      report,
      analytics: analyticsResult
    };
  }

  private async postCallback(callbackUrl: string, analyticsResult: AnalyticsResult, report: JsonObject): Promise<void> {
    const response = await fetch(callbackUrl, {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ analytics: analyticsResult, report })
    });
    if (!response.ok) {
      throw new Error(`Report callback failed with HTTP ${response.status}`);
    }
  }
}
