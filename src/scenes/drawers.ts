import gsap from "gsap";
import { PlateView, type Renderer } from "../gl/renderer";
import { asset, byCat, CATEGORIES, type Category } from "../data";
import { Montage } from "../montage";
import { LensGallery } from "./lens";

export function setupDrawers(r: Renderer) {
  const cabinet = document.querySelector<HTMLElement>("#drawers .cabinet")!;
  const deep = setupDeep(r);
  for (const cat of CATEGORIES) {
    const plates = byCat(cat.key);
    const d = document.createElement("div");
    d.className = "drawer"; d.tabIndex = 0; d.setAttribute("role", "button");
    d.setAttribute("aria-label", `${cat.english} drawer — ${plates.length} plates`);
    d.innerHTML = `<div class="hole"><div class="tray"></div></div>
      <div class="front"><div class="label"><b>${cat.latin}</b><small>${cat.english} · ${plates.length} plates</small></div><span class="knob"></span></div>`;
    cabinet.appendChild(d);
    const tray = d.querySelector<HTMLElement>(".tray")!;
    const front = d.querySelector<HTMLElement>(".front")!;
    const v = r.add(new PlateView(tray));
    v.shape = 0; v.fit = 0; v.alpha = 0; v.ca = 1.2; v.z = 2; v.scissor = { x: 0, y: 0, w: 0, h: 0 };
    const m = new Montage(r, v, plates, [0.75, 0.75, 0.5, 0.5, 0.75, 0.75], "m");
    let loaded: Promise<unknown> | null = null;
    const open = async () => {
      d.classList.add("peek");
      loaded ??= m.preload().then(() => { v.tex = v.tex ?? null; });
      await loaded;
      if (!d.classList.contains("peek")) return;
      gsap.to(v, { alpha: 1, duration: 0.25, delay: 0.12 });
      if (!m.running) m.start(1, Math.floor(Math.random() * plates.length));
    };
    const close = () => {
      d.classList.remove("peek");
      gsap.to(v, { alpha: 0, duration: 0.2, onComplete: () => m.stop() });
    };
    d.addEventListener("pointerenter", open);
    d.addEventListener("pointerleave", close);
    d.addEventListener("focus", open);
    d.addEventListener("blur", close);
    const go = () => deep.open(cat.key, tray.getBoundingClientRect());
    d.addEventListener("click", go);
    d.addEventListener("keydown", e => { if (e.key === "Enter" || e.key === " ") { e.preventDefault(); go(); } });
    // the tray is only visible above the drawer front as it swings down: clip the GL view to that window
    gsap.ticker.add(() => {
      if (v.alpha <= 0.001) return;
      const h = d.getBoundingClientRect(), f = front.getBoundingClientRect();
      v.scissor!.x = h.left; v.scissor!.y = h.top; v.scissor!.w = h.width; v.scissor!.h = Math.max(0, Math.min(h.bottom, f.top) - h.top);
    });
  }
}

function setupDeep(r: Renderer) {
  const root = document.getElementById("deep")!;
  const el = root.querySelector<HTMLElement>(".deep-plate")!;
  const g = new LensGallery(r, el, {
    latin: root.querySelector<HTMLElement>(".deep-caption .latin")!,
    src: root.querySelector<HTMLElement>(".deep-caption .src")!,
    cat: root.querySelector<HTMLElement>(".deep-caption .cat")!,
  }, root);
  g.view.alpha = 0;
  g.beatsPerPlate = 10;
  let prevSolo: Set<PlateView> | null = null;
  const close = () => {
    g.stop();
    gsap.to(g.view, { alpha: 0, duration: 0.3 });
    gsap.to(root, { opacity: 0, duration: 0.4, onComplete: () => { root.hidden = true; r.solo = prevSolo; r.spritesOn = true; document.body.style.overflow = ""; } });
  };
  root.querySelector(".close")!.addEventListener("click", close);
  root.querySelector(".prev")!.addEventListener("click", () => g.next(-1));
  root.querySelector(".next")!.addEventListener("click", () => g.next(1));
  addEventListener("keydown", e => {
    if (root.hidden) return;
    if (e.key === "Escape") close();
    if (e.key === "ArrowRight") g.next(1);
    if (e.key === "ArrowLeft") g.next(-1);
  });
  return {
    open(cat: Category, from: DOMRect) {
      root.hidden = false;
      document.body.style.overflow = "hidden";
      gsap.fromTo(root, { opacity: 0 }, { opacity: 1, duration: 0.45 });
      prevSolo = r.solo; r.solo = new Set([g.view]); r.spritesOn = false;
      // zoom out of the drawer: animate the GL rect from the tray to the full stage
      const v = g.view;
      v.manualRect = true;
      v.rect = { x: from.left, y: from.top, w: from.width, h: from.height };
      const to = el.getBoundingClientRect();
      v.alpha = 1;
      g.play(byCat(cat));
      gsap.to(v.rect, { x: to.left, y: to.top, w: to.width, h: to.height, duration: 0.8, ease: "power3.inOut", onComplete: () => { v.manualRect = false; } });
    },
  };
}

export { asset };
