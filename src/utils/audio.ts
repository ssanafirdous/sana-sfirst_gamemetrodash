let audioCtx: AudioContext | null = null;
let sfxEnabled = true;
let musicEnabled = true;
let musicTimer: number | null = null;
let musicStep = 0;

export function setAudioConfig(sfx: boolean, music: boolean) {
  sfxEnabled = sfx;
  musicEnabled = music;
  if (!musicEnabled) {
    stopMusic();
  }
}

function ensureAudio(force = false): AudioContext | null {
  if (!force && !sfxEnabled && !musicEnabled) return null;
  if (!audioCtx) {
    const Ctx = window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
    if (Ctx) {
      audioCtx = new Ctx();
    }
  }
  if (audioCtx && audioCtx.state === 'suspended') {
    audioCtx.resume().catch(() => {});
  }
  return audioCtx;
}

function playTone(
  freq: number,
  endFreq: number,
  duration: number,
  type: OscillatorType = 'sine',
  gainVal = 0.12
) {
  if (!sfxEnabled) return;
  const ctx = ensureAudio();
  if (!ctx) return;
  const now = ctx.currentTime;
  const osc = ctx.createOscillator();
  const gain = ctx.createGain();
  osc.type = type;
  osc.frequency.setValueAtTime(freq, now);
  if (endFreq !== freq) {
    osc.frequency.exponentialRampToValueAtTime(Math.max(20, endFreq), now + duration);
  }
  gain.gain.setValueAtTime(gainVal, now);
  gain.gain.exponentialRampToValueAtTime(0.001, now + duration);
  osc.connect(gain);
  gain.connect(ctx.destination);
  osc.start(now);
  osc.stop(now + duration);
}

export const SFX = {
  coin(combo: number) {
    const base = 780 + Math.min(combo, 10) * 40;
    playTone(base, base * 1.35, 0.11, 'triangle', 0.11);
  },
  jump() {
    playTone(220, 520, 0.18, 'sine', 0.13);
  },
  slide() {
    playTone(340, 120, 0.16, 'sawtooth', 0.07);
  },
  lane() {
    playTone(280, 360, 0.07, 'sine', 0.06);
  },
  powerup() {
    playTone(440, 880, 0.2, 'triangle', 0.14);
    window.setTimeout(() => playTone(660, 1180, 0.2, 'triangle', 0.11), 80);
  },
  headstart() {
    playTone(300, 960, 0.35, 'sawtooth', 0.14);
    window.setTimeout(() => playTone(520, 1240, 0.3, 'triangle', 0.12), 110);
  },
  crash() {
    playTone(180, 45, 0.35, 'sawtooth', 0.2);
  },
  click() {
    playTone(520, 620, 0.05, 'sine', 0.07);
  },
};

// Procedural upbeat arcade bassline + arpeggio loop (zero external audio files)
const BASS_PATTERN = [130.81, 130.81, 155.56, 174.61, 130.81, 130.81, 196.0, 174.61];
const LEAD_PATTERN = [523.25, 622.25, 698.46, 783.99, 622.25, 783.99, 932.33, 783.99];

export function startMusic() {
  if (!musicEnabled || musicTimer !== null) return;
  const ctx = ensureAudio(true);
  if (!ctx) return;

  musicTimer = window.setInterval(() => {
    if (!musicEnabled || !audioCtx || audioCtx.state !== 'running') return;
    const now = audioCtx.currentTime;
    const idx = musicStep % BASS_PATTERN.length;

    // Bass pulse
    const bassOsc = audioCtx.createOscillator();
    const bassGain = audioCtx.createGain();
    bassOsc.type = 'triangle';
    bassOsc.frequency.setValueAtTime(BASS_PATTERN[idx], now);
    bassGain.gain.setValueAtTime(0.045, now);
    bassGain.gain.exponentialRampToValueAtTime(0.001, now + 0.18);
    bassOsc.connect(bassGain);
    bassGain.connect(audioCtx.destination);
    bassOsc.start(now);
    bassOsc.stop(now + 0.19);

    // Arp sparkle on even steps
    if (musicStep % 2 === 0) {
      const leadOsc = audioCtx.createOscillator();
      const leadGain = audioCtx.createGain();
      leadOsc.type = 'sine';
      leadOsc.frequency.setValueAtTime(LEAD_PATTERN[idx], now);
      leadGain.gain.setValueAtTime(0.025, now);
      leadGain.gain.exponentialRampToValueAtTime(0.001, now + 0.14);
      leadOsc.connect(leadGain);
      leadGain.connect(audioCtx.destination);
      leadOsc.start(now);
      leadOsc.stop(now + 0.15);
    }

    musicStep++;
  }, 210);
}

export function stopMusic() {
  if (musicTimer !== null) {
    window.clearInterval(musicTimer);
    musicTimer = null;
  }
}

export function triggerVibration(enabled: boolean, pattern: number | number[] = 60) {
  if (!enabled) return;
  if (typeof navigator !== 'undefined' && typeof navigator.vibrate === 'function') {
    try {
      navigator.vibrate(pattern);
    } catch {
      // Ignore unsupported vibration
    }
  }
}
