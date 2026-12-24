from dataclasses import dataclass, field
from typing import Dict


@dataclass
class MetricsStore:
    total_requests: int = 0
    ai_requests: int = 0
    ai_fallback_count: int = 0
    total_latency_ms: float = 0.0
    total_tokens_used: int = 0
    endpoint_counts: Dict[str, int] = field(default_factory=dict)

    def record_request(self, endpoint: str, latency_ms: float) -> None:
        self.total_requests += 1
        self.total_latency_ms += latency_ms
        self.endpoint_counts[endpoint] = self.endpoint_counts.get(endpoint, 0) + 1

    def record_ai(self, fallback_used: bool, tokens_used: int) -> None:
        self.ai_requests += 1
        if fallback_used:
            self.ai_fallback_count += 1
        self.total_tokens_used += tokens_used

    def snapshot(self) -> Dict[str, object]:
        avg_latency = (
            round(self.total_latency_ms / self.total_requests, 2)
            if self.total_requests > 0
            else 0.0
        )
        fallback_rate = (
            round((self.ai_fallback_count / self.ai_requests) * 100, 2)
            if self.ai_requests > 0
            else 0.0
        )
        return {
            "total_requests": self.total_requests,
            "avg_latency_ms": avg_latency,
            "ai_requests": self.ai_requests,
            "ai_fallback_count": self.ai_fallback_count,
            "ai_fallback_rate_percent": fallback_rate,
            "total_tokens_used": self.total_tokens_used,
            "endpoint_counts": dict(self.endpoint_counts),
        }

    def reset(self) -> None:
        self.total_requests = 0
        self.ai_requests = 0
        self.ai_fallback_count = 0
        self.total_latency_ms = 0.0
        self.total_tokens_used = 0
        self.endpoint_counts.clear()


metrics_store = MetricsStore()
