/**
 * TensorFlow.js Neural Network Worker
 * Runs training and prediction in a background thread to prevent blocking the UI.
 */

let tfLoaded = false;
let model = null;
let isTraining = false;
let isTrained = false;

// Data boundaries for scaling
let minAlt = 250;
let maxAlt = 1200;
let minLifespan = 10;
let maxLifespan = 9000;

// Datasets
let trainData = [];
let valData = [];
let lossHistory = [];
let valLossHistory = [];

// Scaler helpers
function scaleInput(x) {
  return (x - minAlt) / (maxAlt - minAlt);
}
function scaleOutput(y) {
  return (y - minLifespan) / (maxLifespan - minLifespan);
}
function descaleOutput(yScaled) {
  return yScaled * (maxLifespan - minLifespan) + minLifespan;
}

/**
 * Generates synthetic satellite orbital decay datasets.
 */
function generateDataset(size = 100) {
  const data = [];
  for (let i = 0; i < size; i++) {
    const alt = 250 + Math.random() * 950;
    const cleanLifespan = 10 * Math.exp(0.0058 * (alt - 250));
    const noise = (Math.random() - 0.5) * cleanLifespan * 0.18;
    const lifespan = Math.max(5, cleanLifespan + noise);
    data.push({ x: alt, y: lifespan });
  }
  return data.sort((a, b) => a.x - b.x);
}

/**
 * Splits dataset into training and validation sets.
 */
function prepareData(splitRatio = 0.7) {
  const rawData = generateDataset(120);
  const shuffled = [...rawData].sort(() => Math.random() - 0.5);
  
  const splitIndex = Math.floor(shuffled.length * splitRatio);
  trainData = shuffled.slice(0, splitIndex);
  valData = shuffled.slice(splitIndex);

  const trainAlts = trainData.map(d => d.x);
  const trainLifespans = trainData.map(d => d.y);
  
  minAlt = Math.min(...trainAlts);
  maxAlt = Math.max(...trainAlts);
  minLifespan = Math.min(...trainLifespans);
  maxLifespan = Math.max(...trainLifespans);
}

/**
 * Builds the TensorFlow.js Sequential Neural Network.
 */
function buildModel() {
  if (!tfLoaded || typeof tf === 'undefined') return null;

  const net = tf.sequential();
  net.add(tf.layers.dense({
    inputShape: [1],
    units: 8,
    activation: 'relu',
    kernelInitializer: 'glorotNormal'
  }));
  net.add(tf.layers.dense({
    units: 1,
    activation: 'linear'
  }));

  net.compile({
    optimizer: tf.train.adam(0.04),
    loss: 'meanSquaredError'
  });

  model = net;
  return model;
}

/**
 * Core prediction function wrapped in tf.tidy()
 */
function predictLifespan(altitude) {
  if (!model || !isTrained) return null;

  return tf.tidy(() => {
    const scaledInput = scaleInput(altitude);
    const inputTensor = tf.tensor2d([scaledInput], [1, 1]);
    const outputTensor = model.predict(inputTensor);
    const scaledOutput = outputTensor.dataSync()[0];
    return Math.max(1.0, descaleOutput(scaledOutput));
  });
}

/**
 * Precomputes 41 points along the regression curve for plotting,
 * plus mock predictions for the 3 target satellites.
 */
function getTelemetryPredictions() {
  const curve = [];
  const steps = 40;
  for (let i = 0; i <= steps; i++) {
    const alt = minAlt + (i / steps) * (maxAlt - minAlt);
    const pred = predictLifespan(alt);
    curve.push({ alt, pred });
  }

  // Precompute specific satellite altitudes
  const iss = predictLifespan(390);
  const hubble = predictLifespan(510);
  const gps = predictLifespan(1180);

  return {
    curve,
    satellites: { iss, hubble, gps }
  };
}

/**
 * Initial message handler to fetch TF.js using SRI integrity check.
 */
self.onmessage = async (e) => {
  const { type, data } = e.data;

  if (type === 'init') {
    try {
      // Securely fetch and load TensorFlow.js with integrity check inside worker context
      const response = await fetch(data.url, {
        integrity: data.integrity,
        credentials: 'omit'
      });
      
      if (!response.ok) {
        throw new Error(`Failed to fetch script: ${response.statusText}`);
      }
      
      const code = await response.text();
      const blob = new Blob([code], { type: 'application/javascript' });
      const blobURL = URL.createObjectURL(blob);
      
      importScripts(blobURL);
      URL.revokeObjectURL(blobURL);
      
      tfLoaded = true;
      postMessage({ type: 'initialized' });
    } catch (err) {
      console.error('[Worker] TensorFlow.js loading failure:', err);
      postMessage({ type: 'error', error: err.message });
    }
  }

  else if (type === 'train') {
    if (!tfLoaded) {
      postMessage({ type: 'error', error: 'TensorFlow.js not initialized.' });
      return;
    }
    if (isTraining) return;

    isTraining = true;
    isTrained = false;
    lossHistory = [];
    valLossHistory = [];

    const { epochs, splitRatio } = data;
    prepareData(splitRatio);
    buildModel();

    if (!model) {
      isTraining = false;
      postMessage({ type: 'error', error: 'Model compile failed.' });
      return;
    }

    const trainX = tf.tensor2d(trainData.map(d => scaleInput(d.x)), [trainData.length, 1]);
    const trainY = tf.tensor2d(trainData.map(d => scaleOutput(d.y)), [trainData.length, 1]);
    const valX = tf.tensor2d(valData.map(d => scaleInput(d.x)), [valData.length, 1]);
    const valY = tf.tensor2d(valData.map(d => scaleOutput(d.y)), [valData.length, 1]);

    try {
      await model.fit(trainX, trainY, {
        epochs: epochs,
        validationData: [valX, valY],
        shuffle: true,
        callbacks: {
          onEpochEnd: async (epoch, logs) => {
            lossHistory.push(logs.loss);
            valLossHistory.push(logs.val_loss);

            // Set isTrained temporarily to draw prediction curve during training
            isTrained = true;
            const predictions = getTelemetryPredictions();

            postMessage({
              type: 'epochEnd',
              data: {
                epoch: epoch + 1,
                loss: logs.loss,
                valLoss: logs.val_loss,
                lossHistory,
                valLossHistory,
                trainData,
                valData,
                minAlt,
                maxAlt,
                minLifespan,
                maxLifespan,
                predictions
              }
            });

            // Clean up to keep UI loop yielding
            await tf.nextFrame();
          }
        }
      });

      isTrained = true;
      const predictions = getTelemetryPredictions();
      postMessage({
        type: 'trainingComplete',
        data: {
          lossHistory,
          valLossHistory,
          predictions
        }
      });
    } catch (err) {
      postMessage({ type: 'error', error: err.message });
    } finally {
      isTraining = false;
      trainX.dispose();
      trainY.dispose();
      valX.dispose();
      valY.dispose();
    }
  }
};
