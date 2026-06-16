# Cosmic Observatory 🌌

### *Interactive 3D Space Telemetry Console, Orbit Tracker & Neural Network Simulator*

Cosmic Observatory is an immersive, client-side WebGL application that simulates a retro-futuristic space tracking console. It projects satellite orbits around a procedurally textured Earth, synthesizes cosmic audio sweeps in real-time, and integrates a client-side artificial neural network to predict satellite lifespan decay from orbital altitudes.

---

## 🚀 Key Features

*   **Interactive 3D WebGL Visualization**: Built with **Three.js** and **GSAP**, rendering a high-fidelity Earth, dynamic cloud layers, outer atmospheric scattering glow, starfields, and trajectories of space assets like the **ISS**, **Hubble**, and **GPS Navstar**.
*   **Procedural Texture Engine**: Uses a pure JavaScript **3D Value Noise / Fractional Brownian Motion (fBm)** shader-like implementation to build customized planetary surfaces, cloud clusters, city night lights, and celestial skyboxes on HTML5 canvases dynamically.
*   **Real-time Sound Synthesis**: Synthesizes background space winds (modulated via LFO), buttons clicks, and FM-synthesized telemetry pings (routed through custom delay feedback lines) using the **Web Audio API**.
*   **Client-side Neural Network Regressor**: Powered by **TensorFlow.js** (`@tensorflow/tfjs`). Train a Feedforward Neural Network in your browser using customizable epochs and train/validation splits, plotting real-time loss curves and mathematical model regression fits directly to the console.
*   **Dual-visualizer Diagnostics Console**: Renders live VHF radio frequency telemetry waves and dynamic audio frequency spectrum bars on canvas elements.
*   **Mobile Responsive HUD Layout**: Features a grid-based desktop console that collapses seamlessly into an intuitive bottom tab-navigation panel on mobile viewports.

---

## 🛠️ Architecture & Modules

The application is built modularly with zero heavy bundlers:
1.  **[index.html](file:///Users/deepesh/Desktop/cosmic%20observatory/index.html)**: Sets up the main interface, HUD layers, telemetry cards, calibration forms, and the AI Telemetry Lab window.
2.  **[style.css](file:///Users/deepesh/Desktop/cosmic%20observatory/style.css)**: Provides responsive glassmorphism styles, glowing overlays, animations, custom sliders, and a vintage CRT display grid.
3.  **[app.js](file:///Users/deepesh/Desktop/cosmic%20observatory/app.js)**: Initializes the WebGL environment, triggers camera target focus shifts, calculates geographic coordinates, and fires periodic telemetry dumps.
4.  **[procedural.js](file:///Users/deepesh/Desktop/cosmic%20observatory/procedural.js)**: Contains canvas rasterization algorithms for building Earth surfaces, starry spaces, and clouds using noise grids.
5.  **[audio.js](file:///Users/deepesh/Desktop/cosmic%20observatory/audio.js)**: Handles the web audio context, white noise node creations, LFO filters, and FM frequency sweeps.
6.  **[ml.js](file:///Users/deepesh/Desktop/cosmic%20observatory/ml.js)**: Configures the neural network model layer, min-max feature scaler, training dataset partitions, and canvas plotting metrics.

---

## ⚙️ Running Locally

Since the textures are created procedurally in-memory using canvas contexts and loaded into Three.js textures, **no local server is strictly required** to view the graphics! However, to prevent any CORS blockages for advanced features, running a local HTTP server is recommended.

### Method 1: Using Python (Built-in)
Run the following command in the project directory:
```bash
python3 -m http.server 8000
```
Then open `http://localhost:8000` in your web browser.

### Method 2: Using Node.js (npm)
If you have Node.js installed, you can use `serve`:
```bash
npx serve .
```
Then open `http://localhost:3000` (or the printed port) in your web browser.

---

## 🧪 Deep-Dive: AI Telemetry Lab

Inside the **AI Telemetry Lab**:
1.  Set your desired **Training Epochs** (default: 60) and **Train/Validation Split** ratio.
2.  Click **Train Neural Net**.
3.  Observe the network compiling an optimizer and resolving standard mean squared error (MSE) loss metrics in real-time.
4.  Watch the curves adapt: The **Loss Curve** demonstrates validation convergence, while the **Model Fit** plot shows the network learning the exponential atmospheric drag relationship directly.
5.  Once trained, the target selectors in the **Telemetry Panel** will start showing live predictions of orbit lifespan in days based on the trained weights!

---

## 📝 License

This project is open-source and free to distribute. Feel free to fork, expand, or integrate these procedural techniques into your own projects!
