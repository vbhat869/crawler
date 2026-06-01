# Python 3.11 ML service (FastAPI)
FROM python:3.11-slim

WORKDIR /app

# Build tools for psycopg2 / scientific wheels.
RUN apt-get update && apt-get install -y --no-install-recommends \
    build-essential gcc \
    && rm -rf /var/lib/apt/lists/*

COPY requirements.txt ./
# Install a CPU-only PyTorch first so sentence-transformers does not drag in the
# multi-GB NVIDIA CUDA wheels (pointless on machines without an NVIDIA GPU).
RUN pip install --no-cache-dir torch==2.3.1 --index-url https://download.pytorch.org/whl/cpu \
    && pip install --no-cache-dir -r requirements.txt

# The spaCy model is an optional enhancement; tolerate a missing download so the
# image still builds offline (the rule engine falls back to its brand list).
RUN python -m spacy download en_core_web_sm || true

COPY . .

EXPOSE 8000

CMD ["uvicorn", "src.main:app", "--host", "0.0.0.0", "--port", "8000", "--reload"]
