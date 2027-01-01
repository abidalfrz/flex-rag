from functools import lru_cache
from pathlib import Path
from pydantic_settings import BaseSettings, SettingsConfigDict

AI_ROOT = Path(__file__).resolve().parent


class Settings(BaseSettings):
    model_config = SettingsConfigDict(env_file=AI_ROOT / ".env", env_file_encoding="utf-8", extra="ignore")

    groq_api_key: str = ""
    groq_fast_model: str = "openai/gpt-oss-20b"
    groq_generation_model: str = "openai/gpt-oss-120b"
    groq_fallback_model: str = "openai/gpt-oss-20b"

    gemini_api_key: str = ""
    gemini_embedding_model: str = "gemini-embedding-001"
    embedding_dim: int = 768

    pinecone_api_key: str = ""
    pinecone_index_name: str = "flex-rag-chunks"

    database_url: str = "postgres://postgres:root@127.0.0.1:5433/flex_rag?sslmode=disable"
    internal_api_key: str = ""
    cors_origins: str = "http://localhost:3000"

    chunk_size_chars: int = 1800
    chunk_overlap_chars: int = 250
    recent_history_limit: int = 6
    summary_trigger_messages: int = 10
    summary_trigger_tokens: int = 1500
    max_upload_size_mb: int = 20


@lru_cache(maxsize=1)
def get_settings():
    return Settings()
