import { createContext, useContext, useEffect, useRef, useState } from 'react';
import suspenseMusicUrl from '../assets/mafia-suspense-ambience.mp3';

const SoundContext = createContext(null);

function readSavedPreference() {
  try {
    // First visit: try the cinematic music immediately. A visitor can turn it off.
    // Browsers may still require a user gesture before audible autoplay is allowed.
    return window.localStorage.getItem('mafia-ui-sound') !== 'off';
  } catch {
    return true;
  }
}

export function SoundProvider({ children }) {
  const [soundEnabled, setSoundEnabled] = useState(readSavedPreference);
  const [isPlaying, setIsPlaying] = useState(false);
  const [needsUserGesture, setNeedsUserGesture] = useState(false);
  const audioContextRef = useRef(null);
  const ambientAudioRef = useRef(null);

  const attemptMusicPlayback = (audio = ambientAudioRef.current) => {
    if (!audio) return;
    audio.volume = 0.22;
    const result = audio.play();
    if (result && typeof result.then === 'function') {
      result.then(() => {
        setIsPlaying(true);
        setNeedsUserGesture(false);
      }).catch(() => {
        setIsPlaying(false);
        setNeedsUserGesture(true);
      });
    }
  };

  useEffect(() => {
    const audio = new Audio(suspenseMusicUrl);
    audio.loop = true;
    audio.preload = 'auto';
    audio.volume = 0.22;
    ambientAudioRef.current = audio;

    const onPlay = () => { setIsPlaying(true); setNeedsUserGesture(false); };
    const onPause = () => setIsPlaying(false);
    audio.addEventListener('play', onPlay);
    audio.addEventListener('pause', onPause);

    // Attempt to start as soon as the site is entered.
    if (soundEnabled) attemptMusicPlayback(audio);

    return () => {
      audio.pause();
      audio.removeEventListener('play', onPlay);
      audio.removeEventListener('pause', onPause);
      audio.removeAttribute('src');
      audio.load();
      ambientAudioRef.current = null;
    };
    // This audio element is created once for the lifetime of the provider.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  useEffect(() => {
    try {
      window.localStorage.setItem('mafia-ui-sound', soundEnabled ? 'on' : 'off');
    } catch {
      // The preference still works for this session when storage is blocked.
    }

    const audio = ambientAudioRef.current;
    if (!audio) return;
    if (!soundEnabled) {
      audio.pause();
      audio.currentTime = 0;
      setIsPlaying(false);
      setNeedsUserGesture(false);
    } else if (audio.paused) {
      attemptMusicPlayback(audio);
    }
  }, [soundEnabled]);

  // If autoplay is blocked, the first tap/click/key interaction starts the track.
  useEffect(() => {
    if (!soundEnabled) return undefined;
    const resumeAfterGesture = () => {
      const audio = ambientAudioRef.current;
      if (audio?.paused) attemptMusicPlayback(audio);
    };
    document.addEventListener('pointerdown', resumeAfterGesture, { passive: true });
    document.addEventListener('keydown', resumeAfterGesture);
    return () => {
      document.removeEventListener('pointerdown', resumeAfterGesture);
      document.removeEventListener('keydown', resumeAfterGesture);
    };
  }, [soundEnabled]);

  // Short synthesized interface sounds on actionable controls.
  useEffect(() => {
    const handleClick = (event) => {
      const target = event.target instanceof Element
        ? event.target.closest('button, a.button, input[type="submit"], [role="button"]')
        : null;
      if (!target || target.matches(':disabled') || target.getAttribute('aria-disabled') === 'true') return;
      if (target.classList.contains('sound-toggle') || !soundEnabled) return;

      try {
        const AudioContextClass = window.AudioContext || window.webkitAudioContext;
        if (!AudioContextClass) return;
        const audioContext = audioContextRef.current || new AudioContextClass();
        audioContextRef.current = audioContext;
        if (audioContext.state === 'suspended') audioContext.resume();

        const now = audioContext.currentTime;
        const isPrimary = target.classList.contains('button-primary');
        const oscillator = audioContext.createOscillator();
        const gain = audioContext.createGain();
        oscillator.type = 'triangle';
        oscillator.frequency.setValueAtTime(isPrimary ? 620 : 760, now);
        oscillator.frequency.exponentialRampToValueAtTime(isPrimary ? 300 : 430, now + 0.065);
        gain.gain.setValueAtTime(0.0001, now);
        gain.gain.exponentialRampToValueAtTime(isPrimary ? 0.055 : 0.035, now + 0.008);
        gain.gain.exponentialRampToValueAtTime(0.0001, now + 0.085);
        oscillator.connect(gain);
        gain.connect(audioContext.destination);
        oscillator.start(now);
        oscillator.stop(now + 0.09);
      } catch {
        // Sound effects are optional; they must never interrupt an action.
      }
    };

    document.addEventListener('click', handleClick);
    return () => document.removeEventListener('click', handleClick);
  }, [soundEnabled]);

  const toggleSound = () => {
    if (soundEnabled && isPlaying) {
      setSoundEnabled(false);
      return;
    }
    if (!soundEnabled) setSoundEnabled(true);
    // This call is made directly by the visitor's click, satisfying mobile autoplay rules.
    attemptMusicPlayback();
  };

  return (
    <SoundContext.Provider value={{ soundEnabled, isPlaying, needsUserGesture, toggleSound }}>
      {children}
    </SoundContext.Provider>
  );
}

export function useSound() {
  const value = useContext(SoundContext);
  if (!value) throw new Error('useSound must be used inside SoundProvider');
  return value;
}
