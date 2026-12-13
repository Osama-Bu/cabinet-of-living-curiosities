"""Download curated BHL Flickr plates, make web variants, write attribution.
Usage: python download_plates.py CANDIDATE_DIR PROJECT_ROOT
Requires git-bash curl (env CURL) because Flickr blocks python's TLS client."""
import json, os, re, sys, io, subprocess, html
from concurrent.futures import ThreadPoolExecutor
from PIL import Image
CD, ROOT = sys.argv[1], sys.argv[2]
CURL = os.environ.get("CURL", "curl")
UA = "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0 Safari/537.36"
sel = json.load(open(os.path.join(ROOT, "scripts", "selection.json")))
cands = {f: json.load(open(os.path.join(CD, f))) for f in ("candidates.json", "cand2.json")}
def curl(url, ua=True):
    args = [CURL, "-sfL"] + (["-A", UA] if ua else []) + [url]
    return subprocess.run(args, capture_output=True, timeout=120).stdout
def best_url(pid, fallback):
    h = curl(f"https://www.flickr.com/photos/biodivlibrary/{pid}/").decode("utf8", "replace")
    best = None
    for key in ("k", "h", "l"):
        m = re.search(r'"%s":\{"displayUrl":"([^"]+)","width":(\d+),"height":(\d+)' % key, h)
        if m: best = ("https:" + m.group(1).replace("\\/", "/"), int(m.group(2)), int(m.group(3))); break
    album = re.findall(r'"title":"([^"]{3,200})","[^"]*":[^{}]*?"albumId"', h)
    return (best[0] if best else fallback), h
def slugify(s): return re.sub(r"[^a-z0-9]+", "-", s.lower()).strip("-")[:40] or "plate"
jobs = []
for cat, groups in sel.items():
    for fname, ccat, idxs in groups:
        for i in idxs:
            jobs.append((cat, cands[fname][ccat][i]))
def work(job):
    cat, p = job
    d = os.path.join(ROOT, "public", "plates", cat)
    if os.path.exists(os.path.join(d, p["id"] + "-400.webp")):
        img = Image.open(os.path.join(d, p["id"] + "-full.jpg")); url = None
    else:
        url, page = best_url(p["id"], p["url_l"]); img = None
    for attempt, u in enumerate([url, url, p["url_l"]] if img is None else []):
        try:
            img = Image.open(io.BytesIO(curl(u, ua=False))).convert("RGB"); break
        except Exception:
            import time; time.sleep(2 + attempt * 3)
    if img is None:
        print("FAILED", p["id"]); return None
    d = os.path.join(ROOT, "public", "plates", cat); os.makedirs(d, exist_ok=True)
    base = f"{p['id']}"
    full = img.copy(); full.thumbnail((2048, 2048), Image.LANCZOS); full.save(os.path.join(d, base + "-full.jpg"), quality=84, optimize=True, progressive=True)
    m = img.copy(); m.thumbnail((1200, 1200), Image.LANCZOS); m.save(os.path.join(d, base + "-1200.webp"), quality=82)
    t = img.copy(); t.thumbnail((400, 400), Image.LANCZOS); t.save(os.path.join(d, base + "-400.webp"), quality=78)
    desc = p.get("desc", "")
    book = html.unescape(re.sub(r"<[^>]+>", "", desc.split("\n")[0])).strip()
    bhl = re.search(r'biodiversitylibrary\.org/(?:page|item|bibliography)/\d+', desc)
    return dict(id=p["id"], category=cat, title=p["title"], source=book,
                bhl=("https://www." + bhl.group(0)) if bhl else None,
                flickr=f"https://www.flickr.com/photos/biodivlibrary/{p['id']}/",
                w=full.width, h=full.height,
                files=dict(full=f"/plates/{cat}/{base}-full.jpg", m=f"/plates/{cat}/{base}-1200.webp", s=f"/plates/{cat}/{base}-400.webp"))
out = []
with ThreadPoolExecutor(3) as ex:
    for r in ex.map(lambda j: (lambda: work(j))() if True else None, jobs):
        if r is None: continue
        out.append(r); print(r["category"], r["id"], r["w"], r["h"], r["source"][:60])
json.dump(out, open(os.path.join(ROOT, "src", "plates.json"), "w", encoding="utf8"), indent=1, ensure_ascii=False)
