FROM python:3.11-slim

ENV PYTHONDONTWRITEBYTECODE=1 \
    PYTHONUNBUFFERED=1 \
    SHIPMENT_ENABLE_LOCAL_MODEL=0

WORKDIR /app

COPY serve/requirements-cloud.txt /app/serve/requirements-cloud.txt
RUN pip install --no-cache-dir -r /app/serve/requirements-cloud.txt

COPY serve /app/serve

# Render/cloud hosts inject PORT automatically
CMD ["sh", "-c", "uvicorn serve.app:app --host 0.0.0.0 --port ${PORT:-8000}"]
