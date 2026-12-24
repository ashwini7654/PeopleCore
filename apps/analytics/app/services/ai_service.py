import asyncio
import json
import logging
import os
import time
import uuid
from dataclasses import dataclass
from typing import Dict, List, Protocol, Tuple

import httpx

from app.models.schemas import AIQueryRequest, AIQueryResponse, EvidenceCitation
from app.services.analytics_service import load_workforce_data
from app.services.metrics_service import metrics_store

logger = logging.getLogger("peoplecore.analytics.ai")


@dataclass
class ProviderResult:
    answer: str
    confidence: float
    provider_name: str
    tokens_used: int


class AIProvider(Protocol):
    async def generate(
        self,
        question: str,
        evidence: List[EvidenceCitation],
        simulate_failure: bool = False,
        simulate_timeout: bool = False,
    ) -> ProviderResult: ...


class MockAIProvider:
    async def generate(
        self,
        question: str,
        evidence: List[EvidenceCitation],
        simulate_failure: bool = False,
        simulate_timeout: bool = False,
    ) -> ProviderResult:
        if simulate_timeout:
            await asyncio.sleep(0.5)
        if simulate_failure:
            raise RuntimeError("Simulated AI provider failure")

        if evidence:
            top = evidence[0]
            answer = f"Based on {top.title} ({top.section}): {top.excerpt}"
            confidence = 0.88
        else:
            answer = (
                "No matching policy document was found for your role. "
                "Try asking about leave entitlements, payroll schedules, or attrition formulas."
            )
            confidence = 0.45

        tokens = max(24, len(question.split()) * 2 + len(answer.split()) * 2)
        return ProviderResult(
            answer=answer,
            confidence=confidence,
            provider_name="peoplecore-mock-v1",
            tokens_used=tokens,
        )


class OpenAICompatibleProvider:
    def __init__(self, base_url: str, api_key: str, model: str) -> None:
        self.base_url = base_url.rstrip("/")
        self.api_key = api_key
        self.model = model

    async def generate(
        self,
        question: str,
        evidence: List[EvidenceCitation],
        simulate_failure: bool = False,
        simulate_timeout: bool = False,
    ) -> ProviderResult:
        if simulate_failure or not self.api_key:
            raise RuntimeError("OpenAI-compatible provider unavailable or missing API key")
        if simulate_timeout:
            await asyncio.sleep(0.5)

        context_str = "\n".join(f"- [{e.title}] {e.excerpt}" for e in evidence)
        async with httpx.AsyncClient(timeout=5.0) as client:
            resp = await client.post(
                f"{self.base_url}/chat/completions",
                headers={"Authorization": f"Bearer {self.api_key}"},
                json={
                    "model": self.model,
                    "temperature": 0.2,
                    "max_tokens": 300,
                    "messages": [
                        {
                            "role": "system",
                            "content": f"Answer concisely using this HR context:\n{context_str}",
                        },
                        {"role": "user", "content": question},
                    ],
                },
            )
            resp.raise_for_status()
            payload = resp.json()
            text = payload["choices"][0]["message"]["content"]
            tokens = int(payload.get("usage", {}).get("total_tokens", 100))
            return ProviderResult(
                answer=text,
                confidence=0.9,
                provider_name=self.model,
                tokens_used=tokens,
            )


class RateLimitError(Exception):
    pass


class AIService:
    def __init__(
        self,
        provider: AIProvider | None = None,
        max_concurrency: int = 8,
        timeout_seconds: float = 0.2,
        max_retries: int = 1,
        rate_limit_max: int = 15,
        rate_limit_window_s: int = 60,
    ) -> None:
        self.provider: AIProvider = provider or self._build_default_provider()
        self.fallback_provider = MockAIProvider()
        self.semaphore = asyncio.Semaphore(max_concurrency)
        self.timeout_seconds = timeout_seconds
        self.max_retries = max_retries
        self.rate_limit_max = rate_limit_max
        self.rate_limit_window_s = rate_limit_window_s
        self._buckets: Dict[str, Tuple[int, float]] = {}

    def _build_default_provider(self) -> AIProvider:
        mode = os.getenv("AI_PROVIDER", "mock").lower()
        if mode == "openai":
            return OpenAICompatibleProvider(
                base_url=os.getenv("AI_BASE_URL", "https://api.openai.com/v1"),
                api_key=os.getenv("AI_API_KEY", ""),
                model=os.getenv("AI_MODEL", "gpt-4o-mini"),
            )
        return MockAIProvider()

    def reset_rate_limits(self) -> None:
        self._buckets.clear()

    def _check_rate_limit(self, user_id: str) -> None:
        now = time.monotonic()
        count, reset_at = self._buckets.get(user_id, (0, now + self.rate_limit_window_s))
        if now >= reset_at:
            self._buckets[user_id] = (1, now + self.rate_limit_window_s)
            return
        if count >= self.rate_limit_max:
            raise RateLimitError("Too many AI queries. Please try again shortly.")
        self._buckets[user_id] = (count + 1, reset_at)

    def retrieve_evidence(self, question: str, role: str) -> List[EvidenceCitation]:
        data = load_workforce_data()
        q_tokens = {t for t in question.lower().split() if len(t) > 2}
        scored: List[Tuple[int, EvidenceCitation]] = []

        for item in data.get("knowledge_base", []):
            if role not in item.get("allowed_roles", []):
                continue
            haystack = f"{item['title']} {item['section']} {item['content']}".lower()
            overlap = sum(1 for tok in q_tokens if tok in haystack)
            if overlap > 0:
                scored.append(
                    (
                        overlap,
                        EvidenceCitation(
                            source_id=item["source_id"],
                            title=item["title"],
                            section=item["section"],
                            excerpt=item["content"],
                        ),
                    )
                )

        scored.sort(key=lambda pair: pair[0], reverse=True)
        return [pair[1] for pair in scored[:3]]

    async def query(self, req: AIQueryRequest, correlation_id: str | None = None) -> AIQueryResponse:
        corr_id = correlation_id or str(uuid.uuid4())
        self._check_rate_limit(req.user_id)

        started = time.perf_counter()
        evidence = self.retrieve_evidence(req.question, req.role)
        fallback_used = False
        result: ProviderResult | None = None

        async with self.semaphore:
            for attempt in range(self.max_retries + 1):
                try:
                    result = await asyncio.wait_for(
                        self.provider.generate(
                            req.question,
                            evidence,
                            simulate_failure=req.simulate_failure,
                            simulate_timeout=req.simulate_timeout,
                        ),
                        timeout=self.timeout_seconds,
                    )
                    break
                except Exception:
                    if attempt < self.max_retries:
                        await asyncio.sleep(0.02 * (attempt + 1))

            if result is None:
                fallback_used = True
                result = await self.fallback_provider.generate(req.question, evidence)

        latency_ms = round((time.perf_counter() - started) * 1000, 2)
        metrics_store.record_ai(fallback_used=fallback_used, tokens_used=result.tokens_used)

        logger.info(
            json.dumps(
                {
                    "event": "ai_query",
                    "correlation_id": corr_id,
                    "latency_ms": latency_ms,
                    "model": result.provider_name,
                    "fallback_used": fallback_used,
                    "tokens_used": result.tokens_used,
                }
            )
        )

        return AIQueryResponse(
            answer=result.answer,
            confidence=result.confidence,
            evidence=evidence,
            is_verified_fact=False,
            provider=result.provider_name,
            latency_ms=latency_ms,
            fallback_used=fallback_used,
            correlation_id=corr_id,
            tokens_used=result.tokens_used,
        )


ai_service_singleton = AIService()


def get_ai_service() -> AIService:
    return ai_service_singleton
