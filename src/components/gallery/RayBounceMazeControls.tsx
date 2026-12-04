import { Shuffle } from 'lucide-react'
import { useId, useState } from 'react'
import { adjustRayMazeElement } from '../../utils/rayMazeInteraction'
import { useInterfaceSound } from '../../hooks/useInterfaceSound'
import { useI18n } from '../../i18n/useI18n'
import { cn } from '../../lib/cn'
import { useExhibitParamsStore } from '../../store/gallery/hooks'

export function RayBounceMazeControls({
  variant = 'panel',
}: {
  variant?: 'stage' | 'panel'
}) {
  const { t, locale } = useI18n()
  const elementSelectId = useId()
  const [elementIndex, setElementIndex] = useState(0)
  const elements =
    locale === 'zh'
      ? ['发射器', '反射镜 A', '反射镜 B', '分光器', '棱镜']
      : ['Emitter', 'Mirror A', 'Mirror B', 'Splitter', 'Prism']
  const adjustments = [
    {
      label: locale === 'zh' ? '左移' : 'Move left',
      icon: '←',
      dx: -0.05,
      dy: 0,
      angle: 0,
    },
    {
      label: locale === 'zh' ? '右移' : 'Move right',
      icon: '→',
      dx: 0.05,
      dy: 0,
      angle: 0,
    },
    {
      label: locale === 'zh' ? '上移' : 'Move up',
      icon: '↑',
      dx: 0,
      dy: 0.05,
      angle: 0,
    },
    {
      label: locale === 'zh' ? '下移' : 'Move down',
      icon: '↓',
      dx: 0,
      dy: -0.05,
      angle: 0,
    },
    {
      label: locale === 'zh' ? '逆时针旋转 5°' : 'Rotate counterclockwise 5°',
      icon: '↶',
      dx: 0,
      dy: 0,
      angle: Math.PI / 36,
    },
    {
      label: locale === 'zh' ? '顺时针旋转 5°' : 'Rotate clockwise 5°',
      icon: '↷',
      dx: 0,
      dy: 0,
      angle: -Math.PI / 36,
    },
  ]
  const layoutIndex = useExhibitParamsStore((state) => state.rayMazeLayoutIndex)
  const shuffleLayout = useExhibitParamsStore((state) => state.shuffleRayMazeLayout)
  const playSound = useInterfaceSound()
  const copy = t.gallery.rayMazeInteraction
  const layoutName = copy.layouts[layoutIndex] ?? copy.layouts[0]
  const layoutCount = `${String(layoutIndex + 1).padStart(2, '0')} / 03`

  return (
    <div
      data-ray-maze-controls
      data-ray-maze-layout={String(layoutIndex)}
      className={cn(
        variant === 'panel'
          ? 'border border-[var(--vfx-secondary)]/18 bg-black/22 p-2'
          : 'relative',
      )}
    >
      <button
        type="button"
        data-ray-maze-shuffle
        aria-label={`${copy.shuffleLayout}${layoutCount}`}
        title={`${copy.shuffleLayout} ${layoutCount}`}
        onPointerDown={(event) => event.stopPropagation()}
        onClick={(event) => {
          event.stopPropagation()
          shuffleLayout()
          playSound('toggle')
        }}
        className={cn(
          'group/shuffle flex items-center justify-between gap-3 border font-mono transition-colors',
          variant === 'stage'
            ? 'h-9 border-[var(--vfx-secondary)]/28 bg-black/48 px-2 text-[12px] text-[var(--vfx-secondary)] backdrop-blur-md hover:border-[var(--vfx-secondary)]/62 hover:text-frost'
            : 'min-h-10 w-full border-[var(--vfx-secondary)]/30 bg-[var(--vfx-secondary)]/[0.04] px-3 text-[12px] text-[var(--vfx-secondary)] hover:border-[var(--vfx-secondary)]/62 hover:bg-[var(--vfx-secondary)]/[0.08] hover:text-frost',
        )}
      >
        <span className="flex min-w-0 items-center gap-2">
          <Shuffle
            size={variant === 'stage' ? 9 : 11}
            strokeWidth={1.8}
            className="shrink-0 transition-transform duration-300 group-hover/shuffle:rotate-180"
          />
          <span className="truncate">{copy.shuffleLayout}</span>
        </span>
        <span className="shrink-0 text-[12px] text-[var(--text-tertiary)]">
          {layoutCount}
        </span>
      </button>
      {variant === 'panel' ? (
        <div
          data-ray-maze-layout-name
          className="mt-2 flex items-center justify-between gap-3 px-1 font-mono text-[12px]"
          aria-live="polite"
        >
          <span className="text-[var(--text-secondary)]">{copy.activeTopology}</span>
          <span className="truncate text-[var(--vfx-secondary)]">{layoutName}</span>
        </div>
      ) : null}
      {variant === 'panel' ? (
        <div
          className="mt-3 border-t border-white/10 pt-3"
          data-ray-maze-alternative-controls
        >
          <label
            htmlFor={elementSelectId}
            className="block text-xs text-[var(--text-secondary)]"
          >
            {locale === 'zh' ? '无需拖拽：选择光学元件' : 'Move optics without dragging'}
          </label>
          <select
            id={elementSelectId}
            value={elementIndex}
            onChange={(event) => setElementIndex(Number(event.target.value))}
            className="mt-2 min-h-11 w-full border border-white/20 bg-void px-2 text-sm text-frost"
          >
            {elements.map((label, index) => (
              <option key={label} value={index}>
                {label}
              </option>
            ))}
          </select>
          <div className="mt-2 grid grid-cols-3 gap-2">
            {adjustments.map(({ label, icon, ...adjustment }) => (
              <button
                key={label}
                type="button"
                aria-label={`${elements[elementIndex]}: ${label}`}
                onClick={() => adjustRayMazeElement({ elementIndex, ...adjustment })}
                className="min-h-11 border border-white/15 bg-white/5 text-lg text-frost hover:bg-white/10"
              >
                {icon}
              </button>
            ))}
          </div>
        </div>
      ) : null}
    </div>
  )
}
