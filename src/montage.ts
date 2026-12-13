import gsap from "gsap";
import type { PlateView, Renderer, Tex } from "./gl/renderer";
import { asset, type Plate } from "./data";
import { bus } from "./bus";

/** The whole site keeps time to one pulse: 150 BPM, a beat every 400 ms. */
export const BPM = 150;
export const BEAT = 60 / BPM;
export const reducedMotion = matchMedia("(prefers-reduced-motion: reduce)").matches;

/**
 * Heartbeat grammar: bars of four beats where the last beat splits into a "lub-dub" pair.
 * Values are in beats.
 */
export const HEARTBEAT = [1, 1, 1, 0.5, 0.5];

export class Montage {
  private i = 0;
  private timer: gsap.core.Tween | null = null;
  private texs: Tex[] = [];
  running = false;
  onCut: ((p: Plate, i: number) => void) | null = null;

  constructor(private r: Renderer, private view: PlateView, public plates: Plate[], public pattern = HEARTBEAT, public size: "m" | "s" | "full" = "m") {}

  async preload() {
    this.texs = await Promise.all(this.plates.map(p => this.r.load(asset(p.files[this.size]))));
    return this;
  }

  setPlates(plates: Plate[]) { this.plates = plates; this.i = 0; return this.preload(); }

  /** perform a single cut to plate index i */
  cutTo(i: number, opts: { flash?: number; punch?: number; dissolve?: number } = {}) {
    const v = this.view;
    this.i = ((i % this.plates.length) + this.plates.length) % this.plates.length;
    const tex = this.texs[this.i];
    if (!tex) return;
    v.cut(tex, (opts.dissolve ?? 0.09) > 0);
    gsap.killTweensOf(v, "mix,flash");
    gsap.to(v, { mix: 1, duration: opts.dissolve ?? 0.09, ease: "none" });
    v.flash = opts.flash ?? 0.35;
    gsap.to(v, { flash: 0, duration: 0.22, ease: "power2.out" });
    const punch = opts.punch ?? 1.05;
    gsap.killTweensOf(v.zoom);
    v.zoom.s = punch; v.zoom.x = (Math.random() - 0.5) * 0.02; v.zoom.y = (Math.random() - 0.5) * 0.02;
    gsap.to(v.zoom, { s: 1.0, x: 0, y: 0, duration: BEAT * 2, ease: "power3.out" });
    this.onCut?.(this.plates[this.i], this.i);
    bus.emit("cut", this.i);
  }

  /** run continuously, following the rhythmic pattern; `speed` scales beat length */
  start(speed = 1, startIndex = 0) {
    this.stop();
    this.running = true;
    let step = 0;
    this.i = startIndex - 1;
    const tick = () => {
      if (!this.running) return;
      this.cutTo(this.i + 1);
      const beats = this.pattern[step++ % this.pattern.length];
      this.timer = gsap.delayedCall(beats * BEAT * speed * (reducedMotion ? 3 : 1), tick);
    };
    tick();
  }

  stop() { this.running = false; this.timer?.kill(); this.timer = null; }
  get index() { return this.i; }
}
