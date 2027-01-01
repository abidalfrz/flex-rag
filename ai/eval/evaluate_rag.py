import asyncio
import json
import sys
from datetime import datetime, timezone
from pathlib import Path
from typing import Literal

from langchain_core.messages import HumanMessage, SystemMessage
from pydantic import BaseModel, Field

PROJECT_ROOT = Path(__file__).resolve().parents[2]
if str(PROJECT_ROOT) not in sys.path:
    sys.path.insert(0, str(PROJECT_ROOT))

from ai.config import Settings
from ai.rag.generator import build_generation_messages, stream_tokens_with_fallback
from ai.rag.retriever import hybrid_search
from ai.rag.service import FlexRAGService
from ai.repository import DocumentRepository

EVAL_DIR = Path(__file__).resolve().parent
PDF_PATH = PROJECT_ROOT / "data" / "Guidebook Peserta Penambangan Data.pdf"
GOLDEN_PATH = EVAL_DIR / "golden_guidebook.json"
RESULTS_JSON_PATH = EVAL_DIR / "eval_results.json"
REPORT_MD_PATH = EVAL_DIR / "EVAL_REPORT.md"
EVAL_USER_ID = "eval-guidebook-runner"


class FaithfulnessJudgment(BaseModel):
    score: float = Field(ge=0.0, le=1.0, description="Faithfulness score between 0.0 and 1.0.")
    verdict: Literal["faithful", "partial", "hallucinated"] = Field(description="Overall faithfulness verdict.")
    reason: str = Field(description="Brief explanation of why the answer is or is not faithful to the context.")


JUDGE_SYSTEM_PROMPT = """You are a strict RAG Faithfulness Evaluator.
Evaluate whether the assistant's ANSWER is fully grounded ONLY in the provided RETRIEVED CONTEXT.
Rules:
- Score 1.0 ("faithful"): Every factual claim in the answer is directly supported by the retrieved context, OR the question is unanswerable from the context and the assistant honestly states the information is not found without fabricating facts.
- Score 0.5 ("partial"): Most claims are supported, but there are minor unsupported extrapolations or missing key qualifiers.
- Score 0.0 ("hallucinated"): The answer invents facts, numbers, dates, or claims not present in the retrieved context, OR contradicts the context.
Be strict and objective."""


def is_chunk_relevant(chunk, expected_pages, expected_keywords):
    if chunk.page_number not in expected_pages:
        return False
    if not expected_keywords:
        return True
    lowered_content = chunk.content.lower()
    return any(keyword.lower() in lowered_content for keyword in expected_keywords)


def compute_retrieval_metrics(chunks, expected_pages, expected_keywords):
    if not expected_pages:
        return None, None, None

    for rank, chunk in enumerate(chunks, start=1):
        if is_chunk_relevant(chunk, expected_pages, expected_keywords):
            return 1.0, 1.0 / rank, rank
    return 0.0, 0.0, None


async def judge_faithfulness(judge_llm, question, context, answer):
    structured_judge = judge_llm.with_structured_output(FaithfulnessJudgment)
    prompt = (
        f"Question:\n{question}\n\n"
        f"Retrieved Context:\n<context>\n{context}\n</context>\n\n"
        f"Assistant Answer:\n{answer}"
    )
    return await structured_judge.ainvoke([
        SystemMessage(content=JUDGE_SYSTEM_PROMPT),
        HumanMessage(content=prompt),
    ])


async def generate_answer(service, question, document_context):
    messages = build_generation_messages("", [], document_context, question)

    async def never_disconnected():
        return False

    parts = []
    async for _, token_text, _ in stream_tokens_with_fallback(service.generation_llms, messages, never_disconnected):
        if token_text:
            parts.append(token_text)
    return "".join(parts).strip()


def write_markdown_report(summary, rows):
    lines = [
        "# Laporan Evaluasi RAG — Guidebook Peserta Penambangan Data",
        "",
        f"- **Tanggal Evaluasi:** {summary['evaluated_at']}",
        f"- **Dokumen Uji:** `{summary['document_filename']}` ({summary['page_count']} halaman, {summary['chunk_count']} chunk)",
        f"- **Model Generator:** `{summary['generation_model']}` | **Judge Model:** `{summary['fast_model']}`",
        f"- **Embedding:** `{summary['embedding_model']}` (`dim={summary['embedding_dim']}`) | **Vector DB:** Pinecone + SQLite FTS5 BM25 (RRF)",
        f"- **Jumlah Pertanyaan Uji:** {summary['total_questions']} ({summary['answerable_questions']} answerable + {summary['unanswerable_questions']} anti-hallucination)",
        "",
        "## Ringkasan Metrik Utama",
        "",
        "| Metrik | Skor | Keterangan |",
        "| :--- | :---: | :--- |",
        f"| **Recall@5** | **{summary['recall_at_5']:.2%}** | Proporsi pertanyaan *answerable* yang chunk jawabannya masuk Top-5 |",
        f"| **MRR (Mean Reciprocal Rank)** | **{summary['mrr']:.4f}** | Rata-rata `1 / rank` posisi pertama chunk relevan (maks. `1.0000`) |",
        f"| **Faithfulness (Groundedness)** | **{summary['faithfulness']:.2%}** | Rata-rata skor kepatuhan jawaban terhadap konteks hasil retrieval (LLM-as-a-Judge) |",
        "",
        "## Hasil Detail per Pertanyaan",
        "",
        "| ID | Pertanyaan | Target Hal. | Top-5 Hal. | Rank | Recall@5 | MRR | Faithfulness | Verdict |",
        "| :--- | :--- | :---: | :---: | :---: | :---: | :---: | :---: | :---: |",
    ]

    for row in rows:
        target_pages = ", ".join(str(p) for p in row["expected_pages"]) if row["expected_pages"] else "N/A (OOS)"
        retrieved_pages = ", ".join(str(p) for p in row["retrieved_pages"]) or "-"
        rank_text = str(row["first_relevant_rank"]) if row["first_relevant_rank"] is not None else "-"
        recall_text = f"{row['recall_at_5']:.0f}" if row["recall_at_5"] is not None else "N/A"
        mrr_text = f"{row['mrr']:.2f}" if row["mrr"] is not None else "N/A"
        lines.append(
            f"| {row['id']} | {row['question']} | {target_pages} | {retrieved_pages} | {rank_text} | {recall_text} | {mrr_text} | {row['faithfulness_score']:.2f} | `{row['faithfulness_verdict']}` |"
        )

    lines.extend(["", "## Catatan Jawaban & Evaluasi Faithfulness", ""])
    for row in rows:
        lines.append(f"### {row['id']} — {row['question']}")
        lines.append(f"- **Jawaban RAG:** {row['answer']}")
        lines.append(f"- **Alasan Judge (`{row['faithfulness_verdict']}`, {row['faithfulness_score']:.2f}):** {row['faithfulness_reason']}")
        lines.append("")

    REPORT_MD_PATH.write_text("\n".join(lines), encoding="utf-8")


async def run_evaluation():
    eval_db_path = EVAL_DIR / "eval_rag.db"
    if eval_db_path.exists():
        eval_db_path.unlink()

    settings = Settings(sqlite_db_path=str(eval_db_path))
    repo = DocumentRepository(eval_db_path)
    service = FlexRAGService(settings=settings, repo=repo)
    service.ensure_providers()

    golden_items = json.loads(GOLDEN_PATH.read_text(encoding="utf-8"))
    pdf_bytes = PDF_PATH.read_bytes()

    print(f"Ingesting '{PDF_PATH.name}' into isolated namespace '{EVAL_USER_ID}'...")
    ingest_result = await service.ingest(EVAL_USER_ID, PDF_PATH.name, pdf_bytes, document_id="eval-guidebook-001")
    doc = ingest_result.document
    print(f"Ingest ready: {doc.page_count} pages, {doc.chunk_count} chunks.")

    # Wait briefly for Pinecone Serverless eventual consistency after upsert.
    await asyncio.sleep(3)

    rows = []
    recall_scores = []
    mrr_scores = []
    faithfulness_scores = []

    try:
        for item in golden_items:
            question = item["question"]
            chunks = await hybrid_search(service.repo, service.vectorstore_factory, EVAL_USER_ID, question, [doc.id], top_k=5)
            recall_val, mrr_val, first_rank = compute_retrieval_metrics(chunks, item["expected_pages"], item["expected_keywords"])

            document_context = "\n\n---\n\n".join(f"[{chunk.filename}, p. {chunk.page_number}]\n{chunk.content}" for chunk in chunks)
            answer = await generate_answer(service, question, document_context)
            judgment = await judge_faithfulness(service.fast_llm, question, document_context, answer)

            if recall_val is not None:
                recall_scores.append(recall_val)
                mrr_scores.append(mrr_val)
            faithfulness_scores.append(judgment.score)

            row = {
                "id": item["id"],
                "question": question,
                "expected_pages": item["expected_pages"],
                "retrieved_pages": [chunk.page_number for chunk in chunks],
                "first_relevant_rank": first_rank,
                "recall_at_5": recall_val,
                "mrr": mrr_val,
                "answer": answer,
                "faithfulness_score": judgment.score,
                "faithfulness_verdict": judgment.verdict,
                "faithfulness_reason": judgment.reason,
            }
            rows.append(row)
            print(f"[{item['id']}] pages={row['retrieved_pages']} rank={first_rank} faithful={judgment.score:.2f} ({judgment.verdict})")
    finally:
        print(f"Cleaning up Pinecone namespace '{EVAL_USER_ID}' and temporary SQLite DB...")
        await service.delete(EVAL_USER_ID, doc.id)
        if eval_db_path.exists():
            eval_db_path.unlink()

    summary = {
        "evaluated_at": datetime.now(timezone.utc).isoformat(),
        "document_filename": doc.filename,
        "page_count": doc.page_count,
        "chunk_count": doc.chunk_count,
        "generation_model": settings.groq_generation_model,
        "fast_model": settings.groq_fast_model,
        "embedding_model": settings.gemini_embedding_model,
        "embedding_dim": settings.embedding_dim,
        "total_questions": len(rows),
        "answerable_questions": len(recall_scores),
        "unanswerable_questions": len(rows) - len(recall_scores),
        "recall_at_5": sum(recall_scores) / len(recall_scores) if recall_scores else 0.0,
        "mrr": sum(mrr_scores) / len(mrr_scores) if mrr_scores else 0.0,
        "faithfulness": sum(faithfulness_scores) / len(faithfulness_scores) if faithfulness_scores else 0.0,
    }

    RESULTS_JSON_PATH.write_text(json.dumps({"summary": summary, "results": rows}, indent=2, ensure_ascii=False), encoding="utf-8")
    write_markdown_report(summary, rows)

    print("\n=== EVALUATION SUMMARY ===")
    print(f"Recall@5     : {summary['recall_at_5']:.2%}")
    print(f"MRR          : {summary['mrr']:.4f}")
    print(f"Faithfulness : {summary['faithfulness']:.2%}")
    print(f"Report saved : {REPORT_MD_PATH}")


if __name__ == "__main__":
    asyncio.run(run_evaluation())
