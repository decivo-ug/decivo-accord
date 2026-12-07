#!/usr/bin/env node
// Turns the recorded demo (asciicast v2) into one animated SVG for the README. No dependencies:
// every line fades in at the moment it was printed, every scene makes room for the next one.
//   node examples/demo/render.mjs examples/demo/demo.cast > docs/demo.svg
import { readFileSync } from 'node:fs'

const [header, ...events] = readFileSync(process.argv[2], 'utf8')
  .trim()
  .split('\n')
  .map((line) => JSON.parse(line))

const ESC = String.fromCharCode(27)
const CLEAR = `${ESC}[2J${ESC}[H`
const SPLIT = new RegExp(`(${ESC}\\[2J${ESC}\\[H|\\r\\n)`)
const STYLE = new RegExp(`${ESC}\\[[0-9;]*m`, 'g')
const COLS = header.width
const CHAR = 8.4
const LINE = 21
const PAD = 22
const TOP = 46
const xml = (text) => text.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;')

// Scenes: a list of lines, each with the time its first character appeared.
const scenes = [{ start: 0, lines: [] }]
let open = null
for (const [time, , text] of events) {
  for (const part of text.split(SPLIT)) {
    if (part === CLEAR) {
      scenes.push({ start: time, lines: [] })
      open = null
    } else if (part === '\r\n') {
      if (!open) scenes.at(-1).lines.push({ time, text: '' })
      open = null
    } else if (part !== '') {
      if (!open) {
        open = { time, text: '' }
        scenes.at(-1).lines.push(open)
      }
      open.text += part
    }
  }
}
const total = events.at(-1)[0] + 0.6

// A terminal wraps long lines; so does the picture, with the continuation indented like its line.
const wrap = (text) => {
  const rows = []
  const indent = ' '.repeat(Math.min(text.length - text.trimStart().length + 2, 8))
  let rest = text
  while (rest.length > COLS) {
    const cut = rest.lastIndexOf(' ', COLS)
    const at = cut > COLS / 2 ? cut : COLS
    rows.push(rest.slice(0, at))
    rest = indent + rest.slice(at).trimStart()
  }
  rows.push(rest)
  return rows
}

const kind = (text) => {
  if (text.startsWith(`${ESC}[1m`)) return 'caption'
  if (text.startsWith('$ ')) return 'command'
  if (/^\s+✗/.test(text) || /\(must\)/.test(text) || /violation/.test(text)) return 'stop'
  if (/Route: can be applied automatically/.test(text)) return 'go'
  if (/Route: owner decides/.test(text)) return 'owner'
  return 'out'
}

const rules = []
const texts = []
let height = 0
let id = 0
scenes.forEach((scene, index) => {
  const end = index + 1 < scenes.length ? scenes[index + 1].start : total
  let row = 0
  for (const line of scene.lines) {
    const type = kind(line.text)
    const plain = line.text.replace(STYLE, '')
    for (const part of wrap(plain)) {
      const from = ((line.time / total) * 100).toFixed(3)
      const to = ((end / total) * 100).toFixed(3)
      const name = `l${id++}`
      // Visible from `from` to `to` of the loop; the step keeps lines from cross-fading with the next scene.
      rules.push(
        `@keyframes ${name}{0%,${from}%{opacity:0}${(Number(from) + 0.25).toFixed(3)}%,${to}%{opacity:1}${(Number(to) + 0.01).toFixed(3)}%,100%{opacity:0}}` +
          `.${name}{animation:${name} ${total.toFixed(2)}s linear infinite}`,
      )
      const y = TOP + PAD + row * LINE
      // Without motion, the last scene stands still.
      const still = index === scenes.length - 1 ? ' still' : ''
      texts.push(
        `<text class="${type} ${name}${still}" x="${PAD}" y="${y}" xml:space="preserve">${xml(part)}</text>`,
      )
      row += 1
    }
  }
  height = Math.max(height, row)
})

const width = Math.round(COLS * CHAR + PAD * 2)
const fullHeight = TOP + PAD + height * LINE + PAD - 8
process.stdout.write(`<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${width} ${fullHeight}" width="${width}" height="${fullHeight}" role="img" aria-labelledby="t d">
<title id="t">decivo Accord in 45 seconds</title>
<desc id="d">A terminal session: accord init builds the register from a Figma file; accord check catches a hard-coded colour; a rounder card radius goes through; a new shade of blue goes to design; a deleted variable goes to a person.</desc>
<style>
text{font:14px "IBM Plex Mono",ui-monospace,SFMono-Regular,Menlo,Consolas,monospace;fill:#1f2a33;opacity:0}
.caption{font-weight:600;fill:#3c6681}
.command{font-weight:600;fill:#111a21}
.stop{fill:#a4262c}
.go{fill:#1c6b3a}
.owner{fill:#8a4b00}
.bar{font:12px "IBM Plex Sans",system-ui,sans-serif;fill:#52616b;opacity:1}
${rules.join('\n')}
@media (prefers-reduced-motion:reduce){text[class]{animation:none}.still{opacity:1}}
</style>
<rect x="0.5" y="0.5" width="${width - 1}" height="${fullHeight - 1}" rx="10" fill="#ffffff" stroke="#d5dde3"/>
<path d="M0.5 ${TOP - 10.5}h${width - 1}" stroke="#e6ebef"/>
<circle cx="22" cy="18" r="3.5" fill="#3c6681"/><circle cx="34" cy="18" r="3.5" fill="#3c6681" opacity="0.7"/><circle cx="46" cy="18" r="3.5" fill="#3c6681" opacity="0.45"/><circle cx="58" cy="18" r="3.5" fill="#3c6681" opacity="0.25"/>
<text class="bar" x="${width / 2}" y="22" text-anchor="middle">decivo Accord · examples/demo</text>
${texts.join('\n')}
</svg>
`)
