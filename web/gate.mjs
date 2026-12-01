export const IDLE = "BEKLEME";
const WINDOW = 5;
const VOTES = 4;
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
    this.frames.push(candidate);
    if (this.frames.length > WINDOW) this.frames.shift();
    // Son kare de aday olmalı. Düşük güven oylamayı kazanamaz.
    if (this.frames.length !== WINDOW || !candidate
        || this.frames.filter((frame) => frame === candidate).length < VOTES) return null;

    this.latched = true;
    this.frames = [];
    return candidate;
  }
}
