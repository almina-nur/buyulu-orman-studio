export const IDLE = "BEKLEME";
const WINDOW = 5;
const VOTES = 4;
const FAST_VOTES = 3;
const FAST_CONFIDENCE = 0.80;
const MIN_FAST_SPAN_MS = 180;
const RELEASE = 3;
const MAX_GAP_MS = 1250;

// Kapı tarayıcıya özeldir. Bir istemcinin hareketi diğerini etkilemez.
export class GestureGate {
  constructor(threshold, requireNeutral = false) {
    this.threshold = threshold;
    this.latched = requireNeutral;
    this.clearWindow();
  }

  clearWindow() {
    this.frames = [];
    this.neutral = 0;
    this.lastAt = null;
  }

  update({ label, confidence, has_hand }, at) {
    if (this.lastAt !== null && at - this.lastAt > MAX_GAP_MS) this.clearWindow();
    this.lastAt = at;

    const clear = !has_hand || (label === IDLE && confidence >= this.threshold);
    if (clear) {
      this.frames = [];
      this.neutral += 1;
      if (this.neutral >= RELEASE) this.latched = false;
      return null;
    }
    this.neutral = 0;
    if (this.latched) return null;

    const candidate = confidence >= this.threshold && label !== IDLE ? label : null;
    this.frames.push({ label: candidate, confidence, at });
    if (this.frames.length > WINDOW) this.frames.shift();
    // Son kare de aday olmalı. Düşük güven oylamayı kazanamaz.
    if (!candidate) return null;
    const recent = this.frames.slice(-FAST_VOTES);
    const fast = recent.length === FAST_VOTES && at - recent[0].at >= MIN_FAST_SPAN_MS
      && recent.every((frame) => frame.label === candidate
        && frame.confidence >= Math.max(this.threshold, FAST_CONFIDENCE));
    const steady = this.frames.length === WINDOW
      && this.frames.filter((frame) => frame.label === candidate).length >= VOTES;
    if (!fast && !steady) return null;

    this.latched = true;
    this.frames = [];
    return candidate;
  }
}
