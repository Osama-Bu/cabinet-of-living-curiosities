import gsap from "gsap";
import { PlateView, type Renderer } from "../gl/renderer";
import { Montage, BEAT, reducedMotion } from "../montage";
import { byId, PLATES, type Plate } from "../data";

// ~20 plates for the opening, alternating orders of nature so every cut is a contrast.
const ORDER = [
  "48683795088", "49887151918", "6008555660", "24745878841", "8232711662", "50026108121", "51023613371",
  "28602793806", "43838200330", "6197854762", "15645154966", "50423157728", "48832995342", "50890690057",
  "5980712221", "19242402564", "49833453166", "21985737334", "51222762914", "6197326061",
];
export const HOLD_ID = "6840907091"; // Temple of Flora — Strelitzia reginae; becomes the hero's centre plate

export async function runIntro(r: Renderer, heroTarget: () => Promise<PlateView>): Promise<void> {
  const root = document.getElementById("intro")!;
  const holeEl = root.querySelector<HTMLElement>(".intro-porthole")!;
  const nameEl = root.querySelector<HTMLElement>(".intro-name")!;
  const title = root.querySelector<HTMLElement>(".intro-title")!;
  const v = r.add(new PlateView(holeEl));
  v.shape = 1; v.iris = 0; v.irisSides = 7; v.z = 10; v.ca = 1.4;
  r.solo = new Set([v]); r.spritesOn = false;

  const plates: Plate[] = [...ORDER.map(byId).filter(Boolean), byId(HOLD_ID)];
  nameEl.textContent = "· · ·";
  gsap.to(nameEl, { opacity: 0.3, duration: BEAT, repeat: -1, yoyo: true });
  const m = await new Montage(r, v, plates, [1, 1, 1, 0.5, 0.5], "m").preload();
  gsap.killTweensOf(nameEl); gsap.set(nameEl, { opacity: 1 });

  let skipped = false;
  const finishPromise = new Promise<void>(resolve => {
    const tl = gsap.timeline();
    const exit = () => {
      if ((exit as any).done) return; (exit as any).done = true;
      tl.kill(); m.stop();
      m.cutTo(plates.length - 1, { flash: 0.2, dissolve: 0.12 });
      nameEl.textContent = "";
      heroTarget().then(t => flipToHero(r, v, t, root)).then(resolve);
    };
    root.querySelector(".skip")!.addEventListener("click", () => { skipped = true; exit(); });
    root.querySelector(".enter")!.addEventListener("click", exit);
    addEventListener("wheel", () => { if (title.classList.contains("show")) exit(); }, { passive: true });
    addEventListener("keydown", e => { if (e.key === "Enter" || e.key === " " || e.key === "ArrowDown") exit(); });
    addEventListener("touchmove", () => { if (title.classList.contains("show")) exit(); }, { passive: true });

    m.onCut = p => {
      nameEl.textContent = p.latin;
      gsap.fromTo(nameEl, { opacity: 0, y: 6, filter: "blur(3px)" }, { opacity: 1, y: 0, filter: "blur(0px)", duration: 0.18, ease: "power2.out" });
    };
    // 1. the iris opens on the beat (blades rotate as they retract)
    tl.to(v, { iris: 1, irisRot: 1.2, duration: BEAT * 4, ease: "power3.inOut" }, 0.2);
    m.cutTo(0, { dissolve: 0, flash: 0 });
    // 2. heartbeat montage: bars of four beats, the fourth split into lub-dub
    const speed = reducedMotion ? 3 : 1;
    let t = 0.2 + BEAT * 2;
    const beats = [1, 1, 1, 0.5, 0.5];
    const n = plates.length - 1;
    for (let i = 1; i < n; i++) {
      const tail = n - i;  // accelerate into the hold: the last four cuts tighten
      const b = tail <= 4 && !reducedMotion ? [0.5, 0.375, 0.375, 0.25][4 - tail] : beats[(i - 1) % beats.length];
      tl.call(() => m.cutTo(i), [], t);
      t += b * BEAT * speed;
    }
    // 3. the hold: a deep flash, and the cabinet names itself
    tl.call(() => { m.cutTo(n, { flash: 0.7, punch: 1.12, dissolve: 0.05 }); }, [], t);
    tl.to(v, { iris: 1.06, duration: BEAT * 2, ease: "power2.out" }, t);
    tl.call(() => title.classList.add("show"), [], t + BEAT);
    tl.to(nameEl, { opacity: 0, duration: BEAT * 2 }, t + BEAT * 3);
    tl.fromTo(title, { opacity: 0, y: 14 }, { opacity: 1, y: 0, duration: BEAT * 3, ease: "power2.out" }, t + BEAT);
    tl.call(exit, [], t + BEAT * 16); // gently move on by itself
    if (new URLSearchParams(location.search).has("skip")) exit(); // ?skip jumps straight to the hero
  });
  await finishPromise;
  void skipped;
}

/** Match-cut: the held plate grows out of its porthole into the hero's centre plate. */
function flipToHero(r: Renderer, v: PlateView, target: PlateView, root: HTMLElement) {
  return new Promise<void>(resolve => {
    const from = v.el!.getBoundingClientRect();
    target.el && (target.rect = (() => { const b = target.el!.getBoundingClientRect(); return { x: b.left, y: b.top, w: b.width, h: b.height }; })());
    v.manualRect = true;
    v.rect = { x: from.left, y: from.top, w: from.width, h: from.height };
    const to = target.rect;
    r.solo!.add(target);
    target.alpha = 0;
    const title = root.querySelector(".intro-title")!;
    const tl = gsap.timeline({
      onComplete: () => {
        r.remove(v); r.solo = null; r.spritesOn = true;
        root.classList.add("done"); root.style.display = "none";
        document.body.classList.remove("is-intro");
        resolve();
      },
    });
    tl.to(title, { opacity: 0, y: -10, duration: 0.4 }, 0);
    tl.to(v.rect, { x: to.x, y: to.y, w: to.w, h: to.h, duration: 1.3, ease: "power3.inOut" }, 0.1);
    tl.to(v, { iris: 1.6, irisSides: 0, ink: 0, duration: 1.1, ease: "power2.inOut" }, 0.1);
    tl.to(root, { backgroundColor: "rgba(21,16,12,0)", duration: 1.0, ease: "power1.in" }, 0.4);
    tl.to(target, { alpha: 1, duration: 0.35 }, 1.15);
    tl.to(v, { alpha: 0, duration: 0.35 }, 1.2);
  });
}

export const introPlates = () => PLATES.length;
