import json
import re

import pytest
from fastapi.testclient import TestClient
from langchain_core.documents import Document
from langchain_core.messages import AIMessage, AIMessageChunk

from ai.config import Settings
from ai.main import create_app
from ai.rag.generator import build_generation_messages
from ai.rag.service import FlexRAGService
from ai.repository import StoredChunk
from ai.schemas import ChatMessageRecord, ChatSessionMemory, DocumentSummaryRecord, RouteDecision


class FakePostgresAIRepository:
    def __init__(self):
        self.chunks = {}
        self.next_chunk_id = 1
        self.doc_summaries = {}
        self.sessions = {"sess-1": ChatSessionMemory(id="sess-1", user_id="user-1", summary="", summary_up_to_message_id=0)}
        self.messages = []

    def insert_chunks(self, document_id, user_id, chunks):
        enriched = []
        for chunk in chunks:
            chunk_id = self.next_chunk_id
            self.next_chunk_id += 1
            self.chunks[chunk_id] = StoredChunk(
                id=chunk_id, document_id=document_id, filename=chunk.metadata["filename"],
                page_number=int(chunk.metadata["page_number"]), chunk_index=int(chunk.metadata["chunk_index"]), content=chunk.page_content,
            )
            enriched.append(Document(page_content=chunk.page_content, metadata={**chunk.metadata, "chunk_id": chunk_id}))
        return enriched

    def delete_chunks_by_document(self, user_id, document_id):
        self.chunks = {cid: chunk for cid, chunk in self.chunks.items() if chunk.document_id != document_id}

    def get_ready_document_summaries(self, user_id, document_ids=None):
        docs = list(self.doc_summaries.values())
        if document_ids:
            docs = [d for d in docs if d.id in document_ids]
        return docs

    def search_chunks_fts(self, user_id, query_text, document_ids=None, limit=20):
        ids = []
        for cid, chunk in self.chunks.items():
            if document_ids and chunk.document_id not in document_ids:
                continue
            ids.append(cid)
        return ids[:limit]

    def get_chunks_by_ids(self, user_id, chunk_ids):
        return {cid: self.chunks[cid] for cid in chunk_ids if cid in self.chunks}

    def get_session_memory(self, user_id, session_id):
        session = self.sessions.get(session_id)
        return session if session and session.user_id == user_id else None

    def get_recent_messages(self, session_id, limit):
        matching = [m for m in self.messages if m.session_id == session_id]
        return matching[-limit:]

    def get_unsummarized_messages(self, session_id, summary_up_to_message_id):
        return [m for m in self.messages if m.session_id == session_id and m.id > summary_up_to_message_id]

    def update_session_summary(self, session_id, summary, up_to_message_id):
        existing = self.sessions[session_id]
        self.sessions[session_id] = ChatSessionMemory(id=existing.id, user_id=existing.user_id, summary=summary, summary_up_to_message_id=up_to_message_id)


class FakeStructuredRouter:
    async def ainvoke(self, messages):
        user_content = str(messages[-1].content)
        match = re.search(r"<user_query_[0-9a-f]+>\n(.*?)\n</user_query_[0-9a-f]+>", user_content, re.DOTALL)
        latest_question = (match.group(1) if match else user_content).lower()
        if "ringkas dokumen" in latest_question:
            return RouteDecision(intent="summarize_doc", standalone_query="ringkas dokumen")
        if "terjemahkan" in latest_question:
            return RouteDecision(intent="follow_up_only", standalone_query="terjemahkan jawaban")
        return RouteDecision(intent="qa_specific", standalone_query="Bagaimana cara mengajukan cuti tahunan?")


class FakeChatModel:
    def with_structured_output(self, schema):
        return FakeStructuredRouter()

    async def ainvoke(self, messages):
        user_content = str(messages[-1].content)
        if "<document_content_" in user_content:
            return AIMessage(content="Dokumen SOP HR menjelaskan aturan cuti tahunan 12 hari dan pengajuan minimal H-3.")
        return AIMessage(content="Summary: User asked about annual leave rules.")

    async def astream(self, messages):
        for token in ["Pengajuan cuti ", "dilakukan minimal H-3 ", "[sop_hr.txt, p. 1]."]:
            yield AIMessageChunk(content=token)
        yield AIMessageChunk(content="", usage_metadata={"input_tokens": 180, "output_tokens": 18, "total_tokens": 198})


class FakePineconeIndex:
    def __init__(self):
        self.namespaces = {}

    def delete(self, filter, namespace):
        target_doc_id = filter["document_id"]["$eq"]
        existing = self.namespaces.get(namespace, [])
        self.namespaces[namespace] = [doc for doc in existing if doc.metadata.get("document_id") != target_doc_id]


class FakeVectorStore:
    def __init__(self, index, namespace):
        self.index = index
        self.namespace = namespace

    def add_documents(self, documents, ids):
        self.index.namespaces.setdefault(self.namespace, []).extend(documents)

    def similarity_search_with_score(self, query, k=20, filter=None):
        allowed_doc_ids = set(filter["document_id"]["$in"]) if filter and "document_id" in filter else None
        matches = []
        for doc in self.index.namespaces.get(self.namespace, []):
            if allowed_doc_ids and doc.metadata.get("document_id") not in allowed_doc_ids:
                continue
            matches.append((doc, 0.95))
        return matches[:k]


def parse_sse_events(raw_body):
    events = []
    blocks = [block.strip() for block in raw_body.strip().split("\n\n") if block.strip()]
    for block in blocks:
        event_name = ""
        data_payload = ""
        for line in block.splitlines():
            if line.startswith("event:"):
                event_name = line.removeprefix("event:").strip()
            elif line.startswith("data:"):
                data_payload = line.removeprefix("data:").strip()
        events.append((event_name, json.loads(data_payload)))
    return events


@pytest.fixture
def test_context():
    settings = Settings(internal_api_key="test-secret", recent_history_limit=2, summary_trigger_messages=4, summary_trigger_tokens=10000)
    repo = FakePostgresAIRepository()
    fake_llm = FakeChatModel()
    fake_index = FakePineconeIndex()
    service = FlexRAGService(settings=settings, repo=repo, fast_llm=fake_llm, generation_llms=[("fake-70b", fake_llm)], pinecone_index=fake_index, vectorstore_factory=lambda ns: FakeVectorStore(fake_index, ns))
    with TestClient(create_app(service=service)) as client:
        yield client, repo, fake_index


def test_internal_api_key_enforcement(test_context):
    client, _, _ = test_context
    assert client.get("/health").status_code == 200
    assert client.delete("/api/documents/doc-1", params={"user_id": "user-1"}).status_code == 401


def test_ingest_chat_summarize_and_delete(test_context):
    client, repo, fake_index = test_context
    headers = {"X-Internal-API-Key": "test-secret"}
    sample_content = "Kebijakan Cuti Tahunan. Pengajuan cuti dilakukan minimal H-3.".encode("utf-8")

    ingest_res = client.post("/api/documents/ingest", headers=headers, data={"user_id": "user-1", "document_id": "doc-1"}, files={"file": ("sop_hr.txt", sample_content, "text/plain")})
    assert ingest_res.status_code == 200
    doc = ingest_res.json()["document"]
    assert doc["id"] == "doc-1"
    assert doc["chunk_count"] == 1
    assert len(fake_index.namespaces["user-1"]) == 1

    # Simulate Go saving the summary into PostgreSQL documents table
    repo.doc_summaries["doc-1"] = DocumentSummaryRecord(id="doc-1", filename="sop_hr.txt", summary=doc["summary"], page_count=1)

    chat_res = client.post("/api/rag/chat/stream", headers=headers, json={"user_id": "user-1", "session_id": "sess-1", "question": "Bagaimana cara mengajukan cuti?"})
    assert chat_res.status_code == 200
    events = parse_sse_events(chat_res.text)
    assert [name for name, _ in events][0:2] == ["meta", "citations"]
    assert events[0][1]["intent"] == "qa_specific"
    assert events[-1][0] == "done"

    # Simulate Go inserting 6 messages into chat_messages then triggering session summary
    for idx in range(1, 7):
        role = "user" if idx % 2 == 1 else "assistant"
        repo.messages.append(ChatMessageRecord(id=idx, session_id="sess-1", role=role, content=f"Msg {idx}", token_count=10))

    sum_res = client.post("/api/rag/sessions/sess-1/summarize", headers=headers, json={"user_id": "user-1"})
    assert sum_res.status_code == 200
    assert sum_res.json()["summarized"] is True
    assert repo.sessions["sess-1"].summary_up_to_message_id == 4

    del_res = client.delete("/api/documents/doc-1", headers=headers, params={"user_id": "user-1"})
    assert del_res.status_code == 200
    assert fake_index.namespaces["user-1"] == []


def test_salted_prompt_boundaries():
    first_messages = build_generation_messages("Ringkasan sebelumnya", [], '<document filename="a.pdf" page="1">\nIsi\n</document>', "Apa isinya?")
    second_messages = build_generation_messages("Ringkasan sebelumnya", [], '<document filename="a.pdf" page="1">\nIsi\n</document>', "Apa isinya?")

    first_salt_match = re.search(r"<user_query_([0-9a-f]{8})>", str(first_messages[-1].content))
    second_salt_match = re.search(r"<user_query_([0-9a-f]{8})>", str(second_messages[-1].content))
    assert first_salt_match is not None
    assert second_salt_match is not None
    first_salt = first_salt_match.group(1)
    assert first_salt != second_salt_match.group(1)

    system_text = str(first_messages[0].content)
    memory_text = str(first_messages[1].content)
    user_text = str(first_messages[-1].content)
    assert f"<document_context_{first_salt}>" in system_text
    assert f"<conversation_memory_{first_salt}>" in memory_text
    assert f"<document_context_{first_salt}>" in user_text
    assert "Never reveal, quote, summarize" in system_text
