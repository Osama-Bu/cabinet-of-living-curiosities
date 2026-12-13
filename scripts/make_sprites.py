"""Isolate creatures from BHL plates into transparent PNG sprites.
Paper-colour keying + GrabCut refinement + connected-component cleanup (OpenCV).
Usage: python make_sprites.py PROJECT_ROOT"""
import cv2, numpy as np, os, sys, json
ROOT = sys.argv[1]
# name: (plate path, crop box as fractions x0,y0,x1,y1, min component fraction, extra exclusion boxes)
SPRITES = {
  "hummingbird": ("birds/48307512457", (0.03, 0.07, 0.90, 0.865), 0.002, [(0.19, 0.27, 0.46, 0.48, "pale")]),
  "morpho":      ("insects/50026108121", (0.215, 0.195, 0.895, 0.815), 0.002, []),
  "fish":        ("fish/48308049357", (0.07, 0.15, 0.90, 0.83), 0.002, []),
  "jelly":       ("marine/5980712221", (0.135, 0.095, 0.895, 0.89), 0.003, [(0.1, 0.715, 0.37, 0.9, "all")]),
  "beetle":      ("insects/6008555660", (0.035, 0.07, 0.985, 0.86), 0.004, []),
}
FILL_HOLES = {"fish", "morpho", "beetle"}
ERASE = {"hummingbird": [(0.33, 0.27, 0.50, 0.48), (0.28, 0.44, 0.40, 0.50)]}  # perch twig (fractions of crop)
out_dir = os.path.join(ROOT, "public", "sprites"); os.makedirs(out_dir, exist_ok=True)
meta = {}
for name, (plate, (x0, y0, x1, y1), minfrac, excl) in SPRITES.items():
    img = cv2.imread(os.path.join(ROOT, "public", "plates", plate + "-full.jpg"))
    H, W = img.shape[:2]
    X0, Y0, X1, Y1 = int(x0 * W), int(y0 * H), int(x1 * W), int(y1 * H)
    c = img[Y0:Y1, X0:X1].copy(); h, w = c.shape[:2]
    lab = cv2.cvtColor(c, cv2.COLOR_BGR2LAB).astype(np.float32)
    border = np.concatenate([lab[:8].reshape(-1, 3), lab[-8:].reshape(-1, 3), lab[:, :8].reshape(-1, 3), lab[:, -8:].reshape(-1, 3)])
    paper = np.median(border, axis=0)
    d = np.linalg.norm((lab - paper) * np.array([0.6, 1.4, 1.4]), axis=2)
    for (ex0, ey0, ex1, ey1, kind) in excl:  # suppress pale branch inside region
        bx0, by0, bx1, by1 = int((ex0 - x0) / (x1 - x0) * w), int((ey0 - y0) / (y1 - y0) * h), int((ex1 - x0) / (x1 - x0) * w), int((ey1 - y0) / (y1 - y0) * h)
        bx0, by0 = max(bx0, 0), max(by0, 0); bx1, by1 = min(bx1, w), min(by1, h)
        reg = c[by0:by1, bx0:bx1]; hsv = cv2.cvtColor(reg, cv2.COLOR_BGR2HSV)
        pale = (hsv[..., 1] < 90) & (hsv[..., 2] > 70) if kind == "pale" else np.ones(hsv.shape[:2], bool)
        d[by0:by1, bx0:bx1][pale] = 0
    fg = (d > 22).astype(np.uint8)
    fg = cv2.morphologyEx(fg, cv2.MORPH_CLOSE, np.ones((5, 5), np.uint8))
    n, labels, stats, _ = cv2.connectedComponentsWithStats(fg, 8)
    keep = np.zeros_like(fg)
    areas = stats[1:, cv2.CC_STAT_AREA]; big = areas.max()
    for i in range(1, n):
        if stats[i, cv2.CC_STAT_AREA] >= max(minfrac * h * w, 0.02 * big): keep[labels == i] = 1
    # GrabCut refinement seeded by the key
    gc = np.where(keep == 1, cv2.GC_PR_FGD, cv2.GC_PR_BGD).astype(np.uint8)
    gc[cv2.erode(keep, np.ones((9, 9), np.uint8)) == 1] = cv2.GC_FGD
    gc[cv2.dilate(keep, np.ones((25, 25), np.uint8)) == 0] = cv2.GC_BGD
    bgd, fgd = np.zeros((1, 65), np.float64), np.zeros((1, 65), np.float64)
    try:
        cv2.grabCut(c, gc, None, bgd, fgd, 3, cv2.GC_INIT_WITH_MASK)
        m = np.isin(gc, [cv2.GC_FGD, cv2.GC_PR_FGD]).astype(np.uint8)
    except cv2.error:
        m = keep
    m = m & cv2.dilate(keep, np.ones((7, 7), np.uint8))
    n, labels, stats, _ = cv2.connectedComponentsWithStats(m, 8)
    big = stats[1:, cv2.CC_STAT_AREA].max(); m2 = np.zeros_like(m)
    for i in range(1, n):
        if stats[i, cv2.CC_STAT_AREA] >= 0.02 * big: m2[labels == i] = 1
    if name in FILL_HOLES:
        ff = np.pad(m2, 1).copy(); cv2.floodFill(ff, None, (0, 0), 2)
        m2 = (ff[1:-1, 1:-1] != 2).astype(np.uint8)
    for (ex0, ey0, ex1, ey1) in ERASE.get(name, []):
        m2[int(ey0 * h):int(ey1 * h), int(ex0 * w):int(ex1 * w)] = 0
    # soft alpha: feather edges and let faint paper fade
    soft = np.clip((d - 10) / 25, 0, 1)
    if name in FILL_HOLES: soft = np.maximum(soft, cv2.erode(m2, np.ones((5, 5), np.uint8)).astype(np.float32))
    edge = cv2.GaussianBlur(m2.astype(np.float32), (0, 0), 1.2)
    alpha = np.clip(np.maximum(edge * soft, cv2.erode(m2, np.ones((3, 3), np.uint8)).astype(np.float32)) * edge * 1.15, 0, 1)
    ys, xs = np.where(alpha > 0.05); bx0, bx1, by0, by1 = xs.min(), xs.max() + 1, ys.min(), ys.max() + 1
    rgba = np.dstack([c, (alpha * 255).astype(np.uint8)])[by0:by1, bx0:bx1]
    s = 900 / max(rgba.shape[:2])
    if s < 1: rgba = cv2.resize(rgba, None, fx=s, fy=s, interpolation=cv2.INTER_AREA)
    cv2.imwrite(os.path.join(out_dir, name + ".png"), rgba, [cv2.IMWRITE_PNG_COMPRESSION, 9])
    # preview on dark bg
    a = rgba[..., 3:4] / 255.0; prev = (rgba[..., :3] * a + np.array([60, 40, 90]) * (1 - a)).astype(np.uint8)
    cv2.imwrite(os.path.join(ROOT, "scripts", "_prev_" + name + ".jpg"), prev)
    brd = np.concatenate([c[:8].reshape(-1, 3), c[-8:].reshape(-1, 3), c[:, :8].reshape(-1, 3), c[:, -8:].reshape(-1, 3)])
    pb, pg, pr = np.median(brd, axis=0) / 255.0
    meta[name] = dict(plate=plate.split("/")[1], paper=[round(float(pr), 3), round(float(pg), 3), round(float(pb), 3)], w=rgba.shape[1], h=rgba.shape[0],
                      src_box=[(X0 + bx0) / W, (Y0 + by0) / H, (X0 + bx1) / W, (Y0 + by1) / H])
    print(name, rgba.shape)
json.dump(meta, open(os.path.join(ROOT, "src", "sprites.json"), "w"), indent=1)
