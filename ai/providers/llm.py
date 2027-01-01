from langchain_groq import ChatGroq


def create_fast_llm(settings):
    return ChatGroq(groq_api_key=settings.groq_api_key, model_name=settings.groq_fast_model, temperature=0.1)


def create_generation_llms(settings):
    candidate_models = [settings.groq_generation_model]
    if settings.groq_fallback_model and settings.groq_fallback_model != settings.groq_generation_model:
        candidate_models.append(settings.groq_fallback_model)
    return [
        (model_name, ChatGroq(groq_api_key=settings.groq_api_key, model_name=model_name, temperature=0.2))
        for model_name in candidate_models
    ]
