const TARGET_DUTY_CYCLE = 0.12;
const MIN_INTERVAL_MS = 16;
const MAX_INTERVAL_MS = 1000;
const EMA_ALPHA = 0.25;
const MAX_SAMPLE_MS = 200;
const USER_ACTION_WINDOW_MS = 2000;

const closeChannel = (channel?: MessageChannel) => {
  if (!channel) {
    return;
  }
  channel.port1.onmessage = null;
  channel.port2.onmessage = null;
  channel.port1.close();
  channel.port2.close();
};

export class EntityStateThrottler {
  private _emaCostMs = 0;

  private _hasSample = false;

  private _throttleMs = 0;

  private _seenInitial = false;

  private _skipNextMeasure = false;

  private _fastPathUntil = -Infinity;

  private _probeInFlight = false;

  private _probeToken = 0;

  private _rafId?: number;

  private _mcA?: MessageChannel;

  private _mcB?: MessageChannel;

  private _destroyed = false;

  private _shouldPauseWhenHidden: () => boolean;

  constructor(shouldPauseWhenHidden: () => boolean = () => true) {
    this._shouldPauseWhenHidden = shouldPauseWhenHidden;
  }

  public getThrottleMs(): number {
    if (document.hidden && this._shouldPauseWhenHidden()) {
      return Infinity;
    }
    if (performance.now() < this._fastPathUntil) {
      return 0;
    }
    return this._throttleMs;
  }

  public markUserAction(): void {
    this._fastPathUntil = performance.now() + USER_ACTION_WINDOW_MS;
  }

  public onHidden(): void {
    this._cancelProbe();
  }

  public onVisible(): void {
    this._skipNextMeasure = true;
  }

  public recordSample(sampleMs: number): void {
    const clamped = Math.min(MAX_SAMPLE_MS, Math.max(0, sampleMs));
    this._emaCostMs = this._hasSample
      ? EMA_ALPHA * clamped + (1 - EMA_ALPHA) * this._emaCostMs
      : clamped;
    this._hasSample = true;
    const raw = this._emaCostMs / TARGET_DUTY_CYCLE;
    this._throttleMs =
      raw < MIN_INTERVAL_MS ? 0 : Math.min(MAX_INTERVAL_MS, Math.round(raw));
  }

  public measureUpdate(run: () => void): void {
    if (!this._seenInitial) {
      this._seenInitial = true;
      run();
      return;
    }
    if (this._skipNextMeasure) {
      this._skipNextMeasure = false;
      run();
      return;
    }
    if (this._destroyed || this._probeInFlight || document.hidden) {
      run();
      return;
    }

    const t0 = performance.now();
    run();
    if (!this._destroyed && !document.hidden) {
      this._startProbe(t0);
    }
  }

  public destroy(): void {
    if (this._destroyed) {
      return;
    }
    this._destroyed = true;
    this._cancelProbe();
    closeChannel(this._mcA);
    closeChannel(this._mcB);
    this._mcA = undefined;
    this._mcB = undefined;
  }

  private _cancelProbe(): void {
    this._probeToken++;
    this._probeInFlight = false;
    if (this._rafId !== undefined) {
      cancelAnimationFrame(this._rafId);
      this._rafId = undefined;
    }
  }

  private _startProbe(t0: number): void {
    if (typeof MessageChannel !== "function") {
      this.recordSample(performance.now() - t0);
      return;
    }

    this._probeInFlight = true;
    const token = ++this._probeToken;
    this._mcA ??= new MessageChannel();

    this._mcA.port1.onmessage = (ev: MessageEvent) => {
      if (ev.data !== token) {
        return;
      }
      if (this._destroyed || token !== this._probeToken || document.hidden) {
        if (token === this._probeToken) {
          this._probeInFlight = false;
        }
        return;
      }

      const jsMs = Math.max(0, performance.now() - t0);
      if (typeof requestAnimationFrame !== "function") {
        this._probeInFlight = false;
        this.recordSample(jsMs);
        return;
      }

      let rafFired = false;
      const id = requestAnimationFrame(() => {
        rafFired = true;
        this._rafId = undefined;
        if (this._destroyed || token !== this._probeToken || document.hidden) {
          if (token === this._probeToken) {
            this._probeInFlight = false;
          }
          return;
        }

        const tRaf = performance.now();
        this._mcB ??= new MessageChannel();
        this._mcB.port1.onmessage = (ev2: MessageEvent) => {
          if (ev2.data !== token) {
            return;
          }
          if (
            this._destroyed ||
            token !== this._probeToken ||
            document.hidden
          ) {
            if (token === this._probeToken) {
              this._probeInFlight = false;
            }
            return;
          }
          this._probeInFlight = false;
          this.recordSample(jsMs + Math.max(0, performance.now() - tRaf));
        };
        this._mcB.port2.postMessage(token);
      });
      if (!rafFired) {
        this._rafId = id;
      }
    };

    this._mcA.port2.postMessage(token);
  }
}
