import opencvUrl from '@techstark/opencv-js/dist/opencv.js?url';
export const SCAN_CONFIG = {
  stabilityThreshold: 0.03,
  requiredStableFrames: 4,
  stabilityWindowSize: 5,
  checkIntervalMs: 120,
  edgeMargin: 4,
  minAreaRatio: 0.12,
  minSideLength: 35,
  minBrightness: 35,
  maxBrightness: 240,
  minSharpness: 30,
  cannyLow: 40,
  cannyHigh: 120,
  smoothingAlpha: 0.4,
  contourPadding: 0.05,
};
export const IMAGE_ENHANCEMENT_CONFIG = {
  contrast: 1.35,
  brightness: 1.05,
  saturation: 0,
  sharpening: 0.5,
  claheClipLimit: 2.0,
  claheTileGridSize: 8,
};
let cvPromise;
export function loadOpenCv() {
  cvPromise ||= new Promise((resolve, reject) => {
    if (window.cv) { Promise.resolve(window.cv).then(resolve, reject); return; }
    const script = document.createElement('script');
    script.src = opencvUrl; script.async = true;
    script.onload = () => Promise.resolve(window.cv).then(resolve, reject);
    script.onerror = () => reject(new Error('Detektimi i dokumentit nuk u ngarkua. Provoni përsëri.'));
    document.head.appendChild(script);
  }).catch((error) => { cvPromise = null; throw error; });
  return cvPromise;
}

const distance = (a, b) => Math.hypot(a.x - b.x, a.y - b.y);
export function padCorners(points, width, height) {
  if (!points) return null;
  const center = points.reduce((sum, point) => ({ x: sum.x + point.x / 4, y: sum.y + point.y / 4 }), { x: 0, y: 0 });
  return points.map((point) => ({
    x: Math.max(0, Math.min(width - 1, center.x + (point.x - center.x) * (1 + SCAN_CONFIG.contourPadding))),
    y: Math.max(0, Math.min(height - 1, center.y + (point.y - center.y) * (1 + SCAN_CONFIG.contourPadding))),
  }));
}
export function orderCorners(points) {
  const topLeft = points.reduce((a, b) => a.x + a.y < b.x + b.y ? a : b);
  const bottomRight = points.reduce((a, b) => a.x + a.y > b.x + b.y ? a : b);
  const rest = points.filter((p) => p !== topLeft && p !== bottomRight);
  const [topRight, bottomLeft] = rest[0].x - rest[0].y > rest[1].x - rest[1].y ? rest : rest.reverse();
  return [topLeft, topRight, bottomRight, bottomLeft];
}
export function assessCorners(points, width, height) {
  if (!points) return { valid: false, hint: 'Vendosni faturën në kornizë' };
  const edges = [0, 1, 2, 3].map((i) => distance(points[i], points[(i + 1) % 4]));
  const area = Math.abs(points.reduce((sum, p, i) => sum + p.x * points[(i + 1) % 4].y - points[(i + 1) % 4].x * p.y, 0)) / 2;
  if (points.some((p) => p.x < SCAN_CONFIG.edgeMargin || p.y < SCAN_CONFIG.edgeMargin || p.x > width - SCAN_CONFIG.edgeMargin || p.y > height - SCAN_CONFIG.edgeMargin)) return { valid: false, hint: 'Vendosni të gjithë faturën brenda kornizës' };
  if (area < width * height * SCAN_CONFIG.minAreaRatio || Math.min(...edges) < SCAN_CONFIG.minSideLength) return { valid: false, hint: 'Afrohuni më shumë' };
  return { valid: true, hint: 'Mbajeni pa lëvizur' };
}
export function detectDocument(cv, canvas) {
  const src = cv.imread(canvas), gray = new cv.Mat(), blurred = new cv.Mat(), edges = new cv.Mat();
  const contours = new cv.MatVector(), hierarchy = new cv.Mat();
  let best = null, score = 0, quality = { brightness: 0, sharpness: 0 };
  try {
    cv.cvtColor(src, gray, cv.COLOR_RGBA2GRAY);
    quality.brightness = cv.mean(gray)[0];
    const lap = new cv.Mat(), mean = new cv.Mat(), deviation = new cv.Mat();
    try { cv.Laplacian(gray, lap, cv.CV_64F); cv.meanStdDev(lap, mean, deviation); quality.sharpness = deviation.doubleAt(0, 0) ** 2; }
    finally { lap.delete(); mean.delete(); deviation.delete(); }
    cv.GaussianBlur(gray, blurred, new cv.Size(5, 5), 0);
    cv.Canny(blurred, edges, SCAN_CONFIG.cannyLow, SCAN_CONFIG.cannyHigh);
    cv.findContours(edges, contours, hierarchy, cv.RETR_LIST, cv.CHAIN_APPROX_SIMPLE);
    for (let i = 0; i < contours.size(); i++) {
      const contour = contours.get(i), approx = new cv.Mat();
      try {
        const perimeter = cv.arcLength(contour, true);
        cv.approxPolyDP(contour, approx, 0.025 * perimeter, true);
        const area = Math.abs(cv.contourArea(approx));
        if (approx.rows !== 4 || !cv.isContourConvex(approx) || area < canvas.width * canvas.height * SCAN_CONFIG.minAreaRatio || area > canvas.width * canvas.height * 0.94) continue;
        const points = orderCorners(Array.from({ length: 4 }, (_, j) => ({ x: approx.intPtr(j, 0)[0], y: approx.intPtr(j, 0)[1] })));
        const box = cv.boundingRect(approx);
        const fill = area / (box.width * box.height);
        if (fill < 0.55) continue;
        const rank = area * fill;
        if (rank > score) { best = points; score = rank; }
      } finally { contour.delete(); approx.delete(); }
    }
    return { corners: best, quality };
  } finally { src.delete(); gray.delete(); blurred.delete(); edges.delete(); contours.delete(); hierarchy.delete(); }
}
export function createCornerSmoother() {
  let previous = null;
  return { smooth(points) {
    if (!points) { previous = null; return null; }
    previous = previous ? points.map((point, index) => ({
      x: previous[index].x * (1 - SCAN_CONFIG.smoothingAlpha) + point.x * SCAN_CONFIG.smoothingAlpha,
      y: previous[index].y * (1 - SCAN_CONFIG.smoothingAlpha) + point.y * SCAN_CONFIG.smoothingAlpha,
    })) : points.map((point) => ({ ...point }));
    return previous;
  }, reset() { previous = null; } };
}
export function createStabilityGate() {
  let previous = null, window = [];
  return { check(points, width, height) {
    const result = assessCorners(points, width, height);
    if (!result.valid) { previous = null; window = []; return { ...result, ready: false }; }
    const motion = previous ? Math.max(...points.map((p, i) => distance(p, previous[i]))) : Infinity;
    window.push(motion < Math.max(width, height) * SCAN_CONFIG.stabilityThreshold);
    if (window.length > SCAN_CONFIG.stabilityWindowSize) window.shift();
    previous = points.map((p) => ({ ...p }));
    return { ...result, ready: window.length === SCAN_CONFIG.stabilityWindowSize && window.filter(Boolean).length >= SCAN_CONFIG.requiredStableFrames };
  }, reset() { previous = null; window = []; } };
}
export function processDocument(cv, source, points) {
  const src = cv.imread(source), dst = new cv.Mat();
  try {
    const ordered = orderCorners(points);
    const width = Math.round(Math.max(distance(ordered[0], ordered[1]), distance(ordered[3], ordered[2])));
    const height = Math.round(Math.max(distance(ordered[0], ordered[3]), distance(ordered[1], ordered[2])));
    if (width < 20 || height < 20 || width * height > 24000000) throw new Error('Prerja e faturës nuk është e vlefshme');
    const from = cv.matFromArray(4, 1, cv.CV_32FC2, ordered.flatMap(({ x, y }) => [x, y]));
    const to = cv.matFromArray(4, 1, cv.CV_32FC2, [0, 0, width - 1, 0, width - 1, height - 1, 0, height - 1]);
    const matrix = cv.getPerspectiveTransform(from, to);
    try { cv.warpPerspective(src, dst, matrix, new cv.Size(width, height), cv.INTER_LINEAR, cv.BORDER_REPLICATE); }
    finally { from.delete(); to.delete(); matrix.delete(); }
    const output = document.createElement('canvas'); output.width = width; output.height = height;
    cv.imshow(output, dst);
    return output;
  } finally { src.delete(); dst.delete(); }
}
export function enhanceDocument(cv, source, config = IMAGE_ENHANCEMENT_CONFIG) {
  const rgba = cv.imread(source), gray = new cv.Mat(), claheResult = new cv.Mat();
  const preserved = new cv.Mat(), contrasted = new cv.Mat(), blurred = new cv.Mat(), sharpened = new cv.Mat();
  let clahe;
  try {
    cv.cvtColor(rgba, gray, cv.COLOR_RGBA2GRAY);
    clahe = new cv.CLAHE(config.claheClipLimit, new cv.Size(config.claheTileGridSize, config.claheTileGridSize));
    clahe.apply(gray, claheResult);
    // Blend some original luminance back to protect pale thermal printing.
    cv.addWeighted(claheResult, 0.88, gray, 0.12, 0, preserved);
    const pivot = 180;
    const beta = (1 - config.contrast) * pivot + (config.brightness - 1) * 255;
    preserved.convertTo(contrasted, cv.CV_8U, config.contrast, beta);
    cv.GaussianBlur(contrasted, blurred, new cv.Size(3, 3), 0.8);
    cv.addWeighted(contrasted, 1 + config.sharpening, blurred, -config.sharpening, 0, sharpened);
    const output = document.createElement('canvas');
    output.width = source.width; output.height = source.height;
    cv.imshow(output, sharpened);
    if (config.saturation > 0) {
      const context = output.getContext('2d');
      const enhanced = context.getImageData(0, 0, output.width, output.height);
      const original = source.getContext('2d').getImageData(0, 0, source.width, source.height);
      for (let i = 0; i < enhanced.data.length; i += 4) {
        for (let channel = 0; channel < 3; channel++) enhanced.data[i + channel] = enhanced.data[i + channel] * (1 - config.saturation) + original.data[i + channel] * config.saturation;
      }
      context.putImageData(enhanced, 0, 0);
    }
    return output;
  } finally {
    clahe?.delete(); rgba.delete(); gray.delete(); claheResult.delete();
    preserved.delete(); contrasted.delete(); blurred.delete(); sharpened.delete();
  }
}
export function canvasBlob(canvas) { return new Promise((resolve, reject) => canvas.toBlob((blob) => blob ? resolve(blob) : reject(new Error('Imazhi nuk mund të ruhej')), 'image/jpeg', 0.95)); }
