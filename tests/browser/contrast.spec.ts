// Contrast of every pair of text and surface the styles really use, in both themes. The tokens are read from the
// page, not copied here. The list is from a reading of src/styles/*.css: which text colour is put on which surface.
// A pair under 4.5 to 1 is a style to fix, not a pair to take off this list.
import { type Page, expect, test } from '@playwright/test'

type Rgb = [number, number, number]
const parse = (colour: string): Rgb & { alpha?: number } => {
  const hex = colour.trim().match(/^#([0-9a-f]{6})$/i)
  if (hex) return [0, 2, 4].map((i) => parseInt(hex[1]!.slice(i, i + 2), 16)) as Rgb
  const srgb = colour.match(/^color\(srgb ([^)]+)\)/)
  if (srgb) {
    const [r, g, b, a] = srgb[1]!.split(/[ /]+/).filter(Boolean).map(Number)
    return Object.assign([r! * 255, g! * 255, b! * 255] as Rgb, { alpha: a ?? 1 })
  }
  const rgb = colour.match(/rgba?\(([^)]+)\)/)
  if (!rgb) throw new Error(`cannot read ${colour}`)
  const [r, g, b, a] = rgb[1]!.split(/[ ,/]+/).filter(Boolean).map(Number)
  return Object.assign([r!, g!, b!] as Rgb, { alpha: a ?? 1 })
}
const over = (top: Rgb & { alpha?: number }, under: Rgb): Rgb => top.map((value, i) => value * (top.alpha ?? 1) + under[i]! * (1 - (top.alpha ?? 1))) as Rgb
const light = ([r, g, b]: Rgb) => {
  const channel = (value: number) => { const v = value / 255; return v <= 0.03928 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4 }
  return 0.2126 * channel(r) + 0.7152 * channel(g) + 0.0722 * channel(b)
}
const ratio = (a: Rgb, b: Rgb) => { const [hi, lo] = [light(a), light(b)].sort((x, y) => y - x); return (hi! + 0.05) / (lo! + 0.05) }

const SURFACES = ['--bg', '--s1', '--s2', '--s3', '--s4'] as const
// Text colours and the surfaces each is put on, from a second reading of every colour, background and placeholder rule
// in src/styles/*.css. s4 is a pressed, chosen or hovered fill, a chip, a tab, the friend's own message in Ask Ezeli and
// the tile of a photo that did not load; the only text of --mut or --accent on it would be the words of that tile
// (.miss on .shot), which are --soft and are read from the page below. Placeholders are --mut on s2 and s3 (listed).
// Text over a photo is only in the full-screen view (black, below); the thumbnails have none. A control that is off
// (disabled) is exempt: it is dimmed on purpose and not a text to read.
const TEXT_ON: Record<string, readonly string[]> = {
  '--text': SURFACES,
  '--soft': SURFACES,
  '--mut': ['--bg', '--s1', '--s2', '--s3'],
  '--accent': ['--bg', '--s1', '--s2', '--s3'],
}

async function read(page: Page) {
  return page.evaluate(() => {
    const style = (element: Element) => getComputedStyle(element)
    const root = style(document.documentElement)
    const tokens: Record<string, string> = {}
    for (const name of ['--bg', '--s1', '--s2', '--s3', '--s4', '--text', '--soft', '--mut', '--accent', '--mark']) tokens[name] = root.getPropertyValue(name).trim()
    const make = (html: string) => { const holder = document.createElement('div'); holder.innerHTML = html; document.body.append(holder); return holder.firstElementChild! }
    const button = style(make('<button class="btn">x</button>'))
    const marked = style(make('<mark>x</mark>'))
    const shot = style(make('<div class="shot"><span class="miss">x</span></div>'))
    const miss = style(document.querySelector('.miss')!)
    const viewer = make('<div class="viewer"></div>')
    const viewerStyle = style(viewer)
    return {
      tokens,
      button: { text: button.color, fill: button.backgroundColor },
      marked: { text: marked.color, fill: marked.backgroundColor },
      miss: { text: miss.color, back: shot.backgroundColor },
      viewer: { text: viewerStyle.color, back: viewerStyle.backgroundColor, accent: viewerStyle.getPropertyValue('--accent').trim() },
    }
  })
}

for (const scheme of ['dark', 'light'] as const) {
  test(`every pair of text and surface keeps 4.5 to 1 in the ${scheme} theme`, async ({ browser }) => {
    const context = await browser.newContext({ colorScheme: scheme })
    const page = await context.newPage()
    await page.goto('/')
    await expect(page.getByRole('heading', { name: 'Ezeli is private' })).toBeVisible()
    const { tokens, button, marked, miss, viewer } = await read(page)
    const rgb = (name: string) => parse(tokens[name]!)
    expect(tokens['--bg'], 'the theme applied').toBe(scheme === 'dark' ? '#08090a' : '#f7f8f8')

    const pairs: { what: string; ratio: number }[] = []
    for (const [text, surfaces] of Object.entries(TEXT_ON)) {
      for (const surface of surfaces) pairs.push({ what: `${text} on ${surface}`, ratio: ratio(rgb(text), rgb(surface)) })
    }
    // The plain button: its words on its fill.
    pairs.push({ what: '.btn words on its fill', ratio: ratio(parse(button.text), parse(button.fill)) })
    // The count on a place marker: --bg on --accent.
    pairs.push({ what: '--bg on --accent (the marker count)', ratio: ratio(rgb('--bg'), rgb('--accent')) })
    // A marked word: its text on its tint, over each surface it may be on (a hovered or chosen row included).
    expect(parse(marked.fill).alpha, 'the tint is see-through').toBeLessThan(1)
    for (const surface of SURFACES) {
      pairs.push({ what: `mark text on its tint over ${surface}`, ratio: ratio(parse(marked.text), over(parse(marked.fill), rgb(surface))) })
    }
    // The words of a photo that did not load, on the tile (--s4).
    pairs.push({ what: '.miss words on the .shot tile', ratio: ratio(parse(miss.text), parse(miss.back)) })
    expect([...parse(miss.back)], 'the tile is --s4').toEqual([...rgb('--s4')])
    // Icons are not text: 3 to 1 is enough. The accent icon on a pressed or hovered button.
    const icon = ratio(rgb('--accent'), rgb('--s4'))
    expect(icon, `--accent icon on --s4 (${scheme}) is ${icon.toFixed(2)} to 1`).toBeGreaterThanOrEqual(3)
    // The full-screen photo is black in both themes, with its own two colours.
    pairs.push({ what: 'viewer text on its black', ratio: ratio(parse(viewer.text), parse(viewer.back)) })
    pairs.push({ what: 'viewer accent on its black', ratio: ratio(parse(viewer.accent), parse(viewer.back)) })

    expect(pairs.length).toBeGreaterThan(25)
    for (const { what, ratio: value } of pairs) expect(value, `${what} (${scheme}) is ${value.toFixed(2)} to 1`).toBeGreaterThanOrEqual(4.5)
    await context.close()
  })
}
