# ShortForge ai-service (Python FastAPI). Written, NOT executed on the build VM
# (Docker is not installed there) — run on a machine with Docker to verify.
FROM python:3.12-slim
WORKDIR /app
COPY requirements.txt ./
RUN pip install --no-cache-dir -r requirements.txt
COPY app/ ./app/
EXPOSE 8000
CMD ["uvicorn", "app.main:app", "--host", "0.0.0.0", "--port", "8000"]
