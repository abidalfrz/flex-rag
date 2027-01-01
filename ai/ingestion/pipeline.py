import asyncio

from pinecone.exceptions import NotFoundException

from ai.ingestion.chunker import split_pages_to_documents
from ai.ingestion.doc_summarizer import summarize_document
from ai.ingestion.parser import extract_pages
from ai.schemas import IngestResponse, IngestedDocumentSummary


async def delete_document_vectors(user_id, document_id, pinecone_index):
    try:
        await asyncio.to_thread(pinecone_index.delete, filter={"document_id": {"$eq": document_id}}, namespace=user_id)
    except NotFoundException:
        # Namespace does not exist yet (e.g. failed ingestion never upserted vectors); treat as already clean.
        return


async def ingest_document(user_id, document_id, filename, file_bytes, repo, fast_llm, vectorstore_factory, pinecone_index, settings):
    max_bytes = settings.max_upload_size_mb * 1024 * 1024
    if len(file_bytes) > max_bytes:
        raise ValueError(f"File exceeds maximum size of {settings.max_upload_size_mb} MB.")

    pages = extract_pages(filename, file_bytes)
    if not pages:
        raise ValueError("No extractable text was found in the document (scanned PDFs require OCR).")

    chunks = split_pages_to_documents(pages, document_id, filename, settings.chunk_size_chars, settings.chunk_overlap_chars)

    try:
        stored_docs = await asyncio.to_thread(repo.insert_chunks, document_id, user_id, chunks)
        vector_ids = [f"{document_id}:{doc.metadata['chunk_id']}" for doc in stored_docs]
        vectorstore = vectorstore_factory(user_id)
        await asyncio.to_thread(vectorstore.add_documents, documents=stored_docs, ids=vector_ids)
        summary = await summarize_document(pages, filename, fast_llm)

        return IngestResponse(
            document=IngestedDocumentSummary(id=document_id, status="ready", summary=summary, page_count=len(pages), chunk_count=len(stored_docs)),
            deduplicated=False,
        )
    except Exception:
        await delete_document_vectors(user_id, document_id, pinecone_index)
        await asyncio.to_thread(repo.delete_chunks_by_document, user_id, document_id)
        raise
