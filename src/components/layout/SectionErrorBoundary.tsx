import { Component, Fragment, type ReactNode } from 'react'
import { useI18n } from '../../i18n/useI18n'
import { isGraphicsInitializationError, isResourceLoadError } from '../../utils/recovery'
import { disable3D } from '../../utils/graphicsRuntime'
import { OverlayDialog } from '../ui/OverlayDialog'

function RecoveryPanel({
  resource,
  graphics,
  retry,
  dismiss,
  overlay,
}: {
  resource: boolean
  graphics: boolean
  retry: () => void
  dismiss: () => void
  overlay: boolean
}) {
  const { t } = useI18n()
  const copy = t.recovery
  const title = copy.sectionTitle
  const body = (
    <div
      data-section-error-fallback
      role="alert"
      className="space-y-4 text-sm leading-6 text-frost"
    >
      <p>
        {resource ? copy.sectionResource : graphics ? copy.sectionGraphics : copy.sectionRender}
      </p>
      <button
        type="button"
        data-section-error-retry
        onClick={retry}
        className="min-h-11 border border-signal/40 px-4"
      >
        {resource ? copy.reload : copy.sectionRetry}
      </button>
      {graphics ? (
        <button
          type="button"
          data-section-error-disable-3d
          onClick={() => {
            disable3D('render-error')
            retry()
          }}
          className="ml-2 min-h-11 border border-white/25 px-4"
        >
          {copy.disable3d}
        </button>
      ) : null}
    </div>
  )
  return overlay ? (
    <OverlayDialog title={title} titleId="section-recovery-title" onClose={dismiss}>
      {body}
    </OverlayDialog>
  ) : (
    <section className="mx-auto my-8 max-w-3xl border border-white/15 bg-carbon p-6">
      <h2 className="mb-4 text-xl text-frost">{title}</h2>
      {body}
    </section>
  )
}

export class SectionErrorBoundary extends Component<
  {
    children: ReactNode
    resetKey?: string | null
    onDismiss?: () => void
    onError?: () => void
  },
  { error: Error | null; key: number }
> {
  state = { error: null as Error | null, key: 0 }
  static getDerivedStateFromError(error: Error) {
    return { error }
  }
  componentDidCatch() {
    this.props.onError?.()
  }
  componentDidUpdate(
    previous: Readonly<{ children: ReactNode; resetKey?: string | null }>,
  ) {
    if (previous.resetKey !== this.props.resetKey && this.state.error)
      this.setState({ error: null })
  }
  private retry = () => {
    if (isResourceLoadError(this.state.error)) {
      window.location.reload()
      return
    }
    this.setState((state) => ({ error: null, key: state.key + 1 }))
  }
  render() {
    if (this.state.error)
      return (
        <RecoveryPanel
          resource={isResourceLoadError(this.state.error)}
          graphics={isGraphicsInitializationError(this.state.error)}
          retry={this.retry}
          dismiss={() => {
            this.props.onDismiss?.()
            this.setState({ error: null })
          }}
          overlay={Boolean(this.props.onDismiss)}
        />
      )
    return <Fragment key={this.state.key}>{this.props.children}</Fragment>
  }
}
