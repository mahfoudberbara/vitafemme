export type AlarmSoundType = 'chime' | 'bell' | 'zen' | 'pulse';

let audioCtx: AudioContext | null = null;

function getAudioContext(): AudioContext | null {
  if (typeof window === 'undefined') return null;
  const Ctx = window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
  if (!Ctx) return null;
  if (!audioCtx) {
    audioCtx = new Ctx();
  }
  if (audioCtx.state === 'suspended') {
    audioCtx.resume().catch(() => {});
  }
  return audioCtx;
}

function playTone(freq: number, duration: number, type: OscillatorType = 'sine', gainPeak = 0.15, delay = 0) {
  const ctx = getAudioContext();
  if (!ctx) return;
  const now = ctx.currentTime + delay;
  const osc = ctx.createOscillator();
  const gain = ctx.createGain();
  osc.type = type;
  osc.frequency.setValueAtTime(freq, now);
  gain.gain.setValueAtTime(0.0001, now);
  gain.gain.exponentialRampToValueAtTime(gainPeak, now + 0.02);
  gain.gain.exponentialRampToValueAtTime(0.0001, now + duration);
  osc.connect(gain);
  gain.connect(ctx.destination);
  osc.start(now);
  osc.stop(now + duration + 0.05);
}

export function playBeep(kind: 'tick' | 'go' | 'rest' | 'finish') {
  if (kind === 'tick') {
    playTone(660, 0.08, 'sine', 0.1);
  } else if (kind === 'go') {
    playTone(587.33, 0.15, 'triangle', 0.18, 0);
    playTone(880, 0.25, 'triangle', 0.18, 0.14);
  } else if (kind === 'rest') {
    playTone(523.25, 0.22, 'sine', 0.14, 0);
    playTone(392.0, 0.35, 'sine', 0.12, 0.18);
  } else if (kind === 'finish') {
    playTone(523.25, 0.18, 'triangle', 0.16, 0);
    playTone(659.25, 0.18, 'triangle', 0.16, 0.15);
    playTone(783.99, 0.18, 'triangle', 0.16, 0.3);
    playTone(1046.5, 0.55, 'triangle', 0.18, 0.45);
  }
}

export function playAlarmSound(sound: AlarmSoundType = 'chime') {
  if (sound === 'chime') {
    playTone(523.25, 0.5, 'sine', 0.14, 0);
    playTone(659.25, 0.5, 'sine', 0.14, 0.22);
    playTone(783.99, 0.8, 'sine', 0.14, 0.44);
  } else if (sound === 'bell') {
    playTone(880, 0.9, 'sine', 0.16, 0);
    playTone(1760, 0.5, 'sine', 0.05, 0);
    playTone(880, 0.9, 'sine', 0.14, 0.65);
  } else if (sound === 'zen') {
    playTone(256, 1.8, 'sine', 0.18, 0);
    playTone(384, 1.6, 'sine', 0.08, 0.08);
    playTone(512, 1.2, 'sine', 0.05, 0.16);
  } else {
    playTone(440, 0.15, 'triangle', 0.16, 0);
    playTone(660, 0.15, 'triangle', 0.16, 0.18);
    playTone(880, 0.2, 'triangle', 0.16, 0.36);
    playTone(660, 0.25, 'triangle', 0.14, 0.58);
  }
}
