/**
 * TensorFlow.js Neural Network for Satellite Orbital Lifespan Prediction.
 * Adheres to ML Best Practices (chronological splits, feature scaling, evaluation).
 */

const OrbitalML = (() => {
  let model = null;
  let isTraining = false;
  let isTrained = false;
  
  // Data boundaries for scaling (fit on training data)
  let minAlt = 250;
  let maxAlt = 1200;
  let minLifespan = 10;
  let maxLifespan = 9000;

  // Datasets
  let trainData = [];
  let valData = [];

  // Training metrics history
  let lossHistory = [];
  let valLossHistory = [];

  /**
   * Generates synthetic satellite orbital decay datasets.
   * Lifespan scales exponentially with altitude (based on physics of atmospheric density).
   */
  function generateDataset(size = 100) {
    const data = [];
    for (let i = 0; i < size; i++) {
      // Altitude range: 250km to 1200km
      const alt = 250 + Math.random() * 950;
      
      // Exponential decay model: L = 10 * exp(0.0058 * alt) + noise
      const cleanLifespan = 10 * Math.exp(0.0058 * (alt - 250));
      // Add random gaussian-like noise
      const noise = (Math.random() - 0.5) * cleanLifespan * 0.18;
      const lifespan = Math.max(5, cleanLifespan + noise);
      
      data.push({ x: alt, y: lifespan });
    }
    // Sort by altitude (helps with plotting and splits)
    return data.sort((a, b) => a.x - b.x);
  }

  /**
   * Splits dataset into training and validation sets.
   * Fits scaling parameters strictly on training set to prevent leakage.
   */
  function prepareData(splitRatio = 0.7) {
    const rawData = generateDataset(120);
    
    // Shuffle data before splitting
    const shuffled = [...rawData].sort(() => Math.random() - 0.5);
    
    const splitIndex = Math.floor(shuffled.length * splitRatio);
    trainData = shuffled.slice(0, splitIndex);
    valData = shuffled.slice(splitIndex);

    // Fit MinMax scaling parameters ONLY on the training set
    const trainAlts = trainData.map(d => d.x);
    const trainLifespans = trainData.map(d => d.y);
    
    minAlt = Math.min(...trainAlts);
    maxAlt = Math.max(...trainAlts);
    minLifespan = Math.min(...trainLifespans);
    maxLifespan = Math.max(...trainLifespans);
  }

  // Preprocessing Helper: Scale inputs using training bounds
  function scaleInput(x) {
    return (x - minAlt) / (maxAlt - minAlt);
  }
  // Preprocessing Helper: Scale outputs using training bounds
  function scaleOutput(y) {
    return (y - minLifespan) / (maxLifespan - minLifespan);
  }
  // Postprocessing Helper: Descale outputs back to days
  function descaleOutput(yScaled) {
    return yScaled * (maxLifespan - minLifespan) + minLifespan;
  }

  /**
   * Builds the TensorFlow.js Sequential Neural Network.
   * MLP architecture: 1 Input -> 8 Hidden units (ReLU) -> 1 Output.
   */
  function buildModel() {
    if (typeof tf === 'undefined') {
      console.warn('TensorFlow.js not loaded. ML engine inactive.');
      return null;
    }

    const net = tf.sequential();
    
    // Hidden layer
    net.add(tf.layers.dense({
      inputShape: [1],
      units: 8,
      activation: 'relu',
      kernelInitializer: 'glorotNormal'
    }));
    
    // Output layer
    net.add(tf.layers.dense({
      units: 1,
      activation: 'linear'
    }));

    net.compile({
      optimizer: tf.train.adam(0.04), // Learning rate
      loss: 'meanSquaredError'
    });

    model = net;
    return model;
  }

  /**
   * Runs the model training loop.
   * Renders real-time training progress onto HUD canvases.
   */
  async function trainModel(epochs = 60, splitRatio = 0.7, onUpdate = null) {
    if (isTraining) return;
    isTraining = true;
    isTrained = false;
    lossHistory = [];
    valLossHistory = [];

    // 1. Prepare data splits & fit scaler
    prepareData(splitRatio);

    // 2. Re-build fresh neural network
    buildModel();
    if (!model) {
      isTraining = false;
      return;
    }

    // 3. Prepare TF tensors
    const trainX = tf.tensor2d(trainData.map(d => scaleInput(d.x)), [trainData.length, 1]);
    const trainY = tf.tensor2d(trainData.map(d => scaleOutput(d.y)), [trainData.length, 1]);
    const valX = tf.tensor2d(valData.map(d => scaleInput(d.x)), [valData.length, 1]);
    const valY = tf.tensor2d(valData.map(d => scaleOutput(d.y)), [valData.length, 1]);

    // 4. Asynchronous training loop
    try {
      await model.fit(trainX, trainY, {
        epochs: epochs,
        validationData: [valX, valY],
        shuffle: true,
        callbacks: {
          onEpochEnd: async (epoch, logs) => {
            lossHistory.push(logs.loss);
            valLossHistory.push(logs.val_loss);

            // Draw loss and regression curves on canvas
            plotLoss();
            plotRegression();

            if (onUpdate) {
              onUpdate(epoch + 1, logs.loss, logs.val_loss);
            }

            // Yield briefly to keep UI responsive
            await tf.nextFrame();
          }
        }
      });

      isTrained = true;
    } catch (err) {
      console.error('TF.js training error:', err);
    } finally {
      isTraining = false;
      // Clean up tensors to prevent memory leaks
      trainX.dispose();
      trainY.dispose();
      valX.dispose();
      valY.dispose();
    }
  }

  /**
   * Predicts remaining lifespan in days for a given altitude.
   */
  function predictLifespan(altitude) {
    if (!model || !isTrained) return null;

    return tf.tidy(() => {
      const scaledInput = scaleInput(altitude);
      const inputTensor = tf.tensor2d([scaledInput], [1, 1]);
      const outputTensor = model.predict(inputTensor);
      const scaledOutput = outputTensor.dataSync()[0];
      
      // Return descaled lifespan clamped to positive numbers
      return Math.max(1.0, descaleOutput(scaledOutput));
    });
  }

  /**
   * Plots the Training vs Validation Loss over Epochs.
   */
  function plotLoss() {
    const canvas = document.getElementById('loss-chart-canvas');
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    const w = canvas.width;
    const h = canvas.height;

    ctx.clearRect(0, 0, w, h);

    if (lossHistory.length === 0) return;

    const maxLoss = Math.max(...lossHistory, ...valLossHistory, 0.05);

    // Helper to map epoch/loss to pixels
    const getX = (i) => 10 + (i / lossHistory.length) * (w - 20);
    const getY = (val) => h - 10 - (val / maxLoss) * (h - 20);

    // Draw Train Loss (Cyan Line)
    ctx.strokeStyle = '#00f0ff';
    ctx.lineWidth = 1.5;
    ctx.beginPath();
    for (let i = 0; i < lossHistory.length; i++) {
      if (i === 0) ctx.moveTo(getX(i), getY(lossHistory[i]));
      else ctx.lineTo(getX(i), getY(lossHistory[i]));
    }
    ctx.stroke();

    // Draw Val Loss (Orange Line)
    ctx.strokeStyle = '#ffaa00';
    ctx.lineWidth = 1.5;
    ctx.beginPath();
    for (let i = 0; i < valLossHistory.length; i++) {
      if (i === 0) ctx.moveTo(getX(i), getY(valLossHistory[i]));
      else ctx.lineTo(getX(i), getY(valLossHistory[i]));
    }
    ctx.stroke();

    // Text labels
    ctx.fillStyle = '#64748b';
    ctx.font = '8px Share Tech Mono';
    ctx.fillText('TRAIN LOSS', 12, 10);
    ctx.fillStyle = '#ffaa00';
    ctx.fillText('VAL LOSS', 12, 18);
  }

  /**
   * Plots Data Points and the Neural Network prediction curve.
   */
  function plotRegression() {
    const canvas = document.getElementById('regression-chart-canvas');
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    const w = canvas.width;
    const h = canvas.height;

    ctx.clearRect(0, 0, w, h);

    if (trainData.length === 0) return;

    // Map features to pixels
    const getX = (alt) => 15 + ((alt - minAlt) / (maxAlt - minAlt)) * (w - 30);
    const getY = (life) => h - 15 - ((life - minLifespan) / (maxLifespan - minLifespan)) * (h - 30);

    // 1. Draw Training Points (Light Blue Dots)
    ctx.fillStyle = 'rgba(0, 240, 255, 0.4)';
    trainData.forEach(d => {
      ctx.beginPath();
      ctx.arc(getX(d.x), getY(d.y), 2.5, 0, Math.PI * 2);
      ctx.fill();
    });

    // 2. Draw Validation Points (Orange Dots)
    ctx.fillStyle = 'rgba(255, 170, 0, 0.5)';
    valData.forEach(d => {
      ctx.beginPath();
      ctx.arc(getX(d.x), getY(d.y), 2.5, 0, Math.PI * 2);
      ctx.fill();
    });

    // 3. Draw Model Prediction Curve (Neon Purple Line)
    if (isTrained || isTraining) {
      ctx.strokeStyle = '#9d4edd';
      ctx.lineWidth = 2;
      ctx.beginPath();

      const steps = 40;
      for (let i = 0; i <= steps; i++) {
        const alt = minAlt + (i / steps) * (maxAlt - minAlt);
        const pred = predictLifespan(alt);
        if (pred !== null) {
          if (i === 0) ctx.moveTo(getX(alt), getY(pred));
          else ctx.lineTo(getX(alt), getY(pred));
        }
      }
      ctx.stroke();
    }

    // Grid Boundaries text
    ctx.fillStyle = '#64748b';
    ctx.font = '8px Share Tech Mono';
    ctx.fillText(`${Math.round(minAlt)}km`, 5, h - 3);
    ctx.fillText(`${Math.round(maxAlt)}km`, w - 40, h - 3);
    ctx.fillText(`${Math.round(maxLifespan)}d`, 5, 10);
  }

  return {
    train: trainModel,
    predict: predictLifespan,
    plotLoss,
    plotRegression,
    getState: () => ({
      isTraining,
      isTrained,
      trainDataSize: trainData.length,
      valDataSize: valData.length
    })
  };
})();

// Export for node or browser
if (typeof module !== 'undefined') {
  module.exports = OrbitalML;
}
