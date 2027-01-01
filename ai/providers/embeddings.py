from langchain_google_genai import GoogleGenerativeAIEmbeddings


def create_embeddings(settings):
    return GoogleGenerativeAIEmbeddings(
        model=settings.gemini_embedding_model,
        google_api_key=settings.gemini_api_key,
        output_dimensionality=settings.embedding_dim,
    )
