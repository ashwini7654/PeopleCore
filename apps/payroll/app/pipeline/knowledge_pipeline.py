import hashlib
import json
import math
import re
from pathlib import Path
from typing import Any, Dict, List, Set

from pydantic import BaseModel, Field, ValidationError

from app.models.schemas import PipelineRunRequest, PipelineRunResponse, ProcessedChunk

DEFAULT_DATASET_PATH = Path(__file__).resolve().parent.parent / "data" / "hr_knowledge_v1.json"


class KnowledgeRecordSchema(BaseModel):
    source_id: str = Field(..., min_length=1)
    title: str = Field(..., min_length=1)
    category: str = Field(..., min_length=1)
    allowed_roles: List[str] = Field(..., min_length=1)
    content: str


def normalize_text(text: str) -> str:
    return re.sub(r"\s+", " ", text).strip()


def compute_content_hash(text: str) -> str:
    return hashlib.sha256(text.encode("utf-8")).hexdigest()


def chunk_text(text: str, chunk_size: int = 300, chunk_overlap: int = 40) -> List[str]:
    if not text:
        return []
    if len(text) <= chunk_size:
        return [text]

    chunks: List[str] = []
    start = 0
    while start < len(text):
        end = min(start + chunk_size, len(text))
        chunks.append(text[start:end].strip())
        if end >= len(text):
            break
        start = max(start + 1, end - chunk_overlap)
    return chunks


def generate_deterministic_embedding(text: str, dimensions: int = 64) -> List[float]:
    vec = [0.0] * dimensions
    tokens = [t for t in re.split(r"[^a-z0-9]+", text.lower()) if t]
    for token in tokens:
        digest = hashlib.sha256(token.encode("utf-8")).digest()
        for i in range(4):
            idx = ((digest[i] << 8) | digest[i + 4]) % dimensions
            vec[idx] += 1.0

    norm = math.sqrt(sum(v * v for v in vec))
    if norm == 0.0:
        vec[0] = 1.0
        return vec
    return [round(v / norm, 6) for v in vec]


def run_knowledge_pipeline(
    request: PipelineRunRequest,
    raw_records_override: List[Dict[str, Any]] | None = None,
) -> PipelineRunResponse:
    if raw_records_override is not None:
        dataset_version = "custom-override"
        raw_records = raw_records_override
    else:
        path = Path(request.dataset_path) if request.dataset_path else DEFAULT_DATASET_PATH
        with path.open("r", encoding="utf-8") as f:
            payload = json.load(f)
        dataset_version = str(payload.get("version", "unknown"))
        raw_records = payload.get("records", [])

    seen_hashes: Set[str] = set()
    chunks_out: List[ProcessedChunk] = []

    valid_processed = 0
    skipped_malformed = 0
    skipped_empty = 0
    deduplicated = 0
    retries_executed = 0
    failed_after_retries = 0
    remaining_simulated_failures = request.simulate_transient_failures

    for raw in raw_records:
        try:
            record = KnowledgeRecordSchema.model_validate(raw)
        except ValidationError:
            skipped_malformed += 1
            continue

        normalized = normalize_text(record.content)
        if not normalized:
            skipped_empty += 1
            continue

        content_hash = compute_content_hash(normalized)
        if content_hash in seen_hashes:
            deduplicated += 1
            continue

        # Bounded idempotent retry for transient embedding/indexing failures
        attempt = 0
        succeeded = False
        record_chunks: List[ProcessedChunk] = []
        while attempt <= request.max_retries:
            try:
                if remaining_simulated_failures > 0:
                    remaining_simulated_failures -= 1
                    raise RuntimeError("Simulated transient throttling error")

                text_slices = chunk_text(
                    normalized,
                    chunk_size=request.chunk_size,
                    chunk_overlap=request.chunk_overlap,
                )
                record_chunks = [
                    ProcessedChunk(
                        chunk_id=f"{record.source_id}::chunk-{idx}",
                        source_id=record.source_id,
                        title=record.title,
                        category=record.category,
                        allowed_roles=record.allowed_roles,
                        content_hash=content_hash,
                        chunk_index=idx,
                        text=slice_text,
                        embedding=generate_deterministic_embedding(slice_text),
                    )
                    for idx, slice_text in enumerate(text_slices)
                ]
                succeeded = True
                break
            except RuntimeError:
                attempt += 1
                if attempt <= request.max_retries:
                    retries_executed += 1

        if not succeeded:
            failed_after_retries += 1
            continue

        seen_hashes.add(content_hash)
        chunks_out.extend(record_chunks)
        valid_processed += 1

    return PipelineRunResponse(
        dataset_version=dataset_version,
        total_read=len(raw_records),
        valid_processed=valid_processed,
        skipped_malformed=skipped_malformed,
        skipped_empty=skipped_empty,
        deduplicated=deduplicated,
        chunks_created=len(chunks_out),
        retries_executed=retries_executed,
        failed_after_retries=failed_after_retries,
        metadata={"embedding_model": "peoplecore-deterministic-v1"},
        chunks=chunks_out,
    )
