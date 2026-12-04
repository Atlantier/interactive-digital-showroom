import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import { installTranslationResilience } from 'translation-resilience'
import 'lenis/dist/lenis.css'
import App from './App'
import { RootErrorBoundary } from './components/layout/RootErrorBoundary'
import './styles/index.css'
import './styles/fonts.css'

installTranslationResilience()

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <RootErrorBoundary>
      <App />
    </RootErrorBoundary>
  </StrictMode>,
)

import './styles/interaction.css'
