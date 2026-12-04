import { SectionErrorBoundary } from './SectionErrorBoundary'
import { useI18n } from '../../i18n/useI18n'
import {
  Suspense,
  useCallback,
  useEffect,
  useLayoutEffect,
  useRef,
  useState,
  type CSSProperties,
  type ReactNode,
} from 'react'
import { cn } from '../../lib/cn'

interface DeferredSectionProps {
  children: ReactNode
  className?: string
  minHeight?: CSSProperties['minHeight']
  onReady?: (ready: boolean) => void
  onError?: () => void
  rootMargin?: string
  sectionId?: string
}

function SectionCommit({ children, onCommit }: {
  children: ReactNode
  onCommit: (ready: boolean) => void
}) {
  useLayoutEffect(() => {
    onCommit(true)
    return () => onCommit(false)
  }, [onCommit])
  return children
}

export function DeferredSection({
  children,
  className,
  minHeight = '720px',
  onReady,
  onError,
  rootMargin = '600px 0px',
  sectionId,
}: DeferredSectionProps) {
  const { t } = useI18n()
  const hostRef = useRef<HTMLDivElement>(null)
  const [activated, setActivated] = useState(false)
  const [ready, setReady] = useState(false)

  const commit = useCallback((mounted: boolean) => {
    setReady(mounted)
    onReady?.(mounted)
  }, [onReady])
  const activate = useCallback(() => {
    setActivated(true)
  }, [])

  useEffect(() => {
    if (activated) return
    const host = hostRef.current
    if (!host) return

    if (sectionId && window.location.hash === `#${sectionId}`) {
      activate()
      return
    }

    const observer = new IntersectionObserver(
      ([entry]) => {
        if (!entry.isIntersecting) return
        activate()
        observer.disconnect()
      },
      {
        rootMargin,
        threshold: 0.01,
      },
    )
    observer.observe(host)

    const handleHashChange = () => {
      if (sectionId && window.location.hash === `#${sectionId}`) {
        activate()
      }
    }
    window.addEventListener('hashchange', handleHashChange)
    window.addEventListener('popstate', handleHashChange)

    return () => {
      observer.disconnect()
      window.removeEventListener('hashchange', handleHashChange)
      window.removeEventListener('popstate', handleHashChange)
    }
  }, [activate, activated, rootMargin, sectionId])

  return (
    <div
      ref={hostRef}
      id={sectionId}
      data-deferred-section={sectionId ?? 'content'}
      data-deferred-activated={activated ? 'true' : 'false'}
      data-deferred-ready={ready ? 'true' : 'false'}
      style={{ minHeight }}
      className={cn('relative', !ready && 'deferred-section-placeholder', className)}
    >
      {activated ? (
        <SectionErrorBoundary onError={onError}>
          <Suspense
            fallback={
              <p role="status" className="p-6 text-sm text-mist">
                {t.common.loading}
              </p>
            }
          >
            <SectionCommit onCommit={commit}>{children}</SectionCommit>
          </Suspense>
        </SectionErrorBoundary>
      ) : null}
    </div>
  )
}
