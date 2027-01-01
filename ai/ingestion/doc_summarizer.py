from langchain_core.messages import HumanMessage, SystemMessage

DIRECT_SUMMARY_CHAR_LIMIT = 12000
MAP_SECTION_CHAR_LIMIT = 10000


def group_text_sections(text, max_chars):
    paragraphs = text.split("\n\n")
    sections = []
    current_parts = []
    current_length = 0
    for paragraph in paragraphs:
        if current_length + len(paragraph) > max_chars and current_parts:
            sections.append("\n\n".join(current_parts))
            current_parts = [paragraph]
            current_length = len(paragraph)
        else:
            current_parts.append(paragraph)
            current_length += len(paragraph) + 2
    if current_parts:
        sections.append("\n\n".join(current_parts))
    return sections


async def summarize_document(pages, filename, fast_llm):
    combined_text = "\n\n".join(f"[Page {page.page_number}]\n{page.text}" for page in pages)

    if len(combined_text) <= DIRECT_SUMMARY_CHAR_LIMIT:
        reply = await fast_llm.ainvoke([
            SystemMessage(content="You are a document summarization assistant. Write a structured, concise, and accurate summary in the same language as the document. Include main topics, key points, and critical numbers or rules."),
            HumanMessage(content=f"Summarize the following document '{filename}' comprehensively:\n\n<document_content>\n{combined_text}\n</document_content>"),
        ])
        return str(reply.content or "").strip()

    # Map-Reduce summarization for long documents so global context is preserved.
    sections = group_text_sections(combined_text, MAP_SECTION_CHAR_LIMIT)
    section_summaries = []
    for index, section in enumerate(sections, start=1):
        reply = await fast_llm.ainvoke([
            SystemMessage(content="Summarize the following document section concisely. Preserve key facts, numbers, rules, and important terms."),
            HumanMessage(content=f"Section {index}/{len(sections)} of '{filename}':\n\n<document_content>\n{section}\n</document_content>"),
        ])
        section_summaries.append(str(reply.content or "").strip())

    merged_summaries = "\n\n".join(f"Section {index} Summary:\n{text}" for index, text in enumerate(section_summaries, start=1))
    final_reply = await fast_llm.ainvoke([
        SystemMessage(content="Combine the following section summaries into a single coherent, concise, and comprehensive global summary in the same language as the document."),
        HumanMessage(content=f"Document: {filename}\n\n{merged_summaries}"),
    ])
    return str(final_reply.content or "").strip()
