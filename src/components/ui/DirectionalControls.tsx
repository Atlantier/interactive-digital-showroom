import { useI18n } from '../../i18n/useI18n'

export function DirectionalControls({
  label,
  onMove,
}: {
  label: string
  onMove: (dx: number, dy: number) => void
}) {
  const { locale } = useI18n()
  const directions = [
    { dx: -1, dy: 0, icon: '←', label: locale === 'zh' ? '左移' : 'Move left' },
    { dx: 1, dy: 0, icon: '→', label: locale === 'zh' ? '右移' : 'Move right' },
    { dx: 0, dy: -1, icon: '↑', label: locale === 'zh' ? '上移' : 'Move up' },
    { dx: 0, dy: 1, icon: '↓', label: locale === 'zh' ? '下移' : 'Move down' },
  ]
  return (
    <fieldset className="flex flex-wrap items-center gap-2" data-directional-controls>
      <legend className="mb-2 text-xs text-[var(--text-secondary)]">{label}</legend>
      {directions.map((direction) => (
        <button
          type="button"
          key={direction.label}
          aria-label={`${label}: ${direction.label}`}
          onClick={() => onMove(direction.dx * 24, direction.dy * 24)}
          className="grid min-h-11 min-w-11 place-items-center border border-white/20 bg-white/5 text-lg text-frost hover:bg-white/10"
        >
          {direction.icon}
        </button>
      ))}
    </fieldset>
  )
}
