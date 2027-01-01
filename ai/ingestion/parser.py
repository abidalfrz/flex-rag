import io
from dataclasses import dataclass
from pathlib import Path

import pymupdf
from docx import Document as DocxDocument

SUPPORTED_EXTENSIONS = {".pdf", ".docx", ".txt", ".md"}


class UnsupportedDocumentError(ValueError):
    pass


@dataclass(frozen=True)
class PageText:
    page_number: int
    text: str


def extract_pages(filename, file_bytes):
    extension = Path(filename).suffix.lower()
    if extension not in SUPPORTED_EXTENSIONS:
        supported = ", ".join(sorted(SUPPORTED_EXTENSIONS))
        raise UnsupportedDocumentError(f"Unsupported file type '{extension}'. Supported types: {supported}")

    if extension == ".pdf":
        pages = []
        with pymupdf.open(stream=file_bytes, filetype="pdf") as pdf_doc:
            for page_number, page in enumerate(pdf_doc, start=1):
                text = page.get_text("text").strip()
                if text:
                    pages.append(PageText(page_number=page_number, text=text))
        return pages

    if extension == ".docx":
        docx_file = DocxDocument(io.BytesIO(file_bytes))
        paragraphs = [p.text.strip() for p in docx_file.paragraphs if p.text.strip()]
        full_text = "\n\n".join(paragraphs).strip()
        if not full_text:
            return []
        return [PageText(page_number=1, text=full_text)]

    decoded_text = file_bytes.decode("utf-8", errors="replace").strip()
    if not decoded_text:
        return []
    return [PageText(page_number=1, text=decoded_text)]
