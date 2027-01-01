import asyncio

from ai.ingestion.pipeline import delete_document_vectors, ingest_document
from ai.providers.embeddings import create_embeddings
from ai.providers.llm import create_fast_llm, create_generation_llms
from ai.providers.vector_store import create_pinecone_index, create_vectorstore_factory
from ai.rag.generator import build_generation_messages, format_sse_event, stream_tokens_with_fallback
from ai.rag.memory import maybe_summarize_session
from ai.rag.retriever import build_chunk_citations, build_summary_citations, hybrid_search
from ai.rag.router_rewriter import route_and_rewrite
from ai.repository import PostgresAIRepository


class FlexRAGService:
    def __init__(self, settings, repo=None, fast_llm=None, generation_llms=None, pinecone_index=None, vectorstore_factory=None):
        self.settings = settings
        self.repo = repo or PostgresAIRepository(settings.database_url)
        self.fast_llm = fast_llm
        self.generation_llms = generation_llms
        self.pinecone_index = pinecone_index
        self.vectorstore_factory = vectorstore_factory

    def ensure_providers(self):
        if self.fast_llm and self.generation_llms and self.pinecone_index and self.vectorstore_factory:
            return

        missing = []
        if not self.settings.groq_api_key:
            missing.append("GROQ_API_KEY")
        if not self.settings.gemini_api_key:
            missing.append("GEMINI_API_KEY")
        if not self.settings.pinecone_api_key:
            missing.append("PINECONE_API_KEY")
        if missing:
            raise RuntimeError(f"Missing required provider API keys in ai/.env: {', '.join(missing)}")

        self.fast_llm = create_fast_llm(self.settings)
        self.generation_llms = create_generation_llms(self.settings)
        embeddings = create_embeddings(self.settings)
        self.pinecone_index = create_pinecone_index(self.settings)
        self.vectorstore_factory = create_vectorstore_factory(self.pinecone_index, embeddings)

    async def ingest(self, user_id, document_id, filename, file_bytes):
        self.ensure_providers()
        return await ingest_document(user_id, document_id, filename, file_bytes, self.repo, self.fast_llm, self.vectorstore_factory, self.pinecone_index, self.settings)

    async def delete_vectors(self, user_id, document_id):
        self.ensure_providers()
        await delete_document_vectors(user_id, document_id, self.pinecone_index)

    async def summarize_session_if_needed(self, user_id, session_id):
        self.ensure_providers()
        return await maybe_summarize_session(self.repo, self.fast_llm, self.settings, user_id, session_id)

    async def stream_chat(self, user_id, question, session_id, document_ids, is_disconnected):
        self.ensure_providers()
        session = await asyncio.to_thread(self.repo.get_session_memory, user_id, session_id)
        session_summary = session.summary if session else ""

        recent_messages = await asyncio.to_thread(self.repo.get_recent_messages, session_id, self.settings.recent_history_limit + 1)
        # Go backend persists the user message before calling AI; avoid duplicating it in history.
        if recent_messages and recent_messages[-1].role == "user" and recent_messages[-1].content.strip() == question.strip():
            recent_messages = recent_messages[:-1]
        recent_messages = recent_messages[-self.settings.recent_history_limit :]

        decision = await route_and_rewrite(self.fast_llm, question, session_summary, recent_messages)
        yield format_sse_event("meta", {"session_id": session_id, "intent": decision.intent, "standalone_query": decision.standalone_query})

        document_context = ""
        citations = []
        if decision.intent == "qa_specific":
            chunks = await hybrid_search(self.repo, self.vectorstore_factory, user_id, decision.standalone_query, document_ids)
            document_context = "\n\n".join(
                f'<document filename="{chunk.filename.replace(chr(34), "&quot;")}" page="{chunk.page_number}">\n{chunk.content}\n</document>'
                for chunk in chunks
            )
            citations = build_chunk_citations(chunks)
        elif decision.intent == "summarize_doc":
            ready_docs = await asyncio.to_thread(self.repo.get_ready_document_summaries, user_id, document_ids)
            document_context = "\n\n".join(
                f'<document_summary filename="{doc.filename.replace(chr(34), "&quot;")}" pages="{doc.page_count}">\n{doc.summary}\n</document_summary>'
                for doc in ready_docs
            )
            citations = build_summary_citations(ready_docs)

        yield format_sse_event("citations", [citation.model_dump() for citation in citations])

        generation_messages = build_generation_messages(session_summary, recent_messages, document_context, question)
        prompt_tokens = 0
        completion_tokens = 0

        async for _, token_text, usage in stream_tokens_with_fallback(self.generation_llms, generation_messages, is_disconnected):
            if usage:
                prompt_tokens = int(usage.get("input_tokens", prompt_tokens))
                completion_tokens = int(usage.get("output_tokens", completion_tokens))
            if token_text:
                yield format_sse_event("token", {"text": token_text})

        yield format_sse_event("done", {"session_id": session_id, "prompt_tokens": prompt_tokens, "completion_tokens": completion_tokens})
