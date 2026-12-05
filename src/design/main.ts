import '@fontsource/cormorant-garamond/300.css'
import '@fontsource/cormorant-garamond/400.css'
import '@fontsource/cormorant-garamond/500.css'
import '@fontsource/cormorant-garamond/400-italic.css'
import '@fontsource/courier-prime/400.css'
import '@fontsource/reenie-beanie/400.css'
import 'lenis/dist/lenis.css'
import '../styles/tokens.css'
import '../styles/base.css'
import './design.css'
import './glass.css'
import './day.css'
import './greet.css'
import './sites.css'

import Lenis from 'lenis'
import { arrow, bullets, extLink, mountCertificates, mountLanguages, mountPublications, mountSkills, newTabName } from '../components/entries'
import { mountField, type Field } from '../components/field'
import { mountSites } from '../components/sites'
import { email, link, profile } from '../lib/content'
import { el, keepOneLetterWords } from '../lib/dom'
import { lang, t } from '../lib/i18n'
import { createSoundscape, type Soundscape } from '../scene/sound'
import { createWorld, type Shot, type Weather } from '../scene/world'

const html = document.documentElement

// ---- motion: on, unless the system asks for less or the visitor switched it off (the switch remembers) ----
const MOTION_KEY = 'kasia-cv:motion'
const SCROLL_KEY = 'kasia-cv:scroll' // where the visitor was when they switched, so the reload comes back there
type Kind = 'local' | 'session'
const read = (kind: Kind, key: string): string | null => {
  try {
    return (kind === 'local' ? localStorage : sessionStorage).getItem(key)
  } catch {
    return null // storage blocked (private window, strict settings): the URL carries the choice instead
  }
}
const write = (kind: Kind, key: string, value: string | null): boolean => {
  try {
    const s = kind === 'local' ? localStorage : sessionStorage
    if (value === null) s.removeItem(key)
    else s.setItem(key, value)
    return true
  } catch {
    return false
  }
}
const choice = new URLSearchParams(location.search).get('motion') ?? read('local', MOTION_KEY)
const reducedMotion = choice === 'reduced' || (choice !== 'full' && matchMedia('(prefers-reduced-motion: reduce)').matches)
if (reducedMotion) html.dataset.motion = 'reduced'

// ---- liquid glass (glass.css): Chromium bends the field through an SVG ripple; Safari and Firefox get frosted glass ----
const ripple = (id: string, scale: number, blur: number): string =>
  `<filter id="${id}" x="0" y="0" width="100%" height="100%" color-interpolation-filters="sRGB">` +
  '<feTurbulence type="fractalNoise" baseFrequency="0.008" numOctaves="2" seed="3" result="noise"/>' +
  '<feGaussianBlur in="noise" stdDeviation="3" result="smooth"/>' +
  `<feDisplacementMap in="SourceGraphic" in2="smooth" scale="${scale}" xChannelSelector="R" yChannelSelector="G" result="bent"/>` +
  `<feGaussianBlur in="bent" stdDeviation="${blur}"/></filter>`
document.body.insertAdjacentHTML(
  'beforeend',
  `<svg width="0" height="0" style="position:absolute" aria-hidden="true" focusable="false">${ripple('lg-ripple', 45, 0.8)}${ripple('lg-ripple-soft', 20, 0.6)}</svg>`,
)
if ('userAgentData' in navigator && !matchMedia('(prefers-reduced-transparency: reduce)').matches) html.classList.add('lg-liquid')
// intensity: 10 steps of 10 %, from the settings slider (the page remembers); 5 = 50 % by default
const GLASS_KEY = 'kasia-cv:glass'
const glassStep = (v: unknown): number => Math.min(10, Math.max(1, Math.round(Number(v)) || 5))
const applyGlass = (step: number): void => {
  const pct = step / 10
  html.style.setProperty('--g-p', String(pct))
  document.querySelector('#lg-ripple feDisplacementMap')?.setAttribute('scale', String(Math.round(90 * pct)))
  document.querySelector('#lg-ripple-soft feDisplacementMap')?.setAttribute('scale', String(Math.round(40 * pct)))
}
let glass = glassStep(read('local', GLASS_KEY) ?? 5)
applyGlass(glass)

const savedY = read('session', SCROLL_KEY)
write('session', SCROLL_KEY, null)

const $ = <T extends Element = HTMLElement>(sel: string): T => {
  const n = document.querySelector<T>(sel)
  if (!n) throw new Error(`design: missing ${sel}`)
  return n
}
const need = <T extends { id: string }>(list: T[], id: string): T => {
  const hit = list.find((x) => x.id === id)
  if (!hit) throw new Error(`profile.json: no "${id}"`)
  return hit
}

// ---- the motion switch (the typeface switch of the review page lives in review.ts) ----
const motionBtn = $<HTMLButtonElement>('#motion-toggle')
motionBtn.textContent = reducedMotion ? t('motionOff') : t('motionOn')
motionBtn.addEventListener('click', () => {
  const next = reducedMotion ? 'full' : 'reduced'
  const params = new URLSearchParams(location.search)
  write('session', SCROLL_KEY, String(Math.round(window.scrollY)))
  if (write('local', MOTION_KEY, next)) params.delete('motion')
  else params.set('motion', next)
  const q = params.toString()
  const url = `${location.pathname}${q ? `?${q}` : ''}${location.hash}`
  if (url === `${location.pathname}${location.search}${location.hash}`) location.reload()
  else location.replace(url)
})

// ---- settings beside the motion switch: how strong the liquid glass is (glass.css), 10 steps of 10 % ----
const SVG_NS = 'http://www.w3.org/2000/svg'
const slidersIcon = (): SVGSVGElement => {
  const svg = document.createElementNS(SVG_NS, 'svg')
  svg.setAttribute('viewBox', '0 0 24 24')
  svg.setAttribute('fill', 'none')
  svg.setAttribute('stroke', 'currentColor')
  svg.setAttribute('stroke-width', '1.6')
  svg.setAttribute('stroke-linecap', 'round')
  svg.setAttribute('aria-hidden', 'true')
  for (const d of ['M4 7h10M18 7h2', 'M4 17h4M12 17h8']) {
    const path = document.createElementNS(SVG_NS, 'path')
    path.setAttribute('d', d)
    svg.append(path)
  }
  for (const [cx, cy] of [['16', '7'], ['10', '17']]) {
    const c = document.createElementNS(SVG_NS, 'circle')
    c.setAttribute('cx', cx)
    c.setAttribute('cy', cy)
    c.setAttribute('r', '2')
    svg.append(c)
  }
  return svg
}
const settingsBtn = el('button', {
  type: 'button',
  class: 'glass-btn',
  id: 'settings-toggle',
  'aria-label': t('settings'),
  title: t('settings'),
  'aria-expanded': 'false',
  'aria-controls': 'glass-panel',
})
settingsBtn.append(slidersIcon())
const corner = el('div', { class: 'corner' })
motionBtn.before(corner)
corner.append(settingsBtn, motionBtn)

// day or night over the field. By default it follows the visitor's own clock: day between sunrise and sunset,
// worked out for the date at about 50° north (Poland and most of Europe), an hour later in summer time; checked
// every minute, so an open page turns to night at dusk. Day or Night in Settings overrides it (the page remembers).
// The 3D world follows once it exists.
type TimeChoice = 'auto' | 'day' | 'night'
const TIME_KEY = 'kasia-cv:time'
const sunTimes = (d: Date): { rise: number; set: number; h: number } => {
  const n = Math.floor((d.getTime() - new Date(d.getFullYear(), 0, 0).getTime()) / 864e5) // day of the year
  const dec = ((-23.44 * Math.PI) / 180) * Math.cos(((2 * Math.PI) / 365) * (n + 10)) // the sun's declination
  const lat = (50 * Math.PI) / 180
  const cosH = (Math.sin((-0.83 * Math.PI) / 180) - Math.sin(lat) * Math.sin(dec)) / (Math.cos(lat) * Math.cos(dec))
  const half = (Math.acos(Math.min(1, Math.max(-1, cosH))) * 12) / Math.PI // half the length of the day, in hours
  const winter = Math.max(new Date(d.getFullYear(), 0, 1).getTimezoneOffset(), new Date(d.getFullYear(), 6, 1).getTimezoneOffset())
  const noon = 12 + (d.getTimezoneOffset() < winter ? 1 : 0)
  const h = d.getHours() + d.getMinutes() / 60
  return { rise: noon - half, set: noon + half, h }
}
const sunUp = (d: Date): boolean => {
  const { rise, set, h } = sunTimes(d)
  return h > rise && h < set
}
// the blood-orange hour (Auto only): deepening through the last 50 minutes before sunset, and fading through the first 40
// after sunrise. On the local preview, ?dusk=0.8 in the address shows it at any time
const duskTest = import.meta.env.DEV ? Number(new URLSearchParams(location.search).get('dusk') ?? Number.NaN) : Number.NaN
const duskOf = (d: Date): number => {
  if (Number.isFinite(duskTest)) return duskTest
  const { rise, set, h } = sunTimes(d)
  if (h <= rise || h >= set) return 0
  return Math.max(Math.min(1, Math.max(0, 1 - (set - h) / 0.85)), Math.min(1, Math.max(0, 1 - (h - rise) / 0.65)))
}
const stored = read('local', TIME_KEY)
let timeChoice: TimeChoice = stored === 'day' || stored === 'night' ? stored : 'auto'
const dayFor = (c: TimeChoice): boolean => (c === 'auto' ? Number.isFinite(duskTest) || sunUp(new Date()) : c === 'day')
let isDay = dayFor(timeChoice)
html.dataset.time = isDay ? 'day' : 'night'
let onDayChange: (day: boolean) => void = () => {}
let onDusk: (dusk: number) => void = () => {}
const CHOICES: TimeChoice[] = ['auto', 'day', 'night']
const timeSeg = el(
  'div',
  { class: 'glass-seg', role: 'radiogroup', 'aria-labelledby': 'time-label' },
  CHOICES.map((c) => el('button', { type: 'button', role: 'radio', 'data-time': c, text: t(c) })),
)
const timeHint = el('p', { class: 'glass-panel__hint', id: 'time-hint', 'aria-live': 'polite' })
const showTime = (): void => {
  timeSeg.querySelectorAll<HTMLButtonElement>('button').forEach((b) => {
    const on = b.dataset.time === timeChoice
    b.setAttribute('aria-checked', String(on))
    b.tabIndex = on ? 0 : -1
  })
  timeHint.textContent = timeChoice === 'auto' ? t(isDay ? 'autoDay' : 'autoNight') : ''
  timeHint.hidden = timeChoice !== 'auto'
}
const applyTime = (): void => {
  const day = dayFor(timeChoice)
  if (day !== isDay) {
    isDay = day
    html.dataset.time = day ? 'day' : 'night'
    onDayChange(day)
  }
  onDusk(timeChoice === 'auto' ? duskOf(new Date()) : 0)
  showTime()
}
showTime()
const setTime = (c: TimeChoice): void => {
  if (c === timeChoice) return
  timeChoice = c
  write('local', TIME_KEY, c)
  const was = isDay
  applyTime()
  if (isDay !== was) bulb() // day to night or back: a flashbulb, as at the start of the film
}
setInterval(() => {
  if (timeChoice === 'auto') applyTime()
}, 60000)
timeSeg.addEventListener('click', (e) => {
  const b = (e.target as Element).closest<HTMLButtonElement>('button[data-time]')
  if (b) setTime(b.dataset.time as TimeChoice)
})
timeSeg.addEventListener('keydown', (e) => {
  const step = e.key === 'ArrowRight' || e.key === 'ArrowDown' ? 1 : e.key === 'ArrowLeft' || e.key === 'ArrowUp' ? -1 : 0
  if (!step) return
  e.preventDefault()
  setTime(CHOICES[(CHOICES.indexOf(timeChoice) + step + CHOICES.length) % CHOICES.length])
  timeSeg.querySelector<HTMLButtonElement>(`button[data-time="${timeChoice}"]`)?.focus()
})

// ---- sound: the field's own sounds, made live in the browser. Loudness Off · 25 % · 50 % · 75 % · On, off by
// default; turned up, it stays so only for this visit (the other language's page included) and comes back at the
// first click or key press there ----
const LEVELS = [0, 0.25, 0.5, 0.75, 1]
const weatherNow = (): Weather =>
  world?.weather() ?? { wind: 0.25, day: isDay ? 1 : 0, blind: 0, mill: 0, farm: 0, marsh: 0, figure: 0, figureSide: 0, figureDist: 1e3 }
const levelSwitch = (key: string, attr: string, labelId: string, apply: (level: number) => void): HTMLElement => {
  const saved = read('session', key)
  let level = saved === 'on' ? 1 : LEVELS.includes(Number(saved)) ? Number(saved) : 0
  const seg = el(
    'div',
    { class: 'glass-seg glass-seg--levels', role: 'radiogroup', 'aria-labelledby': labelId },
    LEVELS.map((v, i) =>
      el('button', { type: 'button', role: 'radio', [`data-${attr}`]: String(v), text: i === 0 ? t('soundOff') : i === LEVELS.length - 1 ? t('soundOn') : `${v * 100}%` }),
    ),
  )
  const show = (): void => {
    seg.querySelectorAll<HTMLButtonElement>('button').forEach((b) => {
      const picked = Number(b.dataset[attr]) === level
      b.setAttribute('aria-checked', String(picked))
      b.tabIndex = picked ? 0 : -1
    })
  }
  const set = (v: number): void => {
    level = v
    write('session', key, String(v))
    show()
    apply(v)
  }
  seg.addEventListener('click', (e) => {
    const b = (e.target as Element).closest<HTMLButtonElement>(`button[data-${attr}]`)
    if (b) set(Number(b.dataset[attr]))
  })
  seg.addEventListener('keydown', (e) => {
    const move = e.key === 'ArrowRight' || e.key === 'ArrowUp' ? 1 : e.key === 'ArrowLeft' || e.key === 'ArrowDown' ? -1 : 0
    if (!move) return
    e.preventDefault()
    const i = Math.max(0, Math.min(LEVELS.length - 1, LEVELS.indexOf(level) + move))
    set(LEVELS[i])
    seg.querySelector<HTMLButtonElement>(`button[data-${attr}="${level}"]`)?.focus()
  })
  show()
  if (level > 0) {
    const resume = (): void => {
      window.removeEventListener('pointerdown', resume)
      window.removeEventListener('keydown', resume)
      if (level > 0) apply(level)
    }
    window.addEventListener('pointerdown', resume)
    window.addEventListener('keydown', resume)
  }
  document.addEventListener('visibilitychange', () => {
    if (level > 0) apply(document.hidden ? 0 : level)
  })
  return seg
}
// the switch drives the player: made on first use, turned up or down, stopped at Off
const drive = (make: () => Soundscape): ((level: number) => void) => {
  let player: Soundscape | null = null
  return (level) => {
    if (level > 0) {
      player ??= make()
      player.volume(level)
      player.start()
    } else player?.stop()
  }
}
const soundSeg = levelSwitch('kasia-cv:sound', 'sound', 'sound-label', drive(() => createSoundscape(weatherNow)))

// ---- the walk alone: every word of the page hidden (each keeps its place, so the walk stays the same). First in
// Settings; only for this visit ----
const TEXT_KEY = 'kasia-cv:text'
if (read('session', TEXT_KEY) === 'off') html.dataset.text = 'off'
const textSeg = el(
  'div',
  { class: 'glass-seg', role: 'radiogroup', 'aria-labelledby': 'text-label' },
  (['on', 'off'] as const).map((v) => el('button', { type: 'button', role: 'radio', 'data-cv': v, text: t(v === 'on' ? 'soundOn' : 'soundOff') })),
)
const showText = (): void => {
  textSeg.querySelectorAll<HTMLButtonElement>('button').forEach((b) => {
    const picked = (b.dataset.cv === 'off') === (html.dataset.text === 'off')
    b.setAttribute('aria-checked', String(picked))
    b.tabIndex = picked ? 0 : -1
  })
}
const setText = (off: boolean): void => {
  if (off) html.dataset.text = 'off'
  else delete html.dataset.text
  write('session', TEXT_KEY, off ? 'off' : 'on')
  showText()
}
showText()
textSeg.addEventListener('click', (e) => {
  const b = (e.target as Element).closest<HTMLButtonElement>('button[data-cv]')
  if (b) setText(b.dataset.cv === 'off')
})
textSeg.addEventListener('keydown', (e) => {
  if (!['ArrowRight', 'ArrowDown', 'ArrowLeft', 'ArrowUp'].includes(e.key)) return
  e.preventDefault()
  setText(html.dataset.text !== 'off')
  textSeg.querySelector<HTMLButtonElement>(`button[data-cv="${html.dataset.text === 'off' ? 'off' : 'on'}"]`)?.focus()
})

// ---- Materials: everything taken from elsewhere, with its author and licence (folded away under Settings) ----
type Material = { what: string; href?: string; by: string; licence: string; licenceHref?: string; note?: 'matPosed' | 'matBare' | 'matTrimmed' | 'matSmaller' | 'matTinted' }
const CC_BY = 'https://creativecommons.org/licenses/by/4.0/'
const PIXABAY = 'https://pixabay.com/service/license-summary/'
const OFL = 'https://openfontlicense.org'
const MATERIALS: Material[] = [
  { what: 'leatherface animated', href: 'https://sketchfab.com/3d-models/leatherface-animated-c4cff1709d1c4ae6a4883a67f3af2fee', by: 'vicente betoret ferrero (deathcow), Sketchfab', licence: 'CC BY 4.0', licenceHref: CC_BY, note: 'matPosed' },
  { what: 'Chinese Banyan (Ficus microcarpa)', href: 'https://sketchfab.com/3d-models/chinese-banyan-ficus-microcarpa-2a0dbcdf8f5d48f5ad79987c7a8170ce', by: 'Valery.Li, Sketchfab', licence: 'CC BY 4.0', licenceHref: CC_BY, note: 'matBare' },
  { what: 'TCSM house', by: 'Matt Stone', licence: t('matUnknown') },
  { what: 'Cow Skull', href: 'https://sketchfab.com/3d-models/cow-skull-0b35b10c8a2e43ca8d1dd61bf0fefdd4', by: 'ForevereQ, Sketchfab', licence: 'CC BY 4.0', licenceHref: CC_BY },
  { what: 'Rusty Abandoned Truck with Interior – Game Ready', href: 'https://sketchfab.com/3d-models/rusty-abandoned-truck-with-interior-game-ready-68f715c39c07464db59e099bb8dc2d4e', by: 'Rashad Ibrahimli, Sketchfab', licence: 'CC BY 4.0', licenceHref: CC_BY, note: 'matSmaller' },
  { what: 'The Texas Chain Saw Massacre, 1973 publicity still', href: 'https://commons.wikimedia.org/wiki/File:The_Texas_Chain_Saw_Massacre,_1973_publicity_still.jpg', by: t('matPhotoBy'), licence: t('matPublic'), licenceHref: 'https://commons.wikimedia.org/wiki/Template:PD-US-no_notice', note: 'matTinted' },
  { what: 'The Texas Chain Saw Massacre, press still TCSM 5 (1974)', by: 'Bryanston Pictures', licence: t('matPublicLikely'), licenceHref: 'https://commons.wikimedia.org/wiki/Template:PD-US-no_notice', note: 'matTinted' },
  { what: 'The Texas Chain Saw Massacre (1974), a frame from the dinner scene', by: 'Vortex, Inc.', licence: t('matQuoted') },
  { what: 'Chainsaw Start', href: 'https://pixabay.com/sound-effects/chainsaw-start-218438/', by: 'Bubba4827, Pixabay', licence: 'Pixabay Content License', licenceHref: PIXABAY, note: 'matTrimmed' },
  { what: 'Chainsaw Cutting (long)', href: 'https://pixabay.com/sound-effects/chainsaw-cutting-long-414979/', by: 'Bubba4827, Pixabay', licence: 'Pixabay Content License', licenceHref: PIXABAY, note: 'matTrimmed' },
  { what: 'Cormorant Garamond', href: 'https://fonts.google.com/specimen/Cormorant+Garamond', by: 'Christian Thalmann', licence: 'SIL OFL 1.1', licenceHref: OFL },
  { what: 'Courier Prime', href: 'https://quoteunquoteapps.com/courierprime/', by: 'Alan Dague-Greene', licence: 'SIL OFL 1.1', licenceHref: OFL },
  { what: 'Reenie Beanie', href: 'https://fonts.google.com/specimen/Reenie+Beanie', by: 'James Grieshaber', licence: 'SIL OFL 1.1', licenceHref: OFL },
  { what: 'three.js', href: 'https://threejs.org', by: 'three.js authors', licence: 'MIT' },
  { what: 'Lenis', href: 'https://github.com/darkroomengineering/lenis', by: 'darkroom.engineering', licence: 'MIT' },
]
const sourceLink = (text: string, href?: string): Node =>
  href ? el('a', { href, target: '_blank', rel: 'noopener', text }) : document.createTextNode(text)
const materials = el('details', { class: 'glass-panel__materials' }, [
  el('summary', { text: t('materials') }),
  el(
    'ul',
    {},
    MATERIALS.map((m) =>
      el('li', {}, [
        sourceLink(m.what, m.href),
        document.createTextNode(` · ${m.by} · `),
        sourceLink(m.licence, m.licenceHref),
        ...(m.note ? [document.createTextNode(` (${t(m.note)})`)] : []),
      ]),
    ),
  ),
  el('p', { text: t('matMade') }),
  el('p', { text: t('matHomage') }),
])

const glassValue = el('span', { class: 'glass-panel__value', id: 'glass-value' })
const glassRange = el('input', { class: 'glass-range', id: 'glass-range', type: 'range', min: '10', max: '100', step: '10' })
const ticks = el('div', { class: 'glass-ticks', 'aria-hidden': 'true' }, Array.from({ length: 10 }, () => el('span')))
const glassPanel = el('div', { class: 'glass-panel', id: 'glass-panel', role: 'group', 'aria-label': t('settings') }, [
  el('p', { class: 'glass-panel__title', text: t('settings') }),
  el('div', { class: 'glass-panel__row glass-panel__row--time' }, [el('span', { id: 'text-label', text: t('cvText') }), textSeg]),
  el('p', { class: 'glass-panel__hint', text: t('cvTextHint') }),
  el('div', { class: 'glass-panel__row glass-panel__row--time' }, [el('span', { id: 'time-label', text: t('timeOfDay') }), timeSeg]),
  timeHint,
  el('div', { class: 'glass-panel__row glass-panel__row--level' }, [el('span', { id: 'sound-label', text: t('sound') }), soundSeg]),
  el('p', { class: 'glass-panel__hint', text: t('soundHint') }),
  el('label', { class: 'glass-panel__row', for: 'glass-range' }, [el('span', { text: t('glass') }), glassValue]),
  glassRange,
  ticks,
  el('div', { class: 'glass-panel__ends', 'aria-hidden': 'true' }, [el('span', { text: '10%' }), el('span', { text: '100%' })]),
  materials,
])
glassPanel.hidden = true
corner.after(glassPanel)
const showGlass = (step: number): void => {
  glassRange.value = String(step * 10)
  glassValue.textContent = `${step * 10}%`
  glassRange.setAttribute('aria-valuetext', `${step * 10}%`)
  ticks.querySelectorAll('span').forEach((s, i) => s.classList.toggle('is-on', i < step))
}
showGlass(glass)
glassRange.addEventListener('input', () => {
  glass = glassStep(Number(glassRange.value) / 10)
  applyGlass(glass)
  showGlass(glass)
})
glassRange.addEventListener('change', () => {
  write('local', GLASS_KEY, String(glass))
})
const openSettings = (open: boolean): void => {
  glassPanel.hidden = !open
  settingsBtn.setAttribute('aria-expanded', String(open))
  if (open) glassRange.focus()
}
settingsBtn.addEventListener('click', () => openSettings(glassPanel.hidden !== false))
document.addEventListener('click', (e) => {
  const target = e.target as Node
  if (!glassPanel.hidden && !glassPanel.contains(target) && !settingsBtn.contains(target)) openSettings(false)
})
document.addEventListener('keydown', (e) => {
  if (e.key === 'Escape' && !glassPanel.hidden) {
    openSettings(false)
    settingsBtn.focus()
  }
})

// ---- hero: the field, the name, one line ----
const p = profile.person
const heroName = $('#hero-name')
heroName.textContent = p.name
$('#hero-line').textContent = `${p.hook.split(':')[0]}.` // the opening words of her About, verbatim
$<HTMLAnchorElement>('#nav-lit').href = link('lost_in_translation_site')

// ---- highlights, read while walking toward the chapel ----
interface Stop {
  id: string
  kicker: string
  title: string
  meta?: string
  summary: string
  featured?: boolean
  actions?: () => HTMLElement[]
  more?: () => HTMLElement[]
}
const sets = need(profile.projects, 'pl-test-sets')
const lit = need(profile.projects, 'lost-in-translation')
const ma = need(profile.projects, 'ma-thesis')
const gen = need(profile.certifications, 'cambridge-genai')
const langs = profile.languages.filter((l) => l.tier === 1)
const hiSkills = profile.skills.highlight_for_target_roles
const stops: Stop[] = [
  {
    id: lit.id,
    featured: true,
    kicker: t('featured'),
    title: lit.title,
    summary: lit.summary ?? '',
    actions: () => [
      el('a', { class: 'btn', href: link('lost_in_translation_site'), target: '_blank', rel: 'noopener', 'aria-label': newTabName(t('openSite')) }, [
        t('openSite'),
        arrow(),
      ]),
      el('p', { class: 'links' }, [extLink(t('repository'), link('lost_in_translation_repo')), ' · ', extLink(t('report'), link('lost_in_translation_report'))]),
    ],
    more: () => [el('p', { class: 'entry__meta', text: lit.kind ?? '' }), ...bullets(lit.bullets_cv)],
  },
  {
    id: 'to-app',
    kicker: t('toKicker'),
    title: 'TO – Task Organizer',
    summary: t('toSummary'),
    actions: () => [
      el('a', { class: 'btn', href: lang === 'pl' ? '/to/?lang=pl' : '/to/' }, [t('toDownload'), arrow()]),
      el('p', { class: 'links' }, [extLink(t('toCode'), 'https://github.com/Kasia420/to-task-organizer')]),
    ],
    more: () => [el('ul', { class: 'entry__bullets' }, [t('toB1'), t('toB2'), t('toB3')].map((b) => el('li', { text: b })))],
  },
  { id: sets.id, kicker: sets.dates ?? '', title: sets.title, meta: sets.org, summary: sets.summary ?? '' },
  {
    id: ma.id,
    kicker: t('inProgress'),
    title: t('maThesis'),
    summary: ma.linkedin_note ?? '',
    // a small aside, not a button: the class homework that tries the thesis idea on a digit-reading network
    actions: () => [el('p', { class: 'entry__note' }, [`${t('lihNote')} `, extLink('Lost in Handwriting', link('lost_in_handwriting_site'))])],
    more: () => bullets(ma.bullets),
  },
  {
    id: gen.id,
    kicker: `${t('certificate')} · ${gen.date}`,
    title: gen.title,
    meta: gen.issuer,
    summary: gen.note_linkedin ?? '',
    actions: () => [el('p', { class: 'links' }, [extLink(t('showCredential'), gen.credential)])],
  },
  {
    id: 'languages-stop',
    kicker: t('languages'),
    title: langs.map((l) => l.name).join(' · '),
    summary: langs.map((l) => `${l.name}${t('langLevel')}${l.cv}`).join(' · '),
    more: () => [el('ul', { class: 'entry__bullets' }, langs.map((l) => el('li', { text: `${l.name}: ${l.linkedin}` })))],
  },
  {
    id: 'skills-stop',
    kicker: t('skills'),
    title: hiSkills[0],
    summary: hiSkills.slice(1, 5).join(' · '),
    more: () => [el('ul', { class: 'entry__bullets' }, hiSkills.map((s) => el('li', { text: s })))],
  },
]
// Motion off reads as a document: the section gets a heading like the others, and only the projects
// stand here, because the certificate, the languages and the skills have their full sections further down
const shown = reducedMotion ? stops.filter((s) => [lit.id, 'to-app', sets.id, ma.id].includes(s.id)) : stops
if (reducedMotion) {
  const section = $('#highlights')
  $('#stops').before(
    el('div', { class: 'container walk__head' }, [
      el('h2', { class: 'display section__title section__title--free', id: 'highlights-title', text: t('highlights') }),
    ]),
  )
  section.removeAttribute('aria-label')
  section.setAttribute('aria-labelledby', 'highlights-title')
}
$('#stops').replaceChildren(
  ...shown.map((s, i) => {
    const extra: HTMLElement[] = []
    if (s.more) {
      const details = el('div', { class: 'stop__more', id: `more-${s.id}`, hidden: '' }, s.more())
      const btn = el('button', { class: 'stop__toggle', type: 'button', 'aria-expanded': 'false', 'aria-controls': `more-${s.id}`, text: t('details') })
      btn.addEventListener('click', () => {
        const on = details.hidden
        details.hidden = !on
        btn.setAttribute('aria-expanded', String(on))
        btn.textContent = on ? t('hideDetails') : t('details')
        relayoutSoon()
      })
      extra.push(btn, details)
    }
    return el('div', { class: `stop stop--${i % 2 ? 'right' : 'left'}` }, [
      el('article', { class: `card card--stop${s.featured ? ' card--featured' : ''}`, 'aria-labelledby': `t-${s.id}` }, [
        el('p', { class: 'label', text: s.kicker }),
        el('h3', { class: 'card__title', id: `t-${s.id}`, text: s.title }),
        ...(s.meta ? [el('p', { class: 'entry__meta', text: s.meta })] : []),
        el('p', { class: 'card__text', text: s.summary }),
        ...(s.actions?.() ?? []),
        ...extra,
      ]),
    ])
  }),
)

// ---- experience along the fence (cards left, fence right), education at the farm (cards right, farm left) ----
const entryCard = (kicker: string, title: string, meta: string, body: HTMLElement[], tier: number, side: 'left' | 'right') =>
  el('div', { class: `stop stop--${side}` }, [
    el('article', { class: `card card--stop card--entry card--t${tier}` }, [
      el('p', { class: 'label', text: kicker }),
      el('h3', { class: 'card__title', text: title }),
      ...(meta ? [el('p', { class: 'entry__meta', text: meta })] : []),
      ...body,
    ]),
  ])
$('#experience-stops').replaceChildren(
  ...profile.experience.map((e) => entryCard(e.dates ?? '', e.title, [e.org, e.place].filter(Boolean).join(' · '), bullets(e.bullets), e.tier, 'left')),
)
$('#education-stops').replaceChildren(
  ...profile.education.map((e) =>
    entryCard(e.dates, e.degree, e.school, e.activities_linkedin ? [el('p', { class: 'entry__note', text: `${t('activities')}: ${e.activities_linkedin}` })] : [], e.tier, 'right'),
  ),
)
/** "Feb 2025 – May 2025" -> "2025", "2020 – 2023" -> "2020–2023": painted on the job's post */
const yearsOf = (dates?: string) => {
  const ys = [...new Set(dates?.match(/\b(?:19|20)\d{2}\b/g) ?? [])]
  return ys.length > 1 ? `${ys[0]}–${ys[ys.length - 1]}` : (ys[0] ?? '')
}

// ---- every other theme of the CV ----
/** a paragraph whose {key} placeholders become links from person.links ({vinted} -> "Vinted") */
const linkedParagraph = (text: string) =>
  el(
    'p',
    {},
    text.split(/(\{\w+\})/).map((part) => {
      const key = part.match(/^\{(\w+)\}$/)?.[1]
      return key ? extLink(key.charAt(0).toUpperCase() + key.slice(1), link(key)) : part
    }),
  )
/** the personal part of About opens only on "See more", under the professional paragraphs */
const aboutMore = (): HTMLElement[] => {
  const more = profile.about.more
  if (!more?.length) return []
  const box = el('div', { class: 'about__more', id: 'about-more', hidden: '' }, more.map(linkedParagraph))
  const btn = el('button', { class: 'stop__toggle about__toggle', type: 'button', 'aria-expanded': 'false', 'aria-controls': 'about-more', text: t('seeMore') })
  btn.addEventListener('click', () => {
    const on = box.hidden
    box.hidden = !on
    btn.setAttribute('aria-expanded', String(on))
    btn.textContent = on ? t('seeLess') : t('seeMore')
    relayoutSoon()
  })
  return [box, btn]
}
$('#about-text').replaceChildren(...profile.about.paragraphs.map((t) => el('p', { text: t })), ...aboutMore())
mountCertificates($('#certificates-list'))
mountPublications($('#writing-list'))
mountSites($('#sites-tile'), () => relayoutSoon())
mountLanguages($('#languages-list'))
mountSkills($('#skills-list'))
$('#target-roles').textContent = profile.target_roles
$('#contact-links').replaceChildren(
  el('li', {}, [extLink('LinkedIn', link('linkedin'))]),
  el('li', {}, [extLink('GitHub', link('github'))]),
  el('li', {}, [extLink('Lost in Translation', link('lost_in_translation_site'))]),
  el('li', {}, [el('a', { href: `mailto:${email()}`, text: email() })]),
  // the CV as a PDF (the copy without the phone number), the same file the nav links to
  el('li', {}, [el('a', { href: `/assets/Katarzyna_Frackowiak_CV_${lang === 'pl' ? 'PL' : 'EN'}.pdf`, text: 'CV (PDF)' })]),
)

// Motion off: each card becomes a row, its label beside a body that holds everything else
// (so a long label, like the Cambridge one, never pushes the lines of its row apart)
if (reducedMotion) {
  document.querySelectorAll<HTMLElement>('main .card').forEach((card) => {
    const label = card.querySelector(':scope > .label')
    card.append(el('div', { class: 'card__body' }, [...card.children].filter((c) => c !== label)))
  })
}

// Polish typesetting: one-letter words (z, i, w…) stay on the line of the word after them
if (lang === 'pl') keepOneLetterWords(document.body)

// ---- the field ----
const lightName =(x: number, y: number, flash: number) => {
  const r = heroName.getBoundingClientRect()
  heroName.style.setProperty('--lx', `${(x - r.left).toFixed(1)}px`)
  heroName.style.setProperty('--ly', `${(y - r.top).toFixed(1)}px`)
  heroName.style.setProperty('--flash', flash.toFixed(3))
}
const canvas = $<HTMLCanvasElement>('.world')
const world = createWorld(canvas, {
  reducedMotion,
  onFrame: ({ x, y, flash }) => {
    if (window.scrollY < window.innerHeight) lightName(x, y, flash)
  },
})
world?.setDay(isDay, true)
onDusk = (dusk) => world?.setDusk(dusk)
onDusk(timeChoice === 'auto' ? duskOf(new Date()) : 0)
onDayChange = (day) => world?.setDay(day)
let field: Field | null = null
if (world) html.classList.add('has-world') // the field draws its own grain
if (!world) {
  // no WebGL: the 2D field of the first design, in the hero only
  canvas.hidden = true
  const host = $('.hero__fallback')
  const c = el('canvas', { class: 'hero__field', 'aria-hidden': 'true' })
  host.append(c)
  field = mountField(host, c, {
    reducedMotion,
    onLight: (x, y, f) => {
      const h = host.getBoundingClientRect()
      lightName(h.left + x, h.top + y, f)
    },
  })
}

function relayout() {
  if (!world) return
  const pageTop = (n: Element) => n.getBoundingClientRect().top + window.scrollY
  const shotsOf = (sel: string, target: (i: number) => string): Shot[] =>
    [...document.querySelectorAll<HTMLElement>(sel)].map((n, i) => {
      const r = n.getBoundingClientRect()
      return {
        at: r.top + window.scrollY + r.height / 2 - window.innerHeight / 2,
        target: target(i),
        card: n.classList.contains('stop--right') ? 'right' : 'left',
      }
    })
  // the church stands by the first highlight; the later ones look on down the path into the corn
  const highlights = shotsOf('#stops .stop', (i) => (i === 0 ? 'chapel' : 'corn'))
  const jobs = shotsOf('#experience-stops .stop', (i) => `post:${i}`)
  const school = shotsOf('#education-stops .stop', () => 'house')
  const writing = shotsOf('#writing-stop', () => 'table')
  const exp = $('#experience')
  const lang = $('#languages')
  const end = Math.max(0, document.documentElement.scrollHeight - window.innerHeight)
  world.layout({
    diveEnd: pageTop($('#highlights')),
    chapel: highlights[0]?.at ?? 0,
    fence: {
      from: pageTop(exp) - window.innerHeight * 0.35, // the fence begins as the experience heading comes up, after the corn
      to: pageTop(exp) + exp.offsetHeight,
      posts: jobs.map((j, i) => ({ at: j.at, label: yearsOf(profile.experience[i]?.dates) })),
    },
    house: school.at(-1)?.at ?? 0,
    corn: { from: pageTop(lang) - window.innerHeight * 0.5, to: pageTop(lang) + lang.offsetHeight },
    table: writing[0]?.at ?? 0,
    marsh: end,
    shots: [...highlights, ...jobs, ...school, ...writing, { at: end, target: 'gate', card: 'left' }],
  })
  world.setScroll(window.scrollY)
}
let pending = 0
function relayoutSoon() {
  clearTimeout(pending)
  pending = window.setTimeout(relayout, 150)
}

let lenis: Lenis | null = null
if (!reducedMotion) {
  lenis = new Lenis({ autoRaf: true, lerp: 0.065, wheelMultiplier: 0.85 }) // a heavier, smoother glide
  lenis.on('scroll', (l: Lenis) => world?.setScroll(l.scroll))
} else {
  window.addEventListener('scroll', () => world?.setScroll(window.scrollY), { passive: true })
}
relayout()
void document.fonts.ready.then(() => {
  relayout()
  // back where the visitor was before switching motion
  const y = savedY === null ? NaN : Number(savedY)
  if (!Number.isFinite(y)) return
  if (lenis) lenis.scrollTo(y, { immediate: true, force: true })
  else window.scrollTo(0, y)
})
// on a phone the address bar comes and goes as the page scrolls, changing only the height a little: the walk stays laid
// out as it is (laying it out again mid-scroll would make it stumble)
let laidW = window.innerWidth
let laidH = window.innerHeight
window.addEventListener('resize', () => {
  const barOnly = matchMedia('(pointer: coarse)').matches && window.innerWidth === laidW && Math.abs(window.innerHeight - laidH) < 160
  if (barOnly) return
  laidW = window.innerWidth
  laidH = window.innerHeight
  relayoutSoon()
})

// ---- the camera flash (at most about twice a second) ----
const flashEl = $('.flash')
let lastFlash = -1e9
function flash() {
  if (reducedMotion) return
  const now = performance.now()
  if (now - lastFlash < 450) return
  lastFlash = now
  world?.flash()
  field?.flash()
  flashEl.classList.remove('is-on')
  void flashEl.offsetWidth // restart the animation
  flashEl.classList.add('is-on')
}

// ---- moving through the field: every jump is a walk ----
const ease = (t: number) => (t < 0.5 ? 4 * t ** 3 : 1 - (-2 * t + 2) ** 3 / 2)
function travel(target: HTMLElement, dive = false) {
  const y = target.getBoundingClientRect().top + window.scrollY
  const arrive = () => {
    if (!target.hasAttribute('tabindex')) target.setAttribute('tabindex', '-1')
    target.focus({ preventScroll: true })
  }
  if (!lenis) {
    window.scrollTo(0, y)
    arrive()
    return
  }
  const d = Math.abs(y - window.scrollY)
  lenis.scrollTo(y, { duration: dive ? 2.6 : Math.min(3.8, 1.3 + d / 2400), easing: ease, onComplete: arrive })
}
document.querySelectorAll<HTMLAnchorElement>('a[href^="#"]').forEach((a) =>
  a.addEventListener('click', (e) => {
    const id = a.getAttribute('href')?.slice(1) ?? ''
    const target = document.getElementById(id)
    if (!target) return
    e.preventDefault()
    travel(target)
    history.replaceState(null, '', `${location.pathname}${location.search}#${id}`)
  }),
)

// ---- the flashbulb: a tenth of a second of white, then a red afterimage fading (at the day/night switch) ----
function bulb(): void {
  if (reducedMotion) return
  flashEl.classList.remove('is-bulb')
  void flashEl.offsetWidth
  flashEl.classList.add('is-bulb')
  world?.flash()
}

// ---- the walk alone (CV text off): the edges of sight closing in and darkening the deeper the walk goes ----
const heat = el('div', { class: 'heatstroke', 'aria-hidden': 'true' })
document.body.append(heat)
let deep = 0
const onDeep = (): void => {
  if (deep) return
  deep = requestAnimationFrame(() => {
    deep = 0
    const max = Math.max(1, document.documentElement.scrollHeight - window.innerHeight)
    html.style.setProperty('--depth', (window.scrollY / max).toFixed(3))
  })
}
window.addEventListener('scroll', onDeep, { passive: true })
// the family's photograph (the polaroid below): fetched once the words are switched off
const FAMILY_PHOTO = `${import.meta.env.BASE_URL}assets/img/family-1973.jpg`
let photoAsked = false
const askPhoto = (): void => {
  if (photoAsked) return
  photoAsked = true
  new Image().src = FAMILY_PHOTO
}
// with the words gone, the air over the far field shimmers with heat (only then: it would blur the reading otherwise), and
// Leatherface is out there (only then: the CV itself stays an ordinary CV)
const whenBare = (): void => {
  world?.setAlone(html.dataset.text === 'off')
  if (html.dataset.text === 'off') askPhoto()
  onDeep()
}
new MutationObserver(whenBare).observe(html, { attributes: true, attributeFilter: ['data-text'] })
whenBare()

// ---- the walk alone: click the farmhouse and a polaroid of the family who live there turns up: the real publicity
// photograph of them on the porch steps, taken while the film was shot in 1973 (public domain, from Wikimedia Commons;
// see Materials), only browned a little like an old print. Fetched once the words are switched off, so it is there
// when the house is clicked ----
// the picture's tone, as an instant print of the time: a soft lens, a hair of colour fringing at the edges, the blacks
// lifted to a milky brown, the rest a faded yellow sepia
const POLAROID_TONE =
  '<svg width="0" height="0" style="position:absolute" aria-hidden="true" focusable="false">' +
  '<filter id="pola-porch" x="0" y="0" width="100%" height="100%" color-interpolation-filters="sRGB">' +
  '<feGaussianBlur stdDeviation="0.5" result="soft"/>' +
  '<feColorMatrix in="soft" type="matrix" values="1 0 0 0 0 0 0 0 0 0 0 0 0 0 0 0 0 0 1 0" result="r"/>' +
  '<feOffset in="r" dx="0.8" result="r2"/>' +
  '<feColorMatrix in="soft" type="matrix" values="0 0 0 0 0 0 1 0 0 0 0 0 0 0 0 0 0 0 1 0" result="g"/>' +
  '<feColorMatrix in="soft" type="matrix" values="0 0 0 0 0 0 0 0 0 0 0 0 1 0 0 0 0 0 1 0" result="b"/>' +
  '<feOffset in="b" dx="-0.8" result="b2"/>' +
  '<feComposite in="r2" in2="g" operator="arithmetic" k2="1" k3="1" result="rg"/>' +
  '<feComposite in="rg" in2="b2" operator="arithmetic" k2="1" k3="1" result="rgb"/>' +
  '<feComponentTransfer in="rgb"><feFuncR type="table" tableValues="0.18 0.47 0.79 0.96"/>' +
  '<feFuncG type="table" tableValues="0.14 0.41 0.72 0.9"/><feFuncB type="table" tableValues="0.09 0.25 0.47 0.66"/></feComponentTransfer>' +
  '</filter>' +
  // the dinner: darker, the contrast a little harder
  '<filter id="pola-dinner" x="0" y="0" width="100%" height="100%" color-interpolation-filters="sRGB">' +
  '<feGaussianBlur stdDeviation="0.5" result="soft"/>' +
  '<feComponentTransfer in="soft"><feFuncR type="table" tableValues="0.07 0.3 0.68 0.92"/>' +
  '<feFuncG type="table" tableValues="0.06 0.26 0.62 0.86"/><feFuncB type="table" tableValues="0.05 0.2 0.5 0.72"/></feComponentTransfer>' +
  '</filter></svg>'
// the photographs that can turn up (the walk alone only): the porch by day and, once they are here, the dinner table by
// night (clicking the house) and the one she picks for the old pickup
type PrintShot = { src: string; w: number; h: number; caption: string; label: Parameters<typeof t>[0]; tone: 'porch' | 'dinner' }
type ShotKind = 'porch' | 'dinner' | 'truck'
const SHOTS: Record<ShotKind, PrintShot | null> = {
  porch: { src: FAMILY_PHOTO, w: 910, h: 1100, caption: 'the family, summer ’73', label: 'polaroidAlt', tone: 'porch' },
  // by night: a frame from the film's dinner scene, kept small (a quotation in an homage, credited in Materials)
  dinner: { src: `${import.meta.env.BASE_URL}assets/img/dinner-1974.jpg`, w: 476, h: 340, caption: 'dinner, ’73', label: 'polaroidAltNight', tone: 'dinner' },
  // the old pickup: a press still of 1974 (TCSM 5, Leatherface seizing Pam in the house), its margin printed without a
  // copyright notice
  truck: { src: `${import.meta.env.BASE_URL}assets/img/house-1974.jpg`, w: 743, h: 760, caption: 'the house, ’73', label: 'polaroidAltTruck', tone: 'dinner' },
}
const makePolaroid = (shot: PrintShot): HTMLElement => {
  if (!document.getElementById('pola-porch')) document.body.insertAdjacentHTML('beforeend', POLAROID_TONE)
  const front = el('figure', { class: 'polaroid__face polaroid__front' }, [
    el('div', { class: 'polaroid__photo' }, [
      el('img', { src: shot.src, alt: '', width: String(shot.w), height: String(shot.h), decoding: 'async', draggable: 'false' }),
      el('span', { class: 'polaroid__wear', 'aria-hidden': 'true' }),
      el('span', { class: 'polaroid__print', 'aria-hidden': 'true' }),
    ]),
    el('span', { class: 'polaroid__sheen', 'aria-hidden': 'true' }),
  ])
  // the back: the caption written on it in ballpoint, as people did
  const back = el('div', { class: 'polaroid__face polaroid__back' }, [
    el('p', { class: 'polaroid__note', text: shot.caption }),
    el('span', { class: 'polaroid__sheen', 'aria-hidden': 'true' }),
  ])
  const edges = ['l', 'r', 't', 'b'].map((side) => el('span', { class: `polaroid__edge polaroid__edge--${side}`, 'aria-hidden': 'true' }))
  const card = el('div', { class: `polaroid__card polaroid__card--${shot.tone}${shot.w > shot.h ? ' polaroid__card--wide' : ''}`, tabindex: '0' }, [front, back, ...edges])
  turnable(card)
  return el('div', { class: 'polaroid__stage' }, [card])
}
// the print in the hand: dragged, it turns whichever way, all the way round, and keeps turning a little when let go;
// a click (no drag) turns it over; the arrow keys turn it, Enter or Space turns it over
function turnable(card: HTMLElement): void {
  let rx = 0
  let ry = 0
  let vx = 0
  let vy = 0
  let dragging = false
  let moved = 0
  let lastX = 0
  let lastY = 0
  let coastRaf = 0
  const apply = (): void => {
    card.style.transform = `rotateX(${rx}deg) rotateY(${ry}deg) rotateZ(-4deg)`
    card.style.setProperty('--glint', (0.5 + 0.5 * Math.sin(((ry + rx) * Math.PI) / 180)).toFixed(3)) // the gloss slides as it turns
  }
  const flip = (): void => {
    card.classList.remove('is-turning')
    ry = Math.round(ry / 180) * 180 + 180
    rx = Math.round(rx / 360) * 360
    apply()
  }
  const coast = (): void => {
    cancelAnimationFrame(coastRaf)
    if (reducedMotion || (Math.abs(vx) < 0.05 && Math.abs(vy) < 0.05)) return void card.classList.remove('is-turning')
    card.classList.add('is-turning')
    const step = (): void => {
      vx *= 0.94
      vy *= 0.94
      rx += vx
      ry += vy
      apply()
      if (Math.abs(vx) + Math.abs(vy) > 0.05) coastRaf = requestAnimationFrame(step)
      else card.classList.remove('is-turning')
    }
    coastRaf = requestAnimationFrame(step)
  }
  card.addEventListener('pointerdown', (e) => {
    dragging = true
    moved = 0
    vx = vy = 0
    lastX = e.clientX
    lastY = e.clientY
    cancelAnimationFrame(coastRaf)
    card.classList.add('is-turning')
    try {
      card.setPointerCapture(e.pointerId)
    } catch {
      // a pointer the browser no longer tracks: the drag still works while it stays over the print
    }
  })
  card.addEventListener('pointermove', (e) => {
    if (!dragging) return
    const dx = e.clientX - lastX
    const dy = e.clientY - lastY
    lastX = e.clientX
    lastY = e.clientY
    moved += Math.abs(dx) + Math.abs(dy)
    vy = dx * 0.6
    vx = -dy * 0.6
    ry += vy
    rx += vx
    apply()
  })
  const release = (): void => {
    if (!dragging) return
    dragging = false
    if (moved < 6) flip()
    else coast()
  }
  card.addEventListener('pointerup', release)
  card.addEventListener('pointercancel', release)
  card.addEventListener('click', (e) => e.stopPropagation()) // clicking the print never closes it
  card.addEventListener('keydown', (e) => {
    const turn = { ArrowLeft: [0, -20], ArrowRight: [0, 20], ArrowUp: [20, 0], ArrowDown: [-20, 0] }[e.key]
    if (turn) {
      e.preventDefault()
      card.classList.remove('is-turning')
      rx += turn[0]
      ry += turn[1]
      apply()
    } else if (e.key === 'Enter' || e.key === ' ') {
      e.preventDefault()
      flip()
    }
  })
  apply()
}
const polaroids = new Map<ShotKind, HTMLElement>()
let polaroid: HTMLElement | null = null // the one showing
const hidePolaroid = (): void => {
  if (!polaroid) return
  polaroid.classList.remove('is-in')
  const p = polaroid
  polaroid = null
  window.setTimeout(() => (p.hidden = true), 400)
}
const showPolaroid = (kind: ShotKind): void => {
  const shot = SHOTS[kind]
  if (!shot) return
  let p = polaroids.get(kind)
  if (!p) {
    p = el('div', { class: 'polaroid', role: 'dialog', 'aria-label': t(shot.label) }, [makePolaroid(shot)])
    p.hidden = true
    p.addEventListener('click', hidePolaroid)
    document.body.append(p)
    polaroids.set(kind, p)
  }
  bulb()
  polaroid = p
  p.hidden = false
  requestAnimationFrame(() => {
    p.classList.add('is-in')
    p.querySelector<HTMLElement>('.polaroid__card')?.focus({ preventScroll: true })
  })
}
document.addEventListener('click', (e) => {
  if (html.dataset.text !== 'off' || !world) return
  if ((e.target as Element).closest('.corner, .glass-panel, .polaroid, a, button')) return
  const hit = world.pick(e.clientX, e.clientY)
  if (hit === 'house') showPolaroid(html.dataset.time === 'night' && SHOTS.dinner ? 'dinner' : 'porch')
  else if (hit === 'truck') showPolaroid('truck')
})
document.addEventListener('keydown', (e) => {
  if (e.key === 'Escape' && polaroid && !polaroid.hidden) hidePolaroid()
})

// the first click takes you down into the grass
const dive = () => {
  flash()
  travel($('#highlights'), true)
}
$('#hero-enter').addEventListener('click', dive)
$('#top').addEventListener('click', (e) => {
  if (!(e.target as HTMLElement).closest('a, button')) dive()
})
// anywhere else in the dark, a click is a flash
window.addEventListener('click', (e) => {
  const t = e.target as HTMLElement
  if (t.closest('#top, a, button, input, select, textarea, .card, .panel, .bar, h1, h2, h3, p, li')) return
  flash()
})

// the light falls on the card under the pointer too
document.addEventListener(
  'pointermove',
  (e) => {
    const c = (e.target as HTMLElement).closest?.<HTMLElement>('.card, .panel')
    if (!c) return
    const r = c.getBoundingClientRect()
    c.style.setProperty('--mx', `${(e.clientX - r.left).toFixed(0)}px`)
    c.style.setProperty('--my', `${(e.clientY - r.top).toFixed(0)}px`)
  },
  { passive: true },
)

// the first time you reach the water, one flash shows the whole marsh
if (!reducedMotion) {
  const arrive = new IntersectionObserver(
    (entries) => {
      if (!entries.some((e) => e.isIntersecting)) return
      arrive.disconnect()
      setTimeout(flash, 700)
    },
    { threshold: 0.6 },
  )
  arrive.observe($('#contact'))
}

// each card and panel is caught by a flash the first time it comes into view
if (!reducedMotion) {
  const seen = new IntersectionObserver(
    (entries) => {
      for (const e of entries) {
        if (!e.isIntersecting) continue
        e.target.classList.add('is-lit')
        seen.unobserve(e.target)
      }
    },
    { threshold: 0.35 },
  )
  document.querySelectorAll('.card, .panel').forEach((n) => seen.observe(n))
}

// the opening: the page starts looking up into the sky over the field, where the greeting is written (index.html), already
// drifting slowly up while it is read; then the view comes down out of the sky in one smooth glide that takes the drift
// over without a pause, the greeting and the page moving as one strip: the greeting up and away, the name and the page up
// into their places, like a text running from its first line to its last.
// Once a visit, from the top of the page; a scroll, a key or a tap hurries it along. Without the 3D field, or with less
// motion, the greeting shows for a moment and the page fades in under it
{
  const greet = document.getElementById('greet')
  if (greet && !greet.hidden && html.dataset.intro) {
    write('session', 'kasia-cv:greeted', '1')
    if (window.scrollY > 10) {
      greet.remove() // back in the middle of the page (a reload): no opening
      delete html.dataset.intro
    } else {
      html.dataset.intro = 'run'
      const sky = reducedMotion ? null : world
      const at = Number(greet.dataset.at ?? performance.now())
      const HOLD = sky ? 2200 : 1600 // the word filled and the date read
      const GLIDE = sky ? 3200 : 700
      const smooth = (x: number): number => (1 - Math.cos(Math.PI * x)) / 2 // eases in and out: no jolt at either end
      let p = 0
      let last = performance.now()
      let hurry = false
      const drift = 0.012 * innerHeight // px a second: the greeting is never quite still
      const show = (now: number): void => {
        const e = smooth(p)
        const whole = sky ? sky.introShift(1) : 0 // the page's whole way up, in px
        if (sky) sky.setSkyLook(sky.introLook(1 - e)) // the view tilts down exactly as far as the strip has moved
        const up = whole * e
        html.style.setProperty('--intro-y', `${(whole - up).toFixed(1)}px`)
        html.style.setProperty('--intro-o', Math.min(1, sky ? e * 1.6 : e).toFixed(3))
        greet.style.setProperty('--greet-y', `${(-(drift * Math.max(0, now - at)) / 1000 - up).toFixed(1)}px`)
        greet.style.setProperty('--greet-o', (1 - Math.min(1, Math.max(0, (e - 0.12) / 0.55))).toFixed(3))
      }
      const step = (now: number): void => {
        const dt = now - last
        last = now
        if (hurry || now >= at + HOLD) p = Math.min(1, p + dt / (hurry ? 500 : GLIDE))
        show(now)
        if (p < 1) {
          requestAnimationFrame(step)
          return
        }
        greet.remove()
        delete html.dataset.intro
        html.style.removeProperty('--intro-y')
        html.style.removeProperty('--intro-o')
        lenis?.start()
      }
      show(performance.now())
      lenis?.stop()
      const rush = (): void => {
        hurry = true
      }
      for (const ev of ['wheel', 'touchstart', 'keydown', 'pointerdown'] as const) addEventListener(ev, rush, { once: true, passive: true })
      requestAnimationFrame(step)
    }
  }
}
