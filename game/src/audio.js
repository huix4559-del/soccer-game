// Every sound is synthesised with WebAudio: no audio files, no network. The context is
// created on the first user gesture (a key or click), so a page that only stages a
// screenshot stays silent. M toggles the mute; the state is kept here, not in the world.

export function createAudio() {
  let context = null;
  let master = null;
  let muted = false;

  function ensure() {
    if (context) return context;
    try {
      const AudioContext = window.AudioContext || window.webkitAudioContext;
      if (!AudioContext) return null;
      context = new AudioContext();
      master = context.createGain();
      master.gain.value = 0.5;
      master.connect(context.destination);
    } catch {
      context = null;
    }
    return context;
  }

  /** Short burst of filtered noise, the thump of a boot on the ball. */
  function thump(strength) {
    const ctx = ensure();
    if (!ctx || muted) return;
    const time = ctx.currentTime;
    const oscillator = ctx.createOscillator();
    oscillator.type = 'sine';
    oscillator.frequency.setValueAtTime(150, time);
    oscillator.frequency.exponentialRampToValueAtTime(55, time + 0.12);
    const gain = ctx.createGain();
    gain.gain.setValueAtTime(0.5 * strength, time);
    gain.gain.exponentialRampToValueAtTime(0.001, time + 0.14);
    oscillator.connect(gain);
    gain.connect(master);
    oscillator.start(time);
    oscillator.stop(time + 0.15);
  }

  /** A crowd swell: white noise through a band-pass, rising then falling. */
  function cheer(duration) {
    const ctx = ensure();
    if (!ctx || muted) return;
    const time = ctx.currentTime;
    const length = Math.floor(ctx.sampleRate * duration);
    const buffer = ctx.createBuffer(1, length, ctx.sampleRate);
    const data = buffer.getChannelData(0);
    for (let i = 0; i < length; i += 1) data[i] = Math.random() * 2 - 1;
    const source = ctx.createBufferSource();
    source.buffer = buffer;
    const filter = ctx.createBiquadFilter();
    filter.type = 'bandpass';
    filter.frequency.value = 900;
    filter.Q.value = 0.6;
    const gain = ctx.createGain();
    gain.gain.setValueAtTime(0.0001, time);
    gain.gain.exponentialRampToValueAtTime(0.45, time + 0.25);
    gain.gain.exponentialRampToValueAtTime(0.001, time + duration);
    source.connect(filter);
    filter.connect(gain);
    gain.connect(master);
    source.start(time);
    source.stop(time + duration);
  }

  /** Two referee whistles: one short blast, or a long one for full time. */
  function whistle(long) {
    const ctx = ensure();
    if (!ctx || muted) return;
    const time = ctx.currentTime;
    const blasts = long ? [0, 0.45, 0.9] : [0];
    const length = long ? 0.4 : 0.22;
    for (const start of blasts) {
      const oscillator = ctx.createOscillator();
      oscillator.type = 'square';
      oscillator.frequency.value = 2350;
      const wobble = ctx.createOscillator();
      wobble.frequency.value = 28;
      const wobbleGain = ctx.createGain();
      wobbleGain.gain.value = 120;
      wobble.connect(wobbleGain);
      wobbleGain.connect(oscillator.frequency);
      const gain = ctx.createGain();
      gain.gain.setValueAtTime(0.0001, time + start);
      gain.gain.exponentialRampToValueAtTime(0.12, time + start + 0.02);
      gain.gain.setValueAtTime(0.12, time + start + length - 0.05);
      gain.gain.exponentialRampToValueAtTime(0.001, time + start + length);
      oscillator.connect(gain);
      gain.connect(master);
      oscillator.start(time + start);
      oscillator.stop(time + start + length + 0.02);
      wobble.start(time + start);
      wobble.stop(time + start + length + 0.02);
    }
  }

  /** A tiny goal jingle: four rising notes on a triangle wave. */
  function jingle() {
    const ctx = ensure();
    if (!ctx || muted) return;
    const time = ctx.currentTime;
    const notes = [523.25, 659.25, 783.99, 1046.5];
    notes.forEach((frequency, index) => {
      const oscillator = ctx.createOscillator();
      oscillator.type = 'triangle';
      oscillator.frequency.value = frequency;
      const gain = ctx.createGain();
      const start = time + index * 0.11;
      gain.gain.setValueAtTime(0.0001, start);
      gain.gain.exponentialRampToValueAtTime(0.22, start + 0.02);
      gain.gain.exponentialRampToValueAtTime(0.001, start + 0.3);
      oscillator.connect(gain);
      gain.connect(master);
      oscillator.start(start);
      oscillator.stop(start + 0.32);
    });
  }

  return {
    unlock() {
      const ctx = ensure();
      if (ctx && ctx.state === 'suspended') ctx.resume().catch(() => {});
    },
    toggleMute() {
      muted = !muted;
      return muted;
    },
    isMuted() {
      return muted;
    },
    kick(strength) {
      thump(strength);
    },
    pass() {
      thump(0.45);
    },
    cheer,
    whistle,
    jingle,
  };
}
