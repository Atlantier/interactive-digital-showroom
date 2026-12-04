import { useEffect } from 'react'
import { useGalleryStore } from '../store/useGalleryStore'
import { useAppStore } from '../store/useAppStore'
import { soundEngine } from '../utils/soundEngine'
import { startAudioPlayback, stopAudioPlayback } from '../utils/audioPlayback'

export function useAudioLifecycle() {
  useEffect(() => {
    const unsubscribe = useGalleryStore.subscribe((state, previous) => {
      if (
        (state.activeExhibitId !== previous.activeExhibitId &&
          previous.activeExhibitId === 'audio-spectrum-stage') ||
        (!state.isTourActive &&
          previous.isTourActive &&
          state.audioPlaybackState === 'starting')
      ) {
        stopAudioPlayback()
      } else if (state.audioStageStartPulse !== previous.audioStageStartPulse) {
        void startAudioPlayback()
      } else if (!state.audioStagePlaying && state.audioPlaybackState === 'playing') {
        stopAudioPlayback()
      }
      const tempo = state.exhibits.find(
        (exhibit) => exhibit.id === 'audio-spectrum-stage',
      )?.params.tempo
      const previousTempo = previous.exhibits.find(
        (exhibit) => exhibit.id === 'audio-spectrum-stage',
      )?.params.tempo
      if (tempo !== previousTempo && tempo !== undefined)
        soundEngine.setArpeggiatorTempo(tempo)
    })
    const unsubscribeSound = useAppStore.subscribe((state, previous) => {
      if (state.soundEnabled !== previous.soundEnabled)
        soundEngine.setArpeggiatorMuted(!state.soundEnabled)
    })
    const handleVisibility = () => {
      if (document.hidden) stopAudioPlayback()
    }
    document.addEventListener('visibilitychange', handleVisibility)
    return () => {
      unsubscribe()
      unsubscribeSound()
      document.removeEventListener('visibilitychange', handleVisibility)
      stopAudioPlayback()
    }
  }, [])
}
