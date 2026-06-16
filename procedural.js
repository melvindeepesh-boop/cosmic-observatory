/**
 * Procedural Textures Generator for the 3D Cosmic Observatory
 * Generates high-fidelity textures using HTML5 Canvas and 3D Value Noise.
 */

const ProceduralTextures = (() => {
  // Simple 3D Value Noise implementation
  const kMaxTable = 256;
  const kTableMask = kMaxTable - 1;
  const rTable = new Float32Array(kMaxTable);
  const pTable = new Uint8Array(kMaxTable * 2);

  // Initialize pseudo-random tables
  for (let i = 0; i < kMaxTable; i++) {
    rTable[i] = Math.random();
    pTable[i] = i;
  }
  // Shuffle table
  for (let i = kMaxTable - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    const temp = pTable[i];
    pTable[i] = pTable[j];
    pTable[j] = temp;
  }
  for (let i = 0; i < kMaxTable; i++) {
    pTable[kMaxTable + i] = pTable[i];
  }

  function fade(t) {
    return t * t * t * (t * (t * 6 - 15) + 10);
  }

  function lerp(t, a, b) {
    return a + t * (b - a);
  }

  function noise3D(x, y, z) {
    const X = Math.floor(x) & kTableMask;
    const Y = Math.floor(y) & kTableMask;
    const Z = Math.floor(z) & kTableMask;

    const xf = x - Math.floor(x);
    const yf = y - Math.floor(y);
    const zf = z - Math.floor(z);

    const u = fade(xf);
    const v = fade(yf);
    const w = fade(zf);

    const a = pTable[X] + Y;
    const aa = pTable[a] + Z;
    const ab = pTable[a + 1] + Z;
    const b = pTable[X + 1] + Y;
    const ba = pTable[b] + Z;
    const bb = pTable[b + 1] + Z;

    const n000 = rTable[pTable[aa]];
    const n001 = rTable[pTable[aa + 1]];
    const n010 = rTable[pTable[ab]];
    const n011 = rTable[pTable[ab + 1]];
    const n100 = rTable[pTable[ba]];
    const n101 = rTable[pTable[ba + 1]];
    const n110 = rTable[pTable[bb]];
    const n111 = rTable[pTable[bb + 1]];

    const x1 = lerp(u, n000, n100);
    const x2 = lerp(u, n010, n110);
    const x3 = lerp(u, n001, n101);
    const x4 = lerp(u, n011, n111);

    const y1 = lerp(v, x1, x2);
    const y2 = lerp(v, x3, x4);

    return lerp(w, y1, y2);
  }

  function fbm3D(x, y, z, octaves = 5) {
    let value = 0;
    let amplitude = 0.5;
    let frequency = 1.0;
    for (let i = 0; i < octaves; i++) {
      value += amplitude * noise3D(x * frequency, y * frequency, z * frequency);
      amplitude *= 0.5;
      frequency *= 2.0;
    }
    return value;
  }

  // Pre-calculate 3D mapping from Equirectangular coordinates (u, v)
  function getSphereCoord(u, v) {
    const theta = u * Math.PI * 2;
    const phi = v * Math.PI;
    return {
      x: Math.sin(phi) * Math.cos(theta),
      y: Math.cos(phi),
      z: Math.sin(phi) * Math.sin(theta)
    };
  }

  /**
   * Generates Earth's main holographic surface texture.
   * Cybernetic theme: deep dark blue oceans with glowing neon cyan/purple landmass outlines.
   */
  function generateEarthBase(width = 1024, height = 512) {
    const canvas = document.createElement('canvas');
    canvas.width = width;
    canvas.height = height;
    const ctx = canvas.getContext('2d');

    const imgData = ctx.createImageData(width, height);
    const data = imgData.data;

    // Buffer to store land (true) / ocean (false) for edge detection
    const grid = new Uint8Array(width * height);

    // Step 1: Compute heights
    for (let y = 0; y < height; y++) {
      const v = y / height;
      for (let x = 0; x < width; x++) {
        const u = x / width;
        const s = getSphereCoord(u, v);
        // Base scale for continents
        const h = fbm3D(s.x * 2.5 + 50, s.y * 2.5 + 20, s.z * 2.5 + 10, 5);
        grid[y * width + x] = h > 0.46 ? 1 : 0;
      }
    }

    // Step 2: Render Earth base texture
    for (let y = 0; y < height; y++) {
      for (let x = 0; x < width; x++) {
        const idx = (y * width + x) * 4;
        const isLand = grid[y * width + x];

        // Check if on the border of land/water
        let isEdge = false;
        if (isLand) {
          // Check neighbors
          const left = grid[y * width + ((x - 1 + width) % width)];
          const right = grid[y * width + ((x + 1) % width)];
          const up = y > 0 ? grid[(y - 1) * width + x] : 1;
          const down = y < height - 1 ? grid[(y + 1) * width + x] : 1;

          if (!left || !right || !up || !down) {
            isEdge = true;
          }
        }

        if (isEdge) {
          // Bright Cyan neon border
          data[idx] = 0;       // R
          data[idx + 1] = 240; // G
          data[idx + 2] = 255; // B
          data[idx + 3] = 255; // A
        } else if (isLand) {
          // Dark metallic gray landmass
          data[idx] = 18;
          data[idx + 1] = 24;
          data[idx + 2] = 38;
          data[idx + 3] = 255;
        } else {
          // Deep space blue/black ocean
          data[idx] = 4;
          data[idx + 1] = 8;
          data[idx + 2] = 18;
          data[idx + 3] = 255;
        }
      }
    }

    ctx.putImageData(imgData, 0, 0);

    // Step 3: Draw digital overlays (grid lines, orbital nodes) on the ocean
    ctx.strokeStyle = 'rgba(0, 240, 255, 0.04)';
    ctx.lineWidth = 1;

    // Draw latitude lines
    for (let y = 0; y < height; y += 32) {
      ctx.beginPath();
      ctx.moveTo(0, y);
      ctx.lineTo(width, y);
      ctx.stroke();
    }
    // Draw longitude lines
    for (let x = 0; x < width; x += 32) {
      ctx.beginPath();
      ctx.moveTo(x, 0);
      ctx.lineTo(x, height);
      ctx.stroke();
    }

    return canvas;
  }

  /**
   * Generates night light textures.
   * Glowing network lines and dots along coastlines and inside landmasses.
   */
  function generateEarthLights(width = 1024, height = 512) {
    const canvas = document.createElement('canvas');
    canvas.width = width;
    canvas.height = height;
    const ctx = canvas.getContext('2d');

    // Make canvas background transparent black
    ctx.fillStyle = '#000000';
    ctx.fillRect(0, 0, width, height);

    const imgData = ctx.getImageData(0, 0, width, height);
    const data = imgData.data;

    // Generate lights based on noise matching the land layout
    for (let y = 0; y < height; y++) {
      const v = y / height;
      for (let x = 0; x < width; x++) {
        const u = x / width;
        const s = getSphereCoord(u, v);
        
        // Base continent noise
        const h = fbm3D(s.x * 2.5 + 50, s.y * 2.5 + 20, s.z * 2.5 + 10, 5);
        
        if (h > 0.46) {
          // Land area: check city density noise
          const cityNoise = fbm3D(s.x * 12 + 100, s.y * 12 + 200, s.z * 12 + 300, 3);
          
          if (cityNoise > 0.58) {
            const idx = (y * width + x) * 4;
            // Hot gold glow for cities
            data[idx] = 255;     // R
            data[idx + 1] = 170; // G
            data[idx + 2] = 50;  // B
            data[idx + 3] = 255; // A
          } else if (cityNoise > 0.52 && Math.random() < 0.15) {
            // Scattered suburbs
            const idx = (y * width + x) * 4;
            data[idx] = 230;
            data[idx + 1] = 120;
            data[idx + 2] = 30;
            data[idx + 3] = 255;
          }
        }
      }
    }

    ctx.putImageData(imgData, 0, 0);
    return canvas;
  }

  /**
   * Generates a cloud layer canvas with transparent alpha.
   */
  function generateClouds(width = 1024, height = 512) {
    const canvas = document.createElement('canvas');
    canvas.width = width;
    canvas.height = height;
    const ctx = canvas.getContext('2d');

    const imgData = ctx.createImageData(width, height);
    const data = imgData.data;

    for (let y = 0; y < height; y++) {
      const v = y / height;
      for (let x = 0; x < width; x++) {
        const u = x / width;
        const s = getSphereCoord(u, v);
        
        // High frequency noise for cloud swirls
        const c = fbm3D(s.x * 4 + 10, s.y * 4 + 15, s.z * 4 + 20, 5);
        
        const idx = (y * width + x) * 4;
        if (c > 0.48) {
          const alpha = Math.min((c - 0.48) * 3.5, 0.7);
          data[idx] = 255;     // R
          data[idx + 1] = 255; // G
          data[idx + 2] = 255; // B
          data[idx + 3] = alpha * 255; // A
        } else {
          data[idx + 3] = 0; // Completely transparent
        }
      }
    }

    ctx.putImageData(imgData, 0, 0);
    return canvas;
  }

  /**
   * Generates a deep space cosmic nebula background canvas.
   */
  function generateNebulaBackground(width = 2048, height = 1024) {
    const canvas = document.createElement('canvas');
    canvas.width = width;
    canvas.height = height;
    const ctx = canvas.getContext('2d');

    // Fill with deep dark purple-blue space background
    const gradient = ctx.createRadialGradient(
      width / 2, height / 2, 50,
      width / 2, height / 2, width / 2
    );
    gradient.addColorStop(0, '#0a051d');
    gradient.addColorStop(0.5, '#05020c');
    gradient.addColorStop(1, '#000002');
    ctx.fillStyle = gradient;
    ctx.fillRect(0, 0, width, height);

    const imgData = ctx.getImageData(0, 0, width, height);
    const data = imgData.data;

    // Add nebula dust layers
    for (let y = 0; y < height; y += 2) {
      const v = y / height;
      for (let x = 0; x < width; x += 2) {
        const u = x / width;
        const s = getSphereCoord(u, v);

        // Slow noise for nebula clouds
        const n1 = fbm3D(s.x * 2.2 + 8, s.y * 2.2 + 4, s.z * 2.2 + 1, 3);
        const n2 = fbm3D(s.x * 1.8 - 5, s.y * 1.8 + 1, s.z * 1.8 - 9, 3);

        const rIdx = (y * width + x) * 4;

        if (n1 > 0.48) {
          const alpha = (n1 - 0.48) * 0.15;
          // Purple/magenta nebula dust
          data[rIdx] = Math.min(255, data[rIdx] + 160 * alpha);
          data[rIdx + 1] = Math.min(255, data[rIdx + 1] + 20 * alpha);
          data[rIdx + 2] = Math.min(255, data[rIdx + 2] + 250 * alpha);
        }

        if (n2 > 0.5) {
          const alpha = (n2 - 0.5) * 0.12;
          // Cyan/blue nebula dust
          data[rIdx] = Math.min(255, data[rIdx] + 10 * alpha);
          data[rIdx + 1] = Math.min(255, data[rIdx + 1] + 180 * alpha);
          data[rIdx + 2] = Math.min(255, data[rIdx + 2] + 240 * alpha);
        }
      }
    }

    ctx.putImageData(imgData, 0, 0);

    // Blur or soften slightly by drawing over with low opacity
    ctx.fillStyle = 'rgba(0,0,2,0.15)';
    ctx.fillRect(0, 0, width, height);

    return canvas;
  }

  return {
    generateEarthBase,
    generateEarthLights,
    generateClouds,
    generateNebulaBackground
  };
})();

// Export for node or browser
if (typeof module !== 'undefined') {
  module.exports = ProceduralTextures;
}
