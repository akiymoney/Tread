FROM python:3.11-slim
RUN apt-get update && apt-get install -y --no-install-recommends libgl1 libglib2.0-0 \
    && rm -rf /var/lib/apt/lists/*
WORKDIR /app
COPY requirements.txt .
RUN pip install --no-cache-dir -r requirements.txt
# Lane-seg weights pinned at build (HF 8bits-ai/YoloV8-Seg-Lane-Markings,
# card license MIT; training data undocumented, Ultralytics AGPL terms may
# apply -- see lane_model.py). Verified by sha256; only loaded when
# LANE_MODEL_ENABLED=1. Fetch failure must not break the deploy.
RUN mkdir -p /app/models && python3 -c "import urllib.request,hashlib;u='https://huggingface.co/8bits-ai/YoloV8-Seg-Lane-Markings/resolve/6d1909e02609e71cdcb1dca4906403a5374fec2b/yolov8m-v1/best.pt';d=urllib.request.urlopen(u,timeout=120).read();assert hashlib.sha256(d).hexdigest()=='959bee621acca8de5f8865c918e7a7a0574be0f562d5b38d0383b9d439233af1','lane weights sha mismatch';open('/app/models/lane-seg.pt','wb').write(d)" || echo "lane-seg weights fetch failed; LANE_MODEL_ENABLED will report unavailable"
COPY . .
CMD ["sh", "-c", "uvicorn main:app --host 0.0.0.0 --port ${PORT:-10000}"]
