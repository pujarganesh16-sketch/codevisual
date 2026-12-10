import {
  findApproximateRoots,
  findApproximateRootsFromSamples,
  parseMathExpression,
  sampleFunction,
  selectNumericOrderStatistic,
} from '../src/math/mathEngine.ts';

const first = parseMathExpression('x^2 - 4');
const second = parseMathExpression('2*x + 1');
const views = Array.from({ length: 80 }, (_, index) => {
  const center = Math.sin(index * 0.13) * 1.8;
  const span = 8 + (index % 7) * 0.35;
  return { min: center - span / 2, max: center + span / 2 };
});

function buildPath(points, view, yMin, yMax) {
  let path = '';
  let drawing = false;
  for (const point of points) {
    if (point.y === null) { drawing = false; continue; }
    const px = (point.x - view.min) / (view.max - view.min) * 760;
    const py = 370 - (point.y - yMin) / (yMax - yMin) * 340;
    path += `${drawing ? ' L' : ' M'}${px.toFixed(2)},${py.toFixed(2)}`;
    drawing = true;
  }
  return path;
}

function baselinePass() {
  let checksum = 0;
  for (const view of views) {
    const a = sampleFunction(first, view.min, view.max, { samples: 720 });
    const b = sampleFunction(second, view.min, view.max, { samples: 720 });
    const roots = findApproximateRoots(first, view.min, view.max);
    const values = [...a, ...b].map(point => point.y).filter(value => value !== null && Math.abs(value) < 1e5).sort((x, y) => x - y);
    const low = values.length ? values[Math.floor((values.length - 1) * 0.05)] : -5;
    const high = values.length ? values[Math.ceil((values.length - 1) * 0.95)] : 5;
    const spread = Math.max(2, high - low);
    const yMin = low - spread * 0.12;
    const yMax = high + spread * 0.12;
    checksum += buildPath(a, view, yMin, yMax).length + buildPath(b, view, yMin, yMax).length + roots.length;
  }
  return checksum;
}

function optimizedPass() {
  let checksum = 0;
  for (const view of views) {
    const a = sampleFunction(first, view.min, view.max, { samples: 720 });
    const b = sampleFunction(second, view.min, view.max, { samples: 720 });
    const roots = findApproximateRootsFromSamples(first, a);
    const values = [...a, ...b].map(point => point.y).filter(value => value !== null && Math.abs(value) < 1e5);
    const low = values.length ? selectNumericOrderStatistic(values, Math.floor((values.length - 1) * 0.05)) : -5;
    const high = values.length ? selectNumericOrderStatistic(values, Math.ceil((values.length - 1) * 0.95)) : 5;
    const spread = Math.max(2, high - low);
    const yMin = low - spread * 0.12;
    const yMax = high + spread * 0.12;
    checksum += buildPath(a, view, yMin, yMax).length + buildPath(b, view, yMin, yMax).length + roots.length;
  }
  return checksum;
}

function measure(run, repeats = 7) {
  run(); // warm-up
  const values = [];
  let checksum = 0;
  for (let index = 0; index < repeats; index += 1) {
    const start = performance.now();
    checksum += run();
    values.push(performance.now() - start);
  }
  values.sort((a, b) => a - b);
  return { medianMs: Number(values[Math.floor(values.length / 2)].toFixed(2)), checksum };
}

const before = measure(baselinePass);
const after = measure(optimizedPass);
if (before.checksum !== after.checksum) {
  throw new Error(`Graph output checksum differs: baseline ${before.checksum}, optimized ${after.checksum}.`);
}
const reduction = (1 - after.medianMs / before.medianMs) * 100;
process.stdout.write('Mathematics graph-pipeline benchmark (80 viewports per run, 7 measured runs after warm-up)\n');
process.stdout.write(`Baseline median: ${before.medianMs} ms\n`);
process.stdout.write(`Optimized median: ${after.medianMs} ms\n`);
process.stdout.write(`Median-time change: ${reduction.toFixed(1)}% ${reduction >= 0 ? 'lower' : 'higher'}\n`);
process.stdout.write('Rendered path and root-count checksum: identical\n');
process.stdout.write('Note: this measures the pure graph calculation/render-string pipeline in Node, not browser FPS or React paint time.\n');
