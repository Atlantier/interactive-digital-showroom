import { execFileSync } from 'node:child_process'
import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'
import tailwindcss from '@tailwindcss/vite'
import { SHOWROOM_CONTACT_EMAIL, SITE_METADATA } from './src/data/siteMetadata.ts'

const escapeHtml = (value: string) =>
  value
    .replaceAll('&', '&amp;')
    .replaceAll('"', '&quot;')
    .replaceAll('<', '&lt;')
    .replaceAll('>', '&gt;')

function readBuildVersion() {
  try {
    const git = (args: string[]) =>
      execFileSync('git', args, { encoding: 'utf8', stdio: ['ignore', 'pipe', 'ignore'] }).trim()
    return { commit: git(['rev-parse', 'HEAD']), dirty: git(['status', '--porcelain']).length > 0 }
  } catch {
    return { commit: null, dirty: null }
  }
}

export default defineConfig({
  base: './',
  plugins: [
    react(),
    tailwindcss(),
    {
      name: 'showroom-build-version',
      apply: 'build',
      generateBundle() {
        this.emitFile({
          type: 'asset',
          fileName: 'version.json',
          source: JSON.stringify(readBuildVersion()),
        })
      },
    },
    {
      name: 'showroom-metadata',
      transformIndexHtml: {
        order: 'pre',
        handler: (html) =>
          html
            .replaceAll('__SHOWROOM_TITLE__', escapeHtml(SITE_METADATA.en.title))
            .replaceAll(
              '__SHOWROOM_DESCRIPTION__',
              escapeHtml(SITE_METADATA.en.description),
            )
            .replaceAll('__SHOWROOM_CONTACT_EMAIL__', escapeHtml(SHOWROOM_CONTACT_EMAIL)),
      },
    },
  ],
  server: {
    host: '127.0.0.1',
    port: 5173,
  },
  build: {
    outDir: process.env.SHOWROOM_PREVIEW_DIRECTORY ?? 'dist',
    manifest: true,
    chunkSizeWarningLimit: 800,
    rolldownOptions: {
      output: {
        codeSplitting: {
          groups: [
            {
              name: 'three',
              test: /node_modules[\\/](three|three-stdlib|three-mesh-bvh)[\\/]/,
            },
            {
              name: 'react-three',
              test: /node_modules[\\/](?!@react-three[\\/]drei[\\/]web[\\/]View\.)(@react-three|postprocessing|n8ao)[\\/]/,
            },
            {
              name: 'react-runtime',
              test: /node_modules[\\/](react|react-dom|scheduler|zustand|framer-motion|motion-dom|motion-utils)[\\/]/,
            },
            {
              name: 'translation-resilience',
              test: /node_modules[\\/]translation-resilience[\\/]|src[\\/]components[\\/]layout[\\/]RootErrorBoundary\.tsx/,
            },
          ],
        },
      },
    },
  },
})
