/**
 * Upgraded Sci-Fi Audio Synthesizer and Visualizer for the 3D Cosmic Observatory.
 * Uses Web Audio API for high-end procedural sound synthesis (Sub-bass, LFO filters,
 * space wind noise generators, FM synthesis, and delay feedback loops).
 */

const SpaceAudio = (() => {
  let audioCtx = null;
  let masterGain = null;
  let analyser = null;
  
  // Active Nodes Context
  let activeNodes = [];
  let isPlaying = false;
  let volume = 0.75; // Increased default volume (from 0.45 to 0.75)
  let qualityMode = 'hifi'; // 'eco', 'hifi', 'deepspace'
  let visualizerAnimFrame = null;

  function init() {
    if (audioCtx) return;

    const AudioContextClass = window.AudioContext || window.webkitAudioContext;
    audioCtx = new AudioContextClass();

    analyser = audioCtx.createAnalyser();
    analyser.fftSize = 128;

    masterGain = audioCtx.createGain();
    // Set default volume higher
    masterGain.gain.setValueAtTime(0.0, audioCtx.currentTime);

    analyser.connect(audioCtx.destination);
    masterGain.connect(analyser);
  }

  function cleanActiveNodes() {
    if (activeNodes.length > 0) {
      activeNodes.forEach(node => {
        try {
          node.stop();
        } catch (e) {}
        try {
          node.disconnect();
        } catch (e) {}
      });
      activeNodes = [];
    }
  }

  /**
   * Helper to create a procedural White Noise audio source.
   * Used for generating ambient space wind / solar storm static.
   */
  function createWhiteNoiseNode() {
    const bufferSize = audioCtx.sampleRate * 2; // 2 seconds of noise
    const noiseBuffer = audioCtx.createBuffer(1, bufferSize, audioCtx.sampleRate);
    const output = noiseBuffer.getChannelData(0);
    
    for (let i = 0; i < bufferSize; i++) {
      output[i] = Math.random() * 2 - 1;
    }

    const whiteNoiseSource = audioCtx.createBufferSource();
    whiteNoiseSource.buffer = noiseBuffer;
    whiteNoiseSource.loop = true;
    return whiteNoiseSource;
  }

  function startAmbientHum() {
    if (!audioCtx) init();
    if (audioCtx.state === 'suspended') {
      audioCtx.resume();
    }

    cleanActiveNodes();

    if (qualityMode === 'eco') {
      // ECO Mode: Warm low sine drone (Low CPU)
      const osc = audioCtx.createOscillator();
      osc.type = 'sine';
      osc.frequency.setValueAtTime(55, audioCtx.currentTime); // 55Hz sub hum

      const filter = audioCtx.createBiquadFilter();
      filter.type = 'lowpass';
      filter.frequency.setValueAtTime(100, audioCtx.currentTime);

      osc.connect(filter);
      filter.connect(masterGain);
      osc.start();

      activeNodes = [osc, filter];

    } else if (qualityMode === 'hifi') {
      // HIFI Mode: Sub Drone + Cosmic Space Wind
      // 1. Deep sub cabin hum (detuned sines)
      const sub1 = audioCtx.createOscillator();
      sub1.type = 'sine';
      sub1.frequency.setValueAtTime(55, audioCtx.currentTime); // A1 note
      
      const sub2 = audioCtx.createOscillator();
      sub2.type = 'sine';
      sub2.frequency.setValueAtTime(55.3, audioCtx.currentTime); // detuned

      const subGain = audioCtx.createGain();
      subGain.gain.setValueAtTime(0.55, audioCtx.currentTime);

      sub1.connect(subGain);
      sub2.connect(subGain);
      subGain.connect(masterGain);
      sub1.start();
      sub2.start();

      // 2. Cosmic Space Wind (Bandpass filtered white noise)
      const noise = createWhiteNoiseNode();
      const noiseFilter = audioCtx.createBiquadFilter();
      noiseFilter.type = 'bandpass';
      noiseFilter.frequency.setValueAtTime(450, audioCtx.currentTime);
      noiseFilter.Q.setValueAtTime(3.0, audioCtx.currentTime);

      const noiseGain = audioCtx.createGain();
      noiseGain.gain.setValueAtTime(0.24, audioCtx.currentTime);

      noise.connect(noiseFilter);
      noiseFilter.connect(noiseGain);
      noiseGain.connect(masterGain);
      noise.start();

      // Modulate space wind center frequency slowly (LFO)
      const lfo = audioCtx.createOscillator();
      const lfoGain = audioCtx.createGain();
      lfo.type = 'sine';
      lfo.frequency.setValueAtTime(0.08, audioCtx.currentTime); // Very slow 0.08Hz sweep
      lfoGain.gain.setValueAtTime(180, audioCtx.currentTime); // Sweep bandpass between 270Hz and 630Hz

      lfo.connect(lfoGain);
      lfoGain.connect(noiseFilter.frequency);
      lfo.start();

      activeNodes = [sub1, sub2, subGain, noise, noiseFilter, noiseGain, lfo, lfoGain];

    } else if (qualityMode === 'deepspace') {
      // DEEP SPACE Mode: Sub Drone + Heavy Detuned Chorus + Rich Resonant Space Wind
      // 1. Sub Bass drone
      const sub1 = audioCtx.createOscillator();
      sub1.type = 'sine';
      sub1.frequency.setValueAtTime(55, audioCtx.currentTime);
      
      const sub2 = audioCtx.createOscillator();
      sub2.type = 'triangle';
      sub2.frequency.setValueAtTime(55.25, audioCtx.currentTime);
      
      const sub3 = audioCtx.createOscillator();
      sub3.type = 'sine';
      sub3.frequency.setValueAtTime(110.1, audioCtx.currentTime); // Harmonic

      const subGain = audioCtx.createGain();
      subGain.gain.setValueAtTime(0.65, audioCtx.currentTime);

      sub1.connect(subGain);
      sub2.connect(subGain);
      sub3.connect(subGain);
      subGain.connect(masterGain);
      sub1.start();
      sub2.start();
      sub3.start();

      // 2. Resonant Cosmic Wind
      const noise = createWhiteNoiseNode();
      const noiseFilter = audioCtx.createBiquadFilter();
      noiseFilter.type = 'bandpass';
      noiseFilter.frequency.setValueAtTime(500, audioCtx.currentTime);
      noiseFilter.Q.setValueAtTime(5.0, audioCtx.currentTime); // narrower band = whistly

      const noiseGain = audioCtx.createGain();
      noiseGain.gain.setValueAtTime(0.32, audioCtx.currentTime);

      noise.connect(noiseFilter);
      noiseFilter.connect(noiseGain);
      noiseGain.connect(masterGain);
      noise.start();

      // LFO 1: modulates wind frequency
      const lfo1 = audioCtx.createOscillator();
      const lfo1Gain = audioCtx.createGain();
      lfo1.type = 'sine';
      lfo1.frequency.setValueAtTime(0.06, audioCtx.currentTime);
      lfo1Gain.gain.setValueAtTime(250, audioCtx.currentTime); // wider frequency sweep
      lfo1.connect(lfo1Gain);
      lfo1Gain.connect(noiseFilter.frequency);
      lfo1.start();

      // LFO 2: modulates chorus pitch on sub3 (triangle)
      const lfo2 = audioCtx.createOscillator();
      const lfo2Gain = audioCtx.createGain();
      lfo2.type = 'sine';
      lfo2.frequency.setValueAtTime(0.25, audioCtx.currentTime);
      lfo2Gain.gain.setValueAtTime(1.5, audioCtx.currentTime);
      lfo2.connect(lfo2Gain);
      lfo2Gain.connect(sub2.frequency);
      lfo2.start();

      activeNodes = [sub1, sub2, sub3, subGain, noise, noiseFilter, noiseGain, lfo1, lfo1Gain, lfo2, lfo2Gain];
    }
  }

  function stopAmbientHum() {
    cleanActiveNodes();
  }

  function toggle() {
    if (!audioCtx) init();

    if (isPlaying) {
      // Fade out master
      masterGain.gain.setValueAtTime(masterGain.gain.value, audioCtx.currentTime);
      masterGain.gain.exponentialRampToValueAtTime(0.001, audioCtx.currentTime + 0.5);
      setTimeout(() => {
        if (!isPlaying) {
          stopAmbientHum();
        }
      }, 600);
      isPlaying = false;
    } else {
      // Fade in master
      startAmbientHum();
      masterGain.gain.setValueAtTime(0.001, audioCtx.currentTime);
      masterGain.gain.exponentialRampToValueAtTime(volume, audioCtx.currentTime + 0.7);
      isPlaying = true;
    }
    return isPlaying;
  }

  function setVolume(val) {
    volume = Math.max(0.0, Math.min(1.0, val));
    if (audioCtx && isPlaying) {
      masterGain.gain.setValueAtTime(masterGain.gain.value, audioCtx.currentTime);
      masterGain.gain.linearRampToValueAtTime(volume, audioCtx.currentTime + 0.1);
    }
  }

  function setQuality(mode) {
    if (mode === qualityMode) return;
    qualityMode = mode;
    if (isPlaying) {
      startAmbientHum();
    }
  }

  /**
   * Sci-Fi Mechanical Click Feedbacks.
   * Sweeps frequency down rapidly in a tiny fraction of time.
   */
  function playClick() {
    if (!audioCtx || !isPlaying) return;
    if (audioCtx.state === 'suspended') return;

    const osc = audioCtx.createOscillator();
    const gainNode = audioCtx.createGain();

    osc.type = 'sine';
    osc.frequency.setValueAtTime(2200, audioCtx.currentTime);
    osc.frequency.exponentialRampToValueAtTime(80, audioCtx.currentTime + 0.04);

    gainNode.gain.setValueAtTime(0.12 * (volume / 0.75), audioCtx.currentTime);
    gainNode.gain.exponentialRampToValueAtTime(0.0001, audioCtx.currentTime + 0.04);

    osc.connect(gainNode);
    gainNode.connect(analyser);

    osc.start();
    osc.stop(audioCtx.currentTime + 0.05);
  }

  /**
   * FM Synthesized Sonar Chime / Telemetry Ping.
   * Uses Carrier and Modulator oscillators to generate metallic, resonant pings
   * and routes them through a stereo feedback delay network for massive space feeling.
   */
  function playTelemetryPing(frequency = 1100, isError = false) {
    if (!audioCtx || !isPlaying) return;
    if (audioCtx.state === 'suspended') return;

    // Carrier Oscillator
    const carrier = audioCtx.createOscillator();
    carrier.type = 'sine';
    carrier.frequency.setValueAtTime(frequency, audioCtx.currentTime);

    // Modulator Oscillator (FM synthesis)
    const modulator = audioCtx.createOscillator();
    modulator.type = 'sine';
    modulator.frequency.setValueAtTime(frequency * 1.618, audioCtx.currentTime); // Golden ratio multiplier for complexity

    // Modulation Gain Node
    const modGain = audioCtx.createGain();
    modGain.gain.setValueAtTime(isError ? 800 : 300, audioCtx.currentTime);
    
    // Envelope for modulator index
    modGain.gain.exponentialRampToValueAtTime(0.01, audioCtx.currentTime + 0.25);

    // Envelope for main carrier volume
    const envelope = audioCtx.createGain();
    envelope.gain.setValueAtTime(0.15 * (volume / 0.75), audioCtx.currentTime);
    envelope.gain.exponentialRampToValueAtTime(0.0001, audioCtx.currentTime + (isError ? 0.45 : 0.3));

    // FM Connections
    modulator.connect(modGain);
    modGain.connect(carrier.frequency);

    // Delay Feedback Network (creates echo/reverb)
    const delayNode = audioCtx.createDelay();
    delayNode.delayTime.setValueAtTime(0.16, audioCtx.currentTime); // 160ms delay
    
    const delayFeedback = audioCtx.createGain();
    delayFeedback.gain.setValueAtTime(0.5, audioCtx.currentTime); // 50% feedback decay

    // Connect Carrier through envelope and delay network
    carrier.connect(envelope);
    envelope.connect(delayNode);
    delayNode.connect(delayFeedback);
    delayFeedback.connect(delayNode);

    // Connect dry sound and delayed wet sound to master analyzer
    envelope.connect(analyser);
    delayNode.connect(analyser);

    // Start FM oscillators
    carrier.start();
    modulator.start();
    
    // Stop FM oscillators after decay completes
    carrier.stop(audioCtx.currentTime + 0.6);
    modulator.stop(audioCtx.currentTime + 0.6);
  }

  let telemetryInterval = null;
  function startTelemetryChirpLoop() {
    if (telemetryInterval) clearInterval(telemetryInterval);
    telemetryInterval = setInterval(() => {
      if (isPlaying && Math.random() < 0.35) {
        const freqs = [880, 1100, 1320, 1760];
        const randomFreq = freqs[Math.floor(Math.random() * freqs.length)];
        playTelemetryPing(randomFreq, false);
      }
    }, 4500);
  }
  startTelemetryChirpLoop();

  function updateVisualizer(canvas) {
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    const width = canvas.width;
    const height = canvas.height;

    const bufferLength = analyser ? analyser.frequencyBinCount : 64;
    const dataArray = new Uint8Array(bufferLength);

    function draw() {
      visualizerAnimFrame = requestAnimationFrame(draw);
      ctx.clearRect(0, 0, width, height);

      if (analyser && isPlaying) {
        analyser.getByteFrequencyData(dataArray);
      } else {
        for (let i = 0; i < bufferLength; i++) {
          dataArray[i] = 0;
        }
      }

      const barWidth = (width / bufferLength) * 1.5;
      let barHeight;
      let x = 0;

      for (let i = 0; i < bufferLength; i++) {
        barHeight = (dataArray[i] / 255) * height * 0.85 + 2;

        const intensity = dataArray[i] / 255;
        ctx.fillStyle = `rgba(${Math.floor(intensity * 150)}, ${Math.floor(200 - intensity * 100)}, 255, ${0.4 + intensity * 0.6})`;
        ctx.fillRect(x, height - barHeight, barWidth - 1, barHeight);

        ctx.fillStyle = `rgba(0, 240, 255, ${0.3 + intensity * 0.7})`;
        ctx.fillRect(x, height - barHeight - 2, barWidth - 1, 2);

        x += barWidth;
      }
    }

    if (visualizerAnimFrame) cancelAnimationFrame(visualizerAnimFrame);
    draw();
  }

  return {
    toggle,
    setVolume,
    setQuality,
    playClick,
    playTelemetryPing,
    updateVisualizer,
    getAudioState: () => isPlaying
  };
})();

// Export for node or browser
if (typeof module !== 'undefined') {
  module.exports = SpaceAudio;
}
