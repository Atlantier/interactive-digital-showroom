import { isComposingKey } from '../../utils/recovery'
import { notifyUser } from '../../utils/notifications'
import { AnimatePresence, motion, useReducedMotion } from 'framer-motion'
import {
  ArrowDown,
  ArrowUp,
  Check,
  ChevronRight,
  Clapperboard,
  Command,
  Copy,
  Download,
  Gauge,
  Hash,
  Palette,
  Search,
  Sparkles,
  X,
  type LucideIcon,
} from 'lucide-react'
import {
  useCallback,
  useDeferredValue,
  useEffect,
  useMemo,
  useRef,
  useState,
  type KeyboardEvent as ReactKeyboardEvent,
} from 'react'
import { createPortal } from 'react-dom'
import {
  ACCENT_THEMES,
  GRAVITY_MODES,
} from '../../data/preferences'
import {
  SHOWROOM_SECTIONS,
  type SectionId,
} from '../../data/sections'
import { VFX_PRESETS } from '../../data/vfxPresets'
import { SHOWROOM_CONTACT_EMAIL } from '../../data/siteMetadata'
import { useBackgroundInert } from '../../hooks/useBackgroundInert'
import { useFocusTrap } from '../../hooks/useFocusTrap'
import { useInterfaceSound } from '../../hooks/useInterfaceSound'
import { hasHigherModalLayer, MODAL_LEVEL, useModalLayer } from '../../hooks/useModalLayer'
import { useScrollLock } from '../../hooks/useScrollLock'
import {
  formatTranslation,
  useI18n,
  type TranslationDictionary,
} from '../../i18n/useI18n'
import { cn } from '../../lib/cn'
import { useGalleryUiStore } from '../../store/gallery/hooks'
import { useAppStore } from '../../store/useAppStore'
import { navigateToSection } from '../../utils/sectionNavigation'
import { useSmoothScroll } from '../layout/SmoothScroll'

type CommandGroup =
  | 'showcase'
  | 'sections'
  | 'gravity'
  | 'vfx'
  | 'accent'
  | 'tools'

interface PaletteCommand {
  id: string
  group: CommandGroup
  title: string
  subtitle: string
  keywords: readonly string[]
  icon: LucideIcon
  swatch?: string
  active?: boolean
  run: () => void | Promise<void>
}

const GROUP_ORDER: readonly CommandGroup[] = [
  'showcase',
  'sections',
  'gravity',
  'vfx',
  'accent',
  'tools',
]

function normalizeSearch(value: string) {
  return value.toLocaleLowerCase().replace(/\s+/g, '')
}

function fuzzyScore(query: string, command: PaletteCommand) {
  const needle = normalizeSearch(query)
  if (!needle) return 1

  const title = normalizeSearch(command.title)
  const haystack = normalizeSearch(
    [
      command.title,
      command.subtitle,
      command.group,
      ...command.keywords,
    ].join(' '),
  )

  if (title === needle) return 1_000
  if (title.startsWith(needle)) return 850 - title.length
  if (title.includes(needle)) return 720 - title.indexOf(needle)
  if (haystack.includes(needle)) return 560 - haystack.indexOf(needle)

  let queryIndex = 0
  let previousMatch = -1
  let gapPenalty = 0
  for (let index = 0; index < title.length; index += 1) {
    if (title[index] !== needle[queryIndex]) continue
    if (previousMatch >= 0) gapPenalty += index - previousMatch - 1
    previousMatch = index
    queryIndex += 1
    if (queryIndex === needle.length) {
      return Math.max(1, 420 - gapPenalty)
    }
  }

  return 0
}

async function copyText(value: string) {
  if (navigator.clipboard?.writeText) {
    try {
      await navigator.clipboard.writeText(value)
      return
    } catch {
      // Fall through to the legacy selection path when permissions reject it.
    }
  }

  const textarea = document.createElement('textarea')
  textarea.value = value
  textarea.setAttribute('readonly', '')
  textarea.style.position = 'fixed'
  textarea.style.opacity = '0'
  document.body.appendChild(textarea)
  textarea.select()
  const copied = document.execCommand('copy')
  textarea.remove()
  if (!copied) throw new Error('Clipboard unavailable')
}

function downloadResumeJson(
  resume: TranslationDictionary['command']['resume'],
) {
  const state = useAppStore.getState()
  const payload = {
    schema: 'node01.resume.v1',
    generatedAt: new Date().toISOString(),
    profile: {
      name: 'NODE/01',
      role: resume.role,
      email: SHOWROOM_CONTACT_EMAIL,
      location: resume.location,
    },
    capabilities: resume.capabilities,
    preferences: {
      accentTheme: state.accentTheme,
      vfxPreset: state.vfxPreset,
      gravityMode: state.gravityMode,
    },
    links: {
      showroom: window.location.href,
    },
  }
  const blob = new Blob([JSON.stringify(payload, null, 2)], {
    type: 'application/json',
  })
  const url = URL.createObjectURL(blob)
  const anchor = document.createElement('a')
  anchor.href = url
  anchor.download = 'node01-resume.json'
  document.body.appendChild(anchor)
  anchor.click()
  anchor.remove()
  window.setTimeout(() => URL.revokeObjectURL(url), 0)
}

export function CommandPalette() {
  const { t } = useI18n()
  const open = useAppStore((state) => state.commandPaletteOpen)
  const setOpen = useAppStore((state) => state.setCommandPaletteOpen)
  const activeSection = useAppStore((state) => state.activeSection)
  const accentTheme = useAppStore((state) => state.accentTheme)
  const vfxPreset = useAppStore((state) => state.vfxPreset)
  const gravityMode = useAppStore((state) => state.gravityMode)
  const setAccentTheme = useAppStore((state) => state.setAccentTheme)
  const setVfxPreset = useAppStore((state) => state.setVfxPreset)
  const setGravityMode = useAppStore((state) => state.setGravityMode)
  const opticalTourActive = useGalleryUiStore(
    (state) => state.isTourActive,
  )
  const startOpticalTour = useGalleryUiStore(
    (state) => state.startOpticalTour,
  )
  const toggleOpticalTourPaused = useGalleryUiStore(
    (state) => state.toggleOpticalTourPaused,
  )
  const lenis = useSmoothScroll()
  const playSound = useInterfaceSound()
  const reducedMotion = useReducedMotion()
  const dialogRef = useRef<HTMLDivElement>(null)
  const inputRef = useRef<HTMLInputElement>(null)
  const executingRef = useRef(false)
  const [query, setQuery] = useState('')
  const deferredQuery = useDeferredValue(query)
  const [activeIndex, setActiveIndex] = useState(0)
  const isTopLayer = useModalLayer(open, MODAL_LEVEL.command)
  useFocusTrap(dialogRef, open, {
    enabled: isTopLayer,
    initialFocusRef: inputRef,
  })
  useScrollLock(open, lenis)
  useBackgroundInert(open)

  const showNotice = useCallback((message: string) => { notifyUser(message) }, [])

  const navigateToSectionCommand = useCallback(
    (id: SectionId) => {
      navigateToSection(id, { lenis })
    },
    [lenis],
  )

  const commands = useMemo<PaletteCommand[]>(() => {
    const sectionCommands = SHOWROOM_SECTIONS.map((section) => ({
      id: `section-${section.id}`,
      group: 'sections' as const,
      title: formatTranslation(t.command.titles.section, {
        label: t.nav.sections[section.id],
      }),
      subtitle: `#${section.id}`,
      keywords: [
        section.id,
        t.nav.sections[section.id],
        'navigate',
        'jump',
      ],
      icon: Hash,
      active: activeSection === section.id,
      run: () => navigateToSectionCommand(section.id),
    }))

    const gravityCommands = GRAVITY_MODES.map((mode) => ({
      id: `gravity-${mode.id}`,
      group: 'gravity' as const,
      title: formatTranslation(t.command.titles.gravity, {
        label: t.gravityModes[mode.id].label,
      }),
      subtitle: t.gravityModes[mode.id].subtitle,
      keywords: [
        'gravity',
        mode.id,
        t.gravityModes[mode.id].description,
      ],
      icon: Gauge,
      active: gravityMode === mode.id,
      run: () => setGravityMode(mode.id),
    }))

    const accentCommands = ACCENT_THEMES.map((theme) => ({
      id: `accent-${theme.id}`,
      group: 'accent' as const,
      title: formatTranslation(t.command.titles.accent, {
        label: t.accentThemes[theme.id].label,
      }),
      subtitle: t.accentThemes[theme.id].subtitle,
      keywords: [
        'theme',
        'accent',
        'color',
        theme.id,
        t.accentThemes[theme.id].label,
      ],
      icon: Palette,
      swatch: theme.color,
      active: accentTheme === theme.id,
      run: () => setAccentTheme(theme.id),
    }))

    const vfxCommands = VFX_PRESETS.map((preset) => ({
      id: `vfx-${preset.id}`,
      group: 'vfx' as const,
      title: formatTranslation(t.command.titles.vfx, {
        label: t.vfxPresets[preset.id].label,
      }),
      subtitle: t.vfxPresets[preset.id].subtitle,
      keywords: [
        'vfx',
        'visual',
        'overdrive',
        'preset',
        preset.id,
        t.vfxPresets[preset.id].label,
        t.vfxPresets[preset.id].description,
      ],
      icon: Sparkles,
      swatch: preset.secondary,
      active: vfxPreset === preset.id,
      run: () => setVfxPreset(preset.id),
    }))

    return [
      {
        id: 'tour-light-show',
        group: 'showcase' as const,
        title: t.command.titles.lightShow,
        subtitle: t.gallery.tourDirector.commandSubtitle,
        keywords: [
          'tour',
          'light',
          'show',
          'gallery',
          'cinema',
          'optical',
        ],
        icon: Clapperboard,
        active: opticalTourActive,
        run: () => {
          if (opticalTourActive) {
            toggleOpticalTourPaused()
          } else {
            startOpticalTour(undefined, Boolean(reducedMotion))
          }
        },
      },
      ...sectionCommands,
      ...gravityCommands,
      ...vfxCommands,
      ...accentCommands,
      {
        id: 'copy-email',
        group: 'tools',
        title: t.command.titles.copyEmail,
        subtitle: SHOWROOM_CONTACT_EMAIL,
        keywords: ['copy', 'email', 'mail', 'contact', SHOWROOM_CONTACT_EMAIL],
        icon: Copy,
        run: () => copyText(SHOWROOM_CONTACT_EMAIL),
      },
      {
        id: 'download-resume',
        group: 'tools',
        title: t.command.titles.downloadResume,
        subtitle: 'node01-resume.json',
        keywords: ['download', 'resume', 'json', 'cv', 'profile'],
        icon: Download,
        run: () => downloadResumeJson(t.command.resume),
      },
    ]
  }, [
    accentTheme,
    activeSection,
    gravityMode,
    navigateToSectionCommand,
    opticalTourActive,
    reducedMotion,
    setAccentTheme,
    setVfxPreset,
    setGravityMode,
    startOpticalTour,
    t,
    toggleOpticalTourPaused,
    vfxPreset,
  ])

  const filteredCommands = useMemo(() => {
    if (!deferredQuery.trim()) return commands

    return commands
      .map((command) => ({
        command,
        score: fuzzyScore(deferredQuery, command),
      }))
      .filter((entry) => entry.score > 0)
      .sort((a, b) => b.score - a.score)
      .map((entry) => entry.command)
  }, [commands, deferredQuery])

  const groupedCommands = useMemo(() => {
    const groups = new Map<
      CommandGroup,
      Array<{ command: PaletteCommand; index: number }>
    >()
    filteredCommands.forEach((command, index) => {
      const group = groups.get(command.group) ?? []
      group.push({ command, index })
      groups.set(command.group, group)
    })

    return GROUP_ORDER.flatMap((groupName) => {
      const entries = groups.get(groupName)
      return entries ? [{ groupName, entries }] : []
    })
  }, [filteredCommands])

  const executeCommand = useCallback(
    (command: PaletteCommand) => {
      if (executingRef.current) return
      executingRef.current = true
      playSound('navigate')
      setOpen(false)
      void Promise.resolve().then(() => command.run())
        .then(() => {
          if (command.id.startsWith('copy-')) {
            showNotice(t.command.toasts.copied)
          } else if (command.id.startsWith('download-')) {
            showNotice(t.command.toasts.resumeReady)
          } else if (command.id.startsWith('gravity-')) {
            showNotice(t.command.toasts.gravityChanged)
          } else if (command.id.startsWith('vfx-')) {
            showNotice(t.command.toasts.vfxChanged)
          } else if (command.id.startsWith('accent-')) {
            showNotice(t.command.toasts.accentChanged)
          }
        })
        .catch(() => notifyUser(t.command.toasts.failed, 'error'))
        .finally(() => { executingRef.current = false })
    },
    [playSound, setOpen, showNotice, t],
  )

  useEffect(() => {
    const handleShortcut = (event: KeyboardEvent) => {
      if (isComposingKey(event) || event.repeat) return
      const isCommandK =
        (event.metaKey || event.ctrlKey) &&
        event.key.toLocaleLowerCase() === 'k'
      if (!isCommandK) return
      event.preventDefault()
      if (hasHigherModalLayer(MODAL_LEVEL.command)) return
      useAppStore.getState().toggleCommandPalette()
    }

    window.addEventListener('keydown', handleShortcut)
    return () => window.removeEventListener('keydown', handleShortcut)
  }, [])

  useEffect(() => {
    if (!open) return

    setQuery('')
    setActiveIndex(0)
  }, [open])

  useEffect(() => {
    if (!open || !isTopLayer) return
    const handleEscape = (event: KeyboardEvent) => {
      if (event.key === 'Escape' && !isComposingKey(event)) {
        event.preventDefault()
        setOpen(false)
      }
    }
    window.addEventListener('keydown', handleEscape)
    return () => window.removeEventListener('keydown', handleEscape)
  }, [isTopLayer, open, setOpen])

  useEffect(() => {
    setActiveIndex((current) =>
      Math.min(current, Math.max(0, filteredCommands.length - 1)),
    )
  }, [filteredCommands.length])

  useEffect(() => {
    if (!open) return
    dialogRef.current?.querySelector<HTMLElement>('[aria-selected="true"]')?.scrollIntoView({ block: 'nearest' })
  }, [activeIndex, open])

  const moveSelection = (direction: 1 | -1) => {
    if (filteredCommands.length === 0) return
    setActiveIndex(
      (current) =>
        (current + direction + filteredCommands.length) %
        filteredCommands.length,
    )
  }

  const handlePaletteKeyDown = (
    event: ReactKeyboardEvent<HTMLDivElement>,
  ) => {
    if (isComposingKey(event.nativeEvent)) return
    if (event.key === 'ArrowDown') {
      event.preventDefault()
      moveSelection(1)
      return
    }
    if (event.key === 'ArrowUp') {
      event.preventDefault()
      moveSelection(-1)
      return
    }
    if (event.key === 'Enter') {
      const command = filteredCommands[activeIndex]
      if (!command) return
      event.preventDefault()
      executeCommand(command)
      return
    }
  }

  const activeCommand = filteredCommands[activeIndex]
  const shortcutLabel =
    typeof navigator !== 'undefined' &&
    /Mac|iPhone|iPad/.test(navigator.platform)
      ? '⌘ K'
      : 'Ctrl K'

  return (
    <>
      {createPortal(
        <AnimatePresence>
          {open ? (
            <motion.div
              key="command-palette"
              data-command-palette
              aria-hidden={!isTopLayer ? true : undefined}
              inert={!isTopLayer ? true : undefined}
              initial={reducedMotion ? false : { opacity: 0 }}
              animate={{ opacity: 1 }}
              exit={{ opacity: 0, pointerEvents: 'none' }}
              transition={{ duration: 0.16 }}
              style={{ zIndex: MODAL_LEVEL.command }}
              className="showroom-viewport-overlay command-viewport flex items-start justify-center bg-black/68 px-3 backdrop-blur-[10px] sm:px-5"
              onPointerDown={(event) => {
                if (event.target === event.currentTarget) setOpen(false)
              }}
              onKeyDown={handlePaletteKeyDown}
            >
              <motion.div
                ref={dialogRef}
                role="dialog"
                aria-modal="true"
                aria-labelledby="command-palette-title"
                tabIndex={-1}
                initial={
                  reducedMotion
                    ? false
                    : { opacity: 0, y: -14, scale: 0.985 }
                }
                animate={{ opacity: 1, y: 0, scale: 1 }}
                exit={{ opacity: 0, y: -10, scale: 0.988 }}
                transition={{ duration: 0.2, ease: [0.22, 1, 0.36, 1] }}
                className="command-palette relative flex max-h-full w-full max-w-[700px] flex-col overflow-hidden rounded-md border border-signal/22 bg-[#05080d]/96 shadow-[0_35px_120px_rgba(0,0,0,0.72),0_0_0_1px_rgba(255,255,255,0.025),inset_0_1px_0_rgba(255,255,255,0.04)]"
              >
                <div
                  aria-hidden="true"
                  className="pointer-events-none absolute inset-0 command-palette-grid opacity-35"
                />
                <div
                  aria-hidden="true"
                  className="pointer-events-none absolute inset-x-0 top-0 h-px bg-gradient-to-r from-transparent via-signal/65 to-transparent"
                />
                <h2 id="command-palette-title" className="sr-only">
                  {t.command.dialogTitle}
                </h2>

                <div className="relative flex h-16 shrink-0 items-center gap-3 border-b border-white/[0.08] px-4 sm:px-5">
                  <Search
                    size={18}
                    strokeWidth={1.6}
                    className="shrink-0 text-signal"
                  />
                  <input
                    ref={inputRef}
                    value={query}
                    onChange={(event) => {
                      setQuery(event.target.value)
                      setActiveIndex(0)
                    }}
                    role="combobox"
                    aria-expanded="true"
                    aria-controls="command-palette-results"
                    aria-activedescendant={
                      activeCommand
                        ? `command-command-${activeCommand.id}`
                        : undefined
                    }
                    aria-autocomplete="list"
                    aria-label={t.command.searchAria}
                    placeholder={t.command.searchPlaceholder}
                    autoComplete="off"
                    autoCapitalize="off"
                    autoCorrect="off"
                    spellCheck={false}
                    className="h-full min-w-0 flex-1 bg-transparent text-base text-frost outline-none placeholder:text-mist/32 sm:text-lg"
                  />
                  <button
                    type="button"
                    aria-label={t.command.close}
                    title={t.command.close}
                    onClick={() => setOpen(false)}
                    className="grid size-11 shrink-0 place-items-center border border-white/10 text-mist/55 transition-colors hover:border-white/25 hover:text-frost"
                  >
                    <X size={14} strokeWidth={1.7} />
                  </button>
                </div>

                <div className="command-count relative flex shrink-0 items-center justify-between border-b border-white/[0.055] px-4 py-2 font-mono text-[12px] text-[var(--text-secondary)] sm:px-5">
                  <span>
                    {formatTranslation(t.command.actionCount, {
                      count: filteredCommands.length,
                    })}
                  </span>
                  <span className="flex items-center gap-1.5 text-signal/65">
                    <Command size={9} strokeWidth={1.7} />
                    {t.common.brand}
                  </span>
                </div>

                <div
                  id="command-palette-results"
                  role="listbox"
                  aria-label={t.command.resultsAria}
                  data-lenis-prevent
                  className="terminal-scrollbar relative min-h-0 max-h-[min(56dvh,470px)] overflow-y-auto overscroll-contain p-2 sm:p-2.5"
                >
                  {groupedCommands.length > 0 ? (
                    groupedCommands.map(({ groupName, entries }) => (
                      <section
                        key={groupName}
                        role="group"
                        aria-label={t.command.groups[groupName]}
                        className="mb-2 last:mb-0"
                      >
                        <h2
                          id={`command-group-${groupName}`}
                          aria-hidden="true"
                          className="px-2 pb-1.5 pt-1 font-mono text-[12px] text-[var(--text-secondary)]"
                        >
                          {t.command.groups[groupName]}
                        </h2>
                        <>
                          {entries.map(({ command, index }) => {
                            const Icon = command.icon
                            const selected = index === activeIndex
                            return (
                              <button
                                key={command.id}
                                id={`command-command-${command.id}`}
                                type="button"
                                role="option"
                                aria-selected={selected}
                                data-command-id={command.id}
                                onMouseMove={() => setActiveIndex(index)}
                                onClick={() => executeCommand(command)}
                                className={cn(
                                  'group/command relative mb-0.5 flex min-h-12 w-full items-center gap-3 rounded-[3px] border border-transparent px-2.5 py-2 text-left transition-colors last:mb-0 sm:px-3',
                                  selected
                                    ? 'border-signal/18 bg-signal/[0.075]'
                                    : 'hover:border-white/[0.06] hover:bg-white/[0.028]',
                                )}
                              >
                                <span
                                  aria-hidden="true"
                                  className={cn(
                                    'absolute inset-y-2 left-0 w-px transition-opacity',
                                    selected
                                      ? 'bg-signal opacity-100'
                                      : 'opacity-0',
                                  )}
                                />
                                <span
                                  className={cn(
                                    'grid size-8 shrink-0 place-items-center border transition-colors',
                                    selected
                                      ? 'border-signal/28 bg-signal/[0.08] text-signal'
                                      : 'border-white/[0.08] bg-white/[0.025] text-mist/55',
                                  )}
                                >
                                  <Icon size={14} strokeWidth={1.55} />
                                </span>
                                <span className="min-w-0 flex-1">
                                  <span className="flex items-center gap-2">
                                    <span className="truncate text-[13px] text-frost/90">
                                      {command.title}
                                    </span>
                                    {command.swatch ? (
                                      <span
                                        aria-hidden="true"
                                        className="size-2 shrink-0 rounded-full border border-white/20"
                                        style={{
                                          backgroundColor: command.swatch,
                                          boxShadow: `0 0 10px ${command.swatch}55`,
                                        }}
                                      />
                                    ) : null}
                                  </span>
                                  <span className="mt-0.5 block truncate font-mono text-[12px] text-[var(--text-secondary)]">
                                    {command.subtitle}
                                  </span>
                                </span>
                                {command.active ? (
                                  <span className="flex shrink-0 items-center gap-1 font-mono text-[12px] text-signal/75">
                                    <Check size={10} strokeWidth={2} />
                                    <span className="hidden sm:inline">
                                      {t.command.current}
                                    </span>
                                  </span>
                                ) : (
                                  <ChevronRight
                                    size={13}
                                    strokeWidth={1.5}
                                    className={cn(
                                      'shrink-0 transition-all',
                                      selected
                                        ? 'translate-x-0 text-signal/70'
                                        : '-translate-x-1 text-mist/18',
                                    )}
                                  />
                                )}
                              </button>
                            )
                          })}
                        </>
                      </section>
                    ))
                  ) : (
                    <div className="grid min-h-44 place-items-center px-6 text-center">
                      <div>
                        <Search
                          size={20}
                          strokeWidth={1.2}
                          className="mx-auto text-mist/28"
                        />
                        <p className="mt-3 text-sm text-mist/60">
                          {t.command.noResults}
                        </p>
                        <p className="mt-1 font-mono text-[12px] text-mist/30">
                          {t.command.noResultsHint}
                        </p>
                      </div>
                    </div>
                  )}
                </div>

                <footer className="relative flex shrink-0 flex-wrap items-center justify-between gap-2 border-t border-white/[0.07] bg-black/20 px-4 py-2.5 font-mono text-[12px] text-[var(--text-secondary)] sm:px-5">
                  <span className="flex items-center gap-3">
                    <span className="flex items-center gap-1">
                      <kbd className="command-key">
                        <ArrowUp size={8} />
                      </kbd>
                      <kbd className="command-key">
                        <ArrowDown size={8} />
                      </kbd>
                      {t.command.choose}
                    </span>
                    <span className="flex items-center gap-1">
                      <kbd className="command-key">↵</kbd>
                      {t.command.execute}
                    </span>
                    <span className="hidden items-center gap-1 sm:flex">
                      <kbd className="command-key">
                        {t.common.keyboard.escape}
                      </kbd>
                      {t.command.dismiss}
                    </span>
                  </span>
                  <span>{shortcutLabel}</span>
                </footer>
              </motion.div>
            </motion.div>
          ) : null}
        </AnimatePresence>,
        document.body,
      )}

    </>
  )
}
