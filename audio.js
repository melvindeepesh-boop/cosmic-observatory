/**
 * Upgraded Sci-Fi Audio Synthesizer and Visualizer for the 3D Cosmic Observatory.
 * Uses Web Audio API for high-end procedural sound synthesis (Sub-bass, LFO filters,
 * space wind noise generators, FM synthesis, and delay feedback loops).
 */

export const SpaceAudio = (() => {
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
   * Helper to create a spatialized Web Audio PannerNode.
   * Pan ranges from -1.5 (left) to 1.5 (right).
   */
  function createPanner(panValue = 0) {
    if (!audioCtx) return null;
    const panner = audioCtx.createPanner();
    panner.panningModel = 'HRTF';
    panner.distanceModel = 'inverse';
    
    // Set source position based on panning argument
    panner.positionX.setValueAtTime(panValue, audioCtx.currentTime);
    panner.positionY.setValueAtTime(0, audioCtx.currentTime);
    panner.positionZ.setValueAtTime(0, audioCtx.currentTime);
    
    // Configure listener
    if (audioCtx.listener) {
      const listener = audioCtx.listener;
      if (listener.positionX) {
        listener.positionX.setValueAtTime(0, audioCtx.currentTime);
        listener.positionY.setValueAtTime(0, audioCtx.currentTime);
        listener.positionZ.setValueAtTime(0, audioCtx.currentTime);
        listener.forwardX.setValueAtTime(0, audioCtx.currentTime);
        listener.forwardY.setValueAtTime(0, audioCtx.currentTime);
        listener.forwardZ.setValueAtTime(-1, audioCtx.currentTime);
        listener.upX.setValueAtTime(0, audioCtx.currentTime);
        listener.upY.setValueAtTime(1, audioCtx.currentTime);
        listener.upZ.setValueAtTime(0, audioCtx.currentTime);
      } else {
        listener.setPosition(0, 0, 0);
        listener.setOrientation(0, 0, -1, 0, 1, 0);
      }
    }
    return panner;
  }

  /**
   * Sci-Fi Mechanical Click Feedbacks.
   * Uses a dual-oscillator synthesis model to create a realistic mechanical click transient.
   */
  function playClick(panValue = 0) {
    if (!audioCtx) {
      init();
    }
    if (!audioCtx) return;
    if (audioCtx.state === 'suspended') {
      audioCtx.resume();
    }

    // 1. High frequency transient chirp (the "click" onset)
    const clickOsc = audioCtx.createOscillator();
    const clickGain = audioCtx.createGain();
    clickOsc.type = 'sine';
    clickOsc.frequency.setValueAtTime(4200, audioCtx.currentTime);
    clickOsc.frequency.exponentialRampToValueAtTime(700, audioCtx.currentTime + 0.012);
    clickGain.gain.setValueAtTime(0.06 * (volume / 0.75), audioCtx.currentTime);
    clickGain.gain.exponentialRampToValueAtTime(0.0001, audioCtx.currentTime + 0.012);

    // 2. Warmer body decay (the mechanical button travel)
    const bodyOsc = audioCtx.createOscillator();
    const bodyGain = audioCtx.createGain();
    bodyOsc.type = 'triangle';
    bodyOsc.frequency.setValueAtTime(1400, audioCtx.currentTime);
    bodyOsc.frequency.exponentialRampToValueAtTime(120, audioCtx.currentTime + 0.035);
    bodyGain.gain.setValueAtTime(0.09 * (volume / 0.75), audioCtx.currentTime);
    bodyGain.gain.exponentialRampToValueAtTime(0.0001, audioCtx.currentTime + 0.035);

    const panner = createPanner(panValue);

    clickOsc.connect(clickGain);
    bodyOsc.connect(bodyGain);

    if (panner) {
      clickGain.connect(panner);
      bodyGain.connect(panner);
      panner.connect(analyser);
    } else {
      clickGain.connect(analyser);
      bodyGain.connect(analyser);
    }

    clickOsc.start();
    bodyOsc.start();

    clickOsc.stop(audioCtx.currentTime + 0.02);
    bodyOsc.stop(audioCtx.currentTime + 0.05);

    // Cleanup nodes
    setTimeout(() => {
      try {
        clickOsc.disconnect();
        bodyOsc.disconnect();
        clickGain.disconnect();
        bodyGain.disconnect();
        if (panner) panner.disconnect();
      } catch (err) {}
    }, 200);
  }

  /**
   * FM Synthesized Sonar Chime / Telemetry Ping.
   * Uses Carrier and Modulator oscillators to generate metallic, resonant pings
   * and routes them through a stereo feedback delay network for massive space feeling.
   */
  function playTelemetryPing(frequency = 1100, isError = false, panValue = 0) {
    if (!audioCtx) {
      init();
    }
    if (!audioCtx) return;
    if (audioCtx.state === 'suspended') {
      audioCtx.resume();
    }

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
    envelope.gain.exponentialRampToValueAtTime(0.0001, audioCtx.currentTime + (isError ? 0.6 : 0.4));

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

    const panner = createPanner(panValue);

    // Connect dry sound and delayed wet sound to panner (or directly to analyzer if panner is null)
    if (panner) {
      envelope.connect(panner);
      delayNode.connect(panner);
      panner.connect(analyser);
    } else {
      envelope.connect(analyser);
      delayNode.connect(analyser);
    }

    // Start FM oscillators
    carrier.start();
    modulator.start();
    
    // Stop FM oscillators after decay completes
    carrier.stop(audioCtx.currentTime + 0.8);
    modulator.stop(audioCtx.currentTime + 0.8);

    // Cleanup nodes to prevent leaks
    setTimeout(() => {
      try {
        carrier.disconnect();
        modulator.disconnect();
        modGain.disconnect();
        envelope.disconnect();
        delayNode.disconnect();
        delayFeedback.disconnect();
        if (panner) panner.disconnect();
      } catch (err) {}
    }, 2000);
  }

  /**
   * Play dynamic arpeggiated chimes for system state changes (Enable/Disable).
   * Generates beautiful sweeping melodies that pan from speaker to speaker.
   */
  function playSystemChime(isEnable = true, panValue = 0) {
    if (!audioCtx) {
      init();
    }
    if (!audioCtx) return;
    if (audioCtx.state === 'suspended') {
      audioCtx.resume();
    }

    const now = audioCtx.currentTime;
    const notes = isEnable ? [523.25, 659.25, 783.99, 1046.50] : [880.0, 659.25, 440.0];
    const duration = isEnable ? 0.08 : 0.12;

    notes.forEach((freq, idx) => {
      const time = now + idx * duration;
      
      const osc = audioCtx.createOscillator();
      const gainNode = audioCtx.createGain();
      
      osc.type = isEnable ? 'sine' : 'triangle';
      osc.frequency.setValueAtTime(freq, time);
      
      gainNode.gain.setValueAtTime(0.0, time);
      gainNode.gain.linearRampToValueAtTime(0.12 * (volume / 0.75), time + 0.02);
      gainNode.gain.exponentialRampToValueAtTime(0.0001, time + (isEnable ? 0.3 : 0.45));

      // Auto panning sweep!
      let currentPan = panValue;
      if (panValue === 0) {
        const factor = idx / (notes.length - 1);
        currentPan = isEnable ? -1.0 + factor * 2.0 : 1.0 - factor * 2.0;
      }
      
      const panner = createPanner(currentPan);

      osc.connect(gainNode);
      if (panner) {
        gainNode.connect(panner);
        panner.connect(analyser);
      } else {
        gainNode.connect(analyser);
      }

      osc.start(time);
      osc.stop(time + (isEnable ? 0.4 : 0.6));

      // Cleanup
      setTimeout(() => {
        try {
          osc.disconnect();
          gainNode.disconnect();
          if (panner) panner.disconnect();
        } catch (err) {}
      }, (idx * duration + 1) * 1000);
    });
  }

  /**
   * Ultra-short, quiet mechanical tick for sliders and dials.
   * Emulates physical detents/notches.
   */
  function playDialTick(panValue = 0) {
    if (!audioCtx) {
      init();
    }
    if (!audioCtx) return;
    if (audioCtx.state === 'suspended') {
      audioCtx.resume();
    }

    const osc = audioCtx.createOscillator();
    const gainNode = audioCtx.createGain();
    const panner = createPanner(panValue);

    osc.type = 'sine';
    osc.frequency.setValueAtTime(5500, audioCtx.currentTime);
    osc.frequency.exponentialRampToValueAtTime(1000, audioCtx.currentTime + 0.006);

    gainNode.gain.setValueAtTime(0.018 * (volume / 0.75), audioCtx.currentTime);
    gainNode.gain.exponentialRampToValueAtTime(0.0001, audioCtx.currentTime + 0.006);

    osc.connect(gainNode);
    if (panner) {
      gainNode.connect(panner);
      panner.connect(analyser);
    } else {
      gainNode.connect(analyser);
    }

    osc.start();
    osc.stop(audioCtx.currentTime + 0.01);

    setTimeout(() => {
      try {
        osc.disconnect();
        gainNode.disconnect();
        if (panner) panner.disconnect();
      } catch (err) {}
    }, 100);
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
    playSystemChime,
    playDialTick,
    updateVisualizer,
    getAudioState: () => isPlaying
  };
})();
