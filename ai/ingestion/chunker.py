from langchain_core.documents import Document
from langchain_text_splitters import RecursiveCharacterTextSplitter


def split_pages_to_documents(pages, document_id, filename, chunk_size, chunk_overlap):
    splitter = RecursiveCharacterTextSplitter(chunk_size=chunk_size, chunk_overlap=chunk_overlap, separators=["\n\n", "\n", ". ", " ", ""])
    chunks = []
    chunk_index = 0
    for page in pages:
        for piece in splitter.split_text(page.text):
            cleaned = piece.strip()
            if not cleaned:
                continue
            metadata = {"document_id": document_id, "filename": filename, "page_number": page.page_number, "chunk_index": chunk_index}
            chunks.append(Document(page_content=cleaned, metadata=metadata))
            chunk_index += 1
    return chunks
