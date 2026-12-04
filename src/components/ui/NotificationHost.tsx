import { AnimatePresence, motion, useReducedMotion } from 'framer-motion'
import { useSyncExternalStore } from 'react'
import { createPortal } from 'react-dom'
import { X } from 'lucide-react'
import {
  dismissNotification,
  getNotification,
  subscribeNotifications,
} from '../../utils/notifications'
import { useI18n } from '../../i18n/useI18n'
import { MODAL_LEVEL, useTopModalLevel } from '../../hooks/useModalLayer'

export function NotificationHost() {
  const notice = useSyncExternalStore(subscribeNotifications, getNotification, () => null)
  const reduced = useReducedMotion()
  const { t } = useI18n()
  const topLayer = useTopModalLevel()
  const announcementOnly = topLayer >= MODAL_LEVEL.panel
  return createPortal(
    <AnimatePresence>
      {notice ? (
        <motion.div
          key={notice.id}
          data-notification={notice.kind}
          role={notice.kind === 'error' ? 'alert' : 'status'}
          aria-atomic="true"
          initial={reduced ? false : { opacity: 0, y: 8 }}
          animate={{ opacity: 1, y: 0 }}
          exit={{ opacity: 0 }}
          transition={{ duration: 0.18 }}
          className={announcementOnly
            ? 'sr-only'
            : 'showroom-notification fixed left-1/2 z-[250] flex w-[min(440px,calc(100vw-2rem))] -translate-x-1/2 items-center gap-3 border border-signal/35 bg-[#050a0f] p-3 text-sm leading-6 text-frost shadow-xl'}
        >
          <span className="min-w-0 flex-1">{notice.message}</span>
          {topLayer === 0 ? (
            <button
              type="button"
              onClick={() => dismissNotification(notice.id)}
              aria-label={t.common.dismissNotification}
              className="grid size-11 shrink-0 place-items-center"
            >
              <X size={16} />
            </button>
          ) : null}
        </motion.div>
      ) : null}
    </AnimatePresence>,
    document.body,
  )
}
