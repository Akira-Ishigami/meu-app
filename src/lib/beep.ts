/** Três toques curtos. O navegador só libera som depois do primeiro toque na tela. */
export function beep(audio: AudioContext | null) {
  if (!audio) return;
  [0, 0.35, 0.7].forEach((delay) => {
    const [tone, volume] = [audio.createOscillator(), audio.createGain()];
    tone.frequency.value = 660;
    volume.gain.setValueAtTime(0.15, audio.currentTime + delay);
    volume.gain.exponentialRampToValueAtTime(0.001, audio.currentTime + delay + 0.3);
    tone.connect(volume).connect(audio.destination);
    tone.start(audio.currentTime + delay);
    tone.stop(audio.currentTime + delay + 0.3);
  });
}
