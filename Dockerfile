FROM python:3.11-slim

ENV PYTHONDONTWRITEBYTECODE=1 \
    PYTHONUNBUFFERED=1 \
    HOST=0.0.0.0 \
    PORT=5000 \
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

# Install Python dependencies (use headless OpenCV and MediaPipe with mp.solutions support)
COPY requirements.txt .
RUN pip install --no-cache-dir --upgrade pip && \
    pip install --no-cache-dir \
    "flask>=2.0.0" \
    "opencv-python-headless>=4.5.0,<4.12" \
    "mediapipe==0.10.21" \
    "numpy>=1.21.0,<2.0" \
    "pyyaml>=6.0.0" \
    "imageio>=2.31.0" \
    "imageio-ffmpeg>=0.4.8"

COPY . .

RUN mkdir -p /app/uploads /app/output

EXPOSE 5000

CMD ["python", "app.py"]
