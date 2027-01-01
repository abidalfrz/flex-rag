import asyncio

from ai.schemas import Citation

RRF_K = 60


def compute_rrf_ranking(semantic_ids, keyword_ids, top_k):
    scores = {}
    for rank, chunk_id in enumerate(semantic_ids, start=1):
        scores[chunk_id] = scores.get(chunk_id, 0.0) + (1.0 / (RRF_K + rank))
    for rank, chunk_id in enumerate(keyword_ids, start=1):
        scores[chunk_id] = scores.get(chunk_id, 0.0) + (1.0 / (RRF_K + rank))
    ranked = sorted(scores.items(), key=lambda item: item[1], reverse=True)
    return [chunk_id for chunk_id, _ in ranked[:top_k]]


async def hybrid_search(repo, vectorstore_factory, user_id, query_text, document_ids, top_k=8):
    vectorstore = vectorstore_factory(user_id)
    metadata_filter = {"document_id": {"$in": document_ids}} if document_ids else None

    def run_pinecone_search():
        results = vectorstore.similarity_search_with_score(query_text, k=20, filter=metadata_filter)
        chunk_ids = []
        for doc, _ in results:
            raw_id = doc.metadata.get("chunk_id")
            if raw_id is not None:
                chunk_ids.append(int(raw_id))
        return chunk_ids

    semantic_ids, keyword_ids = await asyncio.gather(
        asyncio.to_thread(run_pinecone_search),
        asyncio.to_thread(repo.search_chunks_fts, user_id, query_text, document_ids, 20),
    )
    fused_ids = compute_rrf_ranking(semantic_ids, keyword_ids, top_k)
    if not fused_ids:
        return []
    chunk_map = await asyncio.to_thread(repo.get_chunks_by_ids, user_id, fused_ids)
    return [chunk_map[chunk_id] for chunk_id in fused_ids if chunk_id in chunk_map]


def build_chunk_citations(chunks):
    citations = []
    for chunk in chunks:
        snippet = " ".join(chunk.content.split())[:220]
        citations.append(Citation(document_id=chunk.document_id, filename=chunk.filename, page=chunk.page_number, snippet=snippet))
    return citations


def build_summary_citations(documents):
    citations = []
    for document in documents:
        snippet = " ".join(document.summary.split())[:220]
        citations.append(Citation(document_id=document.id, filename=document.filename, page=1, snippet=snippet))
    return citations
