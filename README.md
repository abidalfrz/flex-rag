# Flex-RAG: Full-Stack Document Q&A Chatbot

> A full-stack Retrieval-Augmented Generation (RAG) web application for uploading documents and chatting with grounded, page-level citations, powered by **Next.js 16**, **Go (Gin)**, **FastAPI + LangChain**, **Groq**, **Gemini Embeddings**, **Pinecone**, **PostgreSQL**, and **Redis**.

[![Go](https://img.shields.io/badge/Go-1.24%2B-00ADD8?logo=go&logoColor=white)](https://go.dev/)
[![Python](https://img.shields.io/badge/Python-3.11%2B-3776AB?logo=python&logoColor=white)](https://www.python.org/)
[![FastAPI](https://img.shields.io/badge/FastAPI-AI_Engine-009688?logo=fastapi&logoColor=white)](https://fastapi.tiangolo.com/)
[![Next.js](https://img.shields.io/badge/Next.js-16-000000?logo=nextdotjs&logoColor=white)](https://nextjs.org/)
[![PostgreSQL](https://img.shields.io/badge/PostgreSQL-16-4169E1?logo=postgresql&logoColor=white)](https://www.postgresql.org/)
[![Redis](https://img.shields.io/badge/Redis-7-DC382D?logo=redis&logoColor=white)](https://redis.io/)
[![Pinecone](https://img.shields.io/badge/Pinecone-Vector_DB-000000)](https://www.pinecone.io/)

---

## Table of Contents

- [About the Project](#about-the-project)
- [Key Features](#key-features)
- [System Architecture](#system-architecture)
- [Tech Stack](#tech-stack)
- [Project Structure](#project-structure)
- [Getting Started](#getting-started)
  - [Option A: Run with Docker Compose](#option-a-run-with-docker-compose)
  - [Option B: Manual Local Setup](#option-b-manual-local-setup)
- [Environment Variables](#environment-variables)
- [API Reference](#api-reference)
- [RAG Evaluation](#rag-evaluation)
- [CI/CD & VPS Deployment](#cicd--vps-deployment)
- [License](#license)

---

## About the Project

Flex-RAG is an end-to-end document Q&A system where users can upload PDF, DOCX, TXT, or Markdown files, ask specific questions or request global summaries, and receive streamed answers linked to the exact source page.

The architecture is split into three decoupled services:

1. **Next.js Frontend (`frontend/`)**: Responsive chat and document workspace with light/dark theme switching, SSE token streaming, inline page citations, session history, and GSAP motion.
2. **Go Backend Gateway (`backend/`)**: Built with Gin and `pgx/v5`. Owns authentication (`HttpOnly` cookie JWT), file uploads with SHA-256 deduplication, session and message persistence in PostgreSQL, Redis rate limiting (fail-open), and SSE streaming proxy to the AI engine.
3. **Python FastAPI AI Engine (`ai/`)**: Pure stateless AI service powered by LangChain. Handles document parsing, chunking, pre-computed summaries, hybrid search (Pinecone + PostgreSQL Full-Text Search with Reciprocal Rank Fusion), intent routing, query rewriting, rolling chat memory compaction, and Groq LLM streaming.

---

## Key Features

- **Multi-Format Document Ingestion**: Supports `.pdf` (PyMuPDF), `.docx` (`python-docx`), `.txt`, and `.md` files with per-user SHA-256 deduplication to avoid redundant embedding and vector storage costs.
- **Hybrid Search + RRF**: Combines dense semantic search in Pinecone (`gemini-embedding-001`, 768 dims, isolated per `user_id` namespace) with lexical keyword search in PostgreSQL (`tsvector` + GIN index) fused via Reciprocal Rank Fusion.
- **Intent Router & Query Rewriting**: Classifies each user turn into `qa_specific`, `summarize_doc`, or `follow_up_only` and rewrites pronoun-heavy follow-ups into self-contained queries.
- **Global Document Summarization**: Pre-computes structured summaries during ingestion (with Map-Reduce for long documents) so global summary requests do not miss content outside Top-K chunks.
- **Rolling Conversation Memory**: Keeps recent chat turns verbatim and asynchronously compacts older turns into a rolling session summary in PostgreSQL.
- **Prompt Injection Defense**: Uses per-request salted XML boundaries, explicit instruction hierarchy, structured `<document filename="..." page="...">` metadata, and anti-leakage rules across all LLM prompts.
- **Secure Auth & Internal Isolation**: Uses `HttpOnly` (`SameSite=Lax`) JWT cookies between browser and Go, and `X-Internal-API-Key` between Go and FastAPI.

---

## System Architecture

```text
┌────────────────────────────────────┐
│     Frontend (Next.js 16 :3000)    │
│  Auth · Uploads · SSE Chat · UI    │
└─────────────────┬──────────────────┘
                  │ HTTP + HttpOnly Cookie / SSE
                  ▼
┌────────────────────────────────────┐         ┌──────────────────────────────┐
│     Backend (Go / Gin :8080)       │────────▶│        Redis (:6379)         │
│  JWT Auth · Dedup · Rate Limit     │         │   Rate Limiting (Fail-Open)  │
│  Upload Storage · SSE Proxy        │         └──────────────────────────────┘
└────────┬──────────────────┬────────┘
         │                  │ HTTP + X-Internal-API-Key
         │                  ▼
         │      ┌────────────────────────────────────┐         ┌──────────────────────────────┐
         │      │     AI Engine (FastAPI :8000)      │────────▶│   Pinecone Serverless        │
         │      │  Parse · Chunk · Router · RRF      │         │  Dense Vectors (ns=user_id)  │
         │      │  Summarizer · Memory · Streaming   │         └──────────────────────────────┘
         │      └───────────┬────────────┬───────────┘
         │                  │            │                     ┌──────────────────────────────┐
         │                  │            └────────────────────▶│   Groq LLM & Gemini Embed    │
         ▼                  ▼                                  │  gpt-oss-120b/20b · emb-001  │
┌────────────────────────────────────┐                         └──────────────────────────────┘
│        PostgreSQL 16 (:5432)       │
│  users · documents · chunks (GIN)  │
│  chat_sessions · chat_messages     │
└────────────────────────────────────┘
```

---

## Tech Stack

| Layer | Technology |
| :--- | :--- |
| **Frontend** | Next.js 16 (App Router, Turbopack), React 19, TypeScript, Tailwind CSS v4, GSAP, `react-markdown` |
| **Backend Gateway** | Go 1.24+, Gin, `pgx/v5`, `golang-jwt/v5`, `bcrypt`, `go-redis/v9` |
| **AI Engine** | Python 3.11+, FastAPI, LangChain, `psycopg[binary]`, PyMuPDF, `python-docx` |
| **LLM & Embeddings** | Groq (`openai/gpt-oss-120b` + `openai/gpt-oss-20b`), Google Gemini (`gemini-embedding-001`, 768 dims) |
| **Databases** | PostgreSQL 16 (`tsvector` FTS + relational state), Pinecone Serverless, Redis 7 |
| **DevOps** | Docker, Docker Compose, GitHub Actions (CI + GHCR CD to VPS) |

---

## Project Structure

```text
Flex-RAG/
├── .github/workflows/
│   ├── ci.yml                     # Go vet/test/build, ESLint/Next build, Python compile/Ruff
│   └── deploy.yml                 # Build & push images to GHCR + SSH deploy to VPS
├── ai/
│   ├── ingestion/                 # Parser, chunker, document summarizer, ingestion pipeline
│   ├── providers/                 # Groq LLM, Gemini embeddings, Pinecone vector store
│   ├── rag/                       # Router/rewriter, hybrid retriever, memory, generator, service
│   ├── eval/                      # Golden dataset, evaluation runner, evaluation report
│   ├── tests/                     # FastAPI & RAG unit tests
│   ├── config.py                  # Pydantic settings
│   ├── main.py                    # FastAPI app & internal endpoints
│   ├── repository.py              # PostgreSQL repository (FTS + session memory)
│   ├── schemas.py                 # Request/response schemas
│   ├── Dockerfile
│   ├── ruff.toml
│   └── README.md
├── backend/
│   ├── cmd/api/                   # Go entrypoint
│   ├── internal/                  # config, domain, handler, middleware, repository, service, client
│   ├── migrations/
│   │   └── 001_init_rag.up.sql    # Shared PostgreSQL schema
│   ├── Dockerfile
│   └── TESTING_GUIDE.txt
├── frontend/
│   ├── app/                       # Next.js App Router pages & global OKLCH styles
│   ├── components/                # AuthView, WorkspaceApp, Sidebar, ChatMessageBubble, etc.
│   ├── lib/                       # API client & TypeScript types
│   └── Dockerfile
├── docker-compose.yml             # Local full-stack build & run
├── docker-compose.prod.yml        # VPS production stack (GHCR images)
├── .env.example
└── rag_system_design.md           # Full architecture blueprint
```

---

## Getting Started

### Prerequisites

- **Docker & Docker Compose** (for Option A), or:
- **Python** `3.11+`, **Go** `1.24+`, **Node.js** `22+`, **PostgreSQL** `16+`, **Redis** `7+` *(optional — backend fails open if Redis is unavailable)*
- Free API keys from [Groq](https://console.groq.com/keys), [Google AI Studio](https://aistudio.google.com/apikey), and [Pinecone](https://app.pinecone.io/)

### Option A: Run with Docker Compose

1. Clone the repository and create your root `.env` file:
   ```bash
   git clone https://github.com/abidalfrz/flex-rag.git
   cd flex-rag
   cp .env.example .env
   ```
2. Fill in `GROQ_API_KEY`, `GEMINI_API_KEY`, `PINECONE_API_KEY`, and set `CORS_ORIGIN=http://localhost:3000` and `NEXT_PUBLIC_API_URL=http://localhost:8080` in `.env`.
3. Build and start all services:
   ```bash
   docker compose up --build -d
   ```
4. If your Pinecone index does not exist yet, create it once:
   ```bash
   docker compose exec ai python -c "from ai.config import get_settings; from pinecone import Pinecone, ServerlessSpec; s = get_settings(); pc = Pinecone(api_key=s.pinecone_api_key); print('Exists') if pc.has_index(s.pinecone_index_name) else pc.create_index(name=s.pinecone_index_name, dimension=s.embedding_dim, metric='cosine', spec=ServerlessSpec(cloud='aws', region='us-east-1'))"
   ```
5. Open [http://localhost:3000](http://localhost:3000).

### Option B: Manual Local Setup

#### 1. Database & Redis
Create the PostgreSQL database and apply the schema migration:
```bash
createdb flex_rag
psql -d flex_rag -f backend/migrations/001_init_rag.up.sql
```
Start Redis (optional):
```bash
docker run -d --name flex-rag-redis -p 6379:6379 redis:7-alpine
```

#### 2. AI Engine (`ai/`)
See [`ai/README.md`](ai/README.md) for detailed instructions. Quick start from the **repository root**:
```bash
cp ai/.env.example ai/.env
# Fill in GROQ_API_KEY, GEMINI_API_KEY, PINECONE_API_KEY, DATABASE_URL, INTERNAL_API_KEY

pip install -r ai/requirements.txt
uvicorn ai.main:app --host 127.0.0.1 --port 8000 --reload
```

#### 3. Go Backend (`backend/`)
```bash
cd backend
cp .env.example .env
# Ensure DATABASE_URL and INTERNAL_API_KEY match ai/.env

go mod download
go run ./cmd/api
```

#### 4. Next.js Frontend (`frontend/`)
```bash
cd frontend
cp .env.local.example .env.local
npm install
npm run dev
```
Open [http://localhost:3000](http://localhost:3000) in your browser.

---

## Environment Variables

### Go Backend (`backend/.env`)

| Variable | Required | Default | Description |
| :--- | :---: | :--- | :--- |
| `APP_PORT` | No | `8080` | HTTP server port |
| `DATABASE_URL` | Yes | - | PostgreSQL connection string |
| `REDIS_ADDR` | No | `127.0.0.1:6379` | Redis address (`host:port`) |
| `AI_SERVICE_URL` | No | `http://127.0.0.1:8000` | Base URL of the FastAPI AI service |
| `INTERNAL_API_KEY` | Yes | - | Shared secret sent in `X-Internal-API-Key` to AI service |
| `JWT_SECRET` | Yes | - | Secret key for signing JWT auth cookies |
| `JWT_EXPIRY_HOURS` | No | `24` | Auth cookie & JWT lifetime in hours |
| `COOKIE_SECURE` | No | `false` | Set `true` only when serving over HTTPS |
| `UPLOAD_DIR` | No | `./uploads` | Directory for uploaded source files |
| `CORS_ORIGIN` | Yes | `http://localhost:3000` | Allowed frontend origin |

### AI Engine (`ai/.env`)

| Variable | Required | Default | Description |
| :--- | :---: | :--- | :--- |
| `GROQ_API_KEY` | Yes | - | Groq API key |
| `GROQ_FAST_MODEL` | No | `openai/gpt-oss-20b` | Fast model for routing, summaries, and memory |
| `GROQ_GENERATION_MODEL` | No | `openai/gpt-oss-120b` | Primary model for streamed answer generation |
| `GROQ_FALLBACK_MODEL` | No | `openai/gpt-oss-20b` | Fallback model if primary generation fails |
| `GEMINI_API_KEY` | Yes | - | Google AI Studio API key |
| `GEMINI_EMBEDDING_MODEL` | No | `gemini-embedding-001` | Embedding model name |
| `EMBEDDING_DIM` | No | `768` | Vector dimension matching Pinecone index |
| `PINECONE_API_KEY` | Yes | - | Pinecone API key |
| `PINECONE_INDEX_NAME` | No | `flex-rag-chunks` | Pinecone serverless index name |
| `DATABASE_URL` | Yes | - | Shared PostgreSQL connection string |
| `INTERNAL_API_KEY` | Yes | - | Shared secret required on internal AI endpoints |

### Frontend (`frontend/.env.local`)

| Variable | Required | Example | Description |
| :--- | :---: | :--- | :--- |
| `NEXT_PUBLIC_API_URL` | Yes | `http://localhost:8080` | Public base URL of the Go backend API |

---

## API Reference

### Go Backend (`http://localhost:8080`)

| Method | Endpoint | Auth | Description |
| :--- | :--- | :---: | :--- |
| `GET` | `/health` | No | Service health check |
| `POST` | `/api/auth/register` | No | Create account and set `HttpOnly` JWT cookie |
| `POST` | `/api/auth/login` | No | Authenticate user and set `HttpOnly` JWT cookie |
| `POST` | `/api/auth/logout` | No | Clear auth cookie |
| `GET` | `/api/auth/me` | Yes | Return current authenticated user |
| `POST` | `/api/documents` | Yes | Upload document (`multipart/form-data`, SHA-256 dedup, triggers AI ingestion) |
| `GET` | `/api/documents` | Yes | List user's uploaded documents |
| `DELETE` | `/api/documents/:id` | Yes | Delete vectors in Pinecone, rows in PostgreSQL, and file on disk |
| `POST` | `/api/chats` | Yes | Create a new chat session |
| `GET` | `/api/chats` | Yes | List user's chat sessions |
| `GET` | `/api/chats/:id/messages` | Yes | Fetch message history for a session |
| `POST` | `/api/chats/:id/messages/stream` | Yes | Stream assistant reply via SSE (`meta`, `citations`, `token`, `done`) |
| `DELETE` | `/api/chats/:id` | Yes | Delete a chat session and its messages |

### AI Engine Internal Endpoints (`http://127.0.0.1:8000`)

All `/api/*` endpoints require the `X-Internal-API-Key` header.

| Method | Endpoint | Description |
| :--- | :--- | :--- |
| `GET` | `/health` | Health check (`{"status": "ok"}`) |
| `POST` | `/api/documents/ingest` | Parse, chunk, summarize, insert chunks to PostgreSQL, and upsert vectors to Pinecone |
| `DELETE` | `/api/documents/{document_id}` | Delete vectors for a document from Pinecone (`namespace=user_id`) |
| `POST` | `/api/rag/chat/stream` | Route query, run hybrid search, and stream SSE tokens |
| `POST` | `/api/rag/sessions/{session_id}/summarize` | Compact older session messages into rolling memory summary |

---

## RAG Evaluation

Evaluated on a 14-question golden benchmark (13 answerable + 1 out-of-scope anti-hallucination test) against `Guidebook Peserta Penambangan Data.pdf` (see [`ai/eval/EVAL_REPORT.md`](ai/eval/EVAL_REPORT.md)):

| Metric | Score | Description |
| :--- | :---: | :--- |
| **Recall@5** | **100.00%** | Share of answerable queries whose target chunk appears in Top-5 |
| **MRR** | **0.9231** | Mean Reciprocal Rank of the first relevant chunk |
| **Faithfulness** | **100.00%** | Groundedness against retrieved context (LLM-as-a-Judge) |

---

## CI/CD & VPS Deployment

- **CI (`.github/workflows/ci.yml`)**: Runs on every push and PR to `main` — executes Go `vet`/`test`/`build`, Next.js ESLint + production build, and Python `compileall` + `ruff check`.
- **CD (`.github/workflows/deploy.yml`)**: Automatically triggers when CI passes on `main` — builds and pushes `flex-rag-backend`, `flex-rag-ai`, and `flex-rag-frontend` images to GHCR, then deploys via SSH using `docker-compose.prod.yml`.

---

## License

This project is open source and available under the [MIT License](LICENSE).
