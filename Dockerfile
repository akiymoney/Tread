FROM python:3.11-slim
RUN apt-get update && apt-get install -y --no-install-recommends libgl1 libglib2.0-0 git \
    && rm -rf /var/lib/apt/lists/*
WORKDIR /app
COPY requirements.txt .
RUN pip install --no-cache-dir -r requirements.txt
# Live lanes (opt-in via LANES_ENABLED at runtime): pin upstream code at a
# fixed commit and strip official weights at build time. A fetch failure
# must not break the deploy or boxes: lanes then report unavailable.
ARG LANES_CODE_COMMIT=c903880678454dfd9b55a63022368db05c00bc6d
COPY lane_trial/fetch_lane_weights.py /tmp/fetch_lane_weights.py
RUN (git clone https://github.com/cfzd/Ultra-Fast-Lane-Detection-v2 /app/lane_code \
      && git -C /app/lane_code checkout "$LANES_CODE_COMMIT" \
      && python3 /tmp/fetch_lane_weights.py /app/lane_weights/ufld_culane_res18.pth) \
    || echo "WARNING: lane code/weights fetch failed; lanes will report unavailable"
ENV LANES_CODE_DIR=/app/lane_code LANES_WEIGHTS=/app/lane_weights/ufld_culane_res18.pth
COPY . .
CMD ["sh", "-c", "uvicorn main:app --host 0.0.0.0 --port ${PORT:-10000}"]
