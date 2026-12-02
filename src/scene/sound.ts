/**
 * The sound of the field, made in the browser with the Web Audio API: no recordings, nothing to download.
 * Nothing plays until the visitor turns Sound on in Settings (it is off by default). It follows the same
 * weather as the picture, one wind for the grass, the windmill and the air, and day and night crossfade
 * over a few seconds.
 *
 * By day, a Texas afternoon in the heat, after The Texas Chain Saw Massacre (1974): cicadas screaming like
 * a saw high up (4–8 kHz), blowflies passing from one ear to the other, the windmill creaking in the dry
 * gusts, tin ticking in the sun, now and then the whine of a wet finger round a glass (it swells when the
 * sun turns blinding), a bright hiss of dust on the wind, and no deep bass.
 * By night, sticky and uneasy: a few nervous crickets and katydids, coyotes and a night bird far off in a
 * big echo, an old generator choking low by the farm, chains clinking in the gusts, the highs cut, a low
 * drone and a dry storm grumbling on the horizon. Its loudness is set in Settings (25–100 %).
 */
import type { Weather } from './world'

export interface Soundscape {
  /** start, or resume: call it from a click or a key press (browsers allow sound only then) */
  start(): void
  /** fade out and stop */
  stop(): void
  /** how loud, 0..1 */
  volume(v: number): void
}

const TAU = Math.PI * 2
const rnd = (a: number, b: number): number => a + Math.random() * (b - a)
const pick = <T>(xs: readonly T[]): T => xs[Math.floor(Math.random() * xs.length)]
const ease = (x: number): number => (x <= 0 ? 0 : x >= 1 ? 1 : x * x * (3 - 2 * x))
const later = (): Promise<void> => new Promise((r) => setTimeout(r, 0))
const pans = (pan: number, g: number): [number, number] => [g * Math.cos(((pan + 1) * Math.PI) / 4), g * Math.sin(((pan + 1) * Math.PI) / 4)]

/* ---------- the long loops, made sample by sample ---------- */

type Filter = (x: number) => number
/** a band-pass (0 dB at the centre) */
function bandpass(f: number, q: number, sr: number): Filter {
  const w = (TAU * f) / sr
  const al = Math.sin(w) / (2 * q)
  const a0 = 1 + al
  const b0 = al / a0
  const a1 = (-2 * Math.cos(w)) / a0
  const a2 = (1 - al) / a0
  let x1 = 0
  let x2 = 0
  let y1 = 0
  let y2 = 0
  return (x) => {
    const y = b0 * (x - x2) - a1 * y1 - a2 * y2
    x2 = x1
    x1 = x
    y2 = y1
    y1 = y
    return y
  }
}
/** a gentle one-pole low-pass */
function lowpass(f: number, sr: number): Filter {
  const a = Math.exp((-TAU * f) / sr)
  let y = 0
  return (x) => (y = x + a * (y - x))
}
/** bring the channels to a loudness (RMS), never past full scale */
function level(chs: Float32Array[], rms: number): void {
  let sum = 0
  let n = 0
  for (const c of chs) {
    for (let i = 0; i < c.length; i++) sum += c[i] * c[i]
    n += c.length
  }
  let k = rms / Math.sqrt(sum / n + 1e-12)
  let peak = 0
  for (const c of chs) for (let i = 0; i < c.length; i++) peak = Math.max(peak, Math.abs(c[i] * k))
  if (peak > 0.97) k *= 0.97 / peak
  for (const c of chs) for (let i = 0; i < c.length; i++) c[i] *= k
}
/** a buffer whose end runs smoothly into its start: `fill` writes n + fade samples and the tail is crossfaded over the head */
function looped(ctx: BaseAudioContext, seconds: number, fill: (chs: Float32Array[], m: number) => void): AudioBuffer {
  const sr = ctx.sampleRate
  const n = Math.floor(seconds * sr)
  const fade = Math.floor(0.4 * sr)
  const raw = [new Float32Array(n + fade), new Float32Array(n + fade)]
  fill(raw, n + fade)
  const buf = ctx.createBuffer(2, n, sr)
  raw.forEach((r, c) => {
    const out = buf.getChannelData(c)
    out.set(r.subarray(0, n))
    for (let i = 0; i < fade; i++) {
      const x = (i / fade) * (Math.PI / 2)
      out[i] = r[i] * Math.sin(x) + r[n + i] * Math.cos(x)
    }
  })
  return buf
}
function noise(ctx: BaseAudioContext, seconds: number, kind: 'pink' | 'brown'): AudioBuffer {
  return looped(ctx, seconds, (chs, m) => {
    for (const c of chs) {
      let b0 = 0
      let b1 = 0
      let b2 = 0
      let br = 0
      for (let i = 0; i < m; i++) {
        const w = Math.random() * 2 - 1
        if (kind === 'brown') {
          br = (br + 0.02 * w) / 1.02
          c[i] = br * 3.5
        } else {
          b0 = 0.99765 * b0 + w * 0.099046
          b1 = 0.963 * b1 + w * 0.2965164
          b2 = 0.57 * b2 + w * 1.0526913
          c[i] = (b0 + b1 + b2 + w * 0.1848) * 0.16
        }
      }
    }
  })
}
/** the echo of a wide, dark, open place */
function impulse(ctx: BaseAudioContext, seconds: number): AudioBuffer {
  const sr = ctx.sampleRate
  const n = Math.floor(seconds * sr)
  const buf = ctx.createBuffer(2, n, sr)
  for (let c = 0; c < 2; c++) {
    const d = buf.getChannelData(c)
    const lp = lowpass(3200, sr)
    for (let i = 0; i < n; i++) {
      const t = i / sr
      d[i] = lp(Math.random() * 2 - 1) * Math.exp(-t * 2.1) * Math.min(1, t / 0.03)
    }
  }
  return buf
}

/** by day: the field full of cicadas. A far chorus hisses and throbs round 5–6 kHz; single ones close by swell
 * into an electric, pulsing scream (the tymbals click 100–170 times a second), hold, and die away */
async function cicadas(ctx: BaseAudioContext): Promise<AudioBuffer> {
  const sr = ctx.sampleRate
  const seconds = 26
  const buf = looped(ctx, seconds, (chs, m) => {
    chs.forEach((c, k) => {
      const bp = bandpass(5300 + 300 * k, 2.4, sr)
      for (let i = 0; i < m; i++) {
        const t = i / sr
        const throb = 0.72 + 0.28 * Math.sin((TAU * 8 * t) / seconds) * Math.sin((TAU * 2 * t) / seconds + 1 + k)
        c[i] = bp(Math.random() * 2 - 1) * throb * 0.35
      }
    })
  })
  await later()
  const n = buf.length
  const L = buf.getChannelData(0)
  const R = buf.getChannelData(1)
  for (let k = 0; k < 18; k++) {
    const f = rnd(4300, 7200)
    const bp = bandpass(f, rnd(5, 9), sr)
    const pulse = rnd(95, 170)
    const throbF = rnd(3.5, 7.5)
    const dur = rnd(8, 16)
    const att = rnd(1.5, 3.5)
    const rel = rnd(2, 4)
    const len = Math.floor(dur * sr)
    const start = Math.floor(Math.random() * n)
    const [gl, gr] = pans(rnd(-0.9, 0.9), rnd(0.45, 1) ** 1.2)
    let ph = Math.random()
    let tone = 0
    for (let i = 0; i < len; i++) {
      const t = i / sr
      const env = ease(t / att) * ease((dur - t) / rel)
      ph += pulse / sr
      const s = 0.5 + 0.5 * Math.sin(TAU * ph)
      tone += (f * (1 + 0.035 * env)) / sr // the whine climbs a little as it swells, like a saw biting
      const raw = (bp(Math.random() * 2 - 1) + 0.05 * Math.sin(TAU * tone)) * s * s * s * (0.7 + 0.3 * Math.sin(TAU * throbF * t))
      const v = Math.tanh(raw * 9) * 0.5 * env // driven hard: a harsh, deafening, saw-like edge
      const j = (start + i) % n
      L[j] += v * gl
      R[j] += v * gr
    }
    await later()
  }
  level([L, R], 0.2)
  return buf
}

/** by night: tree crickets trilling far off, a few field crickets close by (each keeping its own time, and now and
 * then one falling silent, as if something moved), and two katydids rasping back and forth */
async function nightInsects(ctx: BaseAudioContext): Promise<AudioBuffer> {
  const sr = ctx.sampleRate
  const seconds = 24
  const n = Math.floor(seconds * sr)
  const buf = ctx.createBuffer(2, n, sr)
  const L = buf.getChannelData(0)
  const R = buf.getChannelData(1)
  const put = (i: number, v: number, gl: number, gr: number): void => {
    const j = ((i % n) + n) % n
    L[j] += v * gl
    R[j] += v * gr
  }
  // the far trill: soft pulsed tones round 2.7–3.1 kHz, in step with the loop so that it never jumps
  for (let k = 0; k < 4; k++) {
    const f = Math.round(rnd(2650, 3150) * seconds) / seconds
    const rate = Math.round(rnd(42, 56) * seconds) / seconds
    const sway = Math.round(rnd(1, 4)) / seconds
    const [gl, gr] = pans(rnd(-0.8, 0.8), rnd(0.12, 0.22))
    for (let i = 0; i < n; i++) {
      const t = i / sr
      const p = Math.max(0, Math.sin(TAU * rate * t))
      put(i, Math.sin(TAU * f * t) * p * p * (0.65 + 0.35 * Math.sin(TAU * sway * t + k)), gl, gr)
    }
    await later()
  }
  // field crickets: chirps of three or four pulses, each a pure tone near 4.5 kHz that sags a little
  for (let k = 0; k < 4; k++) {
    const f = rnd(4250, 4900)
    const pulses = pick([3, 3, 4] as const)
    const plen = rnd(0.012, 0.018)
    const gap = rnd(0.014, 0.02)
    const period = rnd(0.42, 0.85)
    const [gl, gr] = pans(rnd(-0.9, 0.9), rnd(0.35, 1))
    let t = rnd(0, period)
    while (t < seconds) {
      if (Math.random() < 0.015) {
        t += rnd(1.5, 5) // silent for a while
        continue
      }
      for (let p = 0; p < pulses; p++) {
        const i0 = Math.floor((t + p * (plen + gap)) * sr)
        const m = Math.floor(plen * sr)
        const a = p === 0 ? 0.75 : 1
        let ph = 0
        for (let i = 0; i < m; i++) {
          const x = i / m
          ph += (f * (1 - 0.02 * x)) / sr
          const e = Math.sin(Math.PI * x)
          put(i0 + i, Math.sin(TAU * ph) * e * e * a, gl, gr)
        }
      }
      t += period * rnd(0.94, 1.06)
    }
    await later()
  }
  // two katydids answering each other: rasps of noise in the 4–6 kHz band, ka-ty-did, ka-ty
  const kd = [0, 1].map(() => ({ bp: bandpass(rnd(4200, 5600), 3, sr), lr: pans(rnd(-0.85, 0.85), rnd(0.5, 0.9)) }))
  let t = rnd(0, 1)
  let who = 0
  while (t < seconds) {
    const { bp, lr } = kd[who]
    const rasps = pick([2, 3, 3, 4] as const)
    for (let r = 0; r < rasps; r++) {
      const i0 = Math.floor((t + r * rnd(0.13, 0.16)) * sr)
      const m = Math.floor(rnd(0.05, 0.08) * sr)
      const tooth = rnd(280, 380)
      for (let i = 0; i < m; i++) {
        const s = 0.5 + 0.5 * Math.sin((TAU * tooth * i) / sr)
        put(i0 + i, bp(Math.random() * 2 - 1) * s * s * s * s * Math.sin((Math.PI * i) / m) * 6, lr[0], lr[1])
      }
    }
    t += rnd(0.55, 0.8)
    who = 1 - who
    if (Math.random() < 0.08) t += rnd(2, 5)
  }
  level([L, R], 0.09)
  return buf
}

/** by night, by the farm: an old generator idling, a low, uneven thudding (60–150 Hz) with a loose rattle on top,
 * that every few seconds chokes, stumbles and catches again */
function generator(ctx: BaseAudioContext): AudioBuffer {
  const sr = ctx.sampleRate
  return looped(ctx, 9, (chs, m) => {
    const [a, b] = chs
    const lp1 = lowpass(150, sr)
    const lp2 = lowpass(170, sr)
    const rattle = bandpass(1500, 1.4, sr)
    const decay = Math.exp(-1 / (0.006 * sr))
    let ph = 0
    let kick = 0
    let choke = -1
    let x1 = 0
    let y1 = 0
    for (let i = 0; i < m; i++) {
      let rate = 27
      let miss = 0
      if (choke < 0 && Math.random() < 0.25 / sr) choke = 0
      if (choke >= 0) {
        const bump = Math.sin(Math.PI * Math.min(1, choke / 0.7))
        rate *= 1 - 0.3 * bump
        miss = 0.5 * bump
        choke += 1 / sr
        if (choke > 0.7) choke = -1
      }
      ph += rate / sr
      if (ph >= 1) {
        ph -= 1
        if (Math.random() >= miss) kick = rnd(0.7, 1)
      }
      const thump = lp2(lp1(kick))
      kick *= decay
      const dc = thump - x1 + 0.995 * y1 // the pulses leave a DC offset: take it out
      x1 = thump
      y1 = dc
      const v = dc * 6 + rattle(Math.random() * 2 - 1) * kick * 0.25
      a[i] = v
      b[i] = v
    }
    level(chs, 0.2)
  })
}

/* ---------- playing it ---------- */

interface Rig {
  tick(): void
  fadeIn(level: number): void
  fadeOut(): void
}

function build(c: AudioContext, weather: () => Weather): Rig {
  const master = c.createGain()
  master.gain.value = 0
  const comp = c.createDynamicsCompressor()
  comp.threshold.value = -14
  comp.knee.value = 10
  comp.ratio.value = 3
  comp.attack.value = 0.01
  comp.release.value = 0.4
  master.connect(comp).connect(c.destination)
  const w0 = weather()
  const dayBus = c.createGain()
  const nightBus = c.createGain()
  dayBus.gain.value = w0.day
  nightBus.gain.value = 1 - w0.day
  dayBus.connect(master)
  nightBus.connect(master)
  // a big, dark echo for whatever is far off
  const verb = c.createConvolver()
  verb.buffer = impulse(c, 3.8)
  const far = c.createGain()
  far.connect(verb).connect(master)

  const gain = (v: number, out: AudioNode): GainNode => {
    const g = c.createGain()
    g.gain.value = v
    g.connect(out)
    return g
  }
  const filter = (type: BiquadFilterType, f: number, q: number, out: AudioNode): BiquadFilterNode => {
    const b = c.createBiquadFilter()
    b.type = type
    b.frequency.value = f
    b.Q.value = q
    b.connect(out)
    return b
  }
  const panner = (pan: number, out: AudioNode): StereoPannerNode => {
    const p = c.createStereoPanner()
    p.pan.value = pan
    p.connect(out)
    return p
  }
  const loop = (buf: AudioBuffer, out: AudioNode, rate = 1, offset = 0): void => {
    const s = c.createBufferSource()
    s.buffer = buf
    s.loop = true
    s.playbackRate.value = rate
    s.connect(out)
    s.start(c.currentTime + 0.05, offset % buf.duration)
  }
  const tone = (f: number, a: number, out: AudioNode): void => {
    const o = c.createOscillator()
    o.frequency.value = f
    o.connect(gain(a, out))
    o.start()
  }
  const pink = noise(c, 6, 'pink')
  const brown = noise(c, 8, 'brown')

  // ---- by day ----
  const dust = gain(0, dayBus) // a bright hiss of dust that rises with the wind: no bass at all
  loop(pink, filter('highpass', 2400, 0.7, dust))
  const cicadaBus = gain(1.5, dayBus) // the loudest thing by day
  // the glass: a wet finger round a rim, two tones beating slowly; it swells with the blinding sun
  const glass = gain(0, dayBus)
  glass.connect(far)
  tone(1318.5, 0.5, glass)
  tone(1320.4, 0.5, glass)
  tone(2637.2, 0.12, glass)

  // ---- by night ----
  const windGain = gain(0, nightBus) // the wind, low and muffled, louder in the gusts
  const windBp = filter('bandpass', 320, 0.8, filter('lowpass', 900, 0.5, windGain))
  loop(brown, windBp)
  const drone = gain(1, nightBus) // a very low drone: the ground's rumble and two tones a hair apart
  loop(brown, filter('lowpass', 70, 0.7, gain(0.6, drone)), 1, 3.1)
  tone(43, 0.05, drone)
  tone(43.35, 0.05, drone)
  const genGain = gain(0, nightBus) // the generator by the farm, on the left
  loop(generator(c), panner(-0.45, genGain))
  const insectBus = gain(1, nightBus)

  // the insects take a moment to make: the ones for the light now first, the others after
  void (async () => {
    const make = async (day: boolean): Promise<void> => {
      if (day) {
        const b = await cicadas(c)
        loop(b, cicadaBus)
        loop(b, gain(0.55, cicadaBus), 0.955, 11) // the same chorus a shade lower and out of step, so it does not repeat
      } else loop(await nightInsects(c), insectBus)
    }
    const first = weather().day >= 0.5
    await make(first)
    await make(!first)
  })()

  // ---- the sounds that come and go ----
  const fly = (): void => {
    // a blowfly passing close, from one ear to the other: higher coming, lower going, wandering as it turns
    const at = c.currentTime + 0.05
    const dur = rnd(1.6, 4.2)
    const base = rnd(150, 215)
    const steps = 48
    const pitch = new Float32Array(steps)
    const env = new Float32Array(steps)
    let wob = 0
    let flut = 1
    for (let i = 0; i < steps; i++) {
      const x = i / (steps - 1)
      wob = wob * 0.8 + rnd(-0.04, 0.04)
      pitch[i] = base * (1 + 0.045 * Math.cos(Math.PI * x) + wob)
      flut = flut * 0.7 + rnd(0.7, 1.15) * 0.3
      env[i] = Math.sin(Math.PI * x) ** 1.6 * flut * 0.16
    }
    env[0] = 0
    env[steps - 1] = 0
    const o = c.createOscillator()
    o.type = 'sawtooth'
    o.frequency.setValueCurveAtTime(pitch, at, dur)
    const g = c.createGain()
    g.gain.value = 0
    g.gain.setValueCurveAtTime(env, at, dur)
    const side = Math.random() < 0.5 ? -1 : 1
    const p = panner(side * 0.95, dayBus)
    p.pan.setValueAtTime(side * 0.95, at)
    p.pan.linearRampToValueAtTime(-side * 0.95, at + dur)
    const peak = c.createBiquadFilter()
    peak.type = 'peaking'
    peak.frequency.value = base * 3
    peak.Q.value = 1.2
    peak.gain.value = 8
    o.connect(peak).connect(filter('lowpass', 2200, 0.7, g))
    g.connect(p)
    o.start(at)
    o.stop(at + dur + 0.05)
  }
  // something metal struck once: a few inharmonic partials, each dying away at its own speed
  const ring = (f: number, ratios: readonly number[], decays: readonly number[], amp: number, out: AudioNode, at: number): void => {
    ratios.forEach((r, k) => {
      const o = c.createOscillator()
      o.frequency.value = f * r
      const g = c.createGain()
      g.gain.setValueAtTime(0, at)
      g.gain.linearRampToValueAtTime(amp / (k + 1), at + 0.002)
      g.gain.exponentialRampToValueAtTime(0.0001, at + decays[k])
      o.connect(g).connect(out)
      o.start(at)
      o.stop(at + decays[k] + 0.05)
    })
  }
  const ping = (w: Weather): void => {
    // the tin roof ticking as it bakes, once, sometimes twice
    const at = c.currentTime + 0.03
    const out = panner(rnd(-0.9, 0.2), gain(0.8, dayBus))
    const f = rnd(1700, 2600)
    ring(f, [1, 2.32, 3.97, 5.4], [0.35, 0.22, 0.12, 0.07], 0.035 + 0.04 * w.farm, out, at)
    if (Math.random() < 0.3) ring(f * rnd(0.9, 1.1), [1, 2.32, 3.97], [0.25, 0.15, 0.08], 0.025, out, at + rnd(0.12, 0.4))
  }
  const whine = (): void => {
    const at = c.currentTime + 0.05
    const f = pick([1046.5, 1174.7, 1318.5, 1396.9] as const)
    const g = c.createGain()
    g.gain.setValueAtTime(0, at)
    g.gain.linearRampToValueAtTime(0.03, at + 2.5)
    g.gain.setValueAtTime(0.03, at + 4)
    g.gain.linearRampToValueAtTime(0, at + 7.5)
    g.connect(dayBus)
    g.connect(far)
    for (const [r, a] of [
      [1, 1],
      [1.0016, 0.8],
      [2.001, 0.15],
    ] as const) {
      const o = c.createOscillator()
      o.frequency.value = f * r
      o.connect(gain(a, g))
      o.start(at)
      o.stop(at + 7.6)
    }
  }
  const creak = (w: Weather): void => {
    // the windmill: the rusty pivot sticks and slips, a train of jolts ringing through the metal
    const at = c.currentTime + 0.02
    const dur = rnd(0.35, 0.9) * (1.25 - 0.55 * w.wind)
    const o = c.createOscillator()
    o.type = 'square'
    const f0 = rnd(16, 30)
    o.frequency.setValueAtTime(f0, at)
    o.frequency.exponentialRampToValueAtTime(f0 * rnd(1.6, 2.8), at + dur * 0.7)
    o.frequency.exponentialRampToValueAtTime(f0 * 1.15, at + dur)
    const amp = (0.12 + 0.5 * w.farm) * (0.55 + 0.8 * w.wind)
    const g = c.createGain()
    g.gain.setValueAtTime(0, at)
    g.gain.linearRampToValueAtTime(amp, at + dur * 0.15)
    g.gain.setValueAtTime(amp, at + dur * 0.75)
    g.gain.linearRampToValueAtTime(0, at + dur)
    const p = panner(-0.5, master)
    p.connect(far)
    g.connect(p)
    for (const [f, q] of [
      [rnd(520, 700), rnd(14, 24)],
      [rnd(1150, 1500), rnd(14, 24)],
      [rnd(2300, 3000), rnd(10, 18)],
    ]) {
      const b = c.createBiquadFilter()
      b.type = 'bandpass'
      b.frequency.value = f
      b.Q.value = q
      o.connect(b).connect(g)
    }
    o.start(at)
    o.stop(at + dur + 0.05)
  }
  // far off at night: a send into the echo and a little of it dry, from one side
  const distant = (pan: number, dry: number, lp = 2600): GainNode => {
    const p = panner(pan, gain(dry, nightBus))
    p.connect(far)
    const g = c.createGain()
    g.connect(filter('lowpass', lp, 0.7, p))
    return g
  }
  const coyotes = (): void => {
    // two to four coyotes: each howl climbs, holds trembling and falls away, then a run of yips
    const at = c.currentTime + 0.05
    const bus = distant(rnd(-0.9, 0.9), 0.25, 2400)
    for (let v = Math.floor(rnd(2, 5)); v > 0; v--) {
      const t = at + rnd(0, 1.8)
      const lo = rnd(460, 620)
      const hi = rnd(850, 1150)
      const o = c.createOscillator()
      o.type = 'triangle'
      o.frequency.setValueAtTime(lo, t)
      o.frequency.linearRampToValueAtTime(hi, t + rnd(0.25, 0.45))
      o.frequency.setValueAtTime(hi, t + 1.2)
      o.frequency.linearRampToValueAtTime(lo * 0.82, t + rnd(1.9, 2.4))
      const vib = c.createOscillator()
      vib.frequency.value = rnd(5, 6.5)
      const depth = c.createGain()
      depth.gain.value = hi * 0.025
      vib.connect(depth).connect(o.frequency)
      const g = c.createGain()
      g.gain.setValueAtTime(0, t)
      g.gain.linearRampToValueAtTime(0.09, t + 0.25)
      g.gain.linearRampToValueAtTime(0.07, t + 1.4)
      g.gain.linearRampToValueAtTime(0, t + 2.4)
      o.connect(g).connect(bus)
      o.start(t)
      o.stop(t + 2.5)
      vib.start(t)
      vib.stop(t + 2.5)
      let y = t + rnd(2.3, 2.8)
      for (let k = Math.floor(rnd(2, 6)); k > 0; k--) {
        const f = rnd(900, 1300)
        const yo = c.createOscillator()
        yo.type = 'triangle'
        yo.frequency.setValueAtTime(f * 0.8, y)
        yo.frequency.linearRampToValueAtTime(f * 1.25, y + 0.05)
        yo.frequency.linearRampToValueAtTime(f * 0.9, y + 0.12)
        const yg = c.createGain()
        yg.gain.setValueAtTime(0, y)
        yg.gain.linearRampToValueAtTime(0.06, y + 0.02)
        yg.gain.linearRampToValueAtTime(0, y + 0.13)
        yo.connect(yg).connect(bus)
        yo.start(y)
        yo.stop(y + 0.15)
        y += rnd(0.12, 0.3)
      }
    }
  }
  const call = (out: AudioNode, t: number, f0: number, f1: number, d: number, a: number): void => {
    const o = c.createOscillator()
    o.frequency.setValueAtTime(f0, t)
    o.frequency.exponentialRampToValueAtTime(f1, t + d)
    const g = c.createGain()
    g.gain.setValueAtTime(0, t)
    g.gain.linearRampToValueAtTime(a, t + d * 0.2)
    g.gain.linearRampToValueAtTime(0, t + d)
    o.connect(g).connect(out)
    o.start(t)
    o.stop(t + d + 0.02)
  }
  const whippoorwill = (): void => {
    // whip-poor-WILL, again and again, from the dark at the edge of the trees
    const out = distant(rnd(-0.8, 0.8), 0.3, 4000)
    let t = c.currentTime + 0.05
    for (let k = Math.floor(rnd(5, 12)); k > 0; k--) {
      call(out, t, 1500, 1250, 0.09, 0.04)
      call(out, t + 0.14, 1250, 1050, 0.11, 0.03)
      call(out, t + 0.3, 1250, 2500, 0.2, 0.05)
      t += rnd(1.0, 1.2)
    }
  }
  const owl = (): void => {
    // a great horned owl: hoo, h'hoo-hoo, hoo, hoo; sometimes it takes off afterwards
    const pan = rnd(-0.8, 0.8)
    const out = distant(pan, 0.35, 1800)
    const f = rnd(280, 340)
    let t = c.currentTime + 0.05
    for (const [d, gap] of [
      [0.32, 0.35],
      [0.14, 0.08],
      [0.36, 0.4],
      [0.34, 0.45],
      [0.34, 0],
    ] as const) {
      call(out, t, f * 1.04, f * 0.97, d, 0.07)
      t += d + gap
    }
    if (Math.random() < 0.35) wings(pan, t + rnd(0.5, 2))
  }
  const wings = (pan: number, at: number): void => {
    const p = panner(pan, gain(0.5, nightBus))
    p.pan.linearRampToValueAtTime(pan > 0 ? pan - 0.8 : pan + 0.8, at + 1.6)
    for (let k = 0; k < Math.floor(rnd(4, 8)); k++) {
      const t = at + k * rnd(0.2, 0.26)
      const s = c.createBufferSource()
      s.buffer = pink
      const g = c.createGain()
      g.gain.setValueAtTime(0, t)
      g.gain.linearRampToValueAtTime(0.25 * (1 - k * 0.1), t + 0.03)
      g.gain.exponentialRampToValueAtTime(0.0001, t + 0.16)
      s.connect(filter('bandpass', 420, 1.1, g))
      g.connect(p)
      s.start(t, rnd(0, 5))
      s.stop(t + 0.2)
    }
  }
  const chains = (w: Weather): void => {
    // a rusty chain swinging in a gust, by the farm
    const out = panner(rnd(-0.7, -0.1), gain(0.7, nightBus))
    let t = c.currentTime + 0.03
    for (let k = Math.floor(rnd(3, 7)); k > 0; k--) {
      ring(rnd(2400, 3600), [1, 1.71, 2.63, 3.9], [0.12, 0.08, 0.05, 0.03], 0.025 + 0.05 * w.farm, out, t)
      t += rnd(0.08, 0.3)
    }
  }
  const thunder = (): void => {
    // a dry storm on the horizon: a slow, rolling grumble with no rain
    const at = c.currentTime + 0.05
    const dur = rnd(6, 10)
    const s = c.createBufferSource()
    s.buffer = brown
    s.loop = true
    const lp = c.createBiquadFilter()
    lp.type = 'lowpass'
    lp.frequency.setValueAtTime(180, at)
    lp.frequency.exponentialRampToValueAtTime(55, at + dur)
    const steps = 64
    const env = new Float32Array(steps)
    const rolls = Array.from({ length: Math.floor(rnd(3, 6)) }, () => [rnd(0.05, 0.6), rnd(0.04, 0.12), rnd(0.5, 1)] as const)
    for (let i = 0; i < steps; i++) {
      const x = i / (steps - 1)
      let v = 0
      for (const [m, wd, a] of rolls) v += a * Math.exp(-(((x - m) / wd) ** 2))
      env[i] = Math.min(1, v) * (1 - x) ** 1.5 * 0.5
    }
    env[0] = 0
    env[steps - 1] = 0
    const g = c.createGain()
    g.gain.value = 0
    g.gain.setValueCurveAtTime(env, at, dur)
    s.connect(lp).connect(g)
    g.connect(nightBus)
    g.connect(far)
    s.start(at, rnd(0, 6))
    s.stop(at + dur + 0.1)
  }

  // the figure in the corn: his saw runs all the time, heard only near him, from his side of the view; louder and rawer
  // as the walk comes close, fading and muffled as it goes on. As the walk first comes within earshot, it starts up.
  // Only by day and only on the walk alone, when he stands there (world.ts reports him a kilometre off otherwise); it goes
  // through the day's sounds, so it falls silent with them at nightfall. Two recordings (Pixabay): the start, and a
  // seamless loop of it cutting, fetched the first time he is near
  const sawClips: (AudioBuffer | null)[] = [null, null]
  let sawAsked = false
  const askSaw = (): void => {
    if (sawAsked) return
    sawAsked = true
    ;['chainsaw-start', 'chainsaw-loop'].forEach((name, i) => {
      void fetch(`${import.meta.env.BASE_URL}assets/audio/${name}.m4a`)
        .then((r) => r.arrayBuffer())
        .then((b) => c.decodeAudioData(b))
        .then((buf) => (sawClips[i] = buf))
        .catch(() => {})
    })
  }
  const sawGain = gain(0, dayBus)
  sawGain.connect(gain(0.25, far))
  const sawPan = panner(0, sawGain)
  const sawTone = filter('lowpass', 1000, 0.7, sawPan) // muffled from afar, raw up close
  let sawLoop: AudioBufferSourceNode | null = null
  const sawStart = (): void => {
    const clip = sawClips[0]
    if (!clip) return
    const s = c.createBufferSource()
    s.buffer = clip
    s.connect(gain(0.6, sawTone))
    s.start(c.currentTime + 0.05)
  }

  interface Event {
    at: number
    min: number
    max: number
    /** how likely it is to happen when its time comes, 0..1 */
    chance: (w: Weather) => number
    play: (w: Weather) => void
  }
  const ev = (min: number, max: number, chance: Event['chance'], play: Event['play']): Event => ({
    at: c.currentTime + rnd(min * 0.3, max * 0.6),
    min,
    max,
    chance,
    play,
  })
  const events: Event[] = [
    ev(25, 60, (w) => w.day * 0.8, fly),
    ev(3, 11, (w) => w.day * (0.5 + 0.5 * w.farm), ping),
    ev(35, 75, (w) => w.day * 0.7, whine),
    ev(45, 100, (w) => 1 - w.day, coyotes),
    ev(25, 60, (w) => 1 - w.day, () => (Math.random() < 0.55 ? whippoorwill() : owl())),
    ev(2, 6, (w) => (1 - w.day) * Math.max(0, Math.min(1, (w.wind - 0.45) / 0.35)), chains),
    ev(50, 110, (w) => 1 - w.day, thunder),
  ]

  let lastTurn: number | null = null
  let sawStarted = false
  let sawQuiet = 0
  return {
    tick() {
      const w = weather()
      const now = c.currentTime
      dayBus.gain.setTargetAtTime(w.day, now, 1.1) // day and night crossfade over three or four seconds
      nightBus.gain.setTargetAtTime(1 - w.day, now, 1.1)
      dust.gain.setTargetAtTime(0.01 + 0.22 * w.wind * w.wind, now, 0.35)
      windBp.frequency.setTargetAtTime(240 + 560 * w.wind, now, 0.4)
      windGain.gain.setTargetAtTime(0.04 + 0.9 * w.wind * w.wind, now, 0.4)
      genGain.gain.setTargetAtTime(0.06 + 0.4 * w.farm, now, 0.6)
      glass.gain.setTargetAtTime(0.05 * w.blind * w.blind, now, 0.5)
      // the windmill creaks twice a turn, as the picture turns it
      const turn = Math.floor(-w.mill / Math.PI)
      if (lastTurn !== null && turn !== lastTurn && Math.random() < 0.7) creak(w)
      lastTurn = turn
      // the saw: within about 32 m of him, louder and rawer the nearer, from his side of the view
      const k = Math.min(1, Math.max(0, (w.figureDist - 3) / 29))
      const near = 1 - k * k * (3 - 2 * k)
      if (w.figureDist < 90) askSaw()
      if (near > 0.001 && !sawLoop && sawClips[1]) {
        sawLoop = c.createBufferSource()
        sawLoop.buffer = sawClips[1]
        sawLoop.loop = true
        sawLoop.connect(sawTone)
        sawLoop.start(now + 0.05)
      }
      if (near > 0.001) sawQuiet = now
      else if (sawLoop && now - sawQuiet > 2) {
        sawLoop.stop() // out of earshot for a while (faded out by now): nothing left running
        sawLoop.disconnect()
        sawLoop = null
      }
      sawGain.gain.setTargetAtTime(0.6 * near ** 1.6, now, 0.25)
      sawTone.frequency.setTargetAtTime(900 + 8000 * near * near, now, 0.25)
      sawPan.pan.setTargetAtTime(w.figureSide * 0.85, now, 0.2)
      if (!sawStarted && near > 0.05) {
        sawStarted = true // coming within earshot: it starts up
        sawStart()
      }
      if (near < 0.01) sawStarted = false
      for (const e of events) {
        if (now < e.at) continue
        e.at = now + rnd(e.min, e.max)
        if (Math.random() < e.chance(w)) e.play(w)
      }
    },
    fadeIn(level) {
      master.gain.cancelScheduledValues(c.currentTime)
      master.gain.setTargetAtTime(level, c.currentTime, 0.9)
    },
    fadeOut() {
      master.gain.cancelScheduledValues(c.currentTime)
      master.gain.setTargetAtTime(0, c.currentTime, 0.3)
    },
  }
}

export function createSoundscape(weather: () => Weather): Soundscape {
  let ctx: AudioContext | null = null
  let rig: Rig | null = null
  let on = false
  let timer = 0
  let vol = 1
  return {
    volume(v) {
      vol = v
      if (on) rig?.fadeIn(vol)
    },
    start() {
      if (typeof AudioContext === 'undefined') return
      on = true
      if (!ctx) {
        ctx = new AudioContext({ latencyHint: 'playback' })
        rig = build(ctx, weather)
      }
      void ctx.resume()
      rig?.fadeIn(vol)
      if (!timer) timer = window.setInterval(() => rig?.tick(), 200)
    },
    stop() {
      on = false
      rig?.fadeOut()
      window.clearInterval(timer)
      timer = 0
      const c = ctx
      window.setTimeout(() => {
        if (!on && c) void c.suspend()
      }, 1500)
    },
  }
}
