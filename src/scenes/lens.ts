import gsap from "gsap";
import { ScrollTrigger } from "gsap/ScrollTrigger";
import { PlateView, type Renderer, type Tex } from "../gl/renderer";
import { asset, CATEGORIES, PLATES, type Plate } from "../data";
import { BEAT, reducedMotion } from "../montage";
import { bus } from "../bus";

/**
 * A magnifying glass over a plate: soft sepia everywhere, sharp full colour under the glass.
 * Used both by the "Under the Lens" section and by the drawer deep-dive overlay.
 */
export class LensGallery {
  view: PlateView;
  plates: Plate[] = [];
  i = 0;
  private timer: gsap.core.Tween | null = null;
  private pointer = { x: 0, y: 0, inside: false, last: 0 };
  private lens = { x: 0, y: 0 };
  active = false;
  beatsPerPlate = 8;

  constructor(private r: Renderer, el: HTMLElement, private caption: { latin: HTMLElement; src: HTMLElement; cat?: HTMLElement }, stage: HTMLElement) {
    this.view = r.add(new PlateView(el));
    const v = this.view;
    v.shape = 0; v.fit = 1; v.soft = 1; v.ca = 0.6; v.z = 3; v.lens.mag = 2.4;
    stage.addEventListener("pointermove", e => { this.pointer.x = e.clientX; this.pointer.y = e.clientY; this.pointer.inside = true; this.pointer.last = performance.now(); });
    stage.addEventListener("pointerleave", () => (this.pointer.inside = false));
    gsap.ticker.add(() => this.frame());
  }

  private texFor(p: Plate): Promise<Tex> { return this.r.load(asset(p.files.full)); }

  async show(i: number, dissolve = true) {
    this.i = ((i % this.plates.length) + this.plates.length) % this.plates.length;
    const p = this.plates[this.i];
    const tex = await this.texFor(p);
    this.view.cut(tex, dissolve);
    gsap.killTweensOf(this.view, "mix,flash");
    gsap.to(this.view, { mix: 1, duration: 0.18, ease: "none" });
    this.view.flash = 0.25; gsap.to(this.view, { flash: 0, duration: 0.3 });
    this.view.zoom.s = 1.04; gsap.to(this.view.zoom, { s: 1, duration: BEAT * 3, ease: "power3.out" });
    const { latin, src, cat } = this.caption;
    latin.textContent = p.latin;
    src.textContent = p.source.replace(/[:;,.\s/]+$/, "");
    if (cat) cat.textContent = CATEGORIES.find(c => c.key === p.category)!.latin;
    gsap.fromTo([latin, src], { opacity: 0, y: 6 }, { opacity: 1, y: 0, duration: 0.3, stagger: 0.06 });
    bus.emit("cut");
    // warm the next plate
    this.texFor(this.plates[(this.i + 1) % this.plates.length]);
  }

  play(plates: Plate[], start = 0) {
    this.plates = plates;
    this.active = true;
    this.show(start, false);
    this.schedule();
  }
  private schedule() {
    this.timer?.kill();
    this.timer = gsap.delayedCall(this.beatsPerPlate * BEAT * (reducedMotion ? 2 : 1), () => { if (!this.active) return; this.show(this.i + 1); this.schedule(); });
  }
  next(d = 1) { this.show(this.i + d); this.schedule(); }
  stop() { this.active = false; this.timer?.kill(); }

  private frame() {
    const v = this.view;
    if (!this.active || v.rect.w < 2) { v.lens.r = 0; return; }
    const t = performance.now() / 1000;
    const idle = !this.pointer.inside || performance.now() - this.pointer.last > 3500;
    // idle: the glass wanders by itself in a slow Lissajous so the effect is always alive
    // wander within the image itself (contain-fit), not the whole rect
    const ta = v.tex ? v.tex.aspect : 1, ra = v.rect.w / v.rect.h;
    const iw = ra > ta ? v.rect.h * ta : v.rect.w, ih = ra > ta ? v.rect.h : v.rect.w / ta;
    const cx = v.rect.x + v.rect.w / 2, cy = v.rect.y + v.rect.h / 2;
    const tx = idle ? cx + iw * 0.32 * Math.sin(t * 0.37) : this.pointer.x;
    const ty = idle ? cy + ih * 0.30 * Math.sin(t * 0.53 + 1.3) : this.pointer.y;
    if (this.lens.x === 0 && this.lens.y === 0) { this.lens.x = cx; this.lens.y = cy; }
    const k = idle ? 0.03 : 0.22;
    this.lens.x += (tx - this.lens.x) * k; this.lens.y += (ty - this.lens.y) * k;
    v.lens.x = this.lens.x - v.rect.x; v.lens.y = this.lens.y - v.rect.y;
    v.lens.r = Math.min(innerWidth, innerHeight) * 0.17;
  }
}

export function setupLensSection(r: Renderer) {
  const stage = document.querySelector<HTMLElement>("#lens .lens-stage")!;
  const g = new LensGallery(r, stage.querySelector<HTMLElement>(".lens-plate")!, {
    latin: stage.querySelector<HTMLElement>(".lens-caption .latin")!,
    src: stage.querySelector<HTMLElement>(".lens-caption .src")!,
  }, stage);
  // interleave categories so consecutive cuts contrast
  const pools = CATEGORIES.map(c => PLATES.filter(p => p.category === c.key));
  const seq: Plate[] = [];
  for (let i = 0; seq.length < PLATES.length; i++) for (const pool of pools) if (pool[i]) seq.push(pool[i]);
  let started = false;
  ScrollTrigger.create({
    trigger: "#lens", start: "top 70%", end: "bottom 30%",
    onToggle: s => {
      if (s.isActive) { if (!started) { g.play(seq); started = true; } else { g.active = true; g.next(); } }
      else g.stop();
    },
  });
  // scroll scrubs gently through plates too: crossing each third of the section advances one plate
  ScrollTrigger.create({
    trigger: "#lens", start: "top top", end: "bottom bottom",
    onUpdate: s => { const step = Math.floor(s.progress * 3); if (started && step !== (g as any)._step) { (g as any)._step = step; if (s.progress > 0.02) g.next(); } },
  });
  return g;
}
