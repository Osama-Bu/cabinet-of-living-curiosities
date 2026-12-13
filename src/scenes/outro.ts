import gsap from "gsap";
import { ScrollTrigger } from "gsap/ScrollTrigger";
import { PlateView, type Renderer } from "../gl/renderer";
import { byId } from "../data";
import { Montage } from "../montage";

// a slowing heartbeat that settles on the corona of a total eclipse — the sky's own iris closing
const SEQ = ["50325831073", "50026108121", "49887151918", "19677031520", "8232711662", "51008732486", "51239158145"];

export async function setupOutro(r: Renderer) {
  const el = document.querySelector<HTMLElement>("#outro .outro-porthole")!;
  const v = r.add(new PlateView(el));
  v.shape = 1; v.irisSides = 7; v.z = 2; v.ca = 1.4;
  const m = new Montage(r, v, SEQ.map(byId), [2, 2, 3, 3, 4, 6], "m");
  await m.preload();
  m.cutTo(0, { dissolve: 0, flash: 0 });
  const finis = document.querySelector<HTMLElement>("#outro .finis")!;
  const sig = document.querySelector<HTMLElement>("#outro .sig")!;
  let step = -1;
  ScrollTrigger.create({
    trigger: "#outro", start: "top top", end: "bottom bottom", scrub: true,
    onUpdate: s => {
      const p = s.progress;
      // slowing cuts with scroll, then hold on the eclipse
      const st = Math.min(SEQ.length - 1, Math.floor(Math.pow(Math.min(p / 0.45, 1), 0.6) * (SEQ.length - 1)));
      if (st !== step) { step = st; m.cutTo(st, { flash: st === SEQ.length - 1 ? 0.6 : 0.3 }); }
      // the iris closes like aperture blades
      const close = gsap.utils.clamp(0, 1, (p - 0.45) / 0.3);
      v.iris = 1 - gsap.parseEase("power2.in")(close);
      v.irisRot = close * 2.2;
      v.alpha = v.iris < 0.004 ? 0 : 1;
      // and the keeper signs the page, left to right like a pen
      const w1 = gsap.utils.clamp(0, 1, (p - 0.70) / 0.12), w2 = gsap.utils.clamp(0, 1, (p - 0.80) / 0.14);
      finis.style.clipPath = `inset(0 ${100 - w1 * 100}% 0 0)`;
      sig.style.clipPath = `inset(0 ${100 - w2 * 100}% 0 0)`;
    },
  });
}
