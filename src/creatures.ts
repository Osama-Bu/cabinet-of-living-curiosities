import type { PlateView, Renderer, SpriteDraw, Tex } from "./gl/renderer";
import { asset, SPRITES, type SpriteMeta } from "./data";
import { BEAT } from "./montage";

export type Kind = "hummingbird" | "morpho" | "fish" | "jelly" | "beetle";
const KIND_ID: Record<Kind, number> = { hummingbird: 0, morpho: 1, fish: 2, jelly: 3, beetle: 4 };

export type Pt = { x: number; y: number; s: number };
export type Anchor = () => Pt;
export type Segment = {
  beats: number;                    // duration in beats (keeps choreography on the pulse)
  to: Anchor;
  arc?: [number, number, number, number]; // control-point offsets in vmin (c1 from start, c2 from end)
  ease?: (t: number) => number;
  move?: number; lift?: number; s?: number; // target values reached at segment end
  hover?: number;                   // jitter amplitude in px while in this segment
};

const easeInOut = (t: number) => t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2;
export const ease = { inOut: easeInOut, out: (t: number) => 1 - Math.pow(1 - t, 3), in: (t: number) => t * t * t, lin: (t: number) => t, sine: (t: number) => 0.5 - 0.5 * Math.cos(Math.PI * t) };

const bez = (a: number, b: number, c: number, d: number, t: number) => {
  const u = 1 - t; return u * u * u * a + 3 * u * u * t * b + 3 * u * t * t * c + t * t * t * d;
};
const lerp = (a: number, b: number, t: number) => a + (b - a) * t;
const angLerp = (a: number, b: number, t: number) => { let d = b - a; while (d > Math.PI) d -= 2 * Math.PI; while (d < -Math.PI) d += 2 * Math.PI; return a + d * t; };

export class Creature {
  tex: Tex | null = null;
  meta: SpriteMeta;
  segs: Segment[] = [];
  t = 0; offset = 0;
  // live state
  x = 0; y = 0; s = 1; move = 0; lift = 0; rot = 0; flip = 1; flipT = 1; alpha = 1;
  private px = 0; private py = 0; private start: Pt & { move: number; lift: number } = { x: 0, y: 0, s: 1, move: 0, lift: 0 };
  private segIdx = -1;
  active = true;
  phase = Math.random() * 10;

  constructor(public kind: Kind, public home: PlateView) {
    this.meta = SPRITES[kind];
  }

  async load(r: Renderer) {
    this.tex = await r.load(asset(`sprites/${this.kind}.png`), true);
    this.home.hole = { tex: this.tex, box: this.meta.src_box, amt: 0, paper: this.meta.paper };
    r.sprites.push(() => this.draw());
    return this;
  }

  /** where the sprite sits when it is at home inside its plate */
  dockRect() {
    const r = this.home.rect, b = this.meta.src_box;
    return { x: r.x + (b[0] + b[2]) / 2 * r.w, y: r.y + (b[1] + b[3]) / 2 * r.h, w: (b[2] - b[0]) * r.w, h: (b[3] - b[1]) * r.h };
  }
  dock: Anchor = () => { const d = this.dockRect(); return { x: d.x, y: d.y, s: 1 }; };
  /** a point inside another plate, in that plate's normalised coordinates */
  static at(v: PlateView, u: number, w: number, s = 1): Anchor { return () => ({ x: v.rect.x + u * v.rect.w, y: v.rect.y + w * v.rect.h, s }); }
  static screen(u: number, w: number, s = 1): Anchor { return () => ({ x: u * innerWidth, y: w * innerHeight, s }); }

  choreograph(segs: Segment[], offsetBeats = 0) { this.segs = segs; this.offset = offsetBeats; }

  update(dt: number) {
    if (!this.segs.length || !this.tex) return;
    const total = this.segs.reduce((a, s) => a + s.beats, 0);
    this.t += dt / BEAT;
    let tt = ((this.t + this.offset) % total + total) % total;
    let i = 0;
    while (tt > this.segs[i].beats) { tt -= this.segs[i].beats; i++; }
    const seg = this.segs[i];
    if (i !== this.segIdx) { // capture the start state for this segment
      this.start = { x: this.x || this.dock().x, y: this.y || this.dock().y, s: this.s, move: this.move, lift: this.lift };
      if (i === 0) { const d = this.dock(); this.start = { ...d, move: 0, lift: 0 }; }
      this.segIdx = i;
    }
    const k = (seg.ease ?? easeInOut)(Math.min(1, tt / seg.beats));
    const B = seg.to();
    const vmin = Math.min(innerWidth, innerHeight) / 100;
    const a = seg.arc ?? [0, 0, 0, 0];
    // the starting point of the segment is re-anchored to the previous segment's live target, so parallax never tears the path
    const prev = this.segs[(i - 1 + this.segs.length) % this.segs.length].to();
    const A = i === 0 ? this.dock() : prev;
    this.x = bez(A.x, A.x + a[0] * vmin, B.x + a[2] * vmin, B.x, k);
    this.y = bez(A.y, A.y + a[1] * vmin, B.y + a[3] * vmin, B.y, k);
    this.s = lerp(i === 0 ? 1 : this.start.s, seg.s ?? B.s, k);
    this.move = lerp(this.start.move, seg.move ?? this.start.move, Math.min(1, k * 1.5));
    this.lift = lerp(this.start.lift, seg.lift ?? this.start.lift, k);
    const time = performance.now() / 1000;
    if (seg.hover) {
      const h = seg.hover * Math.min(1, this.move * 2);
      this.x += (Math.sin(time * 2.1 + this.phase) + 0.5 * Math.sin(time * 5.3)) * h;
      this.y += (Math.cos(time * 1.7 + this.phase) * 0.8 + 0.4 * Math.sin(time * 7.1)) * h;
    }
    // orientation from velocity
    const vx = this.x - this.px, vy = this.y - this.py;
    this.px = this.x; this.py = this.y;
    const speed = Math.hypot(vx, vy);
    const docked = this.move < 0.02 && this.lift < 0.02;
    if (this.kind === "hummingbird" || this.kind === "fish") {
      if (Math.abs(vx) > 0.6) this.flipT = vx > 0 ? -1 : 1;
      if (docked) this.flipT = 1;
      this.flip = lerp(this.flip, this.flipT, Math.min(1, dt * 9));
      const tilt = docked ? 0 : Math.max(-0.35, Math.min(0.35, vy * 0.025 * -this.flipT));
      this.rot = lerp(this.rot, tilt, Math.min(1, dt * 6));
    } else if (this.kind === "beetle") {
      const target = docked || speed < 0.3 ? this.rot : Math.atan2(vy, vx) - Math.PI;
      this.rot = angLerp(this.rot, docked ? 0 : target, Math.min(1, dt * 5));
    } else if (this.kind === "morpho") {
      const target = docked ? 0 : Math.max(-0.5, Math.min(0.5, vx * 0.03));
      this.rot = lerp(this.rot, target, Math.min(1, dt * 4));
    } else {
      this.rot = lerp(this.rot, docked ? 0 : Math.max(-0.2, Math.min(0.2, vx * 0.02)), Math.min(1, dt * 3));
    }
    if (docked) this.flip = this.flipT = 1;
    if (this.home.hole) this.home.hole.amt = docked ? 0 : 1;
  }

  draw(): SpriteDraw | null {
    if (!this.tex || !this.active || this.segIdx < 0 || !this.home.visible || this.home.alpha < 0.01) return null;
    const d = this.dockRect();
    if (d.w < 1) return null;
    return {
      tex: this.tex, x: this.x, y: this.y, w: d.w * this.s, h: d.h * this.s, rot: this.rot, flip: this.flip,
      kind: KIND_ID[this.kind], move: this.move, phase: this.phase, alpha: this.alpha * this.home.alpha,
      shadow: Math.min(1, this.lift * 1.4), lift: this.lift,
    };
  }
}
