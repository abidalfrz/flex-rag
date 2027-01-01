FROM python:3.11-slim
WORKDIR /app

COPY ai/requirements.txt ./ai/requirements.txt
RUN pip install --no-cache-dir -r ai/requirements.txt

COPY ai/ ./ai/

EXPOSE 8000
CMD ["uvicorn", "ai.main:app", "--host", "0.0.0.0", "--port", "8000"]
