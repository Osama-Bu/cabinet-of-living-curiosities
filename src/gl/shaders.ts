// All imagery passes through these two programs. The look of the whole site lives here.

export const VERT_PLATE = /* glsl */ `#version 300 es
in vec2 aPos;            // 0..1 grid
uniform vec4 uRect;      // x, y, w, h in CSS px (top-left origin)
uniform vec2 uRes;       // viewport CSS px
out vec2 vUv;
void main() {
  vUv = aPos;
  vec2 px = uRect.xy + aPos * uRect.zw;
  vec2 clip = (px / uRes) * 2.0 - 1.0;
  gl_Position = vec4(clip.x, -clip.y, 0.0, 1.0);
}`;

// Shared helpers: hash grain, halftone, sepia.
const COMMON = /* glsl */ `
float hash(vec2 p) { p = fract(p * vec2(123.34, 456.21)); p += dot(p, p + 45.32); return fract(p.x * p.y); }
vec3 sepia(vec3 c) {
  float l = dot(c, vec3(0.299, 0.587, 0.114));
  return mix(vec3(0.20, 0.13, 0.08), vec3(0.95, 0.88, 0.72), l);
}
// halftone dot coverage for a value v in [0,1] at pixel position p (rotated 45deg grid)
float halftone(vec2 p, float cell, float v) {
  if (v <= 0.002) return 0.0;
  mat2 r = mat2(0.7071, -0.7071, 0.7071, 0.7071);
  vec2 q = r * p / cell;
  vec2 f = fract(q) - 0.5;
  float d = length(f);
  float rad = sqrt(clamp(v, 0.0, 1.0)) * 0.62;
  return 1.0 - smoothstep(rad - 0.08, rad + 0.08, d);
}
`;

export const FRAG_PLATE = /* glsl */ `#version 300 es
precision highp float;
precision highp int;
in vec2 vUv;
out vec4 outColor;
uniform sampler2D uTex;      // current plate
uniform sampler2D uTexB;     // previous plate (for halftone dissolve)
uniform vec2 uTexAspect;     // x: aspect of uTex, y: aspect of uTexB
uniform float uMix;          // 0 => show B, 1 => show A (halftone dissolve)
uniform vec4 uRect;
uniform float uTime;
uniform float uDpr;
uniform int uShape;          // 0 = deckled rectangle, 1 = porthole, 2 = full bleed
uniform int uFit;            // 0 = cover, 1 = contain on paper
uniform float uIris;         // porthole opening 0..1+
uniform float uIrisSides;    // polygon sides of the aperture blades (0 = circle)
uniform float uIrisRot;
uniform vec3 uZoom;          // scale, panx, pany (ken burns)
uniform float uSoft;         // 0 = crisp colour, 1 = soft sepia (under the lens)
uniform vec4 uLens;          // x, y (rect px), radius px, magnification
uniform float uCA;           // chromatic aberration strength
uniform float uAlpha;
uniform float uFlash;        // cut flash 0..1
uniform float uInk;          // darkness of porthole surround (0..1)
// vacancy (sprite has left its plate): sprite alpha used as a mask
uniform sampler2D uHole;
uniform vec4 uHoleBox;       // normalised box in plate uv (x0,y0,x1,y1)
uniform float uHoleAmt;
uniform vec3 uPaper;
${COMMON}

vec2 fitUv(vec2 uv, float texAspect, vec2 size, int fit) {
  float ra = size.x / size.y;
  vec2 s;
  if (fit == 0) s = ra > texAspect ? vec2(1.0, texAspect / ra) : vec2(ra / texAspect, 1.0); // cover
  else          s = ra > texAspect ? vec2(ra / texAspect, 1.0) : vec2(1.0, texAspect / ra); // contain
  return (uv - 0.5) * s / uZoom.x + 0.5 + uZoom.yz;
}

vec3 samplePlate(sampler2D t, vec2 uv, float ca, float lod, vec2 dir) {
  vec3 c;
  c.r = textureLod(t, uv + dir * ca, lod).r;
  c.g = textureLod(t, uv, lod).g;
  c.b = textureLod(t, uv - dir * ca, lod).b;
  return c;
}

float inside(vec2 uv) { return step(0.0, uv.x) * step(0.0, uv.y) * step(uv.x, 1.0) * step(uv.y, 1.0); }

void main() {
  vec2 size = uRect.zw;
  vec2 p = (vUv - 0.5) * size;                 // px from centre
  vec2 fragPx = vUv * size;                    // px in rect
  float minS = min(size.x, size.y);
  float rNorm = length(p) / (0.5 * minS);      // 0 centre, 1 edge (circle)

  // --- shape mask with a halftone-dotted edge ---------------------------------
  float edgeVal;   // 1 fully inside, 0 outside, used to drive dot size
  float band = 0.0;
  if (uShape == 1) {
    float rr = max(uIris, 0.0001);
    float d = rNorm / rr;
    if (uIrisSides > 2.5) { // polygonal aperture
      float a = atan(p.y, p.x) + uIrisRot;
      float seg = 6.2831853 / uIrisSides;
      float k = cos(seg * 0.5) / cos(mod(a, seg) - seg * 0.5);
      d = mix(d / k, d, smoothstep(0.85, 1.0, uIris));
    }
    edgeVal = 1.0 - smoothstep(0.80, 1.0, d);
    band = smoothstep(0.80, 1.0, d);
  } else if (uShape == 0) {
    vec2 e = min(fragPx, size - fragPx);
    if (uFit == 1) { // deckle follows the image, not the rect
      float ra = size.x / size.y, ta = uTexAspect.x;
      vec2 s = ra > ta ? vec2(ra / ta, 1.0) : vec2(1.0, ta / ra);
      vec2 imgPx = size / s * uZoom.x;
      vec2 iuv = (vUv - 0.5) * s / uZoom.x + 0.5 + uZoom.yz;
      e = min(iuv, 1.0 - iuv) * imgPx;
    }
    float m = min(e.x, e.y);
    float bw = clamp(minS * 0.06, 10.0, 46.0);
    // deckle: wobble the edge with noise
    float wob = (hash(floor(fragPx / 9.0)) - 0.5) * 6.0;
    edgeVal = m < 0.0 ? 0.0 : smoothstep(0.0, bw, m + wob);
    band = 1.0 - edgeVal;
  } else {
    edgeVal = 1.0;
  }
  float cell = 5.0 * uDpr * 0.75 + 2.0;
  float dots = halftone(gl_FragCoord.xy, cell, edgeVal);
  float mask = edgeVal >= 0.999 ? 1.0 : dots;
  if (uShape == 2) mask = 1.0;
  if (mask < 0.01) discard;

  // --- image ---------------------------------------------------------------
  vec2 dir = normalize(p + 0.0001) / size * 2.0;
  float caAmt = uCA * (0.6 + 2.2 * rNorm * rNorm) * minS * 0.004;
  float lod = uSoft * 2.6;
  vec2 uvA = fitUv(vUv, uTexAspect.x, size, uFit);
  vec3 col = samplePlate(uTex, uvA, caAmt / minS, lod, normalize(p + 0.0001));
  float inA = uFit == 1 ? inside(uvA) : 1.0;

  // vacancy: paint paper where the sprite used to be
  if (uHoleAmt > 0.001) {
    vec2 hb = (uvA - uHoleBox.xy) / (uHoleBox.zw - uHoleBox.xy);
    if (hb.x > 0.0 && hb.y > 0.0 && hb.x < 1.0 && hb.y < 1.0) {
      // dilate the silhouette a little so no fringe of the departed creature remains
      float a = max(textureLod(uHole, hb, 2.5).a * 1.0, textureLod(uHole, hb, 4.0).a * 0.8);
      a = smoothstep(0.0, 0.10, a);
      vec3 paper = uPaper * (0.97 + 0.05 * hash(floor(uvA * 900.0)));
      col = mix(col, paper, a * uHoleAmt);
    }
  }

  if (uMix < 0.999) {
    vec2 uvB = fitUv(vUv, uTexAspect.y, size, uFit);
    vec3 colB = samplePlate(uTexB, uvB, caAmt / minS, lod, normalize(p + 0.0001));
    if (uFit == 1) colB = mix(uPaper, colB, inside(uvB));
    // halftone dissolve: dots of A grow out of B
    float ht = halftone(gl_FragCoord.xy, cell * 1.6, uMix);
    col = mix(colB, col, ht);
  }
  if (uFit == 1) col = mix(uPaper, col, inA);

  // soft sepia outside the lens
  vec3 soft = mix(col, sepia(col), 0.72);
  soft = mix(soft, uPaper, 0.06);
  soft = (soft - 0.5) * 1.08 + 0.48;
  col = mix(col, soft, uSoft);

  // --- magnifying lens ----------------------------------------------------
  if (uLens.z > 0.0) {
    vec2 lp = fragPx - uLens.xy;
    float ld = length(lp) / uLens.z;
    if (ld < 1.08) {
      vec2 lensUv = fitUv(uLens.xy / size, uTexAspect.x, size, uFit);
      vec2 local = uvA - lensUv;
      float bulge = 1.0 - 0.35 * ld * ld;          // barrel distortion
      vec2 uvL = lensUv + local / uLens.w * bulge;
      float lca = 0.0003 + 0.0022 * pow(ld, 3.0);
      vec3 lc = samplePlate(uTex, uvL, lca, 0.0, normalize(lp + 0.0001));
      if (uFit == 1) lc = mix(uPaper, lc, inside(uvL));
      lc *= 1.0 - 0.35 * smoothstep(0.75, 1.0, ld);        // glass vignette
      lc += vec3(0.10, 0.08, 0.05) * smoothstep(0.3, 0.0, length(lp / uLens.z - vec2(-0.35, -0.4))); // glint
      float rim = smoothstep(0.96, 1.0, ld) * (1.0 - smoothstep(1.0, 1.08, ld));
      float inL = 1.0 - smoothstep(0.97, 1.0, ld);
      col = mix(col, lc, inL);
      col = mix(col, vec3(0.30, 0.20, 0.12), rim * 0.9);     // brass rim
      // dotted halo just outside the lens
      float halo = (1.0 - smoothstep(1.0, 1.25, ld)) * step(1.0, ld);
      col = mix(col, col * 0.75, halo * halftone(gl_FragCoord.xy, cell, halo));
    }
  }

  // porthole inner shadow
  if (uShape == 1) col *= 1.0 - 0.45 * smoothstep(0.55, 1.0, rNorm / max(uIris, 0.001)) * uInk;
  // flash on cut
  col = mix(col, vec3(0.96, 0.90, 0.78), uFlash * 0.55);
  // grain
  float g = hash(gl_FragCoord.xy + fract(uTime * 7.13) * 100.0) - 0.5;
  col += g * 0.075;
  // paper tone: no pure white, no pure black
  col = clamp(col, vec3(0.08, 0.06, 0.05), vec3(0.96, 0.93, 0.86));
  float a = mask * uAlpha;
  outColor = vec4(col * a, a);
}`;

export const VERT_SPRITE = /* glsl */ `#version 300 es
in vec2 aPos;
uniform vec4 uRect;     // centre x, y, w, h (CSS px)
uniform vec2 uRes;
uniform float uRot;
uniform float uFlip;    // 1 or -1
uniform float uTime;
uniform int uKind;      // 0 bird, 1 butterfly, 2 fish, 3 jelly, 4 beetle
uniform float uMove;    // 0 docked (no deformation) .. 1 alive
uniform float uPhase;
out vec2 vUv;
out float vShade;
void main() {
  vec2 uv = aPos;
  vec2 q = uv - 0.5;
  float t = uTime;
  vShade = 1.0;
  if (uKind == 1) {                // butterfly: wings fold about the body axis
    float flap = 0.5 + 0.5 * cos(t * 13.0 + uPhase);
    float k = mix(1.0, 0.18 + 0.82 * flap, uMove);
    q.x *= k;
    q.y += (1.0 - k) * abs(q.x) * -0.6;
    vShade = mix(1.0, 0.55 + 0.45 * k, uMove);
  } else if (uKind == 2) {         // fish: travelling body wave, stronger at the tail (right)
    float w = smoothstep(-0.3, 0.5, q.x);
    q.y += sin(q.x * 9.0 - t * 9.0 + uPhase) * 0.045 * w * uMove;
    q.x += sin(t * 9.0 + uPhase) * 0.008 * uMove;
  } else if (uKind == 3) {         // jelly: bell pulse, ribbons undulate
    float pulse = sin(t * 2.4 + uPhase);
    float bell = smoothstep(0.0, -0.35, q.y);
    q.x *= 1.0 + pulse * 0.07 * bell * uMove;
    q.y += pulse * 0.012 * bell * uMove;
    float tail = smoothstep(-0.25, 0.5, q.y);
    q.x += sin(q.y * 9.0 - t * 2.2 + uPhase) * 0.05 * tail * uMove;
  } else if (uKind == 4) {         // beetle: legs scuttle around the body
    float body = smoothstep(0.32, 0.16, length(q * vec2(0.8, 1.6)));
    float leg = (1.0 - body) * uMove;
    q.y += sin(t * 22.0 + q.x * 18.0) * 0.012 * leg;
    q.x += cos(t * 22.0 + q.y * 14.0) * 0.008 * leg;
  } else if (uKind == 0) {         // hummingbird: streamer tail ripples
    float tail = smoothstep(0.0, 0.5, q.y);
    q.x += sin(q.y * 7.0 - t * 4.0 + uPhase) * 0.035 * tail * uMove;
  }
  q.x *= uFlip;
  float c = cos(uRot), s = sin(uRot);
  vec2 px = vec2(c * q.x * uRect.z - s * q.y * uRect.w, s * q.x * uRect.z + c * q.y * uRect.w) + uRect.xy;
  vUv = uv;
  vec2 clip = (px / uRes) * 2.0 - 1.0;
  gl_Position = vec4(clip.x, -clip.y, 0.0, 1.0);
}`;

export const FRAG_SPRITE = /* glsl */ `#version 300 es
precision highp float;
precision highp int;
in vec2 vUv;
in float vShade;
out vec4 outColor;
uniform sampler2D uTex;
uniform float uTime;
uniform int uKind;
uniform float uMove;
uniform float uShadow;   // 1 = draw as soft drop-shadow
uniform float uAlpha;
uniform float uCA;
uniform float uDpr;
${COMMON}
vec4 tap(vec2 uv, float lod) { return textureLod(uTex, uv, lod); }
void main() {
  vec2 uv = vUv;
  if (uShadow > 0.5) {
    float a = tap(uv, 3.5).a;
    outColor = vec4(vec3(0.10, 0.07, 0.05) * a, a) * 0.32 * uAlpha;
    return;
  }
  vec4 c = tap(uv, 0.0);
  // hummingbird: wing region buzzes as a blurred fan
  if (uKind == 0 && uMove > 0.01) {
    vec2 pivot = vec2(0.36, 0.17);
    vec2 d = uv - pivot;
    float inWing = smoothstep(0.02, 0.06, d.x) * smoothstep(0.42, 0.30, d.x) * smoothstep(0.17, 0.08, abs(d.y + 0.02));
    if (inWing > 0.0) {
      vec4 acc = vec4(0.0);
      float amp = 0.55 * uMove;
      for (int i = 0; i < 6; i++) {
        float ang = (float(i) / 5.0 - 0.5) * amp + sin(uTime * 70.0) * 0.08;
        mat2 r = mat2(cos(ang), -sin(ang), sin(ang), cos(ang));
        acc += tap(pivot + r * d, 0.5);
      }
      acc /= 6.0;
      c = mix(c, acc, inWing);
    }
  }
  // chromatic fringe on the silhouette
  float off = uCA * 0.004;
  float aR = tap(uv + vec2(off, 0.0), 0.0).a;
  float aB = tap(uv - vec2(off, 0.0), 0.0).a;
  vec3 col = c.rgb / max(c.a, 0.001);
  col *= vShade;
  float a = c.a;
  float aa = max(max(aR, aB), a);
  col = mix(vec3(0.62, 0.30, 0.18) * aR + vec3(0.25, 0.32, 0.55) * aB, col, a / max(aa, 0.001));
  float g = hash(gl_FragCoord.xy + fract(uTime * 7.13) * 100.0) - 0.5;
  col += g * 0.07;
  col = clamp(col, vec3(0.08, 0.06, 0.05), vec3(0.96, 0.93, 0.86));
  aa *= uAlpha;
  outColor = vec4(col * aa, aa);
}`;
