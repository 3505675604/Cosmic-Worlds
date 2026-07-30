const FRAME_SAMPLE_CAPACITY = 240;

function median(sorted) {
  if (sorted.length === 0) return 0;
  const middle = Math.floor(sorted.length / 2);
  return sorted.length % 2 === 0
    ? (sorted[middle - 1] + sorted[middle]) / 2
    : sorted[middle];
}

function nearestRank(sorted, percentile) {
  if (sorted.length === 0) return 0;
  const index = Math.max(
    0,
    Math.min(sorted.length - 1, Math.ceil(sorted.length * percentile) - 1)
  );
  return sorted[index];
}

export class FrameMetrics {
  constructor() {
    this.samples = new Float64Array(FRAME_SAMPLE_CAPACITY);
    this.sampleCount = 0;
    this.nextSample = 0;
    this.lastTimestamp = null;
    this.drawCalls = 0;
    this.textures = 0;
    this.geometries = 0;
  }

  recordSuccessfulFrame(now, renderer) {
    if (Number.isFinite(now)) {
      if (this.lastTimestamp !== null) {
        this.samples[this.nextSample] = Math.max(0, now - this.lastTimestamp);
        this.nextSample = (this.nextSample + 1) % FRAME_SAMPLE_CAPACITY;
        this.sampleCount = Math.min(
          FRAME_SAMPLE_CAPACITY,
          this.sampleCount + 1
        );
      }
      this.lastTimestamp = now;
    }
    this.drawCalls = Number(renderer?.info?.render?.calls) || 0;
    this.textures = Number(renderer?.info?.memory?.textures) || 0;
    this.geometries = Number(renderer?.info?.memory?.geometries) || 0;
  }

  markDiscontinuity() {
    this.lastTimestamp = null;
  }

  reset() {
    this.samples.fill(0);
    this.sampleCount = 0;
    this.nextSample = 0;
    this.lastTimestamp = null;
    this.drawCalls = 0;
    this.textures = 0;
    this.geometries = 0;
  }

  snapshot() {
    const frameSamples = new Array(this.sampleCount);
    const oldest = this.sampleCount === FRAME_SAMPLE_CAPACITY
      ? this.nextSample
      : 0;
    for (let index = 0; index < this.sampleCount; index += 1) {
      frameSamples[index] = this.samples[
        (oldest + index) % FRAME_SAMPLE_CAPACITY
      ];
    }
    const sorted = [...frameSamples].sort((left, right) => left - right);
    return {
      frameSamples,
      medianFrameMs: median(sorted),
      p95FrameMs: nearestRank(sorted, 0.95),
      drawCalls: this.drawCalls,
      textures: this.textures,
      geometries: this.geometries
    };
  }
}

export class RenderLoop {
  constructor(update, render, requestFrame, cancelFrame) {
    this.update = update;
    this.render = render;
    this.requestFrame = requestFrame;
    this.cancelFrame = cancelFrame;
    this.running = false;
    this.frameId = null;
    this.lastNow = null;
    this.tick = this.tick.bind(this);
  }

  get pendingFrameCount() {
    return this.frameId === null ? 0 : 1;
  }

  start() {
    if (this.running) return;

    this.running = true;
    this.lastNow = null;
    this.frameId = this.requestFrame(this.tick);
  }

  stop() {
    if (!this.running) return;

    this.running = false;
    if (this.frameId !== null) {
      this.cancelFrame(this.frameId);
      this.frameId = null;
    }
  }

  tick(now) {
    if (!this.running) return;

    const delta = this.lastNow === null
      ? 0
      : Math.min((now - this.lastNow) / 1000, 0.05);
    this.lastNow = now;
    this.frameId = null;
    this.update(delta, now);
    if (!this.running) return;
    this.render(now);

    if (this.running && this.frameId === null) {
      this.frameId = this.requestFrame(this.tick);
    }
  }
}
