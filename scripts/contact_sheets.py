import json, sys, os, io, urllib.request, shutil
CURL = os.environ.get("CURL", "curl")
from concurrent.futures import ThreadPoolExecutor
from PIL import Image, ImageDraw
D = sys.argv[1]; N = int(sys.argv[2]) if len(sys.argv) > 2 else 60
c = json.load(open(os.path.join(D, os.environ.get("OUTNAME","candidates.json"))))
def get(u):
    try:
        import subprocess
        return Image.open(io.BytesIO(subprocess.run([CURL, "-sf", u], capture_output=True, timeout=60).stdout)).convert("RGB")
    except Exception: return None
for cat, ps in c.items():
    ps = [p for p in ps if p["w"] * p["h"] > 0][:N]
    thumbs = list(ThreadPoolExecutor(16).map(lambda p: get(p["url_l"].replace("_b.jpg", "_m.jpg")), ps))
    S = 200; cols = 10; rows = (len(ps) + cols - 1) // cols
    sheet = Image.new("RGB", (cols * S, rows * S), (40, 40, 40)); dr = ImageDraw.Draw(sheet)
    for i, t in enumerate(thumbs):
        if t is None: continue
        t.thumbnail((S - 6, S - 20)); x, y = (i % cols) * S, (i // cols) * S
        sheet.paste(t, (x + 3, y + 18)); dr.rectangle([x, y, x + 34, y + 16], fill=(200, 0, 0)); dr.text((x + 3, y + 2), str(i), fill=(255, 255, 255))
    sheet.save(os.path.join(D, os.environ.get("PFX","sheet_")+f"{cat}.jpg"), quality=80)
    print(cat, len(ps))
