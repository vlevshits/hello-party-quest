export class PausableTimer {
  private timer: ReturnType<typeof setTimeout> | null = null;
  private deadlineMs = 0;
  private remainingMs = 0;
  private callback: (() => void) | null = null;

  schedule(delayMs: number, cb: () => void): void {
    this.clear();
    this.callback = cb;
    this.remainingMs = delayMs;
    this.deadlineMs = Date.now() + delayMs;
    this.timer = setTimeout(() => {
      this.timer = null;
      const fn = this.callback;
      this.callback = null;
      this.remainingMs = 0;
      fn?.();
    }, delayMs);
  }

  pause(): void {
    if (this.timer !== null) {
      clearTimeout(this.timer);
      this.timer = null;
      this.remainingMs = Math.max(50, this.deadlineMs - Date.now());
    }
  }

  resume(): boolean {
    if (this.callback && this.remainingMs > 0) {
      const cb = this.callback;
      this.schedule(this.remainingMs, cb);
      return true;
    }
    return false;
  }

  clear(): void {
    if (this.timer !== null) {
      clearTimeout(this.timer);
      this.timer = null;
    }
    this.callback = null;
    this.remainingMs = 0;
  }
}
