// Tiny procedural sounds: no audio files, just WebAudio oscillators, so the
// game stays a handful of static files. Muted until the player starts (the
// first gesture unlocks audio) and with M.
export function createSound() {
  let ctx = null;
  let muted = false;

  function ensure() {
    if (!ctx) {
      try {
        ctx = new (window.AudioContext || window.webkitAudioContext)();
      } catch {
        ctx = null;
      }
    }
    if (ctx && ctx.state === 'suspended') void ctx.resume();
    return ctx;
  }

  function blip(freq, dur, type, vol, slideTo) {
    if (muted) return;
    const ac = ensure();
    if (!ac) return;
    const t = ac.currentTime;
    const osc = ac.createOscillator();
    const gain = ac.createGain();
    osc.type = type || 'sine';
    osc.frequency.setValueAtTime(freq, t);
    if (slideTo) osc.frequency.exponentialRampToValueAtTime(slideTo, t + dur);
    gain.gain.setValueAtTime(vol || 0.12, t);
    gain.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    osc.connect(gain);
    gain.connect(ac.destination);
    osc.start(t);
    osc.stop(t + dur + 0.02);
  }

  return {
    unlock() { ensure(); },
    toggleMute() { muted = !muted; return muted; },
    get muted() { return muted; },
    survey() { blip(520, 0.16, 'sine', 0.14); setTimeout(() => blip(780, 0.22, 'sine', 0.14), 110); },
    anomaly() { blip(880, 0.12, 'triangle', 0.12, 1320); },
    hit() { blip(140, 0.2, 'sawtooth', 0.14, 60); },
    dock() { blip(330, 0.14, 'sine', 0.12); setTimeout(() => blip(494, 0.18, 'sine', 0.12), 100); },
    trade() { blip(660, 0.09, 'triangle', 0.1); },
    win() { [523, 659, 784, 1047].forEach((f, i) => setTimeout(() => blip(f, 0.3, 'sine', 0.13), i * 140)); },
    over() { [392, 311, 233].forEach((f, i) => setTimeout(() => blip(f, 0.35, 'sine', 0.12), i * 170)); },
  };
}
