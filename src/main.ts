import "./style.css";
import gsap from "gsap";
import { ScrollTrigger } from "gsap/ScrollTrigger";
import { Renderer } from "./gl/renderer";
import { Ambience } from "./audio";
import { PLATES, CATEGORIES } from "./data";
import { runIntro } from "./scenes/intro";
import { setupHero } from "./scenes/hero";
import { setupDrawers } from "./scenes/drawers";
import { setupLensSection } from "./scenes/lens";
import { setupOutro } from "./scenes/outro";

gsap.registerPlugin(ScrollTrigger);
history.scrollRestoration = "manual";
scrollTo(0, 0);

const r = new Renderer(document.getElementById("gl") as HTMLCanvasElement);
gsap.ticker.lagSmoothing(500, 33);
if (import.meta.env.DEV) Object.assign(window as any, { __r: r, gsap });
// render last in each tick, after every GSAP tween and scene has written its state
gsap.ticker.add(time => r.render(time), false, false);

// film grain for the DOM layer (generated, not downloaded)
{
  const c = document.createElement("canvas"); c.width = c.height = 256;
  const x = c.getContext("2d")!, img = x.createImageData(256, 256);
  for (let i = 0; i < img.data.length; i += 4) { const g = Math.random() * 255; img.data[i] = img.data[i + 1] = img.data[i + 2] = g; img.data[i + 3] = 255; }
  x.putImageData(img, 0, 0);
  document.getElementById("grain")!.style.background = `url(${c.toDataURL()})`;
}

// sound toggle (muted by default)
const amb = new Ambience();
const sb = document.getElementById("sound")!;
sb.addEventListener("click", () => { const on = amb.toggle(); sb.setAttribute("aria-pressed", String(on)); sb.querySelector("span")!.textContent = on ? "on" : "off"; });

// credits index
document.querySelector("#credits .index")!.innerHTML = PLATES.map(p => {
  const cat = CATEGORIES.find(c => c.key === p.category)!.latin;
  const src = p.source.replace(/[:;,.\s/]+$/, "");
  return `<li><i>${p.latin}</i> — ${cat}. ${src}. <a href="${p.flickr}" target="_blank" rel="noopener">Flickr</a>${p.bhl ? ` · <a href="${p.bhl}" target="_blank" rel="noopener">BHL</a>` : ""}</li>`;
}).join("");

(async () => {
  const heroP = setupHero(r);
  setupDrawers(r);
  setupLensSection(r);
  await runIntro(r, () => heroP.then(h => h.center));
  const hero = await heroP;
  hero.start();
  setupOutro(r);
  ScrollTrigger.refresh();
})();
