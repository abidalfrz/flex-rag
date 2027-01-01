# Flex-RAG AI Engine API

**FastAPI + LangChain** service powering the document ingestion, hybrid search, and streaming Q&A pipeline in **Flex-RAG** using **Groq LLMs** (`openai/gpt-oss-120b` & `openai/gpt-oss-20b`), **Google Gemini Embeddings** (`gemini-embedding-001`), **Pinecone Serverless**, and **PostgreSQL Full-Text Search** (`tsvector`).

---

## Prerequisites

- **Python 3.11+**
- **PostgreSQL 16+** (initialized with `../backend/migrations/001_init_rag.up.sql`)
- Free API keys from:
  - **Groq** (`GROQ_API_KEY`): https://console.groq.com/keys
  - **Google AI Studio / Gemini** (`GEMINI_API_KEY`): https://aistudio.google.com/apikey
  - **Pinecone** (`PINECONE_API_KEY`): https://app.pinecone.io/

---

## 1. Configure Environment Variables (`ai/.env`)

From the **repository root**, copy `ai/.env.example` to `ai/.env`:

**Linux / macOS / Git Bash:**
```bash
cp ai/.env.example ai/.env
```

**Windows (PowerShell / CMD):**
```powershell
copy ai\.env.example ai\.env
```

Open `ai/.env` and fill in your API keys, PostgreSQL URL, and internal secret (must match `backend/.env`):

```env
GROQ_API_KEY=gsk_your_groq_key_here
GROQ_FAST_MODEL=openai/gpt-oss-20b
GROQ_GENERATION_MODEL=openai/gpt-oss-120b
GROQ_FALLBACK_MODEL=openai/gpt-oss-20b

GEMINI_API_KEY=AIza_your_gemini_key_here
GEMINI_EMBEDDING_MODEL=gemini-embedding-001
EMBEDDING_DIM=768

PINECONE_API_KEY=pcsk_your_pinecone_key_here
PINECONE_INDEX_NAME=flex-rag-chunks

DATABASE_URL=postgres://postgres:root@127.0.0.1:5433/flex_rag?sslmode=disable
INTERNAL_API_KEY=dev-internal-api-key-change-me
```

---

## 2. Create a Virtual Environment & Install Dependencies

From the **repository root**:

**Linux / macOS:**
```bash
python3 -m venv .venv
source .venv/bin/activate
pip install -r ai/requirements.txt
```

**Windows (PowerShell):**
```powershell
python -m venv .venv
.venv\Scripts\Activate.ps1
pip install -r ai\requirements.txt
```

**Windows (Conda):**
```cmd
conda activate <your-env>
pip install -r ai\requirements.txt
```

---

## 3. Create the Pinecone Index (One-Time Setup)

The Pinecone index **must be a standard Dense Vector index (without a Document Schema)** so it is compatible with `langchain-pinecone` (Vectors API). Run from the **repository root**:

```bash
python -c "from ai.config import get_settings; from pinecone import Pinecone, ServerlessSpec; s = get_settings(); pc = Pinecone(api_key=s.pinecone_api_key); print('Index already exists:', s.pinecone_index_name) if pc.has_index(s.pinecone_index_name) else (pc.create_index(name=s.pinecone_index_name, dimension=s.embedding_dim, metric='cosine', spec=ServerlessSpec(cloud='aws', region='us-east-1')), print('Index created:', s.pinecone_index_name))"
```

*(Skip this step if a standard `768`-dimension `cosine` dense index named `flex-rag-chunks` already exists in your Pinecone account.)*

---

## 4. Run the FastAPI Server

Always run `uvicorn` from the **repository root** so `ai.*` package imports resolve cleanly:

```bash
uvicorn ai.main:app --host 127.0.0.1 --port 8000 --reload
```

The API will be available at **`http://127.0.0.1:8000`**.

- **Interactive Swagger UI:** `http://127.0.0.1:8000/docs`
- **Health check:** `http://127.0.0.1:8000/health`

---

## 5. Test the API

### Health check
```bash
curl http://127.0.0.1:8000/health
```
Expected response:
```json
{"status": "ok"}
```

### Ingest a document
All `/api/*` endpoints require `X-Internal-API-Key` matching `INTERNAL_API_KEY` in `ai/.env`:

```bash
curl -X POST http://127.0.0.1:8000/api/documents/ingest \
  -H "X-Internal-API-Key: dev-internal-api-key-change-me" \
  -F "user_id=user-001" \
  -F "document_id=doc-001" \
  -F "file=@sample.pdf"
```

### Stream a RAG chat response (SSE)
```bash
curl -N -X POST http://127.0.0.1:8000/api/rag/chat/stream \
  -H "Content-Type: application/json" \
  -H "X-Internal-API-Key: dev-internal-api-key-change-me" \
  -d "{\"user_id\": \"user-001\", \"session_id\": \"sess-001\", \"question\": \"Summarize the document\", \"document_ids\": [\"doc-001\"]}"
```

### Run unit tests
```bash
pytest ai/tests/test_ai_service.py -v
```

---

## Troubleshooting

- **`401 Unauthorized` on `/api/*` endpoints:** Make sure `INTERNAL_API_KEY` in `ai/.env` matches `INTERNAL_API_KEY` in `backend/.env` (or the `X-Internal-API-Key` header in your `curl` request).
- **Groq `404 model_not_found`:** Check the models enabled for your Groq API key and update `GROQ_FAST_MODEL`, `GROQ_GENERATION_MODEL`, and `GROQ_FALLBACK_MODEL` in `ai/.env`, then restart `uvicorn`.
- **Pinecone `400 This index has a document schema`:** The index was created with a Document Schema in the Pinecone Console. Delete it and recreate a standard dense index using **Step 3**.
- **`ModuleNotFoundError: No module named 'ai'`:** Run `uvicorn ai.main:app` from the **repository root** (`Flex-RAG/`), not inside `Flex-RAG/ai/`.
- **PostgreSQL connection error:** Verify `DATABASE_URL` in `ai/.env` points to the same PostgreSQL instance where `backend/migrations/001_init_rag.up.sql` was applied.
