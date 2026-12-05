import { el } from '../lib/dom'
import { lang, t } from '../lib/i18n'
import { arrow, newTabName } from './entries'

/**
 * "Sites I designed": a glass tile in the corn (after Languages & skills). Closed, it only says that she also designs
 * sites; "See more" opens the list in place, so the walk itself never changes. Her order: Lost in Translation first,
 * Lost in Learner English (only a pilot) last. The site names stay in English on the Polish page.
 */

type Text = { en: string; pl: string }
type Site = { id: string; title: string | Text; line: Text; tags: Text[]; href?: string; main?: boolean; pilot?: boolean }

const tx = (en: string, pl: string): Text => ({ en, pl })
const say = (x: Text | string) => (typeof x === 'string' ? x : x[lang])
const img = (id: string) => `${import.meta.env.BASE_URL}assets/img/sites/${id}.jpg`

const T = {
  label: tx('Also · UX & web design', 'Także · UX i projektowanie stron'),
  title: tx('Sites I designed', 'Strony, które zaprojektowałam'),
  intro: tx(
    'Besides evaluating language models, I design and build websites: scroll-driven data stories, interactive demos and presentations, each with a look of its own. This site is one of them.',
    'Poza ewaluacją modeli językowych projektuję i buduję strony internetowe: przewijane opowieści o danych, interaktywne demonstracje i prezentacje, każda z własnym charakterem. Ta strona też jest jedną z nich.',
  ),
  main: tx('Main project', 'Główny projekt'),
  site: tx('Site', 'Strona'),
  pilot: tx('Pilot site', 'Strona pilotażowa'),
  visit: tx('Visit site', 'Otwórz stronę'),
  soon: tx('Link coming soon', 'Link wkrótce'),
  tags: tx('Tags', 'Tagi'),
}
const TAG = {
  story: tx('Data story', 'Opowieść o danych'),
  charts: tx('Interactive charts', 'Interaktywne wykresy'),
  python: tx('Python', 'Python'),
  demo: tx('Interactive demo', 'Interaktywne demo'),
  ml: tx('Machine learning', 'Uczenie maszynowe'),
  enpl: tx('EN / PL', 'EN / PL'),
  scroll: tx('Scroll presentation', 'Prezentacja przewijana'),
  talk: tx('Class talk', 'Wystąpienie na zajęciach'),
  mila: tx('With Mila Chernenko', 'Z Milą Chernenko'),
  task: tx('Playable task', 'Zadanie do wypróbowania'),
  pilot: tx('Research pilot', 'Badanie pilotażowe'),
  webgl: tx('3D / WebGL', '3D / WebGL'),
  sound: tx('Soundscape', 'Pejzaż dźwiękowy'),
  hidden: tx('Hidden polaroids', 'Ukryte polaroidy'),
}

export const sites: Site[] = [
  {
    id: 'lit',
    main: true,
    title: 'Lost in Translation',
    line: tx(
      'Does a language model tell a different story about Polish culture in English and in Polish? A scroll-driven results site with interactive charts.',
      'Czy model językowy opowiada o polskiej kulturze inaczej po angielsku, a inaczej po polsku? Przewijana strona z wynikami i interaktywnymi wykresami.',
    ),
    tags: [TAG.story, TAG.charts, TAG.python],
    href: 'https://kasia420.github.io/lost_in_translation/',
  },
  {
    id: 'lih',
    title: 'Lost in Handwriting',
    line: tx(
      'A distortion lab: nudge, tilt or blur a digit and watch a small neural network misread it.',
      'Laboratorium zniekształceń: przesuń, przechyl lub rozmyj cyfrę i zobacz, jak mała sieć neuronowa zaczyna ją mylić.',
    ),
    tags: [TAG.demo, TAG.ml, TAG.enpl],
    href: 'https://kasia420.github.io/lost-in-handwriting/',
  },
  {
    id: 'tals',
    title: 'Training language models to be warm',
    line: tx(
      'A scroll presentation of Ibrahim, Hafner & Rocher (2026, Nature), made with Mila Chernenko.',
      'Przewijana prezentacja artykułu Ibrahim, Hafner i Rocher (2026, Nature), przygotowana z Milą Chernenko.',
    ),
    tags: [TAG.scroll, TAG.talk, TAG.mila],
    href: 'https://warm-ai-mila-kasia.github.io/',
  },
  {
    id: 'brain',
    title: 'Brain regions mediating flexible rule use',
    line: tx(
      'A scroll presentation of Crone et al. (2006) for my Bilingual Brain class: a flashlight over the brain, a playable version of the task and the figures redrawn.',
      'Przewijana prezentacja artykułu Crone i in. (2006) na zajęcia Bilingual Brain: latarka nad mózgiem, wersja zadania do wypróbowania i odrysowane wykresy.',
    ),
    tags: [TAG.scroll, TAG.task, TAG.talk],
    href: 'https://kasia420.github.io/crone-2006/',
  },
  {
    id: 'walk',
    title: tx('The walk (this site)', 'Spacer (ta strona)'),
    line: tx(
      'This portfolio as a game: a 3D walk through a Southern Gothic farm, opened by day, with the CV text off and the sound on. Look for the polaroids.',
      'To portfolio jako gra: trójwymiarowy spacer po farmie w klimacie Southern Gothic, za dnia, bez tekstu CV i z dźwiękiem. Poszukaj polaroidów.',
    ),
    tags: [TAG.webgl, TAG.sound, TAG.hidden],
    href: lang === 'pl' ? '/pl/?play' : '/?play',
  },
  {
    id: 'lile',
    pilot: true,
    title: 'Lost in Learner English?',
    line: tx(
      'The pilot of my MA thesis: the same messages in native and learner English, sent to three chatbots.',
      'Pilotaż mojej pracy magisterskiej: te same wiadomości po angielsku rodzimym i uczniowskim, wysłane do trzech chatbotów.',
    ),
    tags: [TAG.story, TAG.pilot, TAG.enpl],
    href: undefined, // not online yet
  },
]

const tags = (s: Site) => el('ul', { class: 'site__tags', 'aria-label': say(T.tags) }, s.tags.map((x) => el('li', { text: say(x) })))
const visit = (s: Site) =>
  s.href
    ? el('a', { class: 'site__link', href: s.href, target: '_blank', rel: 'noopener', 'aria-label': newTabName(`${say(s.title)}: ${say(T.visit)}`) }, [
        say(T.visit),
        arrow(),
      ])
    : el('span', { class: 'site__link is-off', text: say(T.soon) })
const shot = (s: Site) => el('img', { class: 'site__shot', src: img(s.id), alt: '', loading: 'lazy', width: '640', height: '400' })

/** One row: the screenshot, then the number and kind, the title, the line, the tags and the link. */
const row = (s: Site, i: number) =>
  el('li', { class: `site-row${s.main ? ' site--main' : ''}` }, [
    shot(s),
    el('div', { class: 'site-row__body' }, [
      el('p', { class: 'label', text: `${String(i + 1).padStart(2, '0')} · ${say(s.main ? T.main : s.pilot ? T.pilot : T.site)}` }),
      el('h3', { class: 'site-row__title', text: say(s.title) }),
      el('p', { class: 'card__text', text: say(s.line) }),
      tags(s),
      visit(s),
    ]),
  ])

export function mountSites(root: HTMLElement, relayout: () => void): void {
  const list = el('ol', { class: 'site-rows', id: 'sites-more', hidden: '' }, sites.map(row))
  const btn = el('button', { class: 'stop__toggle', type: 'button', 'aria-expanded': 'false', 'aria-controls': 'sites-more', text: t('seeMore') })
  const card = el('article', { class: 'card card--stop card--sites', 'aria-labelledby': 'sites-title' }, [
    el('p', { class: 'label', text: say(T.label) }),
    el('h2', { class: 'card__title', id: 'sites-title', text: say(T.title) }),
    el('p', { class: 'card__text', text: say(T.intro) }),
    list,
    btn,
  ])

  // opening and closing glide (height, then the rows fade up one after another); a plain switch when motion is off
  const still = () => document.documentElement.dataset.motion === 'reduced' || matchMedia('(prefers-reduced-motion: reduce)').matches
  const ease = 'cubic-bezier(0.22, 1, 0.36, 1)'
  let busy = false
  btn.addEventListener('click', () => {
    if (busy) return
    const on = list.hidden === true
    btn.setAttribute('aria-expanded', String(on))
    btn.textContent = on ? t('seeLess') : t('seeMore')
    if (still()) {
      list.hidden = !on
      card.classList.toggle('is-open', on)
      relayout()
      return
    }
    busy = true
    if (on) {
      card.classList.add('is-open')
      list.hidden = false
      const h = list.scrollHeight
      list.animate([{ height: '0px', opacity: 0 }, { height: `${h}px`, opacity: 1 }], { duration: 900, easing: ease })
      ;[...list.children].forEach((r, i) =>
        r.animate([{ opacity: 0, transform: 'translateY(14px)' }, { opacity: 1, transform: 'none' }], {
          duration: 700,
          delay: 160 + i * 90,
          easing: ease,
          fill: 'backwards',
        }),
      )
      setTimeout(() => {
        busy = false
        relayout()
      }, 950)
    } else {
      const h = list.offsetHeight
      const a = list.animate([{ height: `${h}px`, opacity: 1 }, { height: '0px', opacity: 0 }], { duration: 650, easing: ease })
      a.onfinish = () => {
        list.hidden = true
        card.classList.remove('is-open')
        busy = false
        relayout()
      }
    }
  })
  root.replaceWith(card)
}
