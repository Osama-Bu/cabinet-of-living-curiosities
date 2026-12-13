"""Scrape BHL Flickr public search pages (no API key) for candidate plates.
Usage: python scrape_search.py OUTDIR"""
import re, json, sys, time, urllib.request, urllib.parse, os
OUT = sys.argv[1]
UA = {"User-Agent": "Mozilla/5.0 (Windows NT 10.0; Win64; x64)"}
QUERIES2 = {
  "birds": ["hummingbird", "parrot", "bird of paradise", "owl", "kingfisher"],
  "botanicals": ["botanical flower", "orchid", "lily", "cactus"],
  "insects": ["beetle", "butterfly", "moth", "dragonfly"],
  "fish": ["fish", "tropical fish"],
  "marine": ["jellyfish", "medusae", "radiolaria", "sea shells", "octopus"],
  "celestial": ["astronomy", "moon", "comet", "constellation"],
  "maps": ["map", "chart"],
  "anatomy": ["skeleton", "anatomy", "skull"],
}
def fetch(url):
    req = urllib.request.Request(url, headers=UA)
    return urllib.request.urlopen(req, timeout=30).read().decode("utf8", "replace")
def parse(h):
    out = []
    for m in re.finditer(r'\{"data":\{"_flickrModelRegistry":"photo-lite-models",(.*?)"id":"(\d+)"\},"exportMetaType":"model"\}', h):
        body, pid = m.group(1), m.group(2)
        t = re.search(r'"title":"((?:[^"\\]|\\.)*)"', body)
        d = re.search(r'"description":"((?:[^"\\]|\\.)*)"', body)
        l = re.search(r'"l":\{"data":\{"displayUrl":"([^"]+)","width":(\d+),"height":(\d+)', body)
        if not l: continue
        dec = lambda s: json.loads('"%s"' % s) if s else ""
        out.append(dict(id=pid, title=dec(t.group(1)) if t else "", desc=dec(d.group(1)) if d else "",
                        url_l="https:" + l.group(1).replace("\\/", "/"), w=int(l.group(2)), h=int(l.group(3))))
    return out
import os
if os.environ.get("Q2"):
    QUERIES = {"celestial": ["nebula", "eclipse", "planet", "aurora", "solar", "astronomical", "star chart"], "maps": ["atlas", "world map", "map of"]}
else:
    QUERIES = QUERIES2
res = {}
for cat, qs in QUERIES.items():
    seen = {}
    for q in qs:
        url = "https://www.flickr.com/search/?" + urllib.parse.urlencode(
            {"user_id": "61021753@N02", "text": q, "sort": "interestingness-desc", "view_all": 1})
        try:
            for p in parse(fetch(url)):
                p["query"] = q; seen.setdefault(p["id"], p)
        except Exception as e:
            print("ERR", cat, q, e)
        time.sleep(1)
    res[cat] = list(seen.values())
    print(cat, len(res[cat]))
json.dump(res, open(os.path.join(OUT, os.environ.get("OUTNAME","candidates.json")), "w"), indent=1)
