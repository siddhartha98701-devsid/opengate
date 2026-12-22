FROM python:3.11-slim

WORKDIR /app

ENV PYTHONDONTWRITEBYTECODE=1 \
    PYTHONUNBUFFERED=1 \
    PORT=8080

COPY . .

RUN mkdir -p /app/data

EXPOSE 8080

CMD ["python3", "server.py"]
