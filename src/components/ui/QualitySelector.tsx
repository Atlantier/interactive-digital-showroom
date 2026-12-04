import { useId } from 'react'
import { useAppStore } from '../../store/useAppStore'
import { useI18n } from '../../i18n/useI18n'

export function QualitySelector() {
  const id = useId()
  const mode = useAppStore((state) => state.qualityMode)
  const setMode = useAppStore((state) => state.setQualityMode)
  const { locale } = useI18n()
  return (
    <div className="flex items-center justify-between gap-3 border-t border-white/10 py-3">
      <label htmlFor={id} className="text-xs text-mist">
        {locale === 'zh' ? '图形画质' : 'Graphics quality'}
      </label>
      <select
        id={id}
        value={mode}
        onChange={(event) => {
          const value = event.target.value
          if (value === 'auto' || value === 'high' || value === 'medium') setMode(value)
        }}
        className="min-h-11 max-w-[60%] border border-white/15 bg-[#050a0f] px-2 text-sm text-frost"
      >
        <option value="auto">{locale === 'zh' ? '自动' : 'Automatic'}</option>
        <option value="high">{locale === 'zh' ? '完整效果' : 'Full detail'}</option>
        <option value="medium">{locale === 'zh' ? '流畅' : 'Balanced'}</option>
      </select>
    </div>
  )
}
