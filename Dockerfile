FROM python:3.11-slim

ENV PYTHONDONTWRITEBYTECODE=1 \
    PYTHONUNBUFFERED=1 \
    HOST=0.0.0.0 \
    PORT=5000 \
    DB_PATH=/app/db_data/workouts.db \
    MAX_CONCURRENT_VIDEOS=2 \
    VIDEO_RETENTION_HOURS=24 \
    TF_ENABLE_ONEDNN_OPTS=0 \
    OMP_NUM_THREADS=1 \
    TF_NUM_INTEROP_THREADS=1 \
    TF_NUM_INTRAOP_THREADS=1 \
    TF_CPP_MIN_LOG_LEVEL=2

WORKDIR /app

# Install system dependencies required by OpenCV, MediaPipe, and video processing
RUN apt-get update && apt-get install -y --no-install-recommends \
    ffmpeg \
    libgl1 \
    libglib2.0-0 \
    libgomp1 \
    libsm6 \
    libxext6 \
    libxrender1 \
    && rm -rf /var/lib/apt/lists/*

# Install Python dependencies (mediapipe 0.10.18 supports both amd64 & arm64 with mp.solutions)
COPY requirements.txt .
RUN pip install --no-cache-dir --upgrade pip && \
    pip install --no-cache-dir \
    "flask>=2.0.0" \
    "gunicorn>=22.0.0" \
    "opencv-python-headless>=4.5.0,<4.12" \
    "mediapipe==0.10.18" \
    "numpy>=1.21.0,<2.0" \
    "pyyaml>=6.0.0" \
    "imageio>=2.31.0" \
    "imageio-ffmpeg>=0.4.8"

COPY . .

RUN mkdir -p /app/uploads /app/output /app/db_data

EXPOSE 5000

HEALTHCHECK --interval=30s --timeout=5s --start-period=15s --retries=3 \
    CMD python -c "import urllib.request; urllib.request.urlopen('http://127.0.0.1:5000/health', timeout=3)" || exit 1

CMD ["gunicorn", "--bind", "0.0.0.0:5000", "--workers", "1", "--threads", "4", "--timeout", "120", "app:app"]
