import { VERT_PLATE, FRAG_PLATE, VERT_SPRITE, FRAG_SPRITE } from "./shaders";

export type Tex = { tex: WebGLTexture; w: number; h: number; aspect: number };
type Uniforms = Record<string, WebGLUniformLocation | null>;
type Prog = { p: WebGLProgram; u: Uniforms; aPos: number };

const PAPER: [number, number, number] = [0.91, 0.85, 0.72];

/** Everything about how a plate is drawn. Scenes mutate these freely; the renderer reads them each frame. */
export class PlateView {
  el: HTMLElement | null;
  rect = { x: 0, y: 0, w: 0, h: 0 };
  manualRect = false;
  tex: Tex | null = null;
  texB: Tex | null = null;
  mix = 1;
  shape: 0 | 1 | 2 = 0;
  fit: 0 | 1 = 0;
  iris = 1;
  irisSides = 0;
  irisRot = 0;
  zoom = { s: 1, x: 0, y: 0 };
  soft = 0;
  lens = { x: 0, y: 0, r: 0, mag: 2.2 };
  ca = 1;
  alpha = 1;
  flash = 0;
  ink = 1;
  hole: { tex: Tex; box: [number, number, number, number]; amt: number; paper: [number, number, number] } | null = null;
  visible = true;
  z = 0;
  /** optional clip rectangle in CSS px (e.g. a drawer tray partly hidden by its front) */
  scissor: { x: number; y: number; w: number; h: number } | null = null;
  constructor(el: HTMLElement | null) { this.el = el; }
  /** swap to a new texture with a quick halftone dissolve driven by caller (mix 0 -> 1) */
  cut(t: Tex, dissolve = true) {
    if (dissolve && this.tex) { this.texB = this.tex; this.mix = 0; } else { this.mix = 1; }
    this.tex = t;
  }
}

export type SpriteDraw = {
  tex: Tex; x: number; y: number; w: number; h: number; rot: number; flip: number;
  kind: number; move: number; phase: number; alpha: number; shadow: number; lift: number;
};

export class Renderer {
  canvas: HTMLCanvasElement;
  gl: WebGL2RenderingContext;
  dpr = 1;
  W = 0; H = 0;
  views: PlateView[] = [];
  /** when set, only these views (and sprites, if spritesOn) are drawn — used by full-screen overlays */
  solo: Set<PlateView> | null = null;
  spritesOn = true;
  sprites: (() => SpriteDraw | null)[] = [];
  private plate: Prog;
  private sprite: Prog;
  private grid: WebGLBuffer; private gridCount = 0;
  private quad: WebGLBuffer;
  private texCache = new Map<string, Promise<Tex>>();
  private white: Tex;
  time = 0;

  constructor(canvas: HTMLCanvasElement) {
    this.canvas = canvas;
    const gl = canvas.getContext("webgl2", { premultipliedAlpha: true, antialias: true, alpha: true, powerPreference: "high-performance" });
    if (!gl) throw new Error("WebGL2 unavailable");
    this.gl = gl;
    this.plate = this.program(VERT_PLATE, FRAG_PLATE);
    this.sprite = this.program(VERT_SPRITE, FRAG_SPRITE);
    this.quad = this.buffer(new Float32Array([0, 0, 1, 0, 0, 1, 0, 1, 1, 0, 1, 1]));
    // deformable grid for sprites
    const N = 28, v: number[] = [];
    for (let j = 0; j < N; j++) for (let i = 0; i < N; i++) {
      const a = i / N, b = j / N, c = (i + 1) / N, d = (j + 1) / N;
      v.push(a, b, c, b, a, d, a, d, c, b, c, d);
    }
    this.grid = this.buffer(new Float32Array(v)); this.gridCount = v.length / 2;
    const t = gl.createTexture()!;
    gl.bindTexture(gl.TEXTURE_2D, t);
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, 1, 1, 0, gl.RGBA, gl.UNSIGNED_BYTE, new Uint8Array([232, 217, 184, 255]));
    this.white = { tex: t, w: 1, h: 1, aspect: 1 };
    gl.enable(gl.BLEND);
    gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_ALPHA);
    this.resize();
    addEventListener("resize", () => this.resize());
  }

  private buffer(data: Float32Array) {
    const gl = this.gl, b = gl.createBuffer()!;
    gl.bindBuffer(gl.ARRAY_BUFFER, b); gl.bufferData(gl.ARRAY_BUFFER, data, gl.STATIC_DRAW);
    return b;
  }

  private program(vs: string, fs: string): Prog {
    const gl = this.gl;
    const sh = (type: number, src: string) => {
      const s = gl.createShader(type)!; gl.shaderSource(s, src); gl.compileShader(s);
      if (!gl.getShaderParameter(s, gl.COMPILE_STATUS)) throw new Error(gl.getShaderInfoLog(s) || "shader");
      return s;
    };
    const p = gl.createProgram()!;
    gl.attachShader(p, sh(gl.VERTEX_SHADER, vs)); gl.attachShader(p, sh(gl.FRAGMENT_SHADER, fs));
    gl.linkProgram(p);
    if (!gl.getProgramParameter(p, gl.LINK_STATUS)) throw new Error(gl.getProgramInfoLog(p) || "link");
    const u: Uniforms = {};
    const n = gl.getProgramParameter(p, gl.ACTIVE_UNIFORMS);
    for (let i = 0; i < n; i++) { const info = gl.getActiveUniform(p, i)!; u[info.name] = gl.getUniformLocation(p, info.name); }
    return { p, u, aPos: gl.getAttribLocation(p, "aPos") };
  }

  resize() {
    this.dpr = Math.min(devicePixelRatio || 1, 1.75);
    this.W = innerWidth; this.H = innerHeight;
    this.canvas.width = Math.round(this.W * this.dpr); this.canvas.height = Math.round(this.H * this.dpr);
  }

  load(url: string, premult = false): Promise<Tex> {
    const key = url + (premult ? "#p" : "");
    let pr = this.texCache.get(key);
    if (!pr) {
      pr = fetch(url).then(r => r.blob()).then(b => createImageBitmap(b, { premultiplyAlpha: premult ? "premultiply" : "none", colorSpaceConversion: "none" }))
        .then(img => {
          const gl = this.gl, tex = gl.createTexture()!;
          gl.bindTexture(gl.TEXTURE_2D, tex);
          gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, img);
          gl.generateMipmap(gl.TEXTURE_2D);
          gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR_MIPMAP_LINEAR);
          gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
          gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
          gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
          const ext = gl.getExtension("EXT_texture_filter_anisotropic");
          if (ext) gl.texParameterf(gl.TEXTURE_2D, ext.TEXTURE_MAX_ANISOTROPY_EXT, 4);
          const t = { tex, w: img.width, h: img.height, aspect: img.width / img.height };
          img.close();
          return t;
        });
      this.texCache.set(key, pr);
    }
    return pr;
  }

  add(v: PlateView) { this.views.push(v); return v; }
  remove(v: PlateView) { this.views = this.views.filter(x => x !== v); }

  render(time: number) {
    this.time = time;
    const gl = this.gl;
    gl.viewport(0, 0, this.canvas.width, this.canvas.height);
    gl.clearColor(0, 0, 0, 0);
    gl.clear(gl.COLOR_BUFFER_BIT);

    // read DOM rects (after GSAP has written transforms this tick)
    for (const v of this.views) {
      if (!v.manualRect && v.el) {
        const r = v.el.getBoundingClientRect();
        v.rect.x = r.left; v.rect.y = r.top; v.rect.w = r.width; v.rect.h = r.height;
      }
    }
    const vis = this.views.filter(v => v.visible && (!this.solo || this.solo.has(v)) && v.tex && v.alpha > 0.001 && v.rect.w > 1 &&
      v.rect.y < this.H + 40 && v.rect.y + v.rect.h > -40 && v.rect.x < this.W + 40 && v.rect.x + v.rect.w > -40);
    vis.sort((a, b) => a.z - b.z);

    const P = this.plate, u = P.u;
    gl.useProgram(P.p);
    gl.bindBuffer(gl.ARRAY_BUFFER, this.quad);
    gl.enableVertexAttribArray(P.aPos);
    gl.vertexAttribPointer(P.aPos, 2, gl.FLOAT, false, 0, 0);
    gl.uniform2f(u.uRes, this.W, this.H);
    gl.uniform1f(u.uTime, time);
    gl.uniform1f(u.uDpr, this.dpr);
    gl.uniform1i(u.uTex, 0); gl.uniform1i(u.uTexB, 1); gl.uniform1i(u.uHole, 2);
    for (const v of vis) {
      const r = v.rect;
      gl.uniform4f(u.uRect, r.x, r.y, r.w, r.h);
      gl.activeTexture(gl.TEXTURE0); gl.bindTexture(gl.TEXTURE_2D, v.tex!.tex);
      const b = v.mix < 0.999 && v.texB ? v.texB : v.tex!;
      gl.activeTexture(gl.TEXTURE1); gl.bindTexture(gl.TEXTURE_2D, b.tex);
      gl.uniform2f(u.uTexAspect, v.tex!.aspect, b.aspect);
      gl.uniform1f(u.uMix, v.mix);
      gl.uniform1i(u.uShape, v.shape);
      gl.uniform1i(u.uFit, v.fit);
      gl.uniform1f(u.uIris, v.iris);
      gl.uniform1f(u.uIrisSides, v.irisSides);
      gl.uniform1f(u.uIrisRot, v.irisRot);
      gl.uniform3f(u.uZoom, v.zoom.s, v.zoom.x, v.zoom.y);
      gl.uniform1f(u.uSoft, v.soft);
      gl.uniform4f(u.uLens, v.lens.x, v.lens.y, v.lens.r, v.lens.mag);
      gl.uniform1f(u.uCA, v.ca);
      gl.uniform1f(u.uAlpha, v.alpha);
      gl.uniform1f(u.uFlash, v.flash);
      gl.uniform1f(u.uInk, v.ink);
      gl.activeTexture(gl.TEXTURE2);
      if (v.hole && v.hole.amt > 0.001) {
        gl.bindTexture(gl.TEXTURE_2D, v.hole.tex.tex);
        gl.uniform4f(u.uHoleBox, ...v.hole.box);
        gl.uniform1f(u.uHoleAmt, v.hole.amt);
        gl.uniform3f(u.uPaper, ...v.hole.paper);
      } else {
        gl.bindTexture(gl.TEXTURE_2D, this.white.tex);
        gl.uniform1f(u.uHoleAmt, 0);
        gl.uniform3f(u.uPaper, ...PAPER);
      }
      if (v.scissor) {
        const sc = v.scissor, d = this.dpr;
        if (sc.w <= 0 || sc.h <= 0) continue;
        gl.enable(gl.SCISSOR_TEST);
        gl.scissor(Math.floor(sc.x * d), Math.floor(this.canvas.height - (sc.y + sc.h) * d), Math.ceil(sc.w * d), Math.ceil(sc.h * d));
      }
      gl.drawArrays(gl.TRIANGLES, 0, 6);
      if (v.scissor) gl.disable(gl.SCISSOR_TEST);
    }
    if (!this.spritesOn) return;

    // sprites on top
    const S = this.sprite, su = S.u;
    gl.useProgram(S.p);
    gl.bindBuffer(gl.ARRAY_BUFFER, this.grid);
    gl.enableVertexAttribArray(S.aPos);
    gl.vertexAttribPointer(S.aPos, 2, gl.FLOAT, false, 0, 0);
    gl.uniform2f(su.uRes, this.W, this.H);
    gl.uniform1f(su.uTime, time);
    gl.uniform1f(su.uDpr, this.dpr);
    gl.uniform1i(su.uTex, 0);
    gl.activeTexture(gl.TEXTURE0);
    const draws = this.sprites.map(f => f()).filter((d): d is SpriteDraw => !!d && d.alpha > 0.001);
    for (const pass of [1, 0]) {
      for (const d of draws) {
        if (pass === 1 && d.shadow <= 0.001) continue;
        gl.bindTexture(gl.TEXTURE_2D, d.tex.tex);
        const off = pass === 1 ? 10 + d.lift * 26 : 0;
        gl.uniform4f(su.uRect, d.x + off * 0.6, d.y + off, d.w, d.h);
        gl.uniform1f(su.uRot, d.rot);
        gl.uniform1f(su.uFlip, d.flip);
        gl.uniform1i(su.uKind, d.kind);
        gl.uniform1f(su.uMove, d.move);
        gl.uniform1f(su.uPhase, d.phase);
        gl.uniform1f(su.uShadow, pass);
        gl.uniform1f(su.uAlpha, pass === 1 ? d.alpha * d.shadow : d.alpha);
        gl.uniform1f(su.uCA, 0.6 + d.lift * 1.6);
        gl.drawArrays(gl.TRIANGLES, 0, this.gridCount);
      }
    }
  }
}
