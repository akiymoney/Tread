FROM python:3.11-slim
RUN apt-get update && apt-get install -y --no-install-recommends libgl1 libglib2.0-0 \
    && rm -rf /var/lib/apt/lists/*
WORKDIR /app
COPY requirements.txt .
RUN pip install --no-cache-dir -r requirements.txt
# Lane-seg weights pinned at build: models/best.onnx from
# github.com/remalanon/Jadiktus-Lane-Detection at commit 54de6a2.
# That repo has no license file we could find; rights are unconfirmed
# (see lane_model.py). Verified by sha256; only loaded when
# LANE_MODEL_ENABLED=1. Fetch failure must not break the deploy.
RUN mkdir -p /app/models && python3 -c "import urllib.request,hashlib;u='https://raw.githubusercontent.com/remalanon/Jadiktus-Lane-Detection/54de6a2/models/best.onnx';d=urllib.request.urlopen(u,timeout=120).read();assert hashlib.sha256(d).hexdigest()=='7bf3cde8fd9232993f7458c33ace92a990192ca89fea3f6acf9eb2c769020e93','lane weights sha mismatch';open('/app/models/best.onnx','wb').write(d)" || echo "lane-seg weights fetch failed; LANE_MODEL_ENABLED will report unavailable"
COPY . .
CMD ["sh", "-c", "uvicorn main:app --host 0.0.0.0 --port ${PORT:-10000}"]
