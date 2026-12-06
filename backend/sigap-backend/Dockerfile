FROM python:3.11-slim

WORKDIR /app

COPY requirements.txt .

RUN pip install --no-cache-dir -r requirements.txt

COPY . .

# Pastikan folder uploads dapat ditulis oleh non-root user (kebutuhan Hugging Face Spaces)
RUN mkdir -p /app/uploads && chmod -R 777 /app/uploads

EXPOSE 8000

CMD ["sh", "-c", "uvicorn app.main:app --host 0.0.0.0 --port ${PORT:-8000}"]
