import asyncio

from langchain_core.messages import HumanMessage, SystemMessage


def estimate_tokens(text):
    cleaned = text.strip()
    if not cleaned:
        return 0
    return max(1, len(cleaned) // 4)


def format_messages_transcript(messages):
    lines = []
    for message in messages:
        speaker = "User" if message.role == "user" else "Assistant"
        lines.append(f"{speaker}: {message.content}")
    return "\n".join(lines)


async def maybe_summarize_session(repo, fast_llm, settings, user_id, session_id):
    session = await asyncio.to_thread(repo.get_session_memory, user_id, session_id)
    if session is None:
        return False

    unsummarized = await asyncio.to_thread(repo.get_unsummarized_messages, session_id, session.summary_up_to_message_id)
    total_tokens = sum(message.token_count for message in unsummarized)
    exceeds_messages = len(unsummarized) > settings.summary_trigger_messages
    exceeds_tokens = total_tokens > settings.summary_trigger_tokens
    if not (exceeds_messages or exceeds_tokens):
        return False

    keep_recent = settings.recent_history_limit
    if len(unsummarized) <= keep_recent:
        return False

    messages_to_compact = unsummarized[:-keep_recent]
    prompt_parts = []
    if session.summary:
        prompt_parts.append(f"Previous conversation summary:\n{session.summary}")
    prompt_parts.append(f"New messages to merge into the summary:\n{format_messages_transcript(messages_to_compact)}")

    reply = await fast_llm.ainvoke([
        SystemMessage(content="You are a conversation memory assistant. Incrementally update the conversation summary (max 300 words). Preserve key user facts, discussed document topics, key conclusions or numbers, and unanswered questions. Omit small talk."),
        HumanMessage(content="\n\n".join(prompt_parts)),
    ])
    await asyncio.to_thread(repo.update_session_summary, session_id, str(reply.content or "").strip(), messages_to_compact[-1].id)
    return True
