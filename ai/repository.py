from dataclasses import dataclass

import psycopg
from langchain_core.documents import Document
from psycopg.rows import dict_row

from ai.schemas import ChatMessageRecord, ChatSessionMemory, DocumentSummaryRecord


@dataclass(frozen=True)
class StoredChunk:
    id: int
    document_id: str
    filename: str
    page_number: int
    chunk_index: int
    content: str


class PostgresAIRepository:
    def __init__(self, database_url):
        self.database_url = database_url

    def connect(self):
        return psycopg.connect(self.database_url, row_factory=dict_row)

    def insert_chunks(self, document_id, user_id, chunks):
        enriched = []
        with self.connect() as conn:
            with conn.cursor() as cur:
                for chunk in chunks:
                    page_number = int(chunk.metadata["page_number"])
                    chunk_index = int(chunk.metadata["chunk_index"])
                    cur.execute(
                        """
                        INSERT INTO document_chunks (document_id, user_id, page_number, chunk_index, content)
                        VALUES (%s, %s, %s, %s, %s)
                        RETURNING id
                        """,
                        (document_id, user_id, page_number, chunk_index, chunk.page_content),
                    )
                    chunk_id = int(cur.fetchone()["id"])
                    enriched.append(Document(page_content=chunk.page_content, metadata={**chunk.metadata, "chunk_id": chunk_id}))
            conn.commit()
        return enriched

    def delete_chunks_by_document(self, user_id, document_id):
        with self.connect() as conn:
            with conn.cursor() as cur:
                cur.execute("DELETE FROM document_chunks WHERE document_id = %s AND user_id = %s", (document_id, user_id))
            conn.commit()

    def get_ready_document_summaries(self, user_id, document_ids=None):
        with self.connect() as conn:
            with conn.cursor() as cur:
                cur.execute(
                    """
                    SELECT id::text AS id, filename, summary, page_count
                    FROM documents
                    WHERE user_id = %s
                      AND status = 'ready'
                      AND (%s::uuid[] IS NULL OR id = ANY(%s::uuid[]))
                    ORDER BY created_at DESC
                    """,
                    (user_id, document_ids or None, document_ids or None),
                )
                rows = cur.fetchall()
        return [DocumentSummaryRecord(id=row["id"], filename=row["filename"], summary=row["summary"], page_count=int(row["page_count"])) for row in rows]

    def search_chunks_fts(self, user_id, query_text, document_ids=None, limit=20):
        cleaned = query_text.strip()
        if not cleaned:
            return []
        with self.connect() as conn:
            with conn.cursor() as cur:
                cur.execute(
                    """
                    SELECT c.id
                    FROM document_chunks c
                    JOIN documents d ON d.id = c.document_id
                    WHERE c.user_id = %s
                      AND d.status = 'ready'
                      AND (%s::uuid[] IS NULL OR c.document_id = ANY(%s::uuid[]))
                      AND c.tsv @@ plainto_tsquery('simple', %s)
                    ORDER BY ts_rank_cd(c.tsv, plainto_tsquery('simple', %s)) DESC
                    LIMIT %s
                    """,
                    (user_id, document_ids or None, document_ids or None, cleaned, cleaned, limit),
                )
                rows = cur.fetchall()
        return [int(row["id"]) for row in rows]

    def get_chunks_by_ids(self, user_id, chunk_ids):
        if not chunk_ids:
            return {}
        with self.connect() as conn:
            with conn.cursor() as cur:
                cur.execute(
                    """
                    SELECT c.id, c.document_id::text AS document_id, d.filename, c.page_number, c.chunk_index, c.content
                    FROM document_chunks c
                    JOIN documents d ON d.id = c.document_id
                    WHERE c.user_id = %s
                      AND d.status = 'ready'
                      AND c.id = ANY(%s::bigint[])
                    """,
                    (user_id, chunk_ids),
                )
                rows = cur.fetchall()
        result = {}
        for row in rows:
            chunk = StoredChunk(id=int(row["id"]), document_id=row["document_id"], filename=row["filename"], page_number=int(row["page_number"]), chunk_index=int(row["chunk_index"]), content=row["content"])
            result[chunk.id] = chunk
        return result

    def get_session_memory(self, user_id, session_id):
        with self.connect() as conn:
            with conn.cursor() as cur:
                cur.execute(
                    """
                    SELECT id::text AS id, user_id::text AS user_id, summary, summary_up_to_message_id
                    FROM chat_sessions
                    WHERE id = %s AND user_id = %s
                    """,
                    (session_id, user_id),
                )
                row = cur.fetchone()
        if row is None:
            return None
        return ChatSessionMemory(id=row["id"], user_id=row["user_id"], summary=row["summary"], summary_up_to_message_id=int(row["summary_up_to_message_id"]))

    def get_recent_messages(self, session_id, limit):
        with self.connect() as conn:
            with conn.cursor() as cur:
                cur.execute(
                    """
                    SELECT id, session_id::text AS session_id, role, content, token_count
                    FROM chat_messages
                    WHERE session_id = %s
                    ORDER BY id DESC
                    LIMIT %s
                    """,
                    (session_id, limit),
                )
                rows = cur.fetchall()
        rows.reverse()
        return [ChatMessageRecord(id=int(row["id"]), session_id=row["session_id"], role=row["role"], content=row["content"], token_count=int(row["token_count"])) for row in rows]

    def get_unsummarized_messages(self, session_id, summary_up_to_message_id):
        with self.connect() as conn:
            with conn.cursor() as cur:
                cur.execute(
                    """
                    SELECT id, session_id::text AS session_id, role, content, token_count
                    FROM chat_messages
                    WHERE session_id = %s AND id > %s
                    ORDER BY id ASC
                    """,
                    (session_id, summary_up_to_message_id),
                )
                rows = cur.fetchall()
        return [ChatMessageRecord(id=int(row["id"]), session_id=row["session_id"], role=row["role"], content=row["content"], token_count=int(row["token_count"])) for row in rows]

    def update_session_summary(self, session_id, summary, up_to_message_id):
        with self.connect() as conn:
            with conn.cursor() as cur:
                cur.execute(
                    """
                    UPDATE chat_sessions
                    SET summary = %s, summary_up_to_message_id = %s, updated_at = NOW()
                    WHERE id = %s
                    """,
                    (summary, up_to_message_id, session_id),
                )
            conn.commit()
