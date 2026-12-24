class ApiMetricsStore {
  private requestCount = 0;
  private errorCount = 0;
  private totalLatencyMs = 0;
  private aiRequestsTotal = 0;
  private aiFallbackCount = 0;
  private aiTokensTotal = 0;
  private toolCalls = { success: 0, blocked: 0, error: 0 };

  recordHttpRequest(statusCode: number, durationMs: number) {
    this.requestCount += 1;
    this.totalLatencyMs += durationMs;
    if (statusCode >= 500) {
      this.errorCount += 1;
    }
  }

  recordAIRequest(fallbackUsed: boolean, tokensUsed: number) {
    this.aiRequestsTotal += 1;
    if (fallbackUsed) {
      this.aiFallbackCount += 1;
    }
    this.aiTokensTotal += tokensUsed;
  }

  recordToolCall(outcome: "success" | "blocked" | "error") {
    this.toolCalls[outcome] += 1;
  }

  snapshot() {
    const avgLatencyMs =
      this.requestCount > 0
        ? Number((this.totalLatencyMs / this.requestCount).toFixed(2))
        : 0;
    const aiFallbackRatePercent =
      this.aiRequestsTotal > 0
        ? Number(((this.aiFallbackCount / this.aiRequestsTotal) * 100).toFixed(2))
        : 0;

    return {
      requestCount: this.requestCount,
      errorCount: this.errorCount,
      avgLatencyMs,
      aiRequestsTotal: this.aiRequestsTotal,
      aiFallbackCount: this.aiFallbackCount,
      aiFallbackRatePercent,
      aiTokensTotal: this.aiTokensTotal,
      toolCalls: { ...this.toolCalls },
    };
  }
}

export const apiMetrics = new ApiMetricsStore();
