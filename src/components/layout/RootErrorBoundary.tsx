import {
  Component,
  Fragment,
  type ErrorInfo,
  type ReactNode,
} from 'react'
import { MonitorOff, RefreshCw } from 'lucide-react'
import { useI18nStore } from '../../i18n/useI18n'
import { disable3D } from '../../utils/graphicsRuntime'

interface RootErrorBoundaryState {
  failed: boolean
  recoveryKey: number
  persistenceFailed: boolean
}

export class RootErrorBoundary extends Component<
  { children: ReactNode },
  RootErrorBoundaryState
> {
  state: RootErrorBoundaryState = {
    failed: false,
    recoveryKey: 0,
    persistenceFailed: false,
  }

  static getDerivedStateFromError(): Partial<RootErrorBoundaryState> {
    return { failed: true, persistenceFailed: false }
  }

  componentDidCatch(error: Error, info: ErrorInfo) {
    console.error('Showroom render recovery activated.', error, info)
  }

  private retryRender = () => {
    this.setState((state) => ({
      failed: false,
      recoveryKey: state.recoveryKey + 1,
      persistenceFailed: false,
    }))
  }

  private continueWithout3D = () => {
    if (!disable3D('render-error')) {
      this.setState({ persistenceFailed: true })
      return
    }
    window.location.reload()
  }

  render() {
    if (this.state.failed) {
      const chinese = useI18nStore.getState().locale === 'zh'
      const copy = chinese
        ? {
            eyebrow: '渲染恢复',
            title: '展厅需要重新建立一帧。',
            description:
              '浏览器翻译或临时脚本冲突中断了渲染。你可以重试当前画面，或关闭 3D 后继续浏览全部文字与技术档案。',
            retry: '重试渲染',
            disable3d: '关闭 3D 并继续浏览',
            persistenceFailed:
              '浏览器阻止了会话存储，无法记住静态模式。请允许站点存储后重试。',
          }
        : {
            eyebrow: 'RENDER RECOVERY',
            title: 'The showroom needs a fresh frame.',
            description:
              'Browser translation or a temporary script conflict interrupted rendering. Retry this view, or continue browsing all text and technical files without 3D.',
            retry: 'Retry rendering',
            disable3d: 'Disable 3D and continue',
            persistenceFailed:
              'The browser blocked session storage, so static mode could not be remembered. Allow site storage and try again.',
          }

      return (
        <main
          data-app-error-fallback
          role="alert"
          aria-live="assertive"
          className="grid min-h-screen place-items-center bg-void px-6 text-frost"
        >
          <div className="w-full max-w-lg border border-white/12 bg-carbon/95 p-6">
            <span className="grid size-10 place-items-center border border-signal/25 bg-signal/[0.08] text-signal">
              <MonitorOff size={17} strokeWidth={1.6} />
            </span>
            <p className="mt-5 font-mono text-[10px] tracking-[0.16em] text-signal">
              {copy.eyebrow}
            </p>
            <h1 className="mt-4 text-2xl">{copy.title}</h1>
            <p className="mt-3 text-sm leading-6 text-mist">
              {copy.description}
            </p>
            {this.state.persistenceFailed ? (
              <p
                role="status"
                className="mt-4 border border-amber/25 bg-amber/[0.06] p-3 text-[12px] leading-5 text-amber"
              >
                {copy.persistenceFailed}
              </p>
            ) : null}
            <div className="mt-6 grid gap-2 sm:grid-cols-2">
              <button
                type="button"
                data-root-error-retry
                onClick={this.retryRender}
                className="flex h-10 items-center justify-center gap-2 border border-signal/40 bg-signal/10 px-4 font-mono text-[11px] text-frost transition-colors hover:bg-signal/15"
              >
                <RefreshCw size={13} strokeWidth={1.7} />
                {copy.retry}
              </button>
              <button
                type="button"
                data-root-error-disable-3d
                onClick={this.continueWithout3D}
                className="flex h-10 items-center justify-center gap-2 border border-white/14 bg-white/[0.035] px-4 font-mono text-[11px] text-mist transition-colors hover:border-white/28 hover:text-frost"
              >
                <MonitorOff size={13} strokeWidth={1.7} />
                {copy.disable3d}
              </button>
            </div>
          </div>
        </main>
      )
    }

    return (
      <Fragment key={this.state.recoveryKey}>
        {this.props.children}
      </Fragment>
    )
  }
}
