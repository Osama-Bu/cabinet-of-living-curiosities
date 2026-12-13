# Cabinet of Living Curiosities

A naturalist's cabinet that comes to life: real 18th- and 19th-century plates from the [Biodiversity Heritage Library](https://www.biodiversitylibrary.org/), cut together like a heartbeat and seen through a brass porthole. Some of the creatures walk out of their plates.

## The five scenes

1. **The Cabinet Opens.** A seven-bladed iris opens on twenty plates that cut on a 150 BPM heartbeat. Each bar is three beats plus a quick "lub-dub" pair, and the last cuts speed up. The montage stops on Thornton's *Strelitzia* from the Temple of Flora, which then grows out of the porthole into the hero (a match-cut).
2. **Living Specimens.** Six plates hang at different parallax depths. A streamertail hummingbird, a morpho, a triggerfish, a Hercules beetle and a jellyfish leave their own plates, which show an empty branch or empty paper while they are gone. They visit the other plates and come home. The routes are timed in beats.
3. **The Drawers.** Eight cabinet drawers, one per category. Hover over one and its front swings down to show a montage cutting inside. Click one to zoom into a full-screen gallery for that category.
4. **Under the Lens.** The plate is soft and sepia except under a magnifying glass that follows the pointer. Under the glass it is sharp and in full colour, with barrel distortion, chromatic fringing and a brass rim. When the pointer is idle the glass wanders on its own. The plate changes every 8 beats.
5. **The Cabinet Closes.** As you scroll, the cuts slow down and settle on a solar eclipse. The iris closes over it like aperture blades, and *Finis* is written in by hand.

## Design intent

- **Real patina only.** All 82 images are BHL scans (see [ATTRIBUTION.md](ATTRIBUTION.md)). None is generated art or stock.
- **One look over everything.** Every image goes through one WebGL2 shader ([src/gl/shaders.ts](src/gl/shaders.ts)) that adds the halftone-dotted vignette or deckled edge, radial chromatic aberration, film grain, the porthole or polygonal iris, a halftone dissolve between cuts, the lens, and the "vacancy" mask that paints paper where a creature has left. The HTML layer gets the same treatment: an animated grain overlay, a 4 px halftone screen, a lens vignette and split-colour text shadows.
- **Musical timing.** All timing comes from one value (`BEAT` in [src/montage.ts](src/montage.ts)). Montages, gallery cuts and creature routes are all written in beats.
- **Palette:** cream, parchment, sepia, faded indigo, botanical green, rust and brass. Colours are clamped in the shader, so nothing renders as pure black or pure white.
- **Type:** Pinyon Script for species names, Mrs Saint Delafield for the signature, IM Fell English (and its SC cut) for everything else. No monospace anywhere.
- **Sound** is optional and off by default. It is a procedural WebAudio ambience with room tone, paper rustles, a cabinet creak and distant synthetic birdsong, plus a soft tick on each cut. There are no audio files, so there is nothing to license.
- **Accessibility:** with `prefers-reduced-motion`, cuts are three times slower, the fast run at the end of the intro is removed and the grain stops. Drawers work from the keyboard (Tab, then Enter; Esc and the arrow keys work in the gallery).

## Run locally

```bash
npm install
npm run dev        # http://localhost:5173  (add ?skip to jump past the intro)
npm run build      # static site in dist/
npm run preview
```

The build is fully static with a relative base, so `dist/` can be deployed as-is to Vercel, Netlify or GitHub Pages. This repo deploys to GitHub Pages through `.github/workflows/deploy.yml`.

## Stack

Vite + vanilla TypeScript · GSAP (ScrollTrigger, ticker and timelines) · hand-written WebGL2 with one canvas for everything, plates kept in sync with DOM rects every frame · WebAudio.

## Rebuilding the image set

The scripts in `scripts/` are optional. The images they produce are already committed. They need Python 3 with Pillow, NumPy and OpenCV, and a `curl` that Flickr's CDN accepts (Git-for-Windows' curl works):

```bash
python scripts/scrape_search.py <workdir>          # scrape BHL Flickr public search pages for candidates
python scripts/contact_sheets.py <workdir>         # contact sheets for curating by eye
python scripts/download_plates.py <workdir> .      # download the picks in scripts/selection.json, make web sizes, write src/plates.json
python scripts/make_sprites.py .                   # cut the creatures out (paper keying + GrabCut), write src/sprites.json
node scripts/make_attribution.mjs                  # regenerate ATTRIBUTION.md
```

Images: Biodiversity Heritage Library, public domain. Code: MIT.
