// A quiet synthesised drone with distant chimes. No recordings, muted by default.
export function createAmbience() {
  const ac = new AudioContext();
  const out = ac.createGain();
  out.gain.value = 0;
  out.gain.linearRampToValueAtTime(0.09, ac.currentTime + 3);
  const low = ac.createBiquadFilter();
  low.type = "lowpass"; low.frequency.value = 620;
  low.connect(out).connect(ac.destination);
  [55, 82.4, 110.2, 164.8].forEach((f, i) => {
    const o = ac.createOscillator(), g = ac.createGain(), lfo = ac.createOscillator(), depth = ac.createGain();
    o.type = i < 2 ? "sine" : "triangle";
    o.frequency.value = f; o.detune.value = i * 3;
    g.gain.value = 0.32 / (i + 1);
    lfo.frequency.value = 0.03 + i * 0.017; depth.gain.value = g.gain.value * 0.7;
    lfo.connect(depth).connect(g.gain);
    o.connect(g).connect(low);
    o.start(); lfo.start();
  });
  const chime = setInterval(() => {
    const o = ac.createOscillator(), g = ac.createGain(), t = ac.currentTime;
    o.frequency.value = [440, 554.4, 659.3, 880][Math.floor(Math.random() * 4)];
    g.gain.setValueAtTime(0, t);
    g.gain.linearRampToValueAtTime(0.05, t + 0.4);
    g.gain.exponentialRampToValueAtTime(0.0001, t + 5);
    o.connect(g).connect(out);
    o.start(t); o.stop(t + 5.2);
  }, 7000);
  return () => { clearInterval(chime); ac.close(); };
}
