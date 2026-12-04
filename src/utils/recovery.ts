export function isResourceLoadError(error: unknown) {
  const message = error instanceof Error ? error.message : String(error)
  return /failed to fetch dynamically imported module|loading chunk|chunkloaderror|importing a module script failed|error loading dynamically imported module|unable to preload css/i.test(
    message,
  )
}

export function isComposingKey(event: { isComposing?: boolean; keyCode?: number }) {
  return event.isComposing === true || event.keyCode === 229
}

export function isGraphicsInitializationError(error: unknown) {
  const message = error instanceof Error ? error.message : String(error)
  return /error creating webgl|webgl[12]? (?:is )?(?:not supported|unavailable)|could not create (?:a )?webgl/i.test(
    message,
  )
}
