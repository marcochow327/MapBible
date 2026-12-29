export type BattleSoundKind =
  | 'fire'
  | 'water'
  | 'holy'
  | 'heal'
  | 'rally'
  | 'impact'
  | 'hit'
  | 'turn'
  | 'victory'
  | 'defeat';

let audioContext: AudioContext | null = null;

export function playBattleSound(kind: BattleSoundKind, delay = 0) {
  if (!window.AudioContext) return;
  try {
    audioContext ??= new window.AudioContext();
  } catch (error) {
    console.warn('無法啟動戰役音效。', error);
    return;
  }

  const context = audioContext;
  if (context.state === 'suspended') {
    void context.resume().then(
      () => playTone(context, kind, delay),
      (error: unknown) => console.warn('戰役音效無法播放。', error)
    );
    return;
  }
  playTone(context, kind, delay);
}

function playTone(context: AudioContext, kind: BattleSoundKind, delay: number) {
  const now = context.currentTime + delay;
  const settings: Record<
    BattleSoundKind,
    { start: number; end: number; type: OscillatorType; duration: number; peak: number }
  > = {
    fire: { start: 130, end: 62, type: 'sawtooth', duration: 0.22, peak: 0.06 },
    water: { start: 390, end: 150, type: 'triangle', duration: 0.26, peak: 0.065 },
    holy: { start: 520, end: 680, type: 'sine', duration: 0.28, peak: 0.045 },
    heal: { start: 440, end: 660, type: 'sine', duration: 0.25, peak: 0.045 },
    rally: { start: 523, end: 784, type: 'triangle', duration: 0.26, peak: 0.05 },
    impact: { start: 210, end: 74, type: 'triangle', duration: 0.13, peak: 0.065 },
    hit: { start: 160, end: 58, type: 'square', duration: 0.11, peak: 0.05 },
    turn: { start: 330, end: 440, type: 'sine', duration: 0.14, peak: 0.035 },
    victory: { start: 523, end: 1046, type: 'triangle', duration: 0.42, peak: 0.06 },
    defeat: { start: 220, end: 110, type: 'sawtooth', duration: 0.38, peak: 0.05 },
  };
  const s = settings[kind];
  const oscillator = context.createOscillator();
  const gain = context.createGain();
  oscillator.type = s.type;
  oscillator.frequency.setValueAtTime(s.start, now);
  oscillator.frequency.exponentialRampToValueAtTime(s.end, now + s.duration);
  gain.gain.setValueAtTime(0.0001, now);
  gain.gain.exponentialRampToValueAtTime(s.peak, now + 0.012);
  gain.gain.exponentialRampToValueAtTime(0.0001, now + s.duration);
  oscillator.connect(gain);
  gain.connect(context.destination);
  oscillator.start(now);
  oscillator.stop(now + s.duration + 0.01);
}
