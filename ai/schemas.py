from typing import Literal
from pydantic import BaseModel, Field


class IngestedDocumentSummary(BaseModel):
    id: str
    status: str
    summary: str
    page_count: int
    chunk_count: int


class IngestResponse(BaseModel):
    document: IngestedDocumentSummary
    deduplicated: bool = False


class DocumentSummaryRecord(BaseModel):
    id: str
    filename: str
    summary: str
    page_count: int


class Citation(BaseModel):
    document_id: str
    filename: str
    page: int
    snippet: str


class ChatMessageRecord(BaseModel):
    id: int
    session_id: str
    role: Literal["user", "assistant"]
    content: str
    token_count: int = 0


class ChatSessionMemory(BaseModel):
    id: str
    user_id: str
    summary: str
    summary_up_to_message_id: int


class ChatRequest(BaseModel):
    user_id: str = Field(min_length=1)
    question: str = Field(min_length=1)
    session_id: str = Field(min_length=1)
    document_ids: list[str] | None = None


class SummarizeSessionRequest(BaseModel):
    user_id: str = Field(min_length=1)


class RouteDecision(BaseModel):
    intent: Literal["summarize_doc", "follow_up_only", "qa_specific"] = Field(description="The classified intent of the user's question.")
    standalone_query: str = Field(description="The rewritten self-contained query in the same language as the user's question.")


class HealthResponse(BaseModel):
    status: str
