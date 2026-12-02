/**
 * GLSL for the night field. Every surface shares the same light: a soft pool
 * in screen space (the flashlight), the camera flash, fog into the night
 * colour with a faint glow along the horizon, and film grain. Colours are
 * written as sRGB and output unchanged, to match the CSS tokens.
 */

/** The path through the corn winds (the same curve as bendX in world.ts): it swings to the sides and back, straight where
 * the corn begins and ends. */
export const BEND = /* glsl */ `
uniform vec4 uBend; // z where the corn begins and where it ends, how far the path swings, how often
float bendX(float z) {
  float into = (1.0 - smoothstep(uBend.x - 10.0, uBend.x, z)) * smoothstep(uBend.y, uBend.y + 10.0, z);
  return uBend.z * sin((uBend.x - z) * uBend.w) * into;
}`

export const POOL = /* glsl */ `
${BEND}
uniform vec2 uLightPx;
uniform float uR;
uniform float uFlash;
uniform float uHorizon;
uniform float uSpan;
uniform float uGrainT;
uniform float uDay; // 0 at night, 1 by day
uniform float uGold; // by day: how golden the light has turned (it does by the marsh)
uniform vec2 uSunPx; // by day: where the sun is on screen
uniform vec2 uRes; // the drawing buffer, px
uniform vec3 uSunDir; // by day: toward the sun
uniform float uBlind; // by day, by the farmhouse: the sun drops behind the house, white and blinding (0..1)
uniform float uSunFacing; // by day: how far the camera looks into the sun (-1 away from it .. 1 straight into it)
uniform float uChill; // at night, in the corn: the dark turns cold, blue-black
uniform float uDusk; // by day, near sunset or sunrise (Auto, by the visitor's clock): the light turns blood-orange (0..1)
const vec3 NIGHT = vec3(0.0392, 0.0353, 0.0275);
// the flashlight: a soft round pool in screen space (squashed a little vertically); none by day
float pool() {
  if (uDay >= 1.0) return 0.0; // (worked out only when it can show: the branches on uDay here are the same for every pixel)
  vec2 d = (gl_FragCoord.xy - uLightPx) * vec2(1.0, 1.25);
  return pow(max(0.0, 1.0 - length(d) / uR), 1.8) * 0.5 * (1.0 - uDay); // a small torch, not a lorry's headlights
}
// the night, with a faint straw glow along the horizon (as in the first design)
vec3 nightAt() {
  float t = 1.0 - smoothstep(0.0, uSpan, abs(gl_FragCoord.y - uHorizon));
  return mix(NIGHT, vec3(0.012, 0.017, 0.028), uChill) + vec3(0.788, 0.678, 0.416) * t * t * (0.03 + uFlash * 0.15);
}
// the day: a hot, dusty sky, almost white along the horizon, burnt amber higher up; golden by the marsh.
// The sun is a white-hot smear in the haze; by the farmhouse it turns into a hard, white, neon-bright disc
vec3 dayAt() {
  vec2 res = max(uRes, vec2(1.0));
  float up = (gl_FragCoord.y - uHorizon) / res.y;
  vec3 low = mix(mix(vec3(0.97, 0.92, 0.8), vec3(1.0, 0.76, 0.5), uGold), vec3(1.0, 0.6, 0.3), uDusk); // by the marsh: peach to orange
  vec3 high = mix(mix(vec3(0.76, 0.66, 0.5), vec3(0.8, 0.54, 0.42), uGold), vec3(0.48, 0.2, 0.13), uDusk);
  vec3 c = mix(low, high, smoothstep(0.0, 0.75, up)) * mix(1.0, 0.9, 1.0 - smoothstep(-0.4, 0.0, up));
  vec2 s = (gl_FragCoord.xy - uSunPx) / res.y;
  float r = length(s);
  c += mix(mix(vec3(1.0, 0.92, 0.74), vec3(1.0, 0.8, 0.52), uGold), vec3(1.0, 0.48, 0.18), uDusk) * (exp(-r * r * 90.0) * 0.5 + exp(-r * r * 7.0) * 0.13) * (1.0 + 0.6 * uGold);
  c += mix(vec3(1.0, 0.88, 0.66), vec3(1.0, 0.72, 0.5), uGold) * exp(-r * 1.3) * 0.07; // the haze lit up all round the sun
  c *= mix(vec3(0.95, 0.97, 1.02), vec3(1.03, 1.0, 0.94), 0.5 + 0.5 * uSunFacing); // into the sun warm, away from it paler
  float disc = 1.0 - smoothstep(0.03, 0.036, r);
  return c + mix(vec3(1.0, 1.0, 0.97), vec3(1.0, 0.82, 0.6), uGold) * (disc * 1.3 + exp(-r * 16.0) * 0.6) * uBlind;
}
vec3 skyAt() { return uDay <= 0.0 ? nightAt() : uDay >= 1.0 ? dayAt() : mix(nightAt(), dayAt(), uDay); }
// by day, two lights: the warm sun, and the pale, faintly cool sky that fills the shade (as on a hazy afternoon)
vec3 sunLight() { return mix(mix(vec3(1.08, 0.94, 0.72), vec3(1.2, 0.8, 0.52), uGold), vec3(1.25, 0.55, 0.25), uDusk); }
vec3 skyLight() { return mix(mix(vec3(0.74, 0.78, 0.84), vec3(0.84, 0.68, 0.6), uGold), vec3(0.52, 0.36, 0.4), uDusk); }
// looking into the sun, grass and leaves glow at the edges, lit from behind: strongest near the sun's place on screen
float backlit() {
  if (uDay <= 0.0) return 0.0;
  vec2 s = (gl_FragCoord.xy - uSunPx) / max(uRes.y, 1.0);
  return exp(-length(s) * 2.4) * (0.35 + 0.65 * max(uSunFacing, 0.0)) * uDay;
}
// film grain, drawn here rather than as a CSS overlay (blending over a moving canvas is costly)
float grain() { return fract(sin(dot(gl_FragCoord.xy + uGrainT, vec2(12.9898, 78.233))) * 43758.5453) - 0.5; }
// by day, a 1970s 16 mm film of a scorching afternoon: midtones and highlights pushed to warm amber, shadows
// a faded blue-brown, milky blacks, the colour a little washed out, the edges of the frame closing in
vec3 graded(vec3 c) {
  float l = dot(c, vec3(0.299, 0.587, 0.114));
  c = mix(vec3(l), c, 0.82);
  c *= mix(vec3(0.84, 0.88, 0.98), vec3(1.12, 0.96, 0.7), smoothstep(0.06, 0.55, l));
  c = c * 0.88 + vec3(0.065, 0.048, 0.03);
  c *= mix(vec3(1.0), vec3(1.1, 0.78, 0.58), uDusk * smoothstep(0.05, 0.6, l)) * (1.0 - 0.16 * uDusk); // the blood-orange hour
  c *= mix(vec3(1.0), vec3(1.07, 0.9, 0.77), uGold * smoothstep(0.04, 0.5, l)); // by the marsh a peach-orange cast, as in the film's last scene
  vec2 q = gl_FragCoord.xy / max(uRes, vec2(1.0)) - 0.5;
  return c * (1.0 - 0.58 * smoothstep(0.3, 0.85, length(q * vec2(1.0, 0.85))));
}
vec3 fogged(vec3 c, float f) {
  f = pow(f, 1.0 + 0.6 * uDay); // thicker air by day
  vec3 o = mix(skyAt(), c, f);
  if (uDay > 0.0) o = mix(o, graded(o), uDay);
  float g = grain();
  return max(o * (1.0 + g * mix(0.18, 0.1, uDay)) + g * mix(0.014, 0.035, uDay), 0.0);
}`

export const NOISE = /* glsl */ `
float hash13(vec3 p) {
  p = fract(p * 0.1031);
  p += dot(p, p.zyx + 31.32);
  return fract((p.x + p.y) * p.z);
}
float vnoise(vec3 x) {
  vec3 i = floor(x);
  vec3 f = fract(x);
  f = f * f * (3.0 - 2.0 * f);
  float a = hash13(i);
  float b = hash13(i + vec3(1.0, 0.0, 0.0));
  float c = hash13(i + vec3(0.0, 1.0, 0.0));
  float d = hash13(i + vec3(1.0, 1.0, 0.0));
  float e = hash13(i + vec3(0.0, 0.0, 1.0));
  float g = hash13(i + vec3(1.0, 0.0, 1.0));
  float h = hash13(i + vec3(0.0, 1.0, 1.0));
  float k = hash13(i + vec3(1.0, 1.0, 1.0));
  return mix(mix(mix(a, b, f.x), mix(c, d, f.x), f.y), mix(mix(e, g, f.x), mix(h, k, f.x), f.y), f.z);
}
// the same as vnoise(vec3(x, z)) for a whole-number z, at half the cost: only the one layer of the lattice it lies on
float vnoise2(vec2 x, float z) {
  vec2 i = floor(x);
  vec2 f = fract(x);
  f = f * f * (3.0 - 2.0 * f);
  float a = hash13(vec3(i, z));
  float b = hash13(vec3(i + vec2(1.0, 0.0), z));
  float c = hash13(vec3(i + vec2(0.0, 1.0), z));
  float d = hash13(vec3(i + vec2(1.0, 1.0), z));
  return mix(mix(a, b, f.x), mix(c, d, f.x), f.y);
}
float fbm(vec3 p) {
  return 0.55 * vnoise(p) + 0.3 * vnoise(p * 2.03 + 11.0) + 0.15 * vnoise(p * 4.07 + 23.0);
}`

/** The bank at the end of the walk: a ragged line across the field, water beyond it. */
export const SHORE = /* glsl */ `
uniform vec2 uShore; // z of the shore, on/off
float shoreAt(float x) { return uShore.x + sin(x * 0.37) * 1.3 + sin(x * 1.13 + 1.7) * 0.5; }`

export const GRASS_VERT = /* glsl */ `
${SHORE}
${BEND}
${NOISE}
attribute vec3 aOffset;
attribute float aHeight;
attribute float aTone;
attribute float aPhase;
attribute float aHead;
uniform float uTime;
uniform float uWind; // 0 calm .. 1 a strong gust (world.ts)
uniform float uCamZ;
uniform float uTile;
uniform float uWidth;
uniform vec4 uReed; // reeds behind the fence: z where they begin, z where they end, x beyond which they grow, on/off
uniform vec4 uYard; // tall dry grass round the farmhouse: the same, but growing where x is below the edge
uniform vec3 uClear; // trodden clearings: x, z, radius (round the table, and round the laundry)
uniform vec3 uClear2;
uniform vec3 uClear3; // the old pickup: the weeds lower round it, so it shows above them
uniform vec3 uClear4; // trodden in front of the porch steps
uniform vec4 uCowZone; // the reeds the cows have trodden down, between the fence and where they stand: x from, x to, z from, z to
uniform vec4 uTrack; // the track to the farmhouse: from (x, y) to (z, w), in world x and z
// a trodden track through the yard to the farmhouse's steps: how close a point is to it (1 on it, 0 off it)
float trackAt(vec2 p) {
  vec2 a = uTrack.xy, b = uTrack.zw, ap = p - a, ab = b - a;
  float k = clamp(dot(ap, ab) / max(1e-4, dot(ab, ab)), 0.0, 1.0);
  return 1.0 - smoothstep(0.55, 1.5, length(ap - ab * k));
}
uniform vec3 uPath; // the path through the corn: z where it begins, z where it ends, half its width
uniform float uDay;
varying float vH;
varying float vTone;
varying float vDist;
varying float vHead;
varying float vEdge;
varying float vReed;
void main() {
  float h = position.y;
  float blade = position.z; // which blade of the tuft (0..4)
  vec3 base = aOffset;
  float back = mod(uCamZ + 4.0 - aOffset.z, uTile);
  base.z = uCamZ + 4.0 - back;
  vEdge = 1.0 - smoothstep(uTile - 14.0, uTile - 3.0, back); // fade in at the far edge instead of popping
  // a tuft out of view (to the sides, behind the viewer, below the view while it looks up into the sky) is not worked out
  // at all: a good part of the strip of grass is never on screen. Its root and a point 5 m above it, seen from the
  // camera, with a margin (about 2.7 m) for the widest, tallest tufts and their sway
  {
    vec3 r0 = (viewMatrix * vec4(base, 1.0)).xyz;
    vec3 r1 = (viewMatrix * vec4(base + vec3(0.0, 5.0, 0.0), 1.0)).xyz;
    const float M = 3.5;
    float tx = 1.0 / projectionMatrix[0][0];
    float ty = 1.0 / projectionMatrix[1][1];
    float d0 = -r0.z, d1 = -r1.z;
    bool behind = d0 < -M && d1 < -M;
    bool aside = (r0.x > d0 * tx + M && r1.x > d1 * tx + M) || (r0.x < -(d0 * tx + M) && r1.x < -(d1 * tx + M));
    bool belowOrAbove = (r0.y < -(d0 * ty + M) && r1.y < -(d1 * ty + M)) || (r0.y > d0 * ty + M && r1.y > d1 * ty + M);
    if (behind || aside || belowOrAbove) {
      vH = 0.0; vTone = 0.0; vDist = 0.0; vHead = 0.0; vReed = 0.0;
      gl_Position = vec4(0.0, 0.0, 2.0, 1.0); // outside the view: the tuft's triangles are dropped
      return;
    }
  }
  // tall reeds behind the fence
  float inZ = (1.0 - smoothstep(uReed.x - 6.0, uReed.x, base.z)) * smoothstep(uReed.y, uReed.y + 6.0, base.z);
  float reed = inZ * smoothstep(uReed.z, uReed.z + 0.5, base.x) * uReed.w;
  float inYard = (1.0 - smoothstep(uYard.x - 6.0, uYard.x, base.z)) * smoothstep(uYard.y, uYard.y + 6.0, base.z);
  float yard = inYard * (1.0 - smoothstep(uYard.z - 0.8, uYard.z, base.x)) * uYard.w;
  // the stalks part around the viewer
  vec2 away = base.xz - cameraPosition.xz;
  float part = smoothstep(0.6, 1.9, length(away));
  // each stalk's own sway plus a slow wave rolling across the field
  float sway = sin(uTime * 1.1 + aPhase + base.x * 0.21) * (0.08 + 0.12 * fract(aPhase * 7.31)) * (0.6 + 0.9 * uWind)
             + sin(uTime * 0.37 + base.x * 0.09 + base.z * 0.06) * 0.08 * (0.5 + 1.6 * uWind)
             + uWind * uWind * 0.22; // in a gust the whole field leans downwind
  // the marsh: no grass in the water (a few reeds stand in it), a band of reeds along the bank
  float sz = shoreAt(base.x);
  float wet = step(base.z, sz) * uShore.y;
  float bank = (1.0 - smoothstep(sz, sz + 1.0, base.z)) * (1.0 - wet) * uShore.y;
  float standing = step(fract(aPhase * 9.13), 0.06);
  float marsh = max(bank, wet * standing);
  float trodden = (1.0 - smoothstep(sz + 1.0, sz + 7.0, base.z)) * (1.0 - bank) * (1.0 - wet) * uShore.y; // a muddy bank, grass short
  float tall = aHeight * (1.0 + reed * (0.75 + 0.6 * fract(aPhase * 3.3)) + yard * (0.35 + 0.4 * fract(aPhase * 5.7)) + marsh * (0.1 + 0.35 * fract(aPhase * 2.9)))
             * (1.0 - wet * (1.0 - standing)) * (1.0 - 0.6 * trodden) * mix(0.45, 1.0, part)
             * (1.0 - 0.7 * (1.0 - smoothstep(uClear.z * 0.55, uClear.z, length(base.xz - uClear.xy))))
             * (1.0 - 0.7 * (1.0 - smoothstep(uClear2.z * 0.55, uClear2.z, length(base.xz - uClear2.xy))))
             * (1.0 - 0.6 * (1.0 - smoothstep(uClear3.z * 0.5, uClear3.z, length(base.xz - uClear3.xy))))
             * (1.0 - 0.65 * (1.0 - smoothstep(uClear4.z * 0.45, uClear4.z, length(base.xz - uClear4.xy))))
             * (1.0 - (1.0 - smoothstep(uPath.x - 3.0, uPath.x, base.z)) * smoothstep(uPath.y, uPath.y + 3.0, base.z)
                    * mix(0.5, 0.78, 1.0 - smoothstep(uPath.z * 0.7, uPath.z, abs(base.x - bendX(base.z)))))
             // dry grass grows in clumps, thinner between them (never bare), and tallest along the shoulders of the path
             * mix(0.62, 1.22, smoothstep(0.2, 0.8, vnoise2(base.xz * 0.11, 4.0)))
             * (1.0 - 0.8 * trackAt(base.xz)) // worn down along the track to the house
             * (1.0 - 0.72 * smoothstep(uCowZone.x - 1.0, uCowZone.x + 1.0, base.x) * (1.0 - smoothstep(uCowZone.y - 1.5, uCowZone.y + 1.5, base.x))
                            * smoothstep(uCowZone.z - 3.0, uCowZone.z, base.z) * (1.0 - smoothstep(uCowZone.w, uCowZone.w + 3.0, base.z))) // the cows' pasture
             * (1.0 + (0.4 + 0.5 * uDay) * (1.0 - smoothstep(16.0, 30.0, -base.z))) // tall round the opening, under the name; by day taller still
             * (1.0 + 0.3 * smoothstep(1.0, 1.7, abs(base.x - bendX(base.z) - sin(base.z * 0.05) * 0.35)) * (1.0 - smoothstep(2.6, 3.8, abs(base.x - bendX(base.z) - sin(base.z * 0.05) * 0.35))));
  // the tuft: its blades fanned out from the one root, each its own height, arching outward as it rises
  float ang = aPhase * 6.2832 + blade * 2.39996;
  vec2 bdir = vec2(cos(ang), sin(ang));
  float own = 0.7 + 0.45 * fract(blade * 0.618 + aPhase * 3.7);
  float splay = 0.18 + 0.42 * fract(aPhase * 13.7 + blade * 0.37);
  vec3 p = base + vec3(0.0, h * tall * own, 0.0);
  p.xz += bdir * (0.035 + pow(h, 1.8) * splay * tall * 0.55);
  p.x += sway * tall * h * h;
  p.x += sin(uTime * 6.3 + aPhase * 5.0) * 0.025 * h * h * h * tall * (0.3 + 1.7 * uWind); // dry tips rattling, more in a gust
  p.xz += normalize(away + 1e-4) * (1.0 - part) * h * h * 0.8;
  // a ribbon that always faces the viewer, never thinner than about a pixel
  vec3 right = vec3(viewMatrix[0][0], viewMatrix[1][0], viewMatrix[2][0]);
  float dist = distance(base, cameraPosition);
  float taper = (1.45 - 1.05 * h) * (1.0 - 0.5 * smoothstep(0.8, 1.0, h)); // wide low down, a sharp point at the top
  float head = aHead * (1.0 - step(0.5, blade)); // one seed head to a tuft
  float bulge = head * smoothstep(0.84, 0.92, h) * (1.0 - smoothstep(0.93, 1.0, h)) * 2.6;
  p += right * position.x * uWidth * (1.0 + 0.5 * reed) * max(1.0, dist / 7.0) * (taper + bulge);
  vH = h;
  vTone = aTone;
  vDist = dist;
  vHead = head;
  vReed = max(max(reed, yard), marsh);
  gl_Position = projectionMatrix * viewMatrix * vec4(p, 1.0);
}`

export const GRASS_FRAG = /* glsl */ `
${POOL}
uniform vec3 uLo;
uniform vec3 uHi;
uniform vec3 uReedLo;
uniform vec3 uReedHi;
uniform vec3 uPaper;
uniform float uFog;
varying float vH;
varying float vTone;
varying float vDist;
varying float vHead;
varying float vEdge;
varying float vReed;
void main() {
  float near = 1.0 - clamp(vDist / 26.0, 0.0, 1.0);
  float lit = pool() * (0.75 + 0.25 * near);
  float b = min(1.3, 0.065 + lit * 1.15 + uFlash * (0.75 + 0.45 * near));
  b = mix(b, min(1.3, 0.5 + 0.55 * vH + uFlash * 0.4), uDay); // by day: the sun on the tips, darker toward the ground
  vec3 base = mix(uLo, uHi, vTone) * (0.62 + 0.38 * vH) * mix(0.45, 1.0, smoothstep(0.0, 0.35, vH)); // dark at the roots: each tuft its own shade
  base = mix(base, uHi, vHead * smoothstep(0.84, 0.95, vH) * 0.4); // paler seed heads
  vec3 dry = mix(vec3(0.549, 0.459, 0.302), vec3(0.851, 0.773, 0.596), smoothstep(0.15, 0.95, vH)); // #8c754d to #d9c598
  dry = mix(vec3(0.369, 0.298, 0.196), dry, smoothstep(0.0, 0.3, vH)); // #5e4c32 at the roots: the dead underbrush
  base = mix(base, dry * (0.9 + 0.2 * vTone), 0.6 * uDay);
  base = mix(base, mix(uReedLo, uReedHi, vTone) * (0.55 + 0.45 * vH), vReed); // warmer, rust-brown reeds
  vec3 c = base * b * mix(vec3(1.0), vec3(1.15, 0.9, 0.66), uGold * uDay); // golden to orange by the marsh
  c *= mix(vec3(1.0), mix(skyLight() * 1.2, sunLight(), smoothstep(0.2, 0.9, vH)), 0.5 * uDay); // by day: the sky in the shade below, the sun on top
  c += sunLight() * base * backlit() * smoothstep(0.35, 1.0, vH) * 1.1; // into the sun the tips glow
  c = mix(c, uPaper, clamp((b - 0.9) * 2.2, 0.0, 1.0)); // overexposed toward paper white
  gl_FragColor = vec4(fogged(c, exp(-uFog * vDist) * vEdge), 1.0);
}`

export const SURFACE_VERT = /* glsl */ `
varying vec3 vWorld;
varying vec2 vUv;
void main() {
  vec4 w = modelMatrix * vec4(position, 1.0);
  vWorld = w.xyz;
  vUv = uv;
  gl_Position = projectionMatrix * viewMatrix * w;
}`

export const GROUND_FRAG = /* glsl */ `
${POOL}
${SHORE}
${NOISE}
uniform vec3 uSoil;
uniform vec3 uStraw;
uniform float uFog;
uniform vec3 uCorn; // the corn: its near and far ends (z) and the spacing of its rows
uniform vec4 uTrack;
uniform sampler2D uDust; // the photo-scanned earth: dusty sand and grit with pebbles, 2.2 m a side, seamless
uniform sampler2D uDustN; // its normal map (green up the picture)
uniform float uDustOn; // 1 once both have loaded
varying vec3 vWorld;
// the scanned earth at p (world x, z): two copies, one larger and turned, blended by a slow noise so the tile never
// repeats visibly. wear (0..1) rubs it down where feet go: the grit smeared, the pebbles pressed flat
vec3 dustAt(vec2 p, float wear, out vec3 n) {
  vec2 uv1 = vec2(p.x, -p.y) / 2.2;
  vec2 uv2 = mat2(0.8, 0.6, -0.6, 0.8) * uv1 * 0.63 + vec2(0.37, 0.71);
  float k = smoothstep(0.35, 0.65, vnoise2(p * 0.18, 41.0));
  float bias = wear * 2.5;
  vec3 a = mix(texture2D(uDust, uv1, bias).rgb, texture2D(uDust, uv2, bias).rgb, k);
  vec3 n1 = texture2D(uDustN, uv1, bias).xyz * 2.0 - 1.0;
  vec3 n2 = texture2D(uDustN, uv2, bias).xyz * 2.0 - 1.0;
  n2.xy = mat2(0.8, -0.6, 0.6, 0.8) * n2.xy; // turned back with its copy
  vec3 t = mix(n1, n2, k);
  t.xy *= 1.0 - 0.8 * wear;
  t = normalize(t);
  n = vec3(t.x, t.z, -t.y); // the picture lies with its top toward -z
  return mix(a, vec3(dot(a, vec3(0.333))), 0.25 * wear); // worn: a little greyer, the coloured grit gone
}
// how the relief catches the light: the sun by day, the torch (from the viewer) at night; 1 on flat ground
float reliefLit(vec3 n) {
  vec3 l = mix(normalize(cameraPosition - vWorld), uSunDir, uDay);
  return clamp(dot(n, l) / max(0.2, l.y), 0.3, 1.7);
}
// scattered straws, leaves and bits of stalk at one scale: in each cell one stroke at its own angle, length and width
float strokes(vec2 p, float cell, float len, float wid, float seed) {
  vec2 g = floor(p / cell);
  float best = 0.0;
  for (int y = -1; y <= 1; y++)
    for (int x = -1; x <= 1; x++) {
      vec2 c = g + vec2(float(x), float(y));
      float h1 = hash13(vec3(c, seed)), h2 = hash13(vec3(c, seed + 1.0)), h3 = hash13(vec3(c, seed + 2.0));
      vec2 d = p - (c + vec2(h1, h2)) * cell;
      float a = h3 * 6.2832;
      vec2 dir = vec2(cos(a), sin(a));
      float along = dot(d, dir), across = dot(d, vec2(-dir.y, dir.x)) + sin(along * 9.0 + h1 * 6.0) * wid * 0.6; // a little bent
      float L = len * (0.5 + h1), W = wid * (0.6 + 0.8 * h2);
      float m = (1.0 - smoothstep(L * 0.8, L, abs(along))) * (1.0 - smoothstep(W * 0.5, W, abs(across)));
      best = max(best, m * step(0.1, h3) * (0.7 + 0.3 * h2));
    }
  return best;
}
// a trodden track through the yard to the farmhouse's steps: how close a point is to it (1 on it, 0 off it)
float trackAt(vec2 p) {
  vec2 a = uTrack.xy, b = uTrack.zw, ap = p - a, ab = b - a;
  float k = clamp(dot(ap, ab) / max(1e-4, dot(ab, ab)), 0.0, 1.0);
  return 1.0 - smoothstep(0.55, 1.5, length(ap - ab * k));
}
// dried mud cracked into plates: the distance between the two nearest cell centres is small along the cracks
float cracked(vec2 p) {
  vec2 i = floor(p), f = fract(p);
  float d1 = 8.0, d2 = 8.0;
  for (int y = -1; y <= 1; y++)
    for (int x = -1; x <= 1; x++) {
      vec2 g = vec2(float(x), float(y));
      vec2 o = vec2(hash13(vec3(i + g, 1.0)), hash13(vec3(i + g, 2.0)));
      float d = length(g + o - f);
      if (d < d1) { d2 = d1; d1 = d; } else if (d < d2) d2 = d;
    }
  return d2 - d1;
}
void main() {
  if (uShore.y > 0.5 && vWorld.z < shoreAt(vWorld.x) - 0.25) discard; // the water takes over
  float d = distance(vWorld, cameraPosition);
  vec3 c = uSoil * 0.35 + uStraw * (0.12 * pool() + 0.22 * uFlash);
  float near = 1.0 - smoothstep(6.0, 22.0, d); // the fine straws blur into one colour further off
  float px = vWorld.x - bendX(vWorld.z); // across the path (it winds through the corn)
  float ax = abs(px);
  // by day: dry, dusty earth, baked and cracked, on the trodden path; everywhere else a mat of dead, flattened
  // grass between the blades, so the sun finds no bare patches (worked out only by day: at night none of it shows)
  if (uDay > 0.0) {
    float crack = d < 20.0 ? (1.0 - smoothstep(0.012, 0.045, cracked(vWorld.xz * 1.3))) * (1.0 - smoothstep(9.0, 20.0, d)) : 0.0;
    float straws = near > 0.0 ? 0.5 * (vnoise2(vWorld.xz * vec2(9.0, 2.3), 7.0) + vnoise2(vWorld.xz * vec2(2.6, 8.5), 9.0)) : 0.5;
    straws = mix(0.5, straws, near);
    vec3 thatch = mix(uSoil * 1.2 + uStraw * 0.3, uStraw * 0.92, smoothstep(0.25, 0.8, straws)) * (0.88 + 0.2 * fbm(vec3(vWorld.xz * 0.35, 5.0)));
    float path = 1.0 - smoothstep(1.0, 2.2, ax);
    // the path by day: pale, sun-baked sand (#e8d6b8 to #d9c29e), rippled across, pitted with pebbles, two ruts worn along
    // it; the ripples catch the low sun on the side facing it, as a deep normal map would
    vec3 sand = vec3(0.0);
    if (path > 0.0) {
      float ripN = vnoise2(vWorld.xz * 1.2, 2.0) * 4.0;
      float rip = sin(vWorld.z * 6.5 + ripN);
      float pebbles = near > 0.0 ? smoothstep(0.8, 0.9, vnoise2(vWorld.xz * 13.0, 4.0)) * near : 0.0;
      sand = mix(vec3(0.82, 0.74, 0.6), vec3(0.74, 0.64, 0.5), (0.5 + 0.5 * rip) * near); // not bleached out
      sand *= 1.0 + 0.1 * cos(vWorld.z * 6.5 + ripN) * sign(-uSunDir.z) * near; // lit slopes
      sand *= 1.0 - 0.2 * (1.0 - smoothstep(0.0, 0.22, abs(ax - 0.72))); // the ruts
      sand = mix(sand, sand * 0.6, pebbles);
      float grit = fbm(vec3(vWorld.xz * 0.5, 6.0));
      sand *= (0.86 + 0.22 * grit) * (1.0 - 0.07 * crack); // the cracks only faint
      // the scanned earth instead, once loaded: real grit, dust and pebbles, the relief lit by the low sun; the ruts worn smooth
      if (uDustOn > 0.0) {
        vec3 dn;
        float rutWear = 1.0 - smoothstep(0.05, 0.3, abs(ax - 0.72));
        vec3 dust = dustAt(vWorld.xz, rutWear, dn) * vec3(1.22, 1.17, 1.1) * (0.88 + 0.2 * grit);
        dust *= mix(1.0, reliefLit(dn), 0.85) * (1.0 - 0.14 * rutWear);
        sand = mix(sand, dust, uDustOn);
      }
    }
    c = mix(c, mix(thatch, sand, path), uDay);
  }
  // the path through the corn, as in her photograph: dark earth, two ruts worn along it, littered with broken leaves,
  // husks and bits of stalk, pale where the light falls on them; the ruts barer
  float inCorn = smoothstep(uCorn.y - 1.0, uCorn.y + 3.0, vWorld.z) * (1.0 - smoothstep(uCorn.x - 3.0, uCorn.x + 4.0, vWorld.z));
  float cornPath = inCorn * (1.0 - smoothstep(1.0, 1.6, ax));
  if (cornPath > 0.001) {
    float centre = 1.0 - smoothstep(0.35, 0.65, ax); // the worn middle, a little lower
    float sides = smoothstep(0.55, 0.85, ax); // the straw trodden down along the sides, a little higher
    float lip = exp(-pow((ax - 0.6) / 0.08, 2.0)); // where the middle drops away from the sides: a soft shadow
    float rut = 1.0 - smoothstep(0.1, 0.3, ax); // one line trodden down the middle: a footpath, too narrow for a car
    // the scanned earth under the litter, rubbed smooth where feet go (the line most, the worn middle a little)
    vec3 cn;
    vec3 earthC = dustAt(vWorld.xz + 13.7, max(rut, 0.45 * centre), cn);
    float rel = mix(1.0, reliefLit(cn), 0.8);
    float eL = mix(1.0, dot(earthC, vec3(0.333)) / 0.574 * rel, uDustOn); // its grit and pebbles, for the night's soil
    float litter = mix(0.3, 0.6, sides) * (1.0 - 0.6 * rut); // further off: an even scatter, no shimmer
    if (near > 0.0) { // close by, each straw and leaf
      float l1 = strokes(vWorld.xz, 0.34, 0.28, 0.024, 3.0);
      float l2 = strokes(vWorld.xz + 7.3, 0.17, 0.13, 0.012, 11.0);
      float l3 = strokes(vWorld.xz + 3.1, 0.62, 0.42, 0.05, 19.0); // whole leaves and husks
      float l4 = strokes(vWorld.xz + 1.7, 0.25, 0.22, 0.018, 27.0);
      float close = max(max(l1, l2 * 0.85), max(l3 * 0.9, l4 * 0.8)) * (1.0 - 0.8 * rut) * mix(0.7, 1.0, sides);
      close = max(close, sides * (0.45 + 0.25 * vnoise2(vWorld.xz * 3.0, 33.0))); // the sides matted with straw
      litter = mix(litter, close, near);
    }
    vec3 soil = vec3(0.2, 0.15, 0.11) * mix(0.78 + 0.44 * fbm(vec3(vWorld.xz * 2.0, 21.0)), eL, uDustOn) * (1.0 - 0.45 * rut) * mix(1.0, 0.72, centre);
    vec3 straw = vec3(0.86, 0.79, 0.64) * (0.8 + 0.3 * hash13(vec3(floor(vWorld.xz * 6.0), 5.0)));
    vec3 ground = mix(soil, straw, litter) * (1.0 + 0.15 * sides) * (1.0 - 0.35 * lip);
    vec3 byNight = ground * (0.035 + pool() * 1.15 + uFlash * 0.9); // only the torch and the flash
    // by day: sandy, dusty earth in the sun, the trodden line darker and smooth, the worn middle a little darker
    vec3 dayEarth = mix(soil * 2.3, earthC * vec3(1.05, 1.0, 0.92) * 0.92 * rel * (1.0 - 0.35 * rut) * mix(1.0, 0.85, centre), uDustOn);
    vec3 byDay = mix(dayEarth, straw, litter * (1.0 - 0.25 * uDustOn)); // the litter bleached; a little less of it over the sand
    c = mix(c, mix(byNight, byDay, uDay), cornPath);
  }
  // the track to the house: bare, packed earth, a little darker where feet have gone most
  float tr = trackAt(vWorld.xz);
  if (tr > 0.0) {
    vec3 packed = c;
    if (uDay > 0.0) {
      float worn = 0.82 + 0.26 * fbm(vec3(vWorld.xz * 0.9, 12.0));
      packed = vec3(0.6, 0.5, 0.37) * worn;
      if (uDustOn > 0.0) {
        vec3 tn;
        vec3 trackEarth = dustAt(vWorld.xz + 5.3, 0.55, tn) * vec3(1.0, 0.92, 0.8) * mix(1.0, reliefLit(tn), 0.7); // trodden hard: worn smooth
        packed = mix(packed, trackEarth * worn, uDustOn);
      }
    }
    c = mix(c, mix(c * 0.85, packed, uDay), tr * 0.8);
  }
  // under the corn: dark ploughed soil, ridged along the rows (the stalks stand on the ridges), lumpy with clods; the
  // ridges' tops bleached by the sun
  if (vWorld.z < uCorn.x + 7.0 && vWorld.z > uCorn.y - 4.0 && ax > 1.05) {
    float ragged = vnoise2(vec2(vWorld.x * 0.4, 0.0), 9.0) * 3.0; // a ragged start and end, like the corn's, never a straight line
    float field = smoothstep(uCorn.y - 1.0, uCorn.y + 3.0, vWorld.z + ragged) * (1.0 - smoothstep(uCorn.x - 3.0, uCorn.x + 4.0, vWorld.z - ragged))
                * smoothstep(1.05, 1.35, ax);
    float ridge = mix(0.5, 0.5 + 0.5 * cos(6.28318 * (ax - 1.25) / uCorn.z), near);
    vec3 furrow = vec3(0.0);
    if (uDay > 0.0) furrow = mix(vec3(0.16, 0.12, 0.085), vec3(0.55, 0.46, 0.34), pow(ridge, 1.6)) * (0.8 + 0.35 * vnoise2(vWorld.xz * 5.0, 8.0));
    c = mix(c, mix(c * (0.7 + 0.5 * ridge), furrow, uDay), field);
  }
  gl_FragColor = vec4(fogged(c, exp(-uFog * d)), 1.0);
}`

export const SKY_VERT = /* glsl */ `
void main() { gl_Position = vec4(position.xy, 0.999, 1.0); }`

export const SKY_FRAG = /* glsl */ `
${POOL}
void main() { gl_FragColor = vec4(fogged(NIGHT, 0.0), 1.0); }`

export const STRUCT_VERT = /* glsl */ `
attribute float aMat;
varying vec3 vWorld;
varying vec3 vObj;
varying vec3 vN;
varying float vMat;
#ifdef VCOLOR
attribute vec3 aColor; // a loaded model's own colours, taken from its textures
varying vec3 vColor;
#endif
#ifdef MAP
attribute vec2 aUv; // a loaded model drawn with its own picture (see-through where the picture is)
varying vec2 vUv;
#endif
void main() {
  vec4 w = modelMatrix * vec4(position, 1.0);
  vWorld = w.xyz;
  vObj = position;
#ifdef VCOLOR
  vColor = aColor;
#endif
#ifdef MAP
  vUv = aUv;
#endif
#if defined(MODEL) && !defined(NORMALS)
  vN = vec3(0.0, 1.0, 0.0); // loaded models carry no normals: the fragment shader takes each face's own
#else
  vN = normalize(mat3(modelMatrix) * normal);
#endif
  vMat = aMat;
  gl_Position = projectionMatrix * viewMatrix * w;
}`

/**
 * Surfaces of everything built in the field:
 * 0 whitewashed clapboard, 1 dark shingles, 2 black openings,
 * 3 bare weathered wood, 4 bark, 5 rusted iron, 6 old brick,
 * 7 rough stone under falling lime plaster, 8 clapboard weathered almost bare, 9 paper.
 */
export const STRUCT_FRAG = /* glsl */ `
${POOL}
${NOISE}
uniform float uReveal;
uniform float uFlood;
uniform vec3 uFloodDir;
uniform vec3 uPaper;
uniform vec3 uPaint; // the paint: white on the chapel, warm cream on the farm
uniform vec3 uBare; // the wood under it
uniform vec3 uRoof;
uniform float uDim; // 1, or less for the reflection in the water
uniform float uFog;
uniform float uWear; // 0: paint lifting in patches all over (the farm); 1: the church's old whitewash, flaking low down and under the eaves
uniform float uEave; // loaded models: the height (in the model) where the roof begins
#ifdef VCOLOR
varying vec3 vColor;
#endif
#ifdef MAP
uniform sampler2D uMap;
uniform float uCut; // below this the picture is see-through (hair strands want less)
varying vec2 vUv;
#endif
#ifdef FIGURE
uniform float uTime; // the saw's chain runs
#endif
varying vec3 vWorld;
varying vec3 vObj;
varying vec3 vN;
varying float vMat;
void main() {
  vec3 col;
  float paint = 0.0;
#ifdef MODEL
  // a loaded model: each face's own normal (or, for a figure, its smooth normals turned to the side we see), and its
  // surface worked out from the part, the face's direction and its height
#ifdef NORMALS
  vec3 N = normalize(vN) * (gl_FrontFacing ? 1.0 : -1.0);
#else
  vec3 N = normalize(cross(dFdx(vWorld), dFdy(vWorld)));
#endif
  int k = int(vMat + 0.5);
  int m = 10; // walls: broken boards
#ifdef FIGURE
  m = 11;
#ifdef VCOLOR
  m = 12;
#endif
#ifdef MAP
  m = 13;
#endif
#elif defined(VCOLOR)
  m = 12;
#elif defined(MAP)
  m = 13;
#else
  if (k == 3) m = 2; // window panes: black, long broken out
  else if (k == 2) m = 8; // column blocks: the paint almost gone
  else if (N.y > 0.3 && vObj.y > uEave) m = 1; // the roof
  else if (abs(N.y) > 0.8) m = 3; // porch decks, floors, ceilings: bare boards
  else if (k == 1 && vObj.y > uEave + 0.4 && abs(vObj.x) > 3.0) m = 6; // chimneys (at the ends, not the dormer): old brick
  else if (k == 1) m = 3; // railings, frames, steps: bare wood
#endif
#else
  vec3 N = normalize(vN);
  int m = int(vMat + 0.5);
#endif
  if (m == 0 || m == 8) {
    // clapboard: boards a hand wide, each a slightly different white, a shadow under each lap
    float by = vObj.y * 5.3;
    float lap = 0.72 + 0.28 * smoothstep(0.0, 0.14, fract(by));
    float tone = 0.9 + 0.1 * hash13(vec3(floor(by), floor((vObj.x + vObj.z) * 0.8), 7.0));
    // the paint comes away in small ragged flakes, worst near the ground and under the eaves
    float worn = 0.13 * (1.0 - smoothstep(0.0, 1.3, vObj.y)) + 0.08 * smoothstep(2.0, 2.7, vObj.y);
    float flake = fbm(vObj * vec3(4.2, 9.0, 4.2) + 3.1);
    float peel = smoothstep(0.645 - worn, 0.68 - worn, flake);
    vec3 bare = uBare;
    if (uWear > 0.5) {
      // the church: the whitewash holds on most boards and comes off in small chips, mostly low down where the rain
      // splashes, under the eaves and in a few weathered patches; the wood under it is silvered, not dark
      float low = 1.0 - smoothstep(0.1, 1.2, vObj.y);
      float eave = smoothstep(2.9, 3.7, vObj.y) * (1.0 - smoothstep(4.0, 4.6, vObj.y));
      float patches = smoothstep(0.58, 0.74, fbm(vObj * 0.7 + 11.0));
      float edge = 0.78 - 0.3 * low - 0.16 * eave - 0.14 * patches;
      peel = smoothstep(edge, edge + 0.04, fbm(vObj * vec3(12.0, 30.0, 12.0) + 3.1));
      bare = mix(uBare, vec3(0.5, 0.48, 0.44), 0.55);
    }
    if (m == 8) peel = 1.0 - 0.75 * smoothstep(0.7, 0.78, flake); // the paint almost all gone, a few patches left
    vec3 wood = bare * (0.8 + 0.3 * vnoise2(vec2((vObj.x + vObj.z) * 30.0, vObj.y * 2.0), 0.0));
    col = mix(uPaint * tone, wood, peel);
    // grime running down, dirt splashed up from the ground
    float streak = vnoise2(vec2((vObj.x + vObj.z) * 9.0, vObj.y * 0.35), 3.0);
    col *= lap * (1.0 - 0.3 * smoothstep(0.45, 0.8, streak)) * mix(0.45, 1.0, smoothstep(0.0, 0.7, vObj.y));
    paint = 1.0 - peel;
  } else if (m == 1) {
    // shingles in rows, some lighter, some missing
    float row = floor(vObj.y * 8.0);
    float sh = hash13(vec3(floor((vObj.x + vObj.z) * 4.0 + row * 0.5), row, 3.0));
    col = uRoof * (0.6 + 0.55 * sh) * (0.8 + 0.2 * smoothstep(0.0, 0.15, fract(vObj.y * 8.0)));
    col *= 0.85 + 0.3 * fbm(vObj * 3.0);
  } else if (m == 2) {
    col = vec3(0.025, 0.022, 0.018);
  } else if (m == 3) {
    // silvered old wood, streaked along the grain
    float g = 0.5 * fbm(vObj * vec3(7.0, 1.4, 7.0)) + 0.5 * fbm(vObj * vec3(7.0, 7.0, 1.4));
    col = vec3(0.44, 0.41, 0.36) * (0.62 + 0.5 * g) * (0.9 + 0.1 * vnoise(vObj * vec3(40.0, 3.0, 40.0)));
    paint = 0.4;
  } else if (m == 4) {
    // bark: pale and dry, almost white in a flash, furrowed up and down the trunk
    float furrow = vnoise(vec3((vObj.x + vObj.z) * 9.0 + N.x * 3.0, vObj.y * 0.9, N.z * 3.0));
    col = vec3(0.48, 0.44, 0.39) * (0.62 + 0.5 * fbm(vObj * 9.0)) * (0.7 + 0.45 * furrow);
    paint = 0.7;
  } else if (m == 5) {
    // rusted iron, darker where it has flaked
    col = mix(vec3(0.38, 0.18, 0.085), vec3(0.15, 0.085, 0.05), smoothstep(0.4, 0.72, fbm(vObj * 12.0)));
  } else if (m == 6) {
    // old brick: courses offset row by row, pale mortar, soot toward the top
    vec2 b = vec2((vObj.x + vObj.z) * 4.6, vObj.y * 13.0);
    b.x += 0.5 * mod(floor(b.y), 2.0);
    vec2 f = fract(b);
    float mortar = 1.0 - smoothstep(0.02, 0.07, min(f.x, 1.0 - f.x)) * smoothstep(0.03, 0.1, min(f.y, 1.0 - f.y));
    vec3 brick = vec3(0.46, 0.2, 0.13) * (0.72 + 0.42 * hash13(vec3(floor(b), 9.0))) * (0.85 + 0.3 * fbm(vObj * 5.0));
    col = mix(brick, vec3(0.42, 0.39, 0.34), mortar) * mix(1.0, 0.55, smoothstep(6.5, 7.8, vObj.y));
    col = mix(col, vec3(0.6, 0.6, 0.5), smoothstep(0.52, 0.68, fbm(vObj * 1.8 + 5.0)) * 0.75); // old lime-wash
    col = mix(col, vec3(0.3, 0.34, 0.2), smoothstep(0.6, 0.76, fbm(vObj * 3.0 + 9.0)) * 0.5); // moss
    paint = 0.2;
  } else if (m == 7) {
    // rough stone in uneven courses, under lime plaster that has fallen away in patches, damp streaks
    vec2 bl = vec2((vObj.x + vObj.z) * 2.4, vObj.y * 3.2);
    bl.x += 0.5 * mod(floor(bl.y), 2.0) + 0.3 * hash13(vec3(floor(bl.y), 1.0, 2.0));
    vec2 f = fract(bl);
    float joint = 1.0 - smoothstep(0.03, 0.09, min(f.x, 1.0 - f.x)) * smoothstep(0.04, 0.12, min(f.y, 1.0 - f.y));
    vec3 stone = vec3(0.42, 0.38, 0.32) * (0.7 + 0.45 * hash13(vec3(floor(bl), 4.0))) * (0.8 + 0.3 * fbm(vObj * 6.0));
    stone = mix(stone, vec3(0.2, 0.18, 0.15), joint);
    float plaster = smoothstep(0.42, 0.5, fbm(vObj * vec3(2.2, 2.6, 2.2) + 2.0));
    col = mix(stone, vec3(0.74, 0.7, 0.62) * (0.85 + 0.2 * fbm(vObj * 11.0)), plaster);
    col *= 1.0 - 0.35 * smoothstep(0.55, 0.85, vnoise2(vec2((vObj.x + vObj.z) * 7.0, vObj.y * 0.5), 2.0));
    paint = plaster * 0.6;
  } else if (m == 10) {
    // broken boards: weathered planks, silvered and split, a few scraps of old whitewash; some gone or snapped off,
    // the dark inside showing through, more of them low down and where the rot has spread
    float by = vObj.y / 0.21;
    float row = floor(by), t = fract(by);
    float run = (vObj.x + vObj.z) / 1.7 + hash13(vec3(row, 1.0, 5.0)) * 3.0;
    float seg = floor(run), u = fract(run);
    float id = hash13(vec3(row, seg, 9.0));
    float grain = fbm(vec3((vObj.x + vObj.z) * 6.0, vObj.y * 40.0, row));
    vec3 wood = mix(vec3(0.43, 0.4, 0.35), vec3(0.37, 0.28, 0.19), id) * (0.66 + 0.48 * grain);
    float scrap = step(0.68, id) * smoothstep(0.54, 0.62, fbm(vObj * vec3(3.0, 11.0, 3.0) + id * 7.0));
    col = mix(wood, uPaint * 0.78, scrap);
    col *= (0.6 + 0.4 * smoothstep(0.0, 0.16, t)) * (0.62 + 0.38 * smoothstep(0.0, 0.025, min(u, 1.0 - u)));
    float rot = smoothstep(0.55, 0.8, fbm(vObj * 0.45 + 13.0)) + 0.6 * (1.0 - smoothstep(0.0, 1.1, vObj.y));
    float gone = step(0.975 - 0.12 * rot, id); // a few whole boards missing, more where the rot has spread
    gone = max(gone, step(0.9, hash13(vec3(row, seg, 3.0))) * step(u, 0.2 + 0.35 * vnoise2(vec2(row * 3.1, seg), 1.0))); // snapped off part way
    col = mix(col, vec3(0.06, 0.05, 0.04), gone); // the dark inside, behind the gap
    // far off, where a board is only a pixel or two high, the boards blur into their average instead of flickering
    float tiny = smoothstep(0.25, 0.7, fwidth(by));
    col = mix(col, vec3(0.3, 0.26, 0.21), tiny);
    gone *= 1.0 - tiny;
    scrap *= 1.0 - tiny;
    paint = scrap * (1.0 - gone) + 0.3 * (1.0 - gone);
  } else if (m == 11) {
    // the figure in the field: dark suit, pale shirt and mask, the saw's dull red housing and grey bar overhead
    float mask = (1.0 - smoothstep(0.1, 0.16, length(vObj.xz - vec2(0.12, 0.0)))) * smoothstep(1.6, 1.66, vObj.y) * (1.0 - smoothstep(1.98, 2.04, vObj.y));
    col = mix(vec3(0.075, 0.065, 0.055), vec3(0.62, 0.55, 0.45), mask);
    col = mix(col, mix(vec3(0.36, 0.12, 0.06), vec3(0.45, 0.45, 0.43), smoothstep(2.25, 2.35, vObj.y)), smoothstep(2.05, 2.1, vObj.y));
    paint = mask * 0.6;
  } else if (m == 12) {
    // a model with its own colours
#ifdef VCOLOR
    col = vColor;
#endif
#ifdef FIGURE
    if (vMat > 1.5) {
      // the chain: its teeth running round the bar
      float tooth = step(0.5, fract((vMat - 2.0) / 253.0 * 46.0 - uTime * 9.0));
      col = mix(col * 0.55, col * 1.35 + 0.06, tooth);
    }
#endif
  } else if (m == 13) {
    // a model drawn with its own picture: cut out where the picture is see-through
#ifdef MAP
    vec4 tx = texture2D(uMap, vUv);
    if (tx.a < uCut) discard;
    col = tx.rgb;
#endif
#ifdef FIGURE
    if (vMat > 1.5) {
      // the chain: its teeth running round the bar
      float tooth = step(0.5, fract((vMat - 2.0) / 253.0 * 46.0 - uTime * 9.0));
      col = mix(col * 0.55, col * 1.35 + 0.06, tooth);
    }
#endif
  } else {
    // paper
    col = vec3(0.84, 0.8, 0.7) * (0.9 + 0.1 * fbm(vObj * 30.0));
    paint = 1.0;
  }
  float d = distance(vWorld, cameraPosition);
  vec3 V = normalize(cameraPosition - vWorld);
  float flood = uFlood * (0.3 + 0.7 * max(dot(N, uFloodDir), 0.0));
  float facing = 0.4 + 0.6 * max(dot(N, V), 0.0);
  float torch = pool() * 0.9 * facing / (1.0 + 0.0006 * d * d);
  float fl = uFlash * 1.6 * facing / (1.0 + 0.0008 * d * d);
  float light = (flood + torch + fl) * uReveal;
  // by day: the warm sun on the faces turned to it, the pale sky's light in the shade (more on what faces up);
  // far off, a place comes out of the haze rather than out of the dark
  vec3 dayLight = sunLight() * 0.8 * max(dot(N, uSunDir), 0.0) + skyLight() * (0.42 + 0.14 * max(N.y, 0.0)) + fl * 0.4;
#ifdef FIGURE
  dayLight += vec3(0.5, 0.45, 0.38) * 0.9 * max(dot(N, V), 0.0); // the glare off the path on his front: the face and the saw show against the sun
#endif
  vec3 lightC = mix(vec3(light), dayLight, uDay);
  vec3 c = col * (0.015 + lightC) * mix(vec3(1.0), vec3(1.1, 0.96, 0.78), uGold * uDay);
  c = mix(c, uPaper, clamp((dot(lightC, vec3(0.3333)) - 1.2) * 0.6, 0.0, 1.0) * paint) * uDim;
  gl_FragColor = vec4(fogged(c, exp(-uFog * d) * mix(1.0, uReveal, uDay)), 1.0);
}`

/** A painted tin plaque: its own texture, lit only by the flashlight and the flash. */
export const PLAQUE_FRAG = /* glsl */ `
${POOL}
${NOISE}
uniform sampler2D uMap;
uniform float uReveal;
uniform float uFog;
varying vec3 vWorld;
varying vec2 vUv;
void main() {
  vec3 c = texture2D(uMap, vUv).rgb;
  // weathered tin: rust blooming in from the edges, the paint sun-faded and chalky, the painted figures chipped,
  // scratches, rain streaks running down, the bent edges dark with dirt
  vec2 q = vUv;
  float border = min(min(q.x, 1.0 - q.x) * 2.0, min(q.y, 1.0 - q.y)); // 0 at the edge (the plaque is twice as wide as tall)
  float rust = smoothstep(0.55, 0.78, fbm(vec3(q * vec2(9.0, 4.5), 2.0)) + 0.45 * (1.0 - smoothstep(0.0, 0.2, border)));
  c = mix(c, vec3(0.36, 0.17, 0.08) * (0.7 + 0.5 * vnoise2(q * 40.0, 1.0)), rust * 0.8);
  float l = dot(c, vec3(0.3, 0.59, 0.11));
  float chip = step(0.62, l) * smoothstep(0.55, 0.75, vnoise2(q * vec2(70.0, 35.0), 7.0));
  c = mix(c, vec3(0.3, 0.2, 0.13), chip * 0.85); // the white figures flaking
  c = mix(c, c * 1.2 + 0.04, smoothstep(0.93, 0.99, vnoise2(vec2(q.x * 60.0, q.y * 5.0), 3.0)) * 0.5); // scratches
  c *= 1.0 - 0.25 * smoothstep(0.6, 0.9, vnoise2(vec2(q.x * 30.0, q.y * 1.5), 5.0)) * (1.0 - q.y); // rain streaks
  c *= 0.72 + 0.28 * smoothstep(0.0, 0.08, border);
  l = dot(c, vec3(0.3, 0.59, 0.11));
  c = mix(c, mix(vec3(l), vec3(0.76, 0.7, 0.6), 0.35), 0.45 * uDay); // by day: sun-faded, chalky
  float d = distance(vWorld, cameraPosition);
  float light = (0.02 + pool() * 1.15 / (1.0 + 0.0006 * d * d) + uFlash * 1.4 / (1.0 + 0.0008 * d * d)) * uReveal;
  // by day: the same sun and sky as everything else in the field, so it sits in the light like the posts do
  vec3 N = normalize(cross(dFdx(vWorld), dFdy(vWorld)));
  vec3 day = sunLight() * 0.8 * abs(dot(N, uSunDir)) + skyLight() * 0.5 + uFlash * 0.3;
  gl_FragColor = vec4(fogged(c * mix(vec3(light), day, uDay), exp(-uFog * d) * mix(1.0, uReveal, uDay)), 1.0);
}`

/** Still black water: slow ripples, the flashlight glinting on it; what stands in it shows through as a reflection. */
export const WATER_FRAG = /* glsl */ `
${POOL}
${NOISE}
${SHORE}
uniform float uTime;
uniform float uReveal;
varying vec3 vWorld;
void main() {
  if (vWorld.z > shoreAt(vWorld.x) + 0.15) discard;
  float d = distance(vWorld, cameraPosition);
  vec2 p = vWorld.xz;
  float rip = 0.6 * vnoise(vec3(p * 1.6, uTime * 0.22)) + 0.4 * vnoise(vec3(p * 4.1 + 7.0, uTime * 0.37));
  float lit = pool();
  float glint = smoothstep(0.66, 0.92, rip) * lit;
  vec3 c = vec3(0.016, 0.018, 0.016) + vec3(0.79, 0.68, 0.42) * (lit * 0.05 + glint * 0.32 + uFlash * 0.1) * uReveal;
  // by day: brown water holding the hazy sky, the sun glittering on the ripples
  vec3 day = mix(vec3(0.17, 0.15, 0.1), skyAt() * 0.8, 0.5) + vec3(1.0, 0.86, 0.6) * smoothstep(0.7, 0.95, rip) * (0.12 + 0.3 * uGold);
  c = mix(c, day, uDay);
  gl_FragColor = vec4(fogged(c, exp(-0.03 * d) * mix(1.0, uReveal, uDay)), mix(1.0, 0.7, uReveal));
}`

/** Strands of moss hanging from the branches, swaying; ribbons that face the viewer. */
export const MOSS_VERT = /* glsl */ `
attribute vec3 aHook;
attribute float aLen;
attribute float aPhase;
attribute float aTone;
uniform float uTime;
uniform float uWidth;
uniform float uWind;
uniform float uLen; // how far the strands hang, times their own length
varying float vH;
varying float vTone;
varying float vDist;
void main() {
  float h = position.y; // 0 at the branch, 1 at the tip
  float len = aLen * uLen;
  vec3 local = aHook + vec3(0.0, -h * len, 0.0);
  float sw = (sin(uTime * 0.7 + aPhase) * 0.5 + sin(uTime * 1.9 + aPhase * 2.3) * 0.2) * (0.6 + 1.0 * uWind) + uWind * uWind * 0.35;
  local.x += sw * 0.18 * h * h * len;
  local.z += cos(uTime * 0.6 + aPhase) * 0.1 * h * h * len * (0.6 + 1.0 * uWind);
  vec4 world = modelMatrix * vec4(local, 1.0);
  vec3 right = vec3(viewMatrix[0][0], viewMatrix[1][0], viewMatrix[2][0]);
  float dist = distance(world.xyz, cameraPosition);
  world.xyz += right * position.x * uWidth * (1.0 - 0.75 * h) * (0.6 + 0.8 * fract(aPhase * 3.1)) * max(1.0, dist / 9.0);
  vH = h;
  vTone = aTone;
  vDist = dist;
  gl_Position = projectionMatrix * viewMatrix * world;
}`

export const MOSS_FRAG = /* glsl */ `
${POOL}
uniform vec3 uMoss;
uniform float uReveal;
uniform float uDim;
uniform float uFog;
varying float vH;
varying float vTone;
varying float vDist;
void main() {
  float near = 1.0 - clamp(vDist / 30.0, 0.0, 1.0);
  float b = 0.12 + pool() * (0.6 + 0.4 * near) * 1.1 + uFlash * (0.8 + 0.4 * near);
  vec3 c = uMoss * (0.75 + 0.35 * vTone) * (0.7 + 0.3 * (1.0 - vH)) * b * uReveal * uDim;
  // by day: the moss hangs dark against the light, a thin gold edge on a few strands, so the low sun peeks through between them
  vec3 day = mix(vec3(0.1, 0.085, 0.06), vec3(0.62, 0.42, 0.2), step(0.82, fract(vTone * 7.3)) * (0.3 + 0.5 * uGold)) * (0.8 + 0.3 * (1.0 - vH)) * uDim;
  c = mix(c, day, uDay);
  gl_FragColor = vec4(fogged(c, exp(-uFog * vDist) * mix(1.0, uReveal, uDay)), 1.0);
}`

/** Low mist drifting over the water; it glows where the light or the flash catches it. */
export const MIST_FRAG = /* glsl */ `
${POOL}
${NOISE}
uniform float uTime;
uniform float uReveal;
uniform float uSeed;
varying vec3 vWorld;
void main() {
  float d = distance(vWorld, cameraPosition);
  vec3 q = vec3(vWorld.xz * 0.09 + vec2(uTime * 0.015, uTime * 0.007) + uSeed, uTime * 0.02);
  float n = 0.65 * vnoise(q) + 0.35 * vnoise(q * 2.3 + 4.0);
  float a = smoothstep(0.45, 0.85, n) * 0.22 * uReveal * mix(1.0, 1.8, uDay);
  a *= smoothstep(4.0, 14.0, d) * (1.0 - smoothstep(55.0, 85.0, d));
  vec3 c = vec3(0.86, 0.84, 0.76) * (0.06 + pool() * 0.5 + uFlash * 0.7);
  c = mix(c, mix(vec3(0.95, 0.92, 0.82), vec3(1.0, 0.78, 0.56), uGold), uDay); // by day the mist glows in the sun, peach by the marsh
  gl_FragColor = vec4(c, a);
}`

/** Laundry left on the line: cloth hanging from its pegs, blown out by the wind. */
export const CLOTH_VERT = /* glsl */ `
attribute float aTop;
attribute float aLen;
attribute float aPhase;
uniform float uTime;
uniform float uWind;
varying vec3 vWorld;
varying float vH;
varying float vAcross; // along the line, for the folds
void main() {
  vec3 p = position;
  vAcross = position.x + aPhase * 0.37;
  float drop = max(aTop - p.y, 0.0); // metres below the pegs
  float h = clamp(drop / aLen, 0.0, 1.0); // 0 at the pegs, 1 at the hem
  float air = 0.6 + 1.2 * uWind;
  // each piece swings on its pegs like a slow pendulum, at its own pace, even in the still heat; further in a gust
  float swing = (sin(uTime * 0.85 + aPhase) * 0.75 + sin(uTime * 1.9 + aPhase * 2.3) * 0.25) * (0.16 + 0.3 * uWind);
  // ripples running down the cloth and a soft billow across it
  float ripple = sin(uTime * 2.6 - drop * 4.0 + p.x * 3.1 + aPhase) * 0.06 * h * air;
  float billow = sin(p.x * 2.2 + aPhase + uTime * 0.7) * 0.05 * h;
  p.z += sin(swing) * drop + ripple + billow + (0.03 + 0.25 * uWind) * h; // blown out further in a gust
  p.y += (1.0 - cos(swing)) * drop;
  p.x += sin(uTime * 1.3 + aPhase) * 0.035 * h * air;
  vec4 w = modelMatrix * vec4(p, 1.0);
  vWorld = w.xyz;
  vH = h;
  gl_Position = projectionMatrix * viewMatrix * w;
}`

export const CLOTH_FRAG = /* glsl */ `
${POOL}
uniform float uReveal;
uniform float uFog;
uniform float uNoText; // the walk alone (CV text off): 1
varying vec3 vWorld;
varying float vH;
varying float vAcross;
void main() {
  float d = distance(vWorld, cameraPosition);
  float b = 0.1 + pool() * 1.1 / (1.0 + 0.0006 * d * d) + uFlash * 1.5 / (1.0 + 0.0008 * d * d);
  b = mix(b, 0.95 + 0.25 * (1.0 - vH), uDay); // by day: bleached in the sun
  float r = mix(uReveal, 1.0, uDay);
  vec3 c = vec3(0.82, 0.79, 0.7) * (0.85 + 0.15 * (1.0 - vH)) * b * r;
  c = mix(c, vec3(0.965, 0.945, 0.906), clamp((b - 1.1) * 0.6, 0.0, 1.0) * r);
  // the walk alone, by day: the sun plays on the swinging cloth. On the side we see the folds catch it and fall into
  // shade as they move; where it shines from behind, the cloth glows through, warm, and its edges burn bright
  float play = uDay * uNoText;
  if (play > 0.001) {
    vec3 V = normalize(cameraPosition - vWorld);
    vec3 N = normalize(cross(dFdx(vWorld), dFdy(vWorld)));
    if (dot(N, V) < 0.0) N = -N; // the side we see
    float lit = max(dot(N, uSunDir), 0.0);
    float back = max(dot(-V, uSunDir), 0.0); // the sun behind the cloth, seen from here
    // how thick the cloth is here: soft folds hanging from the pegs, doubled over the line at the top and at the hem;
    // against the sun the thin parts glow and the thick ones stand dark, and all of it moves as the cloth swings
    float folds = 0.5 + 0.5 * sin(vAcross * 21.0 + 1.7 * sin(vAcross * 5.0));
    float thick = 0.3 + 0.45 * folds * folds + 0.55 * smoothstep(0.9, 0.97, vH) + 0.55 * (1.0 - smoothstep(0.03, 0.08, vH));
    float through = pow(back, 2.0) * clamp(1.15 - thick, 0.0, 1.0) * (0.6 + 0.4 * max(dot(-N, uSunDir), 0.0));
    float rim = pow(1.0 - abs(dot(N, V)), 2.0) * back;
    vec3 cloth = vec3(0.86, 0.83, 0.76) * (0.45 + 0.5 * lit) * (1.0 - 0.4 * back) * (0.92 + 0.16 * (1.0 - vH))
               + vec3(1.0, 0.78, 0.48) * through * 1.25
               + vec3(1.0, 0.9, 0.72) * rim * 0.5;
    c = mix(c, cloth * r, play);
  }
  gl_FragColor = vec4(fogged(c, exp(-uFog * d) * mix(1.0, uReveal, uDay)), 1.0);
}`

/** Dry corn: tall stalks, ribbons facing the viewer, each with a tassel; swaying a little. */
export const CORN_STALK_VERT = /* glsl */ `
attribute vec3 aRoot;
attribute float aHeight;
attribute float aLean;
attribute float aYaw;
attribute float aPhase;
attribute float aTone;
uniform float uTime;
uniform float uWind;
varying float vH;
varying float vTone;
varying float vDist;
varying vec2 vLeaf; // across the stalk (-1..1) and up it (metres)
void main() {
  float h = position.y;
  vec3 dir = vec3(cos(aYaw), 0.0, sin(aYaw));
  float sway = (sin(uTime * 1.0 + aPhase + aRoot.x * 0.25) * 0.05 + sin(uTime * 0.37 + aRoot.z * 0.06) * 0.04) * (0.6 + 1.0 * uWind) + uWind * uWind * 0.05;
  float up = h * aHeight;
  vec3 p = aRoot + dir * sin(aLean) * up + vec3(0.0, cos(aLean) * up, 0.0) + vec3(sway, 0.0, sway * 0.4) * h * h * aHeight;
  vec3 right = vec3(viewMatrix[0][0], viewMatrix[1][0], viewMatrix[2][0]);
  float dist = distance(aRoot, cameraPosition);
  float w = (0.036 * (1.0 - 0.45 * h) + 0.03 * smoothstep(0.88, 0.95, h) * (1.0 - smoothstep(0.96, 1.0, h))) * max(1.0, dist / 9.0); // 2-4 cm, the tassel a little wider
  p += right * position.x * w;
  vLeaf = vec2(position.x * 2.0, up);
  vH = h;
  vTone = aTone;
  vDist = distance(p, cameraPosition);
  gl_Position = projectionMatrix * viewMatrix * vec4(p, 1.0);
}`

/** Corn leaves: long blades growing out of the stalk, arching, drooping and curling at the tip. */
export const CORN_LEAF_VERT = /* glsl */ `
attribute vec3 aRoot;
attribute float aY;
attribute float aYaw;
attribute float aLen;
attribute float aDroop;
attribute float aPhase;
attribute float aTone;
attribute float aLean; // the stalk's lean and its direction: the leaf goes with it
attribute float aLeanYaw;
uniform float uTime;
uniform float uWind;
varying float vH;
varying float vTone;
varying float vDist;
varying vec2 vLeaf; // across the blade (-1..1) and along it (0 at the stalk, 1 at the tip)
varying float vEar;
void main() {
  float t = position.y; // 0 at the stalk, 1 at the tip
  vLeaf = vec2(position.x * 2.0, t);
  float ear = step(aDroop, -0.5); // an ear of corn in its husk (build.ts marks them with a negative droop)
  vEar = ear;
  vec3 outward = vec3(cos(aYaw), 0.0, sin(aYaw));
  vec3 side = vec3(-sin(aYaw), 0.0, cos(aYaw));
  float L = aLen;
  vec3 p = aRoot + vec3(0.0, aY, 0.0) + outward * t * L * mix(0.7, 0.68, ear)
         + vec3(0.0, mix(0.5 * t * L - aDroop * t * t * L, 0.72 * t * L - 0.12 * t * t * t * L, ear), 0.0); // a leaf: up, then hanging; an ear: standing out from the stalk at about 45 degrees
  p += vec3(cos(aLeanYaw), 0.0, sin(aLeanYaw)) * sin(aLean) * aY - vec3(0.0, (1.0 - cos(aLean)) * aY, 0.0);
  float width = mix(0.1 * sin(3.14159 * min(1.0, t * 1.05 + 0.06)) * (1.0 - 0.3 * t), 0.068 * sin(3.14159 * min(1.0, t * 0.9 + 0.1)) * (1.0 - 0.3 * t), ear);
  vec3 wdir = side;
  if (ear > 0.5) wdir = normalize(cross(normalize(outward * 0.68 + vec3(0.0, 0.72, 0.0)), normalize(cameraPosition - p)) + 1e-4); // an ear is round: its width always faces the viewer
  p += wdir * position.x * width;
  p.y += abs(position.x) * width * 1.4 * t * (1.0 - ear); // the edges curl up
  float sw = (sin(uTime * 1.3 + aPhase + aRoot.x * 0.3) * 0.08 * (0.6 + 1.0 * uWind) + uWind * uWind * 0.06) * t * t * L;
  p.x += sw;
  p.z += sw * 0.5;
  vH = 0.35 + 0.5 * aY / 2.6;
  vTone = aTone;
  vDist = distance(p, cameraPosition);
  gl_Position = projectionMatrix * viewMatrix * vec4(p, 1.0);
}`

export const CORN_FRAG = /* glsl */ `
${POOL}
${NOISE}
uniform float uReveal;
uniform vec3 uLo;
uniform vec3 uHi;
uniform vec3 uPaper;
varying float vH;
varying float vTone;
varying float vDist;
varying vec2 vLeaf;
#ifdef LEAF
varying float vEar;
#endif
void main() {
  float near = 1.0 - clamp(vDist / 26.0, 0.0, 1.0);
  float a = abs(vLeaf.x); // 0 down the middle, 1 at the edges
  vec3 base = mix(uLo, uHi, vTone) * (0.6 + 0.4 * vH);
#ifdef LEAF
  float t = vLeaf.y;
  if (vEar < 0.5) {
    // a blade: torn and holed where it has dried (cut out sharp rather than see-through), a pale midrib, fine veins
    // running along it, the margins and the tip dried and bleached
    float rag = vnoise2(vec2(t * 16.0, vTone * 37.0), 1.0);
    if (a > 0.72 + 0.28 * rag - 0.3 * smoothstep(0.7, 1.0, t)) discard; // ragged edges, frayed toward the tip
    if (a > 0.15 && vnoise2(vec2(vLeaf.x * 5.0 + vTone * 11.0, t * 20.0), 3.0) > 0.84) discard; // holes
    float dry = clamp(smoothstep(0.4, 1.0, a) * 0.55 + smoothstep(0.55, 1.0, t) * 0.8 + 0.3 * vnoise(vec3(vLeaf.x * 2.0, t * 6.0, vTone * 9.0)) - 0.15, 0.0, 1.0);
    base = mix(base, base * vec3(1.0, 0.85, 0.6), dry); // drying: browner, bleached
    base *= 1.0 + 0.2 * (1.0 - smoothstep(0.0, 0.1, a)); // the midrib
    base *= mix(1.0, 0.95 + 0.05 * sin(vLeaf.x * 38.0 + 1.5 * sin(vLeaf.y * 3.0 + vTone * 6.0)), near); // veins along the blade, faint
  } else {
    // an ear: the cob wrapped in its dry, papery husk, streaked along, round; the silk at its tip dark and brittle
    base = vec3(0.8, 0.71, 0.53) * (0.85 + 0.3 * vTone);
    base *= 0.86 + 0.24 * vnoise2(vec2(vLeaf.x * 7.0 + vTone * 5.0, t * 2.5), 17.0);
    base *= 0.72 + 0.34 * sqrt(max(0.0, 1.0 - a * a));
    base = mix(base, vec3(0.34, 0.22, 0.13), smoothstep(0.8, 0.95, t));
    base *= mix(0.75, 1.0, smoothstep(0.0, 0.15, t)); // the shank it hangs from, in the shade
  }
#else
  // a stalk: round (lit across it), wrapped in dry leaf sheaths: streaked lengthways, the sheaths' torn edges
  // overlapping at odd heights (no regular rings: that reads as bamboo)
  base *= 0.78 + 0.3 * sqrt(max(0.0, 1.0 - a * a));
  float streak = vnoise2(vec2(vLeaf.x * 3.0 + vTone * 17.0, vLeaf.y * 1.2), 5.0);
  base *= mix(1.0, 0.86 + 0.24 * streak, near);
  float sheath = vnoise2(vec2(vTone * 23.0, vLeaf.y * 1.6), 9.0);
  base = mix(base, base * vec3(1.08, 1.0, 0.88), smoothstep(0.55, 0.75, sheath) * near * 0.6); // a paler, papery sheath
  base = mix(base, vec3(0.78, 0.69, 0.5) * (0.85 + 0.3 * vTone) * (0.92 + 0.16 * streak), 0.5 * uDay); // by day the same dry straw as the leaves: no dark canes
#endif
  // at night the dry corn is pale, papery, almost white where the light falls on it
  base = mix(base, vec3(0.84, 0.8, 0.7) * (0.8 + 0.3 * vTone), 0.55 * (1.0 - uDay));
  float lit = pool() * (0.75 + 0.25 * near);
  float b = min(1.35, 0.05 + lit * 1.25 + uFlash * (0.8 + 0.45 * near));
#ifdef LEAF
  float dayB = 0.42 + 0.6 * vH;
  float sunUp = smoothstep(0.25, 0.9, vH);
#else
  float dayB = 0.54 + 0.52 * vH; // the stalks catch the sun between the leaves, and its warm bounce off the sand
  float sunUp = smoothstep(0.0, 0.55, vH);
#endif
  b = mix(b, min(1.35, dayB + uFlash * 0.4), uDay); // by day: sun on the tassels, shade between the stalks
  vec3 c = base * b;
  c *= mix(vec3(1.0), mix(skyLight() * 1.2, sunLight(), sunUp), 0.5 * uDay); // by day: sky in the shade, sun on the tassels
#ifdef LEAF
  c += vec3(1.0, 0.8, 0.42) * base * backlit() * (0.9 + 0.8 * smoothstep(0.3, 1.0, a)) * 1.3 * (1.0 - 0.7 * vEar); // the sun through the blade: warm gold, most at its thin edges (the husk thicker)
#else
  c += sunLight() * base * backlit() * smoothstep(0.45, 1.0, vH) * 0.6;
#endif
  c = mix(c, uPaper, clamp((b - 0.95) * 2.0, 0.0, 1.0));
  gl_FragColor = vec4(fogged(c * mix(uReveal, 1.0, uDay), exp(-0.03 * vDist) * mix(1.0, uReveal, uDay)), 1.0);
}`

/** By day, by the marsh: shafts of low sun slanting down through the moss and the mist (drawn additively). */
export const RAYS_FRAG = /* glsl */ `
${POOL}
${NOISE}
uniform float uTime;
uniform float uReveal;
uniform float uSeed;
varying vec3 vWorld;
varying vec2 vUv;
void main() {
  float across = pow(sin(3.14159 * vUv.x), 2.0);
  float along = smoothstep(0.0, 0.45, vUv.y) * (1.0 - smoothstep(0.78, 1.0, vUv.y)); // gone at the top, thinning toward the water
  float streak = 0.55 + 0.45 * vnoise(vec3(vUv.x * 7.0 + uSeed, vUv.y * 0.6, uTime * 0.05));
  float d = distance(vWorld, cameraPosition);
  float a = across * along * streak * 0.5 * uDay * uReveal * (0.4 + 0.6 * uGold) * smoothstep(3.0, 10.0, d);
  gl_FragColor = vec4(vec3(1.0, 0.86, 0.58), a);
}`

/** A full-screen quad, for the passes drawn after the scene. */
export const QUAD_VERT = /* glsl */ `
varying vec2 vUv;
void main() {
  vUv = uv;
  gl_Position = vec4(position.xy, 0.0, 1.0);
}`

/**
 * By day: light scattering as a post-process. Each pixel looks back along the line to the sun through a copy of the
 * frame and gathers what is bright there (the sky and the sun near it), less and less the further it looks; where corn
 * leaves or tree trunks stand in the way the line goes dark, so shafts of light fan out between them. Drawn at a quarter
 * of the size: it is blurry anyway.
 */
export const SCATTER_FRAG = /* glsl */ `
uniform sampler2D tFrame;
uniform vec2 uSun; // the sun on screen, 0..1 (it may lie a little off it)
uniform float uAspect;
varying vec2 vUv;
void main() {
  const int N = 48;
  vec2 stepv = (vUv - uSun) * (0.95 / float(N));
  vec2 p = vUv;
  float decay = 1.0;
  float sum = 0.0;
  for (int i = 0; i < N; i++) {
    p -= stepv;
    vec3 c = texture2D(tFrame, clamp(p, 0.001, 0.999)).rgb;
    float l = dot(c, vec3(0.299, 0.587, 0.114));
    sum += smoothstep(0.66, 0.95, l) * exp(-length((p - uSun) * vec2(uAspect, 1.0)) * 1.8) * decay;
    decay *= 0.972;
  }
  gl_FragColor = vec4(vec3(sum / float(N)), 1.0);
}`

/** The shafts laid over the frame: warm light, added. */
export const SHAFTS_FRAG = /* glsl */ `
uniform sampler2D tRays;
uniform float uStrength;
varying vec2 vUv;
void main() {
  float r = 1.0 - exp(-texture2D(tRays, vUv).r * 2.0); // a soft ceiling: shafts, not a white-out
  gl_FragColor = vec4(vec3(1.0, 0.86, 0.62) * r * uStrength * 0.6, 1.0);
}`

/** By day: the air shimmering with heat just above the far field, as over hot asphalt (the frame redrawn, wavering). */
export const SHIMMER_FRAG = /* glsl */ `
uniform sampler2D tFrame;
uniform sampler2D tDepth; // the frame's depth, so that only what lies far off wavers
uniform vec2 uNearFar;
uniform float uTime;
uniform float uAmount;
uniform float uMirage; // the shimmering sheet of 'water' just under the horizon
uniform float uAspect;
uniform float uHorizonV; // the horizon's height on screen, 0..1
varying vec2 vUv;
float metres(vec2 uv) {
  float z = texture2D(tDepth, uv).x;
  return uNearFar.x * uNearFar.y / (uNearFar.y - z * (uNearFar.y - uNearFar.x));
}
float h21(vec2 p) { return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
float vn(vec2 p) {
  vec2 i = floor(p), f = fract(p);
  f = f * f * (3.0 - 2.0 * f);
  return mix(mix(h21(i), h21(i + vec2(1.0, 0.0)), f.x), mix(h21(i + vec2(0.0, 1.0)), h21(i + vec2(1.0, 1.0)), f.x), f.y);
}
void main() {
  // hot air over the far field: in a band a little above where the field meets the sky, and only far off; the grass,
  // the posts and everything near stay still
  float band = exp(-pow((vUv.y - uHorizonV - 0.015) / 0.13, 2.0));
  float m = band * smoothstep(12.0, 34.0, metres(vUv)) * uAmount;
  vec2 off = vec2(0.0);
  vec2 q = vec2(vUv.x * uAspect * 24.0, vUv.y * 38.0 - uTime * 0.9);
  if (m > 0.002) {
    // a noise that rises slowly, as hot air does; each patch of it turns its bit of the picture round a small circle,
    // at a steady pace (a phase from the noise, not a speed, so the pattern stays smooth however long it runs)
    float a1 = 6.2832 * vn(q) + uTime * 2.1;
    float a2 = 6.2832 * vn(q * 2.3 + 17.0) - uTime * 3.4;
    vec2 w = vec2(cos(a1), sin(a1)) * 0.7 + vec2(cos(a2), sin(a2)) * 0.3;
    off = w * vec2(0.55 / uAspect, 1.0) * 0.0042 * m; // a few pixels: the air bends things up and down more than sideways
    // never pull in anything nearer than the hot air (a blade of grass, a post): looked at a little either side too,
    // so that no near edge leaks into the wavering
    float keep = smoothstep(10.0, 20.0, metres(vUv + off));
    keep = min(keep, smoothstep(10.0, 20.0, metres(vUv + off * 1.7)));
    keep = min(keep, smoothstep(10.0, 20.0, metres(vUv + off * 0.5)));
    off *= keep;
  }
  vec3 col = texture2D(tFrame, vUv + off).rgb;
  // the inferior mirage: just under the horizon the far, hot ground turns into a trembling sheet of 'water' that
  // mirrors the sky and whatever stands far off; its far edge wanders as the hot layer thickens and thins
  float below = uHorizonV - vUv.y;
  float edge = 0.016 + 0.012 * vn(vec2(vUv.x * uAspect * 5.0, uTime * 0.15));
  float sheet = smoothstep(0.0, 0.003, below) * (1.0 - smoothstep(edge * 0.55, edge, below)) * smoothstep(45.0, 90.0, metres(vUv)) * uMirage;
  if (sheet > 0.002) {
    vec2 mUv = vec2(vUv.x + off.x, uHorizonV + below * 1.3 + (vn(q * 1.7) - 0.5) * 0.005); // mirrored about the horizon, stretched, trembling
    float far = smoothstep(45.0, 90.0, metres(mUv)); // only what lies far off is mirrored, never a near blade of grass
    col = mix(col, texture2D(tFrame, mUv).rgb * 1.04, sheet * far * 0.85);
  }
  gl_FragColor = vec4(col, 1.0);
}`

/** By day: dust hanging in the hot air round the viewer, drifting lazily, glinting where it is against the sun. */
export const MOTE_VERT = /* glsl */ `
uniform float uTime;
uniform float uAmount;
uniform vec3 uSunDir;
uniform vec2 uRes;
varying float vGlint;
varying float vA;
void main() {
  vec3 box = vec3(14.0, 5.0, 18.0);
  vec3 drift = vec3(sin(uTime * 0.11 + position.y * 40.0) * 0.6, uTime * 0.025, sin(uTime * 0.07 + position.x * 30.0) * 0.5);
  vec3 local = fract(position + drift / box) * box - vec3(box.x * 0.5, 0.0, box.z * 0.8); // a box round the viewer, mostly ahead
  vec3 p = vec3(cameraPosition.x, 0.15, cameraPosition.z) + local;
  vec4 mv = viewMatrix * vec4(p, 1.0);
  gl_Position = projectionMatrix * mv;
  float d = max(0.3, -mv.z);
  vGlint = pow(max(dot(normalize(p - cameraPosition), uSunDir), 0.0), 6.0);
  vA = uAmount * smoothstep(0.6, 2.0, d) * (1.0 - smoothstep(9.0, 15.0, d));
  gl_PointSize = max(1.5, (1.4 + 2.6 * fract(position.z * 91.0)) * (uRes.y / 900.0) * (3.0 / d));
}`
export const MOTE_FRAG = /* glsl */ `
varying float vGlint;
varying float vA;
void main() {
  float r = length(gl_PointCoord - 0.5);
  if (r > 0.5) discard;
  float a = (1.0 - smoothstep(0.08, 0.5, r)) * vA * (0.34 + 2.0 * vGlint); // against the sun the dust lights up
  gl_FragColor = vec4(vec3(1.0, 0.86, 0.6) * a, 1.0);
}`

export const FLARE_VERT = /* glsl */ `
void main() { gl_Position = vec4(position.xy, 0.0, 1.0); }`

/**
 * By day, by the farmhouse: the sun burning into the lens. A wide white bloom, a hard horizontal streak, and the
 * orange-red ghosts of an old lens strung from the sun through the middle of the frame; looking straight into it,
 * the whole frame washes out. Drawn additively over everything, only while the sun is in or near the frame.
 */
export const FLARE_FRAG = /* glsl */ `
${POOL}
void main() {
  vec2 res = max(uRes, vec2(1.0));
  vec2 p = gl_FragCoord.xy / res.y;
  vec2 s = uSunPx / res.y;
  vec2 c = 0.5 * res / res.y;
  vec2 d = p - s;
  float r = length(d);
  float on = 1.0 - smoothstep(0.55, 0.95, length(s - c));
  vec3 warm = mix(vec3(1.0, 0.97, 0.9), vec3(1.0, 0.74, 0.5), uGold);
  vec3 col = warm * (exp(-r * 5.0) * 0.42 + exp(-r * 1.6) * 0.1);
  col += vec3(1.0, 0.8, 0.55) * exp(-abs(d.y) * 120.0) * exp(-abs(d.x) * 2.2) * 0.35;
  vec2 axis = c - s;
  float g1 = length(p - (s + axis * 0.45));
  float g2 = length(p - (s + axis * 1.25));
  float g3 = length(p - (s + axis * 1.7));
  float g4 = length(p - (s + axis * 2.1));
  col += vec3(1.0, 0.45, 0.18) * (1.0 - smoothstep(0.03, 0.05, g1)) * 0.22;
  col += vec3(0.95, 0.25, 0.12) * (1.0 - smoothstep(0.1, 0.13, g2)) * 0.12;
  col += vec3(1.0, 0.55, 0.25) * smoothstep(0.17, 0.19, g3) * (1.0 - smoothstep(0.19, 0.205, g3)) * 0.28;
  col += vec3(1.0, 0.6, 0.3) * (1.0 - smoothstep(0.015, 0.03, g4)) * 0.3;
  col += mix(vec3(1.0, 0.96, 0.86), vec3(1.0, 0.75, 0.52), uGold) * (1.0 - smoothstep(0.0, 0.5, length(s - c))) * 0.1;
  gl_FragColor = vec4(col * uBlind * uDay * on, 1.0);
}`

/** At night: a cow's eyes in the dark, throwing the light back (eyeshine), brightest when the light falls on them. */
export const EYE_VERT = /* glsl */ `
uniform vec2 uRes;
uniform float uAmount;
varying float vA;
void main() {
  vec4 mv = viewMatrix * vec4(position, 1.0);
  float d = max(0.5, -mv.z);
  mv.z += 0.06; // a hair toward the viewer, so the head they sit on never cuts into them
  gl_Position = projectionMatrix * mv;
  vA = uAmount;
  gl_PointSize = clamp(13.0 * (uRes.y / 900.0) * (12.0 / d), 5.0, 20.0); // never smaller than a few pixels: they must read as two lights
}`
export const EYE_FRAG = /* glsl */ `
${POOL}
varying float vA;
void main() {
  float r = length(gl_PointCoord - 0.5);
  if (r > 0.5) discard;
  float core = 1.0 - smoothstep(0.1, 0.24, r); // the bright disc
  float halo = pow(1.0 - smoothstep(0.0, 0.5, r), 2.0) * 0.6; // its glow round it, as in a flash photograph
  float shine = (2.4 + 3.0 * pool() + 2.0 * uFlash) * vA; // they throw back even the faint light there is
  gl_FragColor = vec4(vec3(0.9, 1.0, 0.93) * (core + halo) * shine, 1.0);
}`
