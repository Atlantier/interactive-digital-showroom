import { cloneElement, useId, type ReactElement, type ButtonHTMLAttributes } from 'react'

export function Tooltip({
  label,
  children,
}: {
  label: string
  children: ReactElement<ButtonHTMLAttributes<HTMLButtonElement>>
}) {
  const id = useId()
  return (
    <span className="interface-tooltip relative inline-flex">
      {cloneElement(children, {
        'aria-describedby': [children.props['aria-describedby'], id]
          .filter(Boolean)
          .join(' '),
      })}
      <span
        id={id}
        role="tooltip"
        className="interface-tooltip-label pointer-events-none absolute right-0 top-full z-[260] mt-2 w-max max-w-[220px] border border-white/20 bg-[#050a0f] px-3 py-2 text-xs leading-5 text-frost opacity-0"
      >
        {label}
      </span>
    </span>
  )
}
