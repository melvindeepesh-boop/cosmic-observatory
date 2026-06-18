/**
 * TensorFlow.js Neural Network interface for Satellite Orbital Lifespan Prediction.
 * Offloads all model compilation, training loops, and predictions to a background Web Worker.
 */

export const OrbitalML = (() => {
  let worker = null;
  let isTraining = false;
  let isTrained = false;
  
  // Data boundaries for scaling (fit on training data inside worker)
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
  let regressionCurve = [];

  // Cached predictions for standard targets
  let cachedPredictions = {
    iss: null,
    hubble: null,
    gps: null
  };

  let onUpdateCallback = null;

  function initWorker() {
    if (worker) return;

    worker = new Worker('./ml-worker.js?v=2.0');
    
    worker.onmessage = (e) => {
      const { type, data, error } = e.data;
      
      if (type === 'initialized') {
        console.log('[OrbitalML] TensorFlow.js worker successfully loaded.');
      } else if (type === 'error') {
        console.error('[OrbitalML Worker Error]:', error);
        isTraining = false;
      } else if (type === 'epochEnd') {
        isTraining = true;
        isTrained = true;
        
        // Synchronize state values from worker
        lossHistory = data.lossHistory;
        valLossHistory = data.valLossHistory;
        trainData = data.trainData;
        valData = data.valData;
        minAlt = data.minAlt;
        maxAlt = data.maxAlt;
        minLifespan = data.minLifespan;
        maxLifespan = data.maxLifespan;
        regressionCurve = data.predictions.curve;
        cachedPredictions = data.predictions.satellites;

        // Render real-time graphics on HUD
        plotLoss();
        plotRegression();

        if (onUpdateCallback) {
          onUpdateCallback(data.epoch, data.loss, data.valLoss);
        }
      } else if (type === 'trainingComplete') {
        isTraining = false;
        isTrained = true;
        
        lossHistory = data.lossHistory;
        valLossHistory = data.valLossHistory;
        regressionCurve = data.predictions.curve;
        cachedPredictions = data.predictions.satellites;

        plotLoss();
        plotRegression();
      }
    };

    // Initialize worker with CDN script URL and SRI hash
    worker.postMessage({
      type: 'init',
      data: {
        url: 'https://cdn.jsdelivr.net/npm/@tensorflow/tfjs@4.22.0/dist/tf.min.js',
        integrity: 'sha384-vE8hbVJ4lezako5rlvE7bY0BVzWlFhZncPlckrqNwcUQpVtgbENTgZ8TBbnPjZre'
      }
    });
  }

  /**
   * Initializes and triggers the background training process in the worker.
   */
  async function trainModel(epochs = 60, splitRatio = 0.7, onUpdate = null) {
    initWorker();

    isTraining = true;
    isTrained = false;
    onUpdateCallback = onUpdate;

    worker.postMessage({
      type: 'train',
      data: {
        epochs,
        splitRatio
      }
    });

    // Return a promise that resolves when training finishes
    return new Promise((resolve) => {
      const checkInterval = setInterval(() => {
        if (!isTraining) {
          clearInterval(checkInterval);
          resolve();
        }
      }, 100);
    });
  }

  /**
   * Predicts remaining lifespan in days for a given altitude.
   * Leverages pre-computed cache from the background worker.
   */
  function predictLifespan(altitude) {
    if (!isTrained) return null;
    
    // Match against standard target coordinates
    if (Math.abs(altitude - 390) < 10) return cachedPredictions.iss;
    if (Math.abs(altitude - 510) < 10) return cachedPredictions.hubble;
    if (Math.abs(altitude - 1180) < 10) return cachedPredictions.gps;
    
    return null;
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
    if ((isTrained || isTraining) && regressionCurve.length > 0) {
      ctx.strokeStyle = '#9d4edd';
      ctx.lineWidth = 2;
      ctx.beginPath();

      for (let i = 0; i < regressionCurve.length; i++) {
        const pt = regressionCurve[i];
        if (pt.pred !== null) {
          if (i === 0) ctx.moveTo(getX(pt.alt), getY(pt.pred));
          else ctx.lineTo(getX(pt.alt), getY(pt.pred));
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

  // Proactive worker initialization
  initWorker();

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
