#!/usr/bin/env node
// Records the short version of the demo as an asciicast (v2) from a real run: every line of output
// comes from the commands themselves, only the typing speed and the pauses are staged.
//   node examples/demo/record.mjs > examples/demo/demo.cast
//   npx svg-term-cli --in examples/demo/demo.cast --out docs/demo.svg --window --no-cursor
import { execFileSync, spawnSync } from 'node:child_process'
import { cpSync, mkdtempSync, readdirSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { dirname, join } from 'node:path'
import { fileURLToPath } from 'node:url'

const here = dirname(fileURLToPath(import.meta.url))
const bin = join(here, '../../packages/cli/dist/bin.js')
const COLS = 100
const ROWS = 24

const work = mkdtempSync(join(tmpdir(), 'accord-demo-'))
cpSync(join(here, 'project'), work, { recursive: true })
const git = (...args) => execFileSync('git', args, { cwd: work, stdio: 'ignore' })
git('init', '-q')
git('add', '.')
git('-c', 'user.name=Demo', '-c', 'user.email=demo@example.com', 'commit', '-qm', 'Acme Shop')
git('config', 'user.name', 'Dana (Design)')
git('config', 'user.email', 'dana@example.com')

const env = { ...process.env, ACCORD_LANG: 'en', NO_COLOR: '1' }
const run = (file, args) => {
  const result = spawnSync('node', [file, ...args], { cwd: work, env, encoding: 'utf8' })
  return `${result.stdout}${result.stderr}`
}
const commands = {
  accord: (args) => run(bin, args),
  designer: (args) => run(join(here, 'designer.mjs'), args),
}

const events = []
let clock = 0
const emit = (text, wait = 0) => {
  clock += wait
  events.push([Number(clock.toFixed(3)), 'o', text])
}
const clear = () => emit('\u001b[2J\u001b[H', 0.2)
const caption = (text) => emit(`\u001b[1m${text}\u001b[0m\r\n`, 0.3)
const type = (shown) => {
  emit('$ ', 0.6)
  for (const char of shown) emit(char, 0.035)
  emit('\r\n', 0.35)
}
/** Types the command, runs it for real and prints what it said. `keep` trims long output to its point. */
const command = (name, args, { shown, keep } = {}) => {
  type(shown ?? [name, ...args].join(' '))
  let lines = commands[name](args).replace(/\n+$/, '').split('\n')
  if (keep) lines = lines.filter(keep)
  for (const line of lines) emit(`${line}\r\n`, 0.07)
}
const pause = (seconds) => {
  clock += seconds
}

caption('One register from the Figma file.')
command('accord', ['init', '--figma', 'figma/variables.json'], {
  keep: (line) => !/: nothing$/.test(line),
})
pause(3.5)

clear()
caption('A hard-coded colour, caught before the commit, with the fix.')
command('accord', ['check', 'src/components/Card.tsx'])
pause(4.5)

clear()
caption('The designer makes cards rounder. Design owns radii: it goes through.')
command('designer', ['set', 'Radius/Card', '16'], { shown: 'designer set "Radius/Card" 16' })
command('accord', ['figma', 'propose', '--write'], {
  keep: (line) => !/^\s+(Proposal saved|Decide):/.test(line),
})
const proposal = readdirSync(join(work, '.accord/proposals'))[0].replace(/\.json$/, '')
commands.accord(['apply', '--proposal', proposal, '--option', 'adopt', '--by', 'Dana (Design)'])
pause(4)

clear()
caption('A new shade of blue. Every new colour is a decision: design decides.')
command('designer', ['set', 'Blue/600', '#2a5d7c'], { shown: 'designer set "Blue/600" "#2a5d7c"' })
command('accord', ['figma', 'propose'], { keep: (line) => !/^\s+Save it with/.test(line) })
pause(5)

clear()
caption('A variable deleted in Figma. Deletions never sync silently: a person decides.')
commands.designer(['set', 'Blue/600', '#3c6681'])
command('designer', ['delete', 'Spacing/4'], { shown: 'designer delete "Spacing/4"' })
command('accord', ['figma', 'propose'], { keep: (line) => !/^\s+Save it with/.test(line) })
pause(6)

emit('', 0) // the last scene stays on screen for its pause
rmSync(work, { recursive: true, force: true })

const header = { version: 2, width: COLS, height: ROWS, title: 'decivo Accord' }
process.stdout.write(`${[header, ...events].map((line) => JSON.stringify(line)).join('\n')}\n`)
