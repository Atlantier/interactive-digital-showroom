import { useEffect, useId, useState } from 'react'
import { RotateCcw } from 'lucide-react'
import type { ExhibitControlSpec } from '../../store/gallery/catalog'
import { formatTranslation, useI18n } from '../../i18n/useI18n'
import { isComposingKey } from '../../utils/recovery'

export function ParameterControl({
  control,
  value,
  initial,
  label,
  onChange,
}: {
  control: ExhibitControlSpec
  value: number
  initial: number
  label: string
  onChange: (value: number) => void
}) {
  const id = useId()
  const { t } = useI18n()
  const precision = Math.min(4, String(control.step).split('.')[1]?.length ?? 0)
  const [draft, setDraft] = useState(value.toFixed(precision))
  useEffect(() => setDraft(value.toFixed(precision)), [value, precision])
  const commit = () => {
    if (!draft.trim() || !Number.isFinite(Number(draft))) {
      setDraft(value.toFixed(precision))
      return
    }
    const stepped =
      control.min +
      Math.round((Number(draft) - control.min) / control.step) * control.step
    const next = Math.max(control.min, Math.min(control.max, stepped))
    onChange(Number(next.toFixed(precision)))
    setDraft(next.toFixed(precision))
  }
  return (
    <div
      data-darkroom-control={control.key}
      data-darkroom-value={value.toFixed(control.step < 1 ? 2 : 0)}
      data-parameter-editor
    >
      <div className="flex flex-wrap items-center justify-between gap-2">
        <label htmlFor={id} className="text-sm text-frost">
          {label}
          <span className="ml-2 font-mono text-xs text-mist">{control.symbol}</span>
        </label>
        <div className="flex items-center gap-1">
          <input
            id={id}
            type="number"
            inputMode="decimal"
            data-param-number={control.key}
            value={draft}
            min={control.min}
            max={control.max}
            step={control.step}
            onChange={(event) => setDraft(event.target.value)}
            onBlur={commit}
            onKeyDown={(event) => {
              if (isComposingKey(event.nativeEvent)) return
              if (event.key === 'Enter') {
                event.preventDefault()
                event.currentTarget.blur()
              }
              if (event.key === 'Escape') {
                event.preventDefault()
                event.stopPropagation()
                setDraft(value.toFixed(precision))
              }
            }}
            className="h-11 w-24 min-w-0 border border-white/15 bg-black/25 px-2 font-mono text-base tabular-nums text-[var(--vfx-secondary)]"
          />
          {control.unit ? (
            <span className="text-xs text-mist">{control.unit}</span>
          ) : null}
          <button
            type="button"
            data-reset-param={control.key}
            onClick={() => onChange(initial)}
            aria-label={formatTranslation(t.common.resetControl, { label })}
            className="grid size-11 place-items-center text-mist hover:text-frost"
          >
            <RotateCcw size={14} />
          </button>
        </div>
      </div>
      <input
        type="range"
        data-darkroom-param={control.key}
        aria-label={label}
        aria-valuetext={`${value.toFixed(precision)} ${control.unit ?? ''}`}
        min={control.min}
        max={control.max}
        step={control.step}
        value={value}
        onChange={(event) => onChange(Number(event.target.value))}
        className="darkroom-range mt-2 w-full"
        style={
          {
            '--range-progress': `${((value - control.min) / (control.max - control.min)) * 100}%`,
          } as React.CSSProperties
        }
      />
    </div>
  )
}
