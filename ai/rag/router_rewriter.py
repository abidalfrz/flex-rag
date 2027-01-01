import logging

from langchain_core.messages import HumanMessage, SystemMessage

from ai.rag.memory import format_messages_transcript
from ai.schemas import RouteDecision

logger = logging.getLogger(__name__)

ROUTER_SYSTEM_PROMPT = """You are a router and query rewriter for a document RAG system.
Classify the `intent` and rewrite the user's question into a self-contained `standalone_query`.
Intent guidelines:
- "summarize_doc": the user asks for an overall or global summary of the uploaded document(s).
- "follow_up_only": the user only asks to transform or clarify the previous answer (e.g., translate, convert to bullet points, re-explain) without needing new document information.
- "qa_specific": all other questions about document contents.
Resolve pronouns and references (e.g., "it", "that", "they", "-nya") into explicit subjects using the conversation summary and recent history. Keep `standalone_query` in the same language as the user's question."""


async def route_and_rewrite(fast_llm, question, session_summary, recent_messages):
    context_parts = []
    if session_summary:
        context_parts.append(f"Previous conversation summary:\n{session_summary}")
    if recent_messages:
        context_parts.append(f"Recent conversation history:\n{format_messages_transcript(recent_messages[-4:])}")
    context_parts.append(f"Latest user question:\n{question}")

    try:
        structured_router = fast_llm.with_structured_output(RouteDecision)
        decision = await structured_router.ainvoke([
            SystemMessage(content=ROUTER_SYSTEM_PROMPT),
            HumanMessage(content="\n\n".join(context_parts)),
        ])
        if not decision.standalone_query.strip():
            return RouteDecision(intent=decision.intent, standalone_query=question)
        return decision
    except Exception as error:
        logger.warning("Router failed, falling back to qa_specific: %s", error)
        return RouteDecision(intent="qa_specific", standalone_query=question)
