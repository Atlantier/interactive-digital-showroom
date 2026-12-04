type NotificationKind = 'success' | 'error' | 'progress' | 'info'
interface Notification {
  id: number
  message: string
  kind: NotificationKind
}
let current: Notification | null = null
let sequence = 0
let timer: ReturnType<typeof setTimeout> | undefined
const listeners = new Set<() => void>()
function emit() {
  for (const listener of listeners) listener()
}
export function notifyUser(message: string, kind: NotificationKind = 'success') {
  clearTimeout(timer)
  const id = ++sequence
  current = { id, message, kind }
  emit()
  if (kind !== 'progress')
    timer = setTimeout(() => dismissNotification(id), kind === 'error' ? 6000 : 3500)
  return id
}
export function dismissNotification(id?: number) {
  if (id !== undefined && current?.id !== id) return
  clearTimeout(timer)
  current = null
  emit()
}
export function getNotification() {
  return current
}
export function subscribeNotifications(listener: () => void) {
  listeners.add(listener)
  return () => {
    listeners.delete(listener)
  }
}
