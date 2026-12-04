import { Component, Fragment, type ReactNode } from 'react'
import { getTranslations } from '../../i18n/useI18n'
import { disable3D } from '../../utils/graphicsRuntime'
import { isResourceLoadError } from '../../utils/recovery'

export class RootErrorBoundary extends Component<
  { children: ReactNode },
  { error: Error | null; recoveryKey: number }
> {
  state = { error: null as Error | null, recoveryKey: 0 }
  static getDerivedStateFromError(error: Error) {
    return { error }
  }
  private retryRender = () => {
    if (isResourceLoadError(this.state.error)) {
      window.location.reload()
      return
    }
    this.setState((state) => ({ error: null, recoveryKey: state.recoveryKey + 1 }))
  }
  private continueWithout3D = () => {
    disable3D('render-error')
    this.setState((state) => ({ error: null, recoveryKey: state.recoveryKey + 1 }))
  }
  render() {
    if (!this.state.error)
      return <Fragment key={this.state.recoveryKey}>{this.props.children}</Fragment>
    const copy = getTranslations().recovery
    const resource = isResourceLoadError(this.state.error)
    return (
      <main
        data-app-error-fallback
        role="alert"
        className="grid min-h-screen place-items-center bg-void p-6 text-frost"
      >
        <div className="w-full max-w-lg space-y-5 border border-white/15 bg-carbon p-6">
          <h1 className="text-2xl">
            {copy.rootTitle}
          </h1>
          <p className="text-sm leading-7 text-mist">
            {resource ? copy.rootResource : copy.rootRender}
          </p>
          <div className="flex flex-wrap gap-3">
            <button
              type="button"
              data-root-error-retry
              onClick={this.retryRender}
              className="min-h-11 border border-signal/40 px-4 text-sm"
            >
              {resource ? copy.reload : copy.rootRetry}
            </button>
            <button
              type="button"
              data-root-error-disable-3d
              onClick={this.continueWithout3D}
              className="min-h-11 border border-white/20 px-4 text-sm"
            >
              {copy.disable3d}
            </button>
          </div>
        </div>
      </main>
    )
  }
}
