from contextlib import asynccontextmanager

import uvicorn
from fastapi import Depends, FastAPI, File, Form, Header, HTTPException, Query, Request, UploadFile
from fastapi.responses import StreamingResponse

from ai.config import get_settings
from ai.ingestion.parser import UnsupportedDocumentError
from ai.rag.service import FlexRAGService
from ai.schemas import ChatRequest, HealthResponse, IngestResponse, SummarizeSessionRequest


def verify_internal_api_key(request: Request, x_internal_api_key=Header(default="")):
    expected_key = request.app.state.rag_service.settings.internal_api_key
    if expected_key and x_internal_api_key != expected_key:
        raise HTTPException(status_code=401, detail="Invalid internal API key.")


def create_app(service=None):
    settings = service.settings if service is not None else get_settings()

    @asynccontextmanager
    async def lifespan(application):
        application.state.rag_service = service or FlexRAGService(settings=settings)
        yield

    application = FastAPI(title="Flex-RAG AI Service", version="0.2.0", lifespan=lifespan)

    @application.get("/health", response_model=HealthResponse)
    async def health_check():
        return HealthResponse(status="ok")

    @application.post("/api/documents/ingest", response_model=IngestResponse, dependencies=[Depends(verify_internal_api_key)])
    async def ingest_endpoint(request: Request, file: UploadFile = File(...), user_id=Form(..., min_length=1), document_id=Form(..., min_length=1)):
        rag_service = request.app.state.rag_service
        file_bytes = await file.read()
        try:
            return await rag_service.ingest(user_id, document_id, file.filename or "untitled.txt", file_bytes)
        except UnsupportedDocumentError as error:
            raise HTTPException(status_code=415, detail=str(error)) from error
        except ValueError as error:
            raise HTTPException(status_code=400, detail=str(error)) from error
        except RuntimeError as error:
            raise HTTPException(status_code=503, detail=str(error)) from error

    @application.delete("/api/documents/{document_id}", dependencies=[Depends(verify_internal_api_key)])
    async def delete_document_endpoint(request: Request, document_id, user_id=Query(..., min_length=1)):
        rag_service = request.app.state.rag_service
        try:
            await rag_service.delete_vectors(user_id, document_id)
        except RuntimeError as error:
            raise HTTPException(status_code=503, detail=str(error)) from error
        return {"status": "deleted", "document_id": document_id}

    @application.post("/api/rag/chat/stream", dependencies=[Depends(verify_internal_api_key)])
    async def chat_stream_endpoint(payload: ChatRequest, request: Request):
        rag_service = request.app.state.rag_service
        try:
            rag_service.ensure_providers()
        except RuntimeError as error:
            raise HTTPException(status_code=503, detail=str(error)) from error

        event_stream = rag_service.stream_chat(payload.user_id, payload.question, payload.session_id, payload.document_ids, request.is_disconnected)
        return StreamingResponse(
            event_stream,
            media_type="text/event-stream",
            headers={"Cache-Control": "no-cache", "Connection": "keep-alive", "X-Accel-Buffering": "no"},
        )

    @application.post("/api/rag/sessions/{session_id}/summarize", dependencies=[Depends(verify_internal_api_key)])
    async def summarize_session_endpoint(session_id, payload: SummarizeSessionRequest, request: Request):
        rag_service = request.app.state.rag_service
        try:
            updated = await rag_service.summarize_session_if_needed(payload.user_id, session_id)
        except RuntimeError as error:
            raise HTTPException(status_code=503, detail=str(error)) from error
        return {"session_id": session_id, "summarized": updated}

    return application


app = create_app()

if __name__ == "__main__":
    uvicorn.run("ai.main:app", host="127.0.0.1", port=8000, reload=True)
