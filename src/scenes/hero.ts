import gsap from "gsap";
import { ScrollTrigger } from "gsap/ScrollTrigger";
import { PlateView, type Renderer } from "../gl/renderer";
import { asset, byId } from "../data";
import { Creature, ease, type Anchor, type Kind } from "../creatures";

export type Hero = { views: Map<string, PlateView>; center: PlateView; creatures: Creature[]; start: () => void };

export async function setupHero(r: Renderer): Promise<Hero> {
  const views = new Map<string, PlateView>();
  const figs = [...document.querySelectorAll<HTMLElement>("#hero .hp")];
  await Promise.all(figs.map(async fig => {
    const el = fig.querySelector<HTMLElement>(".plate")!;
    const plate = byId(el.dataset.plate!);
    fig.style.aspectRatio = `${plate.w} / ${plate.h}`;
    const v = r.add(new PlateView(el));
    v.shape = 0; v.fit = 0; v.ca = 0.7; v.z = fig.classList.contains("hp-center") ? 1 : 2;
    v.tex = await r.load(asset(fig.classList.contains("hp-center") ? plate.files.full : plate.files.m));
    views.set(plate.id, v);
  }));
  const center = views.get("6840907091")!;

  // parallax: each plate drifts at its own depth as you scroll through the hero, plus a little with the pointer
  const mouse = { x: 0, y: 0 };
  addEventListener("pointermove", e => { mouse.x = e.clientX / innerWidth - 0.5; mouse.y = e.clientY / innerHeight - 0.5; });
  const prog = { p: 0 };
  ScrollTrigger.create({ trigger: "#hero", start: "top top", end: "bottom bottom", scrub: 0.6, onUpdate: s => (prog.p = s.progress) });
  const sm = { x: 0, y: 0 };
  gsap.ticker.add(() => {
    sm.x += (mouse.x - sm.x) * 0.06; sm.y += (mouse.y - sm.y) * 0.06;
    for (const fig of figs) {
      const d = parseFloat(fig.dataset.depth || "0");
      const isC = fig.classList.contains("hp-center");
      const y = -prog.p * d * innerHeight * 0.9 - sm.y * d * 60;
      const x = -sm.x * d * 80;
      if (isC) gsap.set(fig, { xPercent: -50, yPercent: -50, x, y, scale: 1 + prog.p * 0.06 });
      else gsap.set(fig, { x, y, rotate: sm.x * d * 4 });
    }
  });

  // ---- the residents -------------------------------------------------------
  const C = center;
  const bird = new Creature("hummingbird", views.get("48307512457")!);
  const morpho = new Creature("morpho", views.get("50026108121")!);
  const fish = new Creature("fish", views.get("48308049357")!);
  const beetle = new Creature("beetle", views.get("6008555660")!);
  const jelly = new Creature("jelly", views.get("5980712221")!);
  const creatures = [bird, morpho, fish, beetle, jelly];
  await Promise.all(creatures.map(c => c.load(r)));

  const vmin = () => Math.min(innerWidth, innerHeight) / 100;
  const near = (c: Creature, dx: number, dy: number, s: number): Anchor => () => { const d = c.dock(); return { x: d.x + dx * vmin(), y: d.y + dy * vmin(), s }; };
  const at = Creature.at, scr = Creature.screen;

  // Hummingbird: lifts off its perch, darts to the strelitzia, sips, darts again, goes home. (36 beats)
  bird.choreograph([
    { beats: 4, to: bird.dock, move: 0, lift: 0, s: 1 },
    { beats: 1.5, to: near(bird, 3, -5, 0.9), move: 1, lift: 1, hover: 2, ease: ease.out },
    { beats: 3, to: at(C, 0.36, 0.27, 0.62), arc: [16, -18, -10, -14], hover: 1 },
    { beats: 5, to: at(C, 0.36, 0.27, 0.62), hover: 6 },
    { beats: 2, to: at(C, 0.70, 0.46, 0.6), arc: [8, 10, -6, 8], hover: 1 },
    { beats: 4, to: at(C, 0.70, 0.46, 0.6), hover: 5 },
    { beats: 3, to: scr(0.5, 0.14, 0.55), arc: [10, -12, 12, 0], hover: 2 },
    { beats: 3.5, to: near(bird, 4, -6, 0.9), arc: [-16, -6, 12, -12], hover: 2 },
    { beats: 2, to: bird.dock, move: 0, lift: 0, s: 1, ease: ease.inOut },
    { beats: 8, to: bird.dock },
  ], 0);
  // Morpho: a bouncing, unhurried wander across the cabinet. (44 beats)
  morpho.choreograph([
    { beats: 10, to: morpho.dock, move: 0, lift: 0, s: 1 },
    { beats: 2, to: near(morpho, -3, -4, 0.85), move: 1, lift: 1, hover: 3, ease: ease.out },
    { beats: 4, to: scr(0.6, 0.28, 0.6), arc: [-10, 14, 12, -14], hover: 7 },
    { beats: 4, to: at(C, 0.30, 0.22, 0.48), arc: [-8, -14, 10, -12], hover: 7 },
    { beats: 4, to: at(C, 0.30, 0.22, 0.48), hover: 4 },
    { beats: 5, to: scr(0.24, 0.46, 0.55), arc: [-12, 10, 14, -6], hover: 8 },
    { beats: 5, to: scr(0.5, 0.18, 0.55), arc: [-6, -16, -14, 6], hover: 8 },
    { beats: 5, to: near(morpho, -2, -5, 0.85), arc: [14, -10, -10, -12], hover: 6 },
    { beats: 2, to: morpho.dock, move: 0, lift: 0, s: 1 },
    { beats: 3, to: morpho.dock },
  ], 0);
  // Fish: wriggles out of its plate and loops along the floor of the cabinet. (32 beats)
  fish.choreograph([
    { beats: 14, to: fish.dock, move: 0, lift: 0, s: 1 },
    { beats: 1.5, to: near(fish, 2, -2, 0.95), move: 1, lift: 0.7, hover: 1 },
    { beats: 3.5, to: scr(0.42, 0.88, 0.7), arc: [10, 6, -14, 2], hover: 2 },
    { beats: 4, to: scr(0.64, 0.86, 0.7), arc: [8, 4, -8, 4], hover: 2 },
    { beats: 3, to: scr(0.60, 0.68, 0.68), arc: [12, 2, 12, 2], hover: 2 },
    { beats: 4, to: scr(0.30, 0.66, 0.78), arc: [-10, -4, 12, -4], hover: 2 },
    { beats: 3, to: near(fish, 1, -2, 0.95), arc: [-10, 4, 10, -4], hover: 1.5 },
    { beats: 1.5, to: fish.dock, move: 0, lift: 0, s: 1 },
    { beats: 1.5, to: fish.dock },
  ], 6);
  // Beetle: trundles off, inspects the hem of the strelitzia plate, trundles back. (40 beats)
  beetle.choreograph([
    { beats: 18, to: beetle.dock, move: 0, lift: 0, s: 1 },
    { beats: 1, to: near(beetle, -1, -1, 0.9), move: 1, lift: 0.35 },
    { beats: 7, to: at(C, 0.92, 1.02, 0.55), arc: [-4, -8, 10, 0], ease: ease.sine },
    { beats: 4, to: at(C, 0.7, 0.98, 0.55), arc: [-4, 4, 4, -4], ease: ease.sine },
    { beats: 7, to: near(beetle, -1, -1, 0.9), arc: [8, -6, -8, -4], ease: ease.sine },
    { beats: 1.5, to: beetle.dock, move: 0, lift: 0, s: 1 },
    { beats: 1.5, to: beetle.dock },
  ], 20);
  // Jelly: rises like a lantern from its black water and sinks home again. (40 beats)
  jelly.choreograph([
    { beats: 6, to: jelly.dock, move: 0, lift: 0, s: 1 },
    { beats: 3, to: near(jelly, 0, -4, 1.0), move: 1, lift: 0.8, ease: ease.sine },
    { beats: 11, to: scr(0.80, 0.24, 0.95), arc: [2, -14, -4, 10], ease: ease.sine },
    { beats: 7, to: scr(0.70, 0.34, 0.9), arc: [-6, -4, 6, -6], ease: ease.sine },
    { beats: 10, to: near(jelly, 0, -2, 1.0), arc: [-2, 10, 0, -10], ease: ease.sine },
    { beats: 2, to: jelly.dock, move: 0, lift: 0, s: 1 },
    { beats: 1, to: jelly.dock },
  ], 12);

  let running = false;
  const visible = { on: true };
  ScrollTrigger.create({ trigger: "#hero", start: "top bottom", end: "bottom top", onToggle: s => (visible.on = s.isActive) });
  gsap.ticker.add((_t, dms) => {
    if (!running || !visible.on) return;
    const dt = Math.min(dms, 50) / 1000;
    for (const c of creatures) c.update(dt);
  });
  const start = () => { running = true; };
  return { views, center, creatures, start };
}

export type { Kind };
