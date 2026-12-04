import { soundEngine } from './soundEngine'
import { useGalleryStore } from '../store/useGalleryStore'
import { useAppStore } from '../store/useAppStore'
import { dismissNotification, notifyUser } from './notifications'
import { getTranslations } from '../i18n/useI18n'

let session = 0
let pendingNotice: number | undefined
export function stopAudioPlayback(announceCancellation = false) {
  const gallery = useGalleryStore.getState()
  const cancelled = gallery.audioPlaybackState === 'starting'
  session += 1
  if (pendingNotice !== undefined) {
    dismissNotification(pendingNotice)
    pendingNotice = undefined
  }
  soundEngine.stopArpeggiator()
  if (gallery.audioPlaybackState !== 'idle') gallery.setAudioPlaybackState('idle')
  if (announceCancellation && cancelled)
    notifyUser(getTranslations().gallery.audioStageInteraction.playbackCancelled, 'info')
}
export async function startAudioPlayback() {
  if (typeof document !== 'undefined' && document.hidden) return
  const ticket = ++session
  const gallery = useGalleryStore.getState()
  gallery.setAudioPlaybackState('starting')
  const notice = notifyUser(getTranslations().gallery.audioStageInteraction.playbackStarting, 'progress')
  pendingNotice = notice
  try {
    const started = await soundEngine.startArpeggiator(() => {
      if (ticket !== session) return null
      return {
        bpm: useGalleryStore.getState().exhibits.find(
          (exhibit) => exhibit.id === 'audio-spectrum-stage',
        )?.params.tempo ?? 104,
        muted: !useAppStore.getState().soundEnabled,
      }
    })
    if (ticket !== session) return
    if (!started) throw new Error('Audio unavailable')
    gallery.setAudioPlaybackState('playing')
    notifyUser(getTranslations().gallery.audioStageInteraction.playbackStarted)
  } catch {
    if (ticket !== session) return
    soundEngine.stopArpeggiator()
    gallery.setAudioPlaybackState('error')
    notifyUser(getTranslations().gallery.audioStageInteraction.playbackFailed, 'error')
  } finally {
    dismissNotification(notice)
    if (pendingNotice === notice) pendingNotice = undefined
  }
}

export function playAudioStagePad(index: number) {
  const ticket = session
  return soundEngine.playStagePad(index, () => {
    if (ticket !== session || useGalleryStore.getState().activeExhibitId !== 'audio-spectrum-stage') {
      return null
    }
    return !useAppStore.getState().soundEnabled
  })
}
