import { readFileSync, readdirSync, statSync } from 'node:fs'
import { join } from 'node:path'
import { gzipSync } from 'node:zlib'

const distDir = process.argv[2] ?? 'dist'
const budgets = { entry: 100, initial: 500, css: 35, fonts: 80 }

function readAsset(file) {
  const contents = readFileSync(join(distDir, file))
  if (contents.length === 0) throw new Error('Empty build asset ' + file)
  return contents
}

function gzipTotal(files) {
  return [...files].reduce((total, file) => total + gzipSync(readAsset(file)).byteLength, 0) / 1024
}

function getHtmlAssets(html, tag, kind, type, attribute) {
  const assets = new Set()
  for (const [markup] of html.matchAll(new RegExp('<' + tag + '\\b[^>]*>', 'gi'))) {
    const attributes = Object.fromEntries(
      [...markup.matchAll(/\s([\w-]+)\s*=\s*["']([^"']*)["']/g)]
        .map(([, name, value]) => [name.toLowerCase(), value]),
    )
    if (attributes[kind] === type && attributes[attribute]) {
      assets.add(new URL(attributes[attribute], 'https://showroom.invalid/').pathname)
    }
  }
  return assets
}

function measureBuild() {
  const manifest = JSON.parse(readAsset('.vite/manifest.json').toString('utf8'))
  const html = readAsset('index.html').toString('utf8')
  const entry = manifest['index.html']
  if (!entry?.isEntry || !entry.file?.endsWith('.js')) {
    throw new Error('Missing index.html JavaScript entry in Vite manifest')
  }
  const modules = getHtmlAssets(html, 'script', 'type', 'module', 'src')
  if (![...modules].some((path) => path.endsWith('/' + entry.file))) {
    throw new Error('index.html does not reference the manifest entry ' + entry.file)
  }

  const visited = new Set()
  const initial = new Set()
  const css = new Set()
  const assets = new Set()
  const pending = ['index.html']
  for (const id of pending) {
    if (visited.has(id)) continue
    visited.add(id)
    const chunk = manifest[id]
    if (!chunk?.file?.endsWith('.js')) {
      throw new Error('Missing static JavaScript chunk in Vite manifest: ' + id)
    }
    initial.add(chunk.file)
    for (const file of chunk.css ?? []) css.add(file)
    for (const file of chunk.assets ?? []) assets.add(file)
    pending.push(...(chunk.imports ?? []))
  }
  const stylesheets = getHtmlAssets(html, 'link', 'rel', 'stylesheet', 'href')
  if (css.size === 0 || stylesheets.size === 0) {
    throw new Error('Missing initial stylesheet')
  }
  for (const file of css) {
    if (![...stylesheets].some((path) => path.endsWith('/' + file))) {
      throw new Error('index.html does not reference the manifest stylesheet ' + file)
    }
  }
  for (const file of assets) readAsset(file)

  const fonts = readdirSync(join(distDir, 'assets'), { recursive: true, withFileTypes: true })
    .filter((item) => item.isFile() && /\.(woff2?|ttf|otf)$/i.test(item.name))
    .reduce((total, item) => total + statSync(join(item.parentPath, item.name)).size, 0) / 1024

  return { entry: gzipTotal([entry.file]), initial: gzipTotal(initial), css: gzipTotal(css), fonts }
}

try {
  const { entry, initial, css, fonts } = measureBuild()
  console.log(
    [
      'Entry JS: ' + entry.toFixed(1) + ' KB gzip',
      'Initial JS: ' + initial.toFixed(1) + ' KB gzip',
      'CSS: ' + css.toFixed(1) + ' KB gzip',
      'Fonts: ' + fonts.toFixed(1) + ' KB',
    ].join(' | '),
  )

  for (const [key, size] of Object.entries({ entry, initial, css, fonts })) {
    if (size <= budgets[key]) continue
    console.error('Bundle budget exceeded: ' + key + ' ' + size.toFixed(1) + ' KB > ' + budgets[key] + ' KB')
    process.exitCode = 1
  }
} catch (error) {
  console.error('Cannot verify bundle budget: ' + error.message)
  process.exitCode = 1
}
