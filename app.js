/**
 * 3D Cosmic Observatory Application Controller (ES Module)
 * Manages Three.js scene, camera controls, orbits, telemetry simulations, and HUD/ML/IndexedDB interactions.
 */

import { ProceduralTextures } from './procedural.js?v=2.0';
import { SpaceAudio } from './audio.js?v=2.0';
import { OrbitalML } from './ml.js?v=2.0';
import { ObservatoryDB } from './db.js?v=2.0';

document.addEventListener('DOMContentLoaded', () => {
  // Ensure modules are loaded
  if (typeof THREE === 'undefined') {
    console.error('Three.js failed to load. Check CDN connection.');
    return;
  }

  // State Management
  const state = {
    rotationSpeed: 1.0,
    showGlow: true,
    showClouds: true,
    showOrbits: true,
    showGrid: false,
    showNebula: true,
    activeTarget: 'iss', // Default camera focus
    uptime: 0,
    fps: 60
  };

  // Satellite Configurations
  const satellites = {
    iss: {
      name: "International Space Station",
      alt: 421, // km
      vel: 7.66, // km/s
      radius: 2.32, // Three.js units
      speed: 0.12, // orbital velocity scaling
      inclination: 51.64 * (Math.PI / 180), // tilt
      phase: 0.5, // start offset
      lat: 0,
      lon: 0,
      mesh: null,
      orbitLine: null,
      domElements: {
        alt: document.getElementById('iss-alt'),
        vel: document.getElementById('iss-vel'),
        lat: document.getElementById('iss-lat'),
        lon: document.getElementById('iss-lon'),
        decay: document.getElementById('iss-decay'),
        item: document.getElementById('sat-iss')
      }
    },
    hubble: {
      name: "Hubble Space Telescope",
      alt: 540,
      vel: 7.59,
      radius: 2.65,
      speed: 0.08,
      inclination: 28.5 * (Math.PI / 180),
      phase: 1.8,
      lat: 0,
      lon: 0,
      mesh: null,
      orbitLine: null,
      domElements: {
        alt: document.getElementById('hubble-alt'),
        vel: document.getElementById('hubble-vel'),
        lat: document.getElementById('hubble-lat'),
        lon: document.getElementById('hubble-lon'),
        decay: document.getElementById('hubble-decay'),
        item: document.getElementById('sat-hubble')
      }
    },
    gps: {
      name: "GPS-NAVSTAR 82",
      alt: 20180,
      vel: 3.87,
      radius: 3.85,
      speed: 0.035,
      inclination: 55.0 * (Math.PI / 180),
      phase: 3.2,
      lat: 0,
      lon: 0,
      mesh: null,
      orbitLine: null,
      domElements: {
        alt: document.getElementById('gps-alt'),
        vel: document.getElementById('gps-vel'),
        lat: document.getElementById('gps-lat'),
        lon: document.getElementById('gps-lon'),
        decay: document.getElementById('gps-decay'),
        item: document.getElementById('sat-gps')
      }
    }
  };

  // Three.js Globals
  let scene, camera, renderer, controls;
  let earthBase, earthClouds, earthAtmosphere, coordGrid, spaceSkybox, starfield;
  const clock = new THREE.Clock();

  // Three.js Post-Processing
  let composer, renderPass, bloomPass, customCRTFramePass;

  // System Event Engine State
  const eventEngine = {
    state: 'IDLE', // 'IDLE', 'ALERT_PENDING', 'CALIBRATING', 'RESOLVED'
    activeEvent: null,
    eventsList: [
      {
        id: 'solar_flare',
        title: "SOLAR EMISSION FLARE DETECTED",
        text: "TRACKING CHANNELS JAMMED. DAMPEN CORRELATION DRIFT: DECREASE EARTH ROTATION SPEED BELOW 0.5X.",
        condition: () => state.rotationSpeed < 0.5,
        restoreText: "SOLAR EMISSION FLARE SUBSIDED. CORRELATION DRIFT STABILIZED.",
        revertText: "CORRELATION DAMPING LEVEL: RE-ESTABLISHED."
      },
      {
        id: 'geomagnetic_storm',
        title: "GEOMAGNETIC INDUCTION STORM",
        text: "GIMBAL SENSOR BLINDNESS DETECTED. ENFORCE POSITIONING: ACTIVATE COORDINATE GRID MESH LAYER.",
        condition: () => state.showGrid === true,
        restoreText: "MAGNETIC INDUCTION DETUNED. COORDINATES SYNC OK.",
        revertText: "GIMBAL GRID VECTOR: ALIGNED."
      },
      {
        id: 'atmospheric_drag',
        title: "ATMOSPHERIC IONIZATION DRAG",
        text: "ALTITUDE CALIBRATION DEVIATION GAUGE. STRENGTHEN MODEL TRAJECTORY: DEACTIVATE CLOUD ROTATION.",
        condition: () => state.showClouds === false,
        restoreText: "ATMOSPHERIC DENSITY COAXIAL COMPENSATED. ORBIT DRIFT: OK.",
        revertText: "ORBITAL VECTOR LOCK: SECURE."
      },
      {
        id: 'vhf_interference',
        title: "VHF ANTENNA BANDWIDTH OVERLOAD",
        text: "SYNTHESIZER INTERFERENCE DETECTED. DAMPEN CHANNEL OVERLOAD: DECREASE VOLUME BELOW 25%.",
        condition: () => {
          const volSlider = document.getElementById('volume-slider');
          return volSlider && parseFloat(volSlider.value) < 0.25;
        },
        restoreText: "VHF DUPLEX FREQUENCY BAND DECONGESTED.",
        revertText: "VHF ANTENNA BANDWIDTH MARGIN: IN TOLERANCE."
      }
    ]
  };

  // Initialize Three.js Scene
  function initThree() {
    const container = document.getElementById('canvas-container');
    const width = container.clientWidth;
    const height = container.clientHeight;

    // 1. Scene
    scene = new THREE.Scene();

    // 2. Camera
    camera = new THREE.PerspectiveCamera(45, width / height, 0.1, 1000);
    camera.position.set(5, 4, 7);

    // 3. Renderer
    renderer = new THREE.WebGLRenderer({ antialias: true, alpha: true });
    renderer.setSize(width, height);
    renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
    renderer.toneMapping = THREE.ACESFilmicToneMapping;
    renderer.toneMappingExposure = 1.25;
    container.appendChild(renderer.domElement);

    // 4. Orbit Controls
    controls = new THREE.OrbitControls(camera, renderer.domElement);
    controls.enableDamping = true;
    controls.dampingFactor = 0.05;
    controls.minDistance = 3.0;
    controls.maxDistance = 25.0;

    // 5. Lights
    const ambientLight = new THREE.AmbientLight(0xffffff, 0.12);
    scene.add(ambientLight);

    // Main Sun Directional Light
    const sunLight = new THREE.DirectionalLight(0xffffff, 1.4);
    sunLight.position.set(10, 3, 8);
    scene.add(sunLight);

    // Cyan Neon Fill Light (representing earth glow reflection)
    const neonLight = new THREE.DirectionalLight(0x00f0ff, 0.45);
    neonLight.position.set(-10, -5, -8);
    scene.add(neonLight);

    // 6. Build Planet Elements
    buildObservatoryLayers();

    // 7. Post-Processing Pipeline
    composer = new THREE.EffectComposer(renderer);
    
    renderPass = new THREE.RenderPass(scene, camera);
    composer.addPass(renderPass);

    // UnrealBloomPass: Neon cyan/purple glow for UI and orbital paths
    bloomPass = new THREE.UnrealBloomPass(
      new THREE.Vector2(width, height),
      1.15, // strength
      0.45, // radius
      0.15  // threshold
    );
    composer.addPass(bloomPass);

    // Custom CRT Pass (Chromatic Aberration, Film Grain & Scanline Overlay)
    const customCRTShader = {
      uniforms: {
        tDiffuse: { value: null },
        uResolution: { value: new THREE.Vector2(width, height) },
        uTime: { value: 0.0 }
      },
      vertexShader: `
        varying vec2 vUv;
        void main() {
          vUv = uv;
          gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
        }
      `,
      fragmentShader: `
        uniform sampler2D tDiffuse;
        uniform vec2 uResolution;
        uniform float uTime;
        varying vec2 vUv;

        float rand(vec2 co) {
          return fract(sin(dot(co.xy, vec2(12.9898, 78.233))) * 43758.5453);
        }

        void main() {
          vec2 uv = vUv;
          
          // Chromatic Aberration
          vec2 distVec = uv - 0.5;
          float dist = length(distVec);
          vec2 offset = distVec * dist * 0.0065;
          
          vec4 color;
          color.r = texture2D(tDiffuse, uv - offset).r;
          color.g = texture2D(tDiffuse, uv).g;
          color.b = texture2D(tDiffuse, uv + offset).b;
          color.a = 1.0;
          
          // Animated Film Grain
          float noise = rand(uv + fract(uTime)) * 2.0 - 1.0;
          color.rgb += noise * 0.045;
          
          // Scanline pattern
          float scanline = sin(uv.y * uResolution.y * 1.5) * 0.025;
          color.rgb -= scanline;
          
          gl_FragColor = color;
        }
      `
    };

    customCRTFramePass = new THREE.ShaderPass(customCRTShader);
    composer.addPass(customCRTFramePass);

    // 8. Setup Resizing
    window.addEventListener('resize', onWindowResize);
  }

  // Build Procedural Earth and Space Layers
  function buildObservatoryLayers() {
    // A. Earth Base Globe
    const baseGeo = new THREE.SphereGeometry(2, 64, 64);
    const baseTex = new THREE.CanvasTexture(ProceduralTextures.generateEarthBase(1024, 512));
    const lightsTex = new THREE.CanvasTexture(ProceduralTextures.generateEarthLights(1024, 512));
    
    const baseMat = new THREE.MeshStandardMaterial({
      map: baseTex,
      roughness: 0.62,
      metalness: 0.15,
      emissiveMap: lightsTex,
      emissive: new THREE.Color(0xffbb33),
      emissiveIntensity: 1.6
    });
    earthBase = new THREE.Mesh(baseGeo, baseMat);
    scene.add(earthBase);

    // B. Cloud Layer
    const cloudGeo = new THREE.SphereGeometry(2.03, 64, 64);
    const cloudTex = new THREE.CanvasTexture(ProceduralTextures.generateClouds(1024, 512));
    const cloudMat = new THREE.MeshStandardMaterial({
      map: cloudTex,
      transparent: true,
      opacity: 0.65,
      depthWrite: false
    });
    earthClouds = new THREE.Mesh(cloudGeo, cloudMat);
    scene.add(earthClouds);

    // C. Atmosphere Outer Glow (Custom Fresnel Shader dynamic with camera-to-Sun light angles)
    const glowGeo = new THREE.SphereGeometry(2.18, 64, 64);
    const glowMat = new THREE.ShaderMaterial({
      uniforms: {
        uSunDirection: { value: new THREE.Vector3(10, 3, 8).normalize() }
      },
      vertexShader: `
        varying vec3 vNormal;
        varying vec3 vViewPosition;
        void main() {
          vNormal = normalize(normalMatrix * normal);
          vec4 mvPosition = modelViewMatrix * vec4(position, 1.0);
          vViewPosition = -mvPosition.xyz;
          gl_Position = projectionMatrix * mvPosition;
        }
      `,
      fragmentShader: `
        uniform vec3 uSunDirection;
        varying vec3 vNormal;
        varying vec3 vViewPosition;
        void main() {
          vec3 normal = normalize(vNormal);
          vec3 viewDir = normalize(vViewPosition);
          
          float dotNV = dot(normal, viewDir);
          float fresnel = pow(1.0 - max(0.0, dotNV), 3.0);
          
          float dotNS = dot(normal, normalize(uSunDirection));
          float sunLightIntensity = smoothstep(-0.25, 0.45, dotNS);
          
          vec3 atmosphereColor = mix(vec3(0.0, 0.15, 0.65), vec3(0.0, 0.94, 1.0), sunLightIntensity);
          float finalGlow = fresnel * (sunLightIntensity * 0.9 + 0.1);
          
          gl_FragColor = vec4(atmosphereColor, finalGlow * 0.85);
        }
      `,
      blending: THREE.AdditiveBlending,
      side: THREE.BackSide,
      transparent: true,
      depthWrite: false
    });
    earthAtmosphere = new THREE.Mesh(glowGeo, glowMat);
    scene.add(earthAtmosphere);

    // D. Coordinate Grid Mesh
    const gridGeo = new THREE.SphereGeometry(2.35, 24, 24);
    const gridMat = new THREE.MeshBasicMaterial({
      color: 0x00f0ff,
      wireframe: true,
      transparent: true,
      opacity: 0.06
    });
    coordGrid = new THREE.Mesh(gridGeo, gridMat);
    scene.add(coordGrid);
    coordGrid.visible = state.showGrid;

    // E. Space Nebula Skybox
    const skyGeo = new THREE.SphereGeometry(120, 32, 32);
    const skyTex = new THREE.CanvasTexture(ProceduralTextures.generateNebulaBackground(2048, 1024));
    const skyMat = new THREE.MeshBasicMaterial({
      map: skyTex,
      side: THREE.BackSide,
      depthWrite: false
    });
    spaceSkybox = new THREE.Mesh(skyGeo, skyMat);
    scene.add(spaceSkybox);

    // E2. Twinkling Particle Starfield
    const starsGeometry = new THREE.BufferGeometry();
    const starsCount = 1800;
    const starPositions = new Float32Array(starsCount * 3);
    const starColors = new Float32Array(starsCount * 3);
    const colors = [
      new THREE.Color(0x00f0ff), // Cyan
      new THREE.Color(0x9d4edd), // Purple
      new THREE.Color(0xffffff), // White
      new THREE.Color(0xffaaff)  // Pink
    ];
    for (let i = 0; i < starsCount * 3; i += 3) {
      const u = Math.random();
      const v = Math.random();
      const theta = u * Math.PI * 2;
      const phi = Math.acos(2 * v - 1);
      const r = 35 + Math.random() * 65;
      starPositions[i] = r * Math.sin(phi) * Math.cos(theta);
      starPositions[i + 1] = r * Math.sin(phi) * Math.sin(theta);
      starPositions[i + 2] = r * Math.cos(phi);

      const randColor = Math.random();
      let col = colors[2];
      if (randColor < 0.15) col = colors[0];
      else if (randColor < 0.25) col = colors[1];
      else if (randColor < 0.32) col = colors[3];
      starColors[i] = col.r;
      starColors[i + 1] = col.g;
      starColors[i + 2] = col.b;
    }
    starsGeometry.setAttribute('position', new THREE.BufferAttribute(starPositions, 3));
    starsGeometry.setAttribute('color', new THREE.BufferAttribute(starColors, 3));

    const starTextureCanvas = document.createElement('canvas');
    starTextureCanvas.width = 16;
    starTextureCanvas.height = 16;
    const starCtx = starTextureCanvas.getContext('2d');
    const starGrad = starCtx.createRadialGradient(8, 8, 0, 8, 8, 8);
    starGrad.addColorStop(0, 'rgba(255, 255, 255, 1)');
    starGrad.addColorStop(0.3, 'rgba(255, 255, 255, 0.7)');
    starGrad.addColorStop(1, 'rgba(255, 255, 255, 0)');
    starCtx.fillStyle = starGrad;
    starCtx.fillRect(0, 0, 16, 16);
    const starTexture = new THREE.CanvasTexture(starTextureCanvas);

    const starsMaterial = new THREE.PointsMaterial({
      size: 0.26,
      map: starTexture,
      vertexColors: true,
      transparent: true,
      opacity: 0.85,
      blending: THREE.AdditiveBlending,
      depthWrite: false
    });
    starfield = new THREE.Points(starsGeometry, starsMaterial);
    scene.add(starfield);

    // F. Construct Satellites & Trajectories
    for (const key in satellites) {
      const sat = satellites[key];
      
      const satGeo = new THREE.OctahedronGeometry(0.06, 0);
      const satMat = new THREE.MeshBasicMaterial({
        color: 0x00f0ff,
        wireframe: false
      });
      sat.mesh = new THREE.Mesh(satGeo, satMat);
      
      const helperGeo = new THREE.SphereGeometry(0.12, 8, 8);
      const helperMat = new THREE.MeshBasicMaterial({
        color: 0x00f0ff,
        transparent: true,
        opacity: 0.2,
        blending: THREE.AdditiveBlending
      });
      const helper = new THREE.Mesh(helperGeo, helperMat);
      sat.mesh.add(helper);

      scene.add(sat.mesh);

      // Trajectory Circle
      const points = [];
      const steps = 128;
      for (let i = 0; i <= steps; i++) {
        const theta = (i / steps) * Math.PI * 2;
        const x = sat.radius * Math.cos(theta);
        const y = sat.radius * Math.sin(theta) * Math.sin(sat.inclination);
        const z = sat.radius * Math.sin(theta) * Math.cos(sat.inclination);
        points.push(new THREE.Vector3(x, y, z));
      }
      
      const lineGeo = new THREE.BufferGeometry().setFromPoints(points);
      const lineMat = new THREE.LineBasicMaterial({
        color: key === 'iss' ? 0x00ff66 : (key === 'hubble' ? 0x00f0ff : 0x9d4edd),
        transparent: true,
        opacity: 0.22
      });
      sat.orbitLine = new THREE.Line(lineGeo, lineMat);
      scene.add(sat.orbitLine);
    }
  }

  // Handle Resize
  function onWindowResize() {
    const container = document.getElementById('canvas-container');
    const width = container.clientWidth;
    const height = container.clientHeight;
    
    camera.aspect = width / height;
    camera.updateProjectionMatrix();
    renderer.setSize(width, height);
    
    composer.setSize(width, height);
    bloomPass.setSize(width, height);
    customCRTFramePass.uniforms.uResolution.value.set(width, height);
  }

  /**
   * MOCK TELEMETRY LIVE TLE METHOD (Integration Structure)
   * To connect to a live API (e.g. Celestrak or satellite-js):
   * 1. Query live endpoint: fetch('https://celestrak.org/NORAD/elements/gp.php?NAME=ISS')
   * 2. Receive the raw TLE text line responses.
   * 3. Compute current ECI position via satellite.propagate() using the TLE records.
   * 4. Map ECI coordinate vectors directly to Three.js positions.
   */
  async function fetchLiveTLE(satelliteId) {
    // Standard Integration structural logic
    console.log(`[TLE Integration] Initiating query for ID: ${satelliteId}`);
    
    // Example pseudocode layout:
    // const response = await fetch(`https://celestrak.org/NORAD/elements/gp.php?CATNR=${satelliteId}`);
    // const TLE = await response.text();
    // const satrec = satellite.twoline2satrec(TLE.line1, TLE.line2);
    // const positionAndVelocity = satellite.propagate(satrec, new Date());
    // const positionEci = positionAndVelocity.position;
    // Map positionEci (x,y,z) scaling factor to observatory base globe size (2.0 scale)
  }

  // Update Satellite Positions & Telemetry Data
  function updateSatellites(time) {
    for (const key in satellites) {
      const sat = satellites[key];

      const angle = time * sat.speed * state.rotationSpeed + sat.phase;
      
      const x = sat.radius * Math.cos(angle);
      const y = sat.radius * Math.sin(angle) * Math.sin(sat.inclination);
      const z = sat.radius * Math.sin(angle) * Math.cos(sat.inclination);

      sat.mesh.position.set(x, y, z);

      sat.mesh.rotation.y += 0.01;
      sat.mesh.rotation.z += 0.005;

      const latRad = Math.asin(y / sat.radius);
      sat.lat = latRad * (180 / Math.PI);

      const earthAngle = time * 0.02 * state.rotationSpeed;
      const lonRad = Math.atan2(z, x) - earthAngle;
      let lonDeg = (lonRad * (180 / Math.PI)) % 360;
      if (lonDeg > 180) lonDeg -= 360;
      if (lonDeg < -180) lonDeg += 360;
      sat.lon = lonDeg;

      // Update DOM values
      if (sat.domElements.lat) {
        sat.domElements.lat.innerText = sat.lat.toFixed(2) + '°';
        sat.domElements.lon.innerText = sat.lon.toFixed(2) + '°';
      }

      // Live AI lifespan decay predictions
      if (sat.domElements.decay) {
        if (OrbitalML.getState().isTrained) {
          const mockAlt = key === 'iss' ? 390 : (key === 'hubble' ? 510 : 1180);
          const predVal = OrbitalML.predict(mockAlt);
          if (predVal !== null) {
            sat.domElements.decay.innerText = Math.round(predVal).toLocaleString() + ' DAYS';
          }
        } else {
          sat.domElements.decay.innerText = "UNTRAINED";
        }
      }
    }
  }

  // Move camera to focus on selected satellite
  function focusOnSatellite(key) {
    const sat = satellites[key];
    if (!sat) return;

    state.activeTarget = key;

    for (const k in satellites) {
      satellites[k].domElements.item.classList.remove('active');
    }
    sat.domElements.item.classList.add('active');

    // Pan sound: Select satellite is on left panel -> pan left (-1.5)
    SpaceAudio.playTelemetryPing(key === 'iss' ? 1200 : (key === 'hubble' ? 1500 : 1800), false, -1.5);
    logToConsole(`ACQUIRING ORBIT LINK: FOCUS TARGET SET TO [${sat.name.toUpperCase()}]`);

    const satPos = sat.mesh.position.clone();
    const offsetVec = satPos.clone().normalize().multiplyScalar(1.5);
    const destCamPos = satPos.clone().add(offsetVec).add(new THREE.Vector3(0, 0.5, 0));

    gsap.to(camera.position, {
      x: destCamPos.x,
      y: destCamPos.y,
      z: destCamPos.z,
      duration: 1.5,
      type: 'power2.out',
      onUpdate: () => {
        controls.target.copy(sat.mesh.position);
      }
    });
  }

  // Reset Camera View
  function resetCameraView() {
    state.activeTarget = 'earth';
    SpaceAudio.playClick(0.0); // center channel click

    for (const k in satellites) {
      satellites[k].domElements.item.classList.remove('active');
    }

    logToConsole("RESETTING OBSERVATORY VIEWPORT... HOMING ON EARTH COORDINATE GIMBAL");

    gsap.to(camera.position, {
      x: 5,
      y: 4,
      z: 7,
      duration: 1.5,
      type: 'power2.out',
      onUpdate: () => {
        controls.target.set(0, 0, 0);
      }
    });
  }

  // Draw simulated RF-VHF waves
  const signalCanvas = document.getElementById('signal-vis-canvas');
  function updateSignalVisualizer(time) {
    if (!signalCanvas) return;
    const ctx = signalCanvas.getContext('2d');
    const width = signalCanvas.width;
    const height = signalCanvas.height;

    ctx.clearRect(0, 0, width, height);
    ctx.strokeStyle = 'rgba(0, 240, 255, 0.85)';
    ctx.lineWidth = 1.5;

    ctx.beginPath();
    for (let x = 0; x < width; x++) {
      const isAudPlaying = SpaceAudio.getAudioState();
      const amplitude1 = isAudPlaying ? 16 : 4;
      const amplitude2 = isAudPlaying ? 8 : 2;
      const noise = (Math.random() - 0.5) * (isAudPlaying ? 4 : 1.5);

      const y = height / 2 + 
                Math.sin(x * 0.08 + time * 6) * amplitude1 + 
                Math.cos(x * 0.2 + time * 12) * amplitude2 + 
                noise;
      if (x === 0) {
        ctx.moveTo(x, y);
      } else {
        ctx.lineTo(x, y);
      }
    }
    ctx.stroke();

    const scanX = (time * 60) % width;
    ctx.fillStyle = '#ff0055';
    ctx.beginPath();
    ctx.arc(scanX, height / 2 + Math.sin(scanX * 0.08 + time * 6) * 10, 3, 0, Math.PI * 2);
    ctx.fill();
  }

  // Terminal Feed Logger integrating IndexedDB saving
  const terminalConsole = document.getElementById('terminal-console');
  async function logToConsole(text, type = 'info', persist = true) {
    if (!terminalConsole) return;

    const row = document.createElement('div');
    row.classList.add('terminal-row');
    row.classList.add(type);

    const now = new Date();
    const stamp = `[${String(now.getHours()).padStart(2, '0')}:${String(now.getMinutes()).padStart(2, '0')}:${String(now.getSeconds()).padStart(2, '0')}] `;
    
    row.innerText = stamp + text;
    terminalConsole.appendChild(row);
    terminalConsole.scrollTop = terminalConsole.scrollHeight;

    while (terminalConsole.children.length > 50) {
      terminalConsole.removeChild(terminalConsole.firstChild);
    }

    if (persist) {
      await ObservatoryDB.addLog(stamp + text, type);
    }
  }

  // Restore old logs on page boot
  async function restoreSavedLogs() {
    const logs = await ObservatoryDB.getLogs(50);
    if (logs.length === 0) return;
    
    terminalConsole.innerHTML = '';
    logs.forEach(l => {
      const row = document.createElement('div');
      row.classList.add('terminal-row');
      row.classList.add(l.type);
      row.innerText = l.text;
      terminalConsole.appendChild(row);
    });
    terminalConsole.scrollTop = terminalConsole.scrollHeight;
  }

  // Periodic Telemetry Dumps
  function startConsoleSimulation() {
    setInterval(() => {
      if (Math.random() < 0.4 && eventEngine.state === 'IDLE') {
        const events = [
          { text: "SIGNAL LINK MARGIN: OK [SNR = 22.4 dB]", type: "success" },
          { text: "STATION TELEMETRY BUFFER FLUSHED", type: "info" },
          { text: "CORRECTING ORBITAL PATH DEVIATION (DRAG COMP)", type: "warning" },
          { text: "DOWNLINK SENSOR ARRAY ACTIVE [RATE = 2.4 MBPS]", type: "info" },
          { text: "SOLAR RADIATION LEVEL IN TOLERANCE", type: "success" }
        ];
        
        const keys = Object.keys(satellites);
        const randomSat = satellites[keys[Math.floor(Math.random() * keys.length)]];
        const event = events[Math.floor(Math.random() * events.length)];

        logToConsole(`${randomSat.name.toUpperCase()}: ${event.text}`, event.type);
      }
    }, 5500);
  }

  // System Uptime Tracker
  function startUptimeTracker() {
    const uptimeEl = document.getElementById('sys-uptime').querySelector('span');
    setInterval(() => {
      state.uptime++;
      const hrs = String(Math.floor(state.uptime / 3600)).padStart(2, '0');
      const mins = String(Math.floor((state.uptime % 3600) / 60)).padStart(2, '0');
      const secs = String(state.uptime % 60).padStart(2, '0');
      uptimeEl.innerText = `${hrs}:${mins}:${secs}`;
    }, 1000);
  }

  // Background Loop System Events Simulation
  function startSystemEventsSimulation() {
    setInterval(() => {
      if (eventEngine.state !== 'IDLE') return;

      const events = eventEngine.eventsList;
      const selectedEvent = events[Math.floor(Math.random() * events.length)];

      eventEngine.state = 'ALERT_PENDING';
      eventEngine.activeEvent = selectedEvent;

      // Play Warning Chimes (panning right/left dynamically)
      SpaceAudio.playTelemetryPing(800, true, 0.5);
      setTimeout(() => SpaceAudio.playTelemetryPing(600, true, -0.5), 180);

      // Trigger warning banner
      const banner = document.getElementById('system-alert-banner');
      const msgEl = document.getElementById('system-alert-message');
      msgEl.innerText = `${selectedEvent.title}: ${selectedEvent.text}`;
      banner.style.display = 'block';

      logToConsole(`CRITICAL EVENT DETECTED: ${selectedEvent.title}`, "warning");
      logToConsole(`CALIBRATION RE-ALIGN PROTOCOL INITIATED. REQUIRED: ${selectedEvent.text}`, "info");

      eventEngine.state = 'CALIBRATING';
    }, 70000); // Triggers once every 70 seconds
  }

  // Resolve active alert
  function resolveSystemEvent() {
    eventEngine.state = 'RESOLVED';
    
    // Play Success chimes
    SpaceAudio.playTelemetryPing(1400, false, 0.0);

    const banner = document.getElementById('system-alert-banner');
    banner.style.display = 'none';

    const event = eventEngine.activeEvent;
    logToConsole(`SUCCESS: ${event.restoreText}`, "success");
    logToConsole(`CALIBRATION LINK STATUS: ${event.revertText}`, "success");

    eventEngine.activeEvent = null;

    // Transition back to IDLE after a brief timeout
    setTimeout(() => {
      eventEngine.state = 'IDLE';
    }, 5000);
  }

  // IndexedDB Settings persistence loading
  async function loadPersistedSettings() {
    const rotSpeed = await ObservatoryDB.getSetting('rotationSpeed');
    if (rotSpeed !== undefined && rotSpeed !== null) {
      state.rotationSpeed = parseFloat(rotSpeed);
      if (isNaN(state.rotationSpeed)) state.rotationSpeed = 1.0;
      document.getElementById('speed-slider').value = state.rotationSpeed;
      document.getElementById('speed-val').innerText = state.rotationSpeed.toFixed(1) + 'x';
    }

    const volume = await ObservatoryDB.getSetting('volume');
    if (volume !== undefined && volume !== null) {
      const volFloat = parseFloat(volume);
      if (!isNaN(volFloat)) {
        document.getElementById('volume-slider').value = volFloat;
        document.getElementById('volume-val').innerText = Math.round(volFloat * 100) + '%';
        SpaceAudio.setVolume(volFloat);
      }
    }

    const quality = await ObservatoryDB.getSetting('quality');
    if (quality !== undefined && quality !== null) {
      document.getElementById('quality-select').value = quality;
      SpaceAudio.setQuality(quality);
    }

    const showGlow = await ObservatoryDB.getSetting('showGlow');
    if (showGlow !== undefined && showGlow !== null) {
      state.showGlow = !!showGlow;
      document.getElementById('toggle-glow').checked = state.showGlow;
      if (earthAtmosphere) earthAtmosphere.visible = state.showGlow;
    }

    const showClouds = await ObservatoryDB.getSetting('showClouds');
    if (showClouds !== undefined && showClouds !== null) {
      state.showClouds = !!showClouds;
      document.getElementById('toggle-clouds').checked = state.showClouds;
      if (earthClouds) earthClouds.visible = state.showClouds;
    }

    const showOrbits = await ObservatoryDB.getSetting('showOrbits');
    if (showOrbits !== undefined && showOrbits !== null) {
      state.showOrbits = !!showOrbits;
      document.getElementById('toggle-orbits').checked = state.showOrbits;
      for (const k in satellites) {
        satellites[k].orbitLine.visible = state.showOrbits;
      }
    }

    const showGrid = await ObservatoryDB.getSetting('showGrid');
    if (showGrid !== undefined && showGrid !== null) {
      state.showGrid = !!showGrid;
      document.getElementById('toggle-grid').checked = state.showGrid;
      if (coordGrid) coordGrid.visible = state.showGrid;
    }

    const showNebula = await ObservatoryDB.getSetting('showNebula');
    if (showNebula !== undefined && showNebula !== null) {
      state.showNebula = !!showNebula;
      document.getElementById('toggle-nebula').checked = state.showNebula;
      if (spaceSkybox) spaceSkybox.visible = state.showNebula;
      if (starfield) starfield.visible = state.showNebula;
    }
  }

  // Capture Canvas Screenshot and Persist to IndexedDB
  async function captureTelemetrySnapshot() {
    // Right panel click -> pan right (1.5)
    SpaceAudio.playClick(1.5);
    
    // Ensure render buffer is updated before reading canvas
    composer.render();

    const canvas = renderer.domElement;
    canvas.toBlob(async (blob) => {
      const activeSat = state.activeTarget;
      const targetDetails = satellites[activeSat] ? {
        name: satellites[activeSat].name,
        alt: satellites[activeSat].alt,
        vel: satellites[activeSat].vel,
        lat: satellites[activeSat].lat,
        lon: satellites[activeSat].lon,
        lifespan: satellites[activeSat].domElements.decay.innerText
      } : { name: "Coordinate Gimbal (Earth)", alt: 0, vel: 0, lat: 0, lon: 0, lifespan: "N/A" };

      const metadata = {
        target: activeSat,
        details: targetDetails,
        rotationSpeed: state.rotationSpeed,
        showGlow: state.showGlow,
        showClouds: state.showClouds,
        showOrbits: state.showOrbits,
        showGrid: state.showGrid
      };

      await ObservatoryDB.addSnapshot(blob, metadata);
      logToConsole("DATABASE INTERFACE: TELEMETRY SNAPSHOT SAVED SUCCESSFULLY.", "success");
      loadSnapshotGallery();
    }, 'image/png');
  }

  // Render Saved Snapshots Gallery
  async function loadSnapshotGallery() {
    const container = document.getElementById('snapshot-gallery-container');
    if (!container) return;

    const snapshots = await ObservatoryDB.getSnapshots();
    container.innerHTML = '';

    if (snapshots.length === 0) {
      container.innerHTML = '<div class="no-snapshots" id="no-snapshots-label">NO PERSISTED CAPTURES</div>';
      return;
    }

    snapshots.forEach(snap => {
      const item = document.createElement('div');
      item.className = 'snapshot-item';
      
      const url = URL.createObjectURL(snap.image);
      const timeStr = new Date(snap.timestamp).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit', second: '2-digit' });
      const targetText = snap.metadata.details.name;

      item.innerHTML = `
        <img class="snapshot-thumb" src="${url}" alt="Snapshot thumbnail">
        <div class="snapshot-info">
          <span class="snapshot-time">CAPTURE #${snap.id} - ${timeStr}</span>
          <span class="snapshot-meta">${targetText.toUpperCase()}</span>
        </div>
        <div class="snapshot-actions">
          <button class="snapshot-action-btn download-btn" title="Download Screenshot">
            <svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">
              <path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4M7 10l5 5 5-5M12 15V3"/>
            </svg>
          </button>
          <button class="snapshot-action-btn delete-btn" title="Remove Entry">
            <svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">
              <polyline points="3 6 5 6 21 6M19 6v14a2 2 0 0 1-2 2H7a2 2 0 0 1-2-2V6m3 0V4a2 2 0 0 1 2-2h4a2 2 0 0 1 2 2v2M10 11v6M14 11v6"/>
            </svg>
          </button>
        </div>
      `;

      // Click to view modal overlay details
      item.querySelector('.snapshot-thumb').addEventListener('click', () => {
        showSnapshotOverlayPreview(url, snap);
      });

      // Download snapshot file
      item.querySelector('.download-btn').addEventListener('click', (e) => {
        e.stopPropagation();
        SpaceAudio.playTelemetryPing(1600, false, 1.5); // Rich telemetry export chime
        const a = document.createElement('a');
        a.href = url;
        a.download = `cosmic_observatory_snapshot_${snap.id}.png`;
        a.click();
      });

      // Remove entry
      item.querySelector('.delete-btn').addEventListener('click', async (e) => {
        e.stopPropagation();
        await ObservatoryDB.deleteSnapshot(snap.id);
        SpaceAudio.playTelemetryPing(900, true, 1.5); // right channel warning ping
        URL.revokeObjectURL(url);
        loadSnapshotGallery();
      });

      container.appendChild(item);
    });
  }

  // Overlay preview window for snapshot
  function showSnapshotOverlayPreview(imgUrl, snap) {
    SpaceAudio.playClick(0.0);

    const overlay = document.createElement('div');
    overlay.className = 'snapshot-overlay';

    const details = snap.metadata.details;
    overlay.innerHTML = `
      <img class="snapshot-preview-img" src="${imgUrl}" alt="Full Telemetry Snapshot">
      <div class="snapshot-preview-details">
        <h3>OBSERVATORY STATE CAPTURE #${snap.id}</h3>
        <p>ACTIVE FOCUS GIMBAL: ${details.name.toUpperCase()}</p>
        <p>ORBIT ALTITUDE: ${details.alt.toLocaleString()} KM | ORBIT VELOCITY: ${details.vel} KM/S</p>
        <p>COORDINATES: LAT ${details.lat.toFixed(4)}° / LON ${details.lon.toFixed(4)}°</p>
        <p style="color:var(--color-orange)">MODEL DECAY TIMELINE: ${details.lifespan}</p>
        <p style="font-size:0.75rem; color:var(--color-muted); margin-top:10.px">CLICK ANYWHERE TO DISMISS DATA LOCK</p>
      </div>
    `;

    overlay.addEventListener('click', () => {
      overlay.remove();
      SpaceAudio.playClick(0.0);
    });

    document.body.appendChild(overlay);
  }

  // Hook Up Controls and DOM Events
  function hookControls() {
    // Rotation Speed Slider
    const speedSlider = document.getElementById('speed-slider');
    const speedVal = document.getElementById('speed-val');
    speedSlider.addEventListener('input', (e) => {
      state.rotationSpeed = parseFloat(e.target.value);
      speedVal.innerText = state.rotationSpeed.toFixed(1) + 'x';
      SpaceAudio.playDialTick(1.5); // quiet notch tick
    });
    speedSlider.addEventListener('change', async (e) => {
      SpaceAudio.playClick(1.5); // solid release click
      await ObservatoryDB.saveSetting('rotationSpeed', state.rotationSpeed);
    });

    // Synth Volume Slider
    const volumeSlider = document.getElementById('volume-slider');
    const volumeVal = document.getElementById('volume-val');
    volumeSlider.addEventListener('input', (e) => {
      const val = parseFloat(e.target.value);
      volumeVal.innerText = Math.round(val * 100) + '%';
      SpaceAudio.setVolume(val);
      SpaceAudio.playDialTick(1.5);
    });
    volumeSlider.addEventListener('change', async (e) => {
      const val = parseFloat(e.target.value);
      SpaceAudio.playClick(1.5);
      await ObservatoryDB.saveSetting('volume', val);
    });

    // Synth Quality Selector
    const qualitySelect = document.getElementById('quality-select');
    qualitySelect.addEventListener('change', async (e) => {
      SpaceAudio.setQuality(e.target.value);
      SpaceAudio.playClick(1.5);
      logToConsole(`AUDIO: CALIBRATING OSCILLATOR PROFILE [${e.target.value.toUpperCase()}]`);
      await ObservatoryDB.saveSetting('quality', e.target.value);
    });

    // Layer Toggles
    const setupToggle = (id, property, targetMesh) => {
      const el = document.getElementById(id);
      el.addEventListener('change', async (e) => {
        state[property] = e.target.checked;
        if (targetMesh) {
          targetMesh.visible = state[property];
        }
        SpaceAudio.playClick(1.5);
        logToConsole(`CALIBRATION: TOGGLED LAYER [${property.toUpperCase()}] to ${state[property] ? 'ON' : 'OFF'}`);
        await ObservatoryDB.saveSetting(property, state[property]);
      });
    };

    setupToggle('toggle-glow', 'showGlow', earthAtmosphere);
    setupToggle('toggle-clouds', 'showClouds', earthClouds);
    setupToggle('toggle-orbits', 'showOrbits', null);
    setupToggle('toggle-grid', 'showGrid', coordGrid);

    // Toggle nebula and starfield together
    document.getElementById('toggle-nebula').addEventListener('change', async (e) => {
      state.showNebula = e.target.checked;
      spaceSkybox.visible = state.showNebula;
      if (starfield) starfield.visible = state.showNebula;
      SpaceAudio.playClick(1.5);
      logToConsole(`CALIBRATION: TOGGLED LAYER [COSMIC SKYBOX] to ${state.showNebula ? 'ON' : 'OFF'}`);
      await ObservatoryDB.saveSetting('showNebula', state.showNebula);
    });

    document.getElementById('toggle-orbits').addEventListener('change', (e) => {
      for (const key in satellites) {
        satellites[key].orbitLine.visible = e.target.checked;
      }
    });

    // Reset View Button
    document.getElementById('reset-cam-btn').addEventListener('click', resetCameraView);

    // Capture Snapshot Button
    document.getElementById('capture-snapshot-btn').addEventListener('click', captureTelemetrySnapshot);

    // Satellite selector clicks
    for (const key in satellites) {
      const item = satellites[key].domElements.item;
      item.addEventListener('click', () => {
        focusOnSatellite(key);
        if (window.innerWidth <= 900) {
          switchMobileTab('map');
        }
      });
    }

    // Audio Toggle Button
    const audioBtn = document.getElementById('audio-toggle-btn');
    audioBtn.addEventListener('click', () => {
      const active = SpaceAudio.toggle();
      if (active) {
        audioBtn.classList.remove('muted');
        audioBtn.innerHTML = `
          <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">
            <polygon points="11 5 6 9 2 9 2 15 6 15 11 19 11 5"></polygon>
            <path d="M19.07 4.93a10 10 0 0 1 0 14.14M15.54 8.46a5 5 0 0 1 0 7.07" class="sound-waves"></path>
          </svg>
          Audio Synth: ON
        `;
        logToConsole("SYNTHESIZER CORE ENABLED: AUDIO RESUMED.", "success");
        SpaceAudio.playSystemChime(true, 0.0); // Ascending system initialization chime
      } else {
        audioBtn.classList.add('muted');
        audioBtn.innerHTML = `
          <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">
            <polygon points="11 5 6 9 2 9 2 15 6 15 11 19 11 5"></polygon>
            <line x1="23" y1="9" x2="17" y2="15"></line>
            <line x1="17" y1="9" x2="23" y2="15"></line>
          </svg>
          Audio Synth: OFF
        `;
        logToConsole("SYNTHESIZER CORE MUTED.", "warning");
        SpaceAudio.playSystemChime(false, 0.0); // Descending system power down chime
      }
      
      const visCanvas = document.getElementById('audio-vis-canvas');
      SpaceAudio.updateVisualizer(visCanvas);
    });

    // ==========================================================================
    // AI Telemetry Lab Event Listeners
    // ==========================================================================
    const aiModal = document.getElementById('ai-lab-modal');
    const openAiBtn = document.getElementById('open-ai-btn');
    const closeAiBtn = document.getElementById('close-ai-btn');
    
    const epochsSlider = document.getElementById('ai-epochs-slider');
    const epochsVal = document.getElementById('ai-epochs-val');
    const splitSlider = document.getElementById('ai-split-slider');
    const splitVal = document.getElementById('ai-split-val');
    
    const trainAiBtn = document.getElementById('train-ai-btn');
    const trainStatus = document.getElementById('ai-train-status');
    const trainLossText = document.getElementById('ai-train-loss');
    const valLossText = document.getElementById('ai-val-loss');

    // Open AI Dialog
    openAiBtn.addEventListener('click', () => {
      aiModal.style.display = 'flex';
      SpaceAudio.playClick(1.5);
      logToConsole("AI LAB: INITIALIZED VISUAL WORKSPACE");
      
      OrbitalML.plotLoss();
      OrbitalML.plotRegression();

      if (window.innerWidth <= 900) {
        const buttons = document.querySelectorAll('.mobile-tab-btn');
        buttons.forEach(btn => {
          if (btn.getAttribute('data-tab') === 'ailab') btn.classList.add('active');
          else btn.classList.remove('active');
        });
      }
    });

    // Close AI Dialog
    closeAiBtn.addEventListener('click', () => {
      aiModal.style.display = 'none';
      SpaceAudio.playClick(1.5);
      if (window.innerWidth <= 900) {
        switchMobileTab('map');
      }
    });

    // Epochs slider label update
    epochsSlider.addEventListener('input', (e) => {
      epochsVal.innerText = e.target.value;
      SpaceAudio.playDialTick(1.5);
    });
    epochsSlider.addEventListener('change', () => {
      SpaceAudio.playClick(1.5);
    });

    // Train/Val split slider label update
    splitSlider.addEventListener('input', (e) => {
      splitVal.innerText = e.target.value + '% / ' + (100 - e.target.value) + '%';
      SpaceAudio.playDialTick(1.5);
    });
    splitSlider.addEventListener('change', () => {
      SpaceAudio.playClick(1.5);
    });

    // Train button logic
    trainAiBtn.addEventListener('click', async () => {
      if (OrbitalML.getState().isTraining) return;

      SpaceAudio.playClick(1.5);
      trainStatus.innerText = "TRAINING...";
      trainStatus.classList.add('training-pulse');
      trainStatus.style.color = "var(--color-orange)";
      trainAiBtn.disabled = true;
      trainAiBtn.innerText = "TRAINING...";

      logToConsole("AI LAB: NEURAL NETWORK TRAINING INITIATED. COMPUTING TENSORS...");

      const epochs = parseInt(epochsSlider.value);
      const split = parseFloat(splitSlider.value) / 100;

      // Run tf.js background worker training
      await OrbitalML.train(epochs, split, (epoch, loss, valLoss) => {
        trainLossText.innerText = loss.toFixed(6);
        valLossText.innerText = valLoss.toFixed(6);
        
        if (epoch % 5 === 0) {
          SpaceAudio.playTelemetryPing(1000 + epoch * 4, false, 0.0);
        }
      });

      // Complete
      trainStatus.innerText = "TRAINED";
      trainStatus.classList.remove('training-pulse');
      trainStatus.style.color = "var(--color-green)";
      trainAiBtn.disabled = false;
      trainAiBtn.innerText = "RETRAIN NEURAL NET";

      SpaceAudio.playTelemetryPing(1400, false, 0.0);
      logToConsole("AI LAB: NEURAL NETWORK TRAINING COMPLETED. MODEL LOADED TO RUNTIME.", "success");
    });

    // ==========================================================================
    // Mobile Navigation Tabs Controller
    // ==========================================================================
    function switchMobileTab(tabId) {
      const buttons = document.querySelectorAll('.mobile-tab-btn');
      buttons.forEach(btn => {
        if (btn.getAttribute('data-tab') === tabId) {
          btn.classList.add('active');
        } else {
          btn.classList.remove('active');
        }
      });

      document.body.classList.remove('tab-active-targets', 'tab-active-calibrate');

      if (tabId === 'targets') {
        document.body.classList.add('tab-active-targets');
        aiModal.style.display = 'none';
        logToConsole("MOBILE SYSTEM: NAVIGATION TARGETS ACTIVE");
      } else if (tabId === 'calibrate') {
        document.body.classList.add('tab-active-calibrate');
        aiModal.style.display = 'none';
        logToConsole("MOBILE SYSTEM: NAVIGATION CALIBRATION ACTIVE");
      } else if (tabId === 'ailab') {
        aiModal.style.display = 'flex';
        OrbitalML.plotLoss();
        OrbitalML.plotRegression();
        logToConsole("MOBILE SYSTEM: AI OBSERVATORY PORTAL LOADED");
      } else {
        aiModal.style.display = 'none';
        logToConsole("MOBILE SYSTEM: 3D VIEWPORT MAP ACTIVE");
      }
    }

    document.querySelectorAll('.mobile-tab-btn').forEach(btn => {
      btn.addEventListener('click', () => {
        const tab = btn.getAttribute('data-tab');
        SpaceAudio.playClick(0.0);
        switchMobileTab(tab);
      });
    });

    // Apply GSAP magnetic effect to buttons & sliders
    applyMagneticUI();
  }

  // GSAP Magnetic UI physics builder
  function applyMagneticUI() {
    const magneticElements = document.querySelectorAll('.cyber-btn, .audio-toggle-btn, .cyber-slider');
    magneticElements.forEach(el => {
      el.addEventListener('mousemove', (e) => {
        const rect = el.getBoundingClientRect();
        const x = e.clientX - rect.left - rect.width / 2;
        const y = e.clientY - rect.top - rect.height / 2;
        
        gsap.to(el, {
          x: x * 0.22,
          y: y * 0.22,
          duration: 0.3,
          ease: 'power2.out'
        });
      });
      
      el.addEventListener('mouseleave', () => {
        gsap.to(el, {
          x: 0,
          y: 0,
          duration: 0.5,
          ease: 'elastic.out(1, 0.3)'
        });
      });
    });
  }

  // Core Render Loop
  function animate() {
    requestAnimationFrame(animate);

    const time = clock.getElapsedTime();

    controls.update();

    if (earthBase) {
      earthBase.rotation.y = time * 0.02 * state.rotationSpeed;
    }

    if (earthClouds && state.showClouds) {
      earthClouds.rotation.y = time * 0.024 * state.rotationSpeed;
    }

    if (earthAtmosphere) {
      // Calculate dynamic view-space Sun position vector
      const sunDir = new THREE.Vector3(10, 3, 8).normalize();
      sunDir.transformDirection(camera.matrixWorldInverse);
      earthAtmosphere.material.uniforms.uSunDirection.value.copy(sunDir);
    }

    updateSatellites(time);

    if (state.activeTarget !== 'earth' && satellites[state.activeTarget]) {
      controls.target.copy(satellites[state.activeTarget].mesh.position);
    }

    if (starfield && state.showNebula) {
      starfield.rotation.y = time * 0.002;
      starfield.rotation.x = time * 0.0006;
    }

    updateSignalVisualizer(time);

    // Check System Event Resolution
    if (eventEngine.state === 'CALIBRATING' && eventEngine.activeEvent) {
      if (eventEngine.activeEvent.condition()) {
        resolveSystemEvent();
      }
    }

    // Update shaders uTime
    if (customCRTFramePass) {
      customCRTFramePass.uniforms.uTime.value = time;
    }

    // Render via post-processing composer
    if (composer) {
      composer.render();
    } else {
      renderer.render(scene, camera);
    }
  }

  // Orchestrated App Start
  async function boot() {
    initThree();
    hookControls();
    startConsoleSimulation();
    startUptimeTracker();
    startSystemEventsSimulation();
    
    // Initial data restores from db
    try {
      await restoreSavedLogs();
      await loadPersistedSettings();
      await loadSnapshotGallery();
    } catch (dbErr) {
      console.warn("DB restore failed, running with defaults:", dbErr);
      logToConsole("DATABASE INTERFACE OFFLINE: OPERATING IN VOLATILE MEMORY MODE.", "warning", false);
    }

    animate();

    logToConsole("COSMIC OBSERVATORY INITIALIZED. SHADER PIPELINES RENDER COMPLETED.", "success");

    // Register PWA Service Worker securely
    if ('serviceWorker' in navigator) {
      window.addEventListener('load', () => {
        navigator.serviceWorker.register('./sw.js')
          .then((reg) => {
            console.log('[Service Worker] Registered successfully:', reg.scope);
            logToConsole("SECURE DATA STORAGE LINK ESTABLISHED (SERVICE WORKER ACTIVE)", "success");
          })
          .catch((err) => {
            console.error('[Service Worker] Registration failed:', err);
            logToConsole("SECURITY PROTOCOL ERROR: DATA OFFLINE SYNCHRONIZATION FAULT", "warning");
          });
      });
    }
  }

  boot();
});
