import { spawnSync } from 'node:child_process'
import { randomBytes } from 'node:crypto'
import { mkdirSync, mkdtempSync, rmSync, rmdirSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { fileURLToPath } from 'node:url'
import { describe, expect, it } from 'vitest'

const checker = fileURLToPath(new URL('../../scripts/bundle-budget-check.mjs', import.meta.url))

function checkFixture({
  base = './',
  oversized = false,
  missing,
}: {
  base?: string
  oversized?: boolean
  missing?: 'entry' | 'static-file' | 'stylesheet' | 'manifest'
}) {
  const dir = mkdtempSync(join(tmpdir(), 'showroom-budget-'))
  const manifest = {
    'index.html': {
      file: 'assets/main.js',
      isEntry: true,
      imports: ['first', 'shared'],
      css: ['assets/main.css'],
    },
    first: { file: 'assets/first.js', imports: ['shared'] },
    shared: { file: 'assets/shared.js' },
  }
  const files = {
    'index.html':
      (missing === 'entry' ? '' : `<script src='${base}assets/main.js?v=2' type='module'></script>`) +
      (missing === 'stylesheet' ? '' : `<link href="${base}assets/main.css" rel="stylesheet">`),
    '.vite/manifest.json': JSON.stringify(manifest),
    'assets/main.js': oversized ? randomBytes(110 * 1024) : 'console.log("showroom")',
    'assets/first.js': 'export const first = 1',
    'assets/shared.js': 'export const shared = 1',
    'assets/main.css': 'body{color:white}',
  }
  try {
    mkdirSync(join(dir, '.vite'))
    mkdirSync(join(dir, 'assets'))
    for (const [file, contents] of Object.entries(files)) {
      if (missing === 'manifest' && file === '.vite/manifest.json') continue
      if (missing === 'static-file' && file === 'assets/shared.js') continue
      writeFileSync(join(dir, file), contents)
    }
    return spawnSync(process.execPath, [checker, dir], { encoding: 'utf8' })
  } finally {
    for (const file of Object.keys(files)) rmSync(join(dir, file), { force: true })
    rmdirSync(join(dir, '.vite'))
    rmdirSync(join(dir, 'assets'))
    rmdirSync(dir)
  }
}

describe('production bundle budgets', () => {
  it.each(['./', '/interactive-digital-showroom/'])('measures the build at base %s', (base) => {
    const result = checkFixture({ base })
    expect(result.stderr).toBe('')
    expect(result.status).toBe(0)
    expect(result.stdout).toMatch(/Entry JS: 0\.0 KB gzip \| Initial JS: 0\.1 KB gzip/)
  })

  it.each([
    ['entry', 'does not reference the manifest entry'],
    ['static-file', 'shared.js'],
    ['stylesheet', 'Missing initial stylesheet'],
    ['manifest', 'manifest.json'],
  ] as const)('rejects a missing %s', (missing, reason) => {
    const result = checkFixture({ missing })
    expect(result.status).toBe(1)
    expect(result.stderr).toContain(reason)
  })

  it('rejects an oversized entry at an absolute base', () => {
    const result = checkFixture({ base: '/interactive-digital-showroom/', oversized: true })
    expect(result.status).toBe(1)
    expect(result.stderr).toContain('Bundle budget exceeded: entry')
  })
})
