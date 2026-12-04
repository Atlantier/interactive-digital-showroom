export type GraphicsOwner = 'hero' | 'architecture' | 'darkroom'

type ContextStatus = 'idle' | 'lost' | 'restored'
const contexts = new Map<HTMLCanvasElement, { owner: GraphicsOwner; loss: number }>()
const listeners = new Set<() => void>()
let status: ContextStatus = 'idle'
let nextLoss = 0

function publish(whenHealthy: 'idle' | 'restored') {
  status = getContextLoss() > 0 ? 'lost' : whenHealthy
  for (const listener of listeners) listener()
}

function updateContextCount() {
  if (typeof document !== 'undefined') {
    document.documentElement.dataset.webglContextCount = String(contexts.size)
  }
}

export function registerGraphicsContext(
  canvas: HTMLCanvasElement,
  owner: GraphicsOwner,
  initiallyLost = false,
) {
  const record = { owner, loss: initiallyLost ? ++nextLoss : 0 }
  contexts.set(canvas, record)
  updateContextCount()

  const lost = (event: Event) => {
    event.preventDefault()
    if (record.loss > 0) return
    record.loss = ++nextLoss
    publish('idle')
  }
  const restored = () => {
    if (record.loss === 0) return
    record.loss = 0
    publish('restored')
  }
  canvas.addEventListener('webglcontextlost', lost)
  canvas.addEventListener('webglcontextrestored', restored)
  if (initiallyLost) publish('idle')

  return () => {
    canvas.removeEventListener('webglcontextlost', lost)
    canvas.removeEventListener('webglcontextrestored', restored)
    contexts.delete(canvas)
    updateContextCount()
    if (record.loss > 0 || contexts.size === 0) publish('idle')
  }
}

export function getContextLoss(owner?: GraphicsOwner) {
  let newest = 0
  for (const context of contexts.values()) {
    if (!owner || context.owner === owner) newest = Math.max(newest, context.loss)
  }
  return newest
}

export function getContextStatus() {
  return status
}

export function subscribeContexts(listener: () => void) {
  listeners.add(listener)
  return () => {
    listeners.delete(listener)
  }
}

export function clearRestoredAnnouncement() {
  if (status === 'restored') publish('idle')
}
