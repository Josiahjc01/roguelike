import { existsSync, readFileSync, readdirSync, statSync } from 'node:fs'
import { join, relative } from 'node:path'
import { describe, expect, it } from 'vitest'
import { ENEMIES } from '../src/game/data/enemies'

const ROOT = process.cwd()
const ASSETS = join(ROOT, 'public', 'assets')

/** Intentional non-runtime files kept as art/code contract docs. */
const ALLOWLIST = new Set(['art_code_wiring.json'])

function listFiles(dir: string): string[] {
  const out: string[] = []
  for (const name of readdirSync(dir)) {
    const full = join(dir, name)
    if (statSync(full).isDirectory()) out.push(...listFiles(full))
    else out.push(full)
  }
  return out
}

function bootLoadedRelPaths(): Set<string> {
  const boot = readFileSync(join(ROOT, 'src/game/view/BootScene.ts'), 'utf8')
  const found = new Set<string>()
  for (const m of boot.matchAll(/['"]assets\/([^'"]+)['"]/g)) {
    found.add(m[1])
  }
  for (const enemy of ENEMIES) {
    found.add(`enemies/${enemy.artKey}.png`)
    found.add(`enemies/${enemy.artKey}.json`)
  }
  return found
}

function cssFontRelPaths(): Set<string> {
  const css = readFileSync(join(ROOT, 'src/style.css'), 'utf8')
  const found = new Set<string>()
  for (const m of css.matchAll(/url\(['"]?\/assets\/([^'")]+)['"]?\)/g)) {
    found.add(m[1])
  }
  return found
}

describe('orphan public assets', () => {
  it('every file under public/assets is loaded by BootScene/CSS or allowlisted', () => {
    const allowed = new Set([...bootLoadedRelPaths(), ...cssFontRelPaths(), ...ALLOWLIST])
    const orphans: string[] = []
    for (const full of listFiles(ASSETS)) {
      const rel = relative(ASSETS, full).split('\\').join('/')
      if (!allowed.has(rel)) orphans.push(rel)
    }
    expect(orphans, `unexpected orphans:\n${orphans.join('\n')}`).toEqual([])
  })

  it('does not reintroduce retired Gemini scaffolding or reference plates', () => {
    const banned = [
      'bg/book.png',
      'bg/plates',
      'ui/castle.png',
      'ui/castle.json',
      'ui/chrome_parch_fill.png',
      'ui/chrome_rivet_corner.png',
      'ui/gemini_npcs.png',
      'ui/gemini_npcs.json',
      'ui/gemini_props.png',
      'ui/gemini_props.json',
      'gemini_manifest.json',
    ]
    for (const rel of banned) {
      expect(existsSync(join(ASSETS, rel)), rel).toBe(false)
    }
  })
})
