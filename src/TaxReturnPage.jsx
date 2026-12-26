import { useEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { Check, Crop, RotateCw, ScanLine, Undo2, X } from 'lucide-react';
import { taxReturnApi } from './api';
import TaxReturnResults from './TaxReturnResults';
import { SCAN_CONFIG, IMAGE_ENHANCEMENT_CONFIG, loadOpenCv, detectDocument, createCornerSmoother, createStabilityGate, padCorners, processDocument, enhanceDocument, canvasBlob } from './invoiceScanner';
import './taxReturn.css';

const initialHint = 'Vendosni faturën në kornizë';
const enhancementModes = [
  { id: 'none', label: 'Pa përmirësim', config: null },
  { id: 'soft', label: 'I lehtë', config: { ...IMAGE_ENHANCEMENT_CONFIG, contrast: 1.15, sharpening: 0.2 } },
  { id: 'normal', label: 'Normal', config: IMAGE_ENHANCEMENT_CONFIG },
  { id: 'strong', label: 'I fortë', config: { ...IMAGE_ENHANCEMENT_CONFIG, contrast: 1.55, sharpening: 0.75 } },
];
function cameraMessage(error) {
  if (error?.name === 'NotAllowedError' || error?.name === 'PermissionDeniedError') return 'Qasja në kamerë u refuzua. Lejojeni kamerën te cilësimet e shfletuesit dhe provoni përsëri.';
  if (error?.name === 'NotFoundError') return 'Nuk u gjet kamerë në këtë pajisje.';
  if (error?.name === 'NotReadableError') return 'Kamera po përdoret nga një aplikacion tjetër.';
  if (error?.message === 'Kamera kërkon HTTPS dhe një shfletues që e mbështet.') return error.message;
  return 'Kamera nuk mund të nisej. Provoni përsëri.';
}
function DocumentScanner({ onCaptured, onRetake, onContinue, onClose }) {
  const video = useRef(null), overlay = useRef(null), cvRef = useRef(null), session = useRef(null), cornersRef = useRef(null), sourceRef = useRef(null), correctedRef = useRef(null);
  const [stage, setStage] = useState('loading'), [hint, setHint] = useState(initialHint), [error, setError] = useState('');
  const [preview, setPreview] = useState(''), [crop, setCrop] = useState(null), [adjust, setAdjust] = useState(false);
  const [enhancementFallback, setEnhancementFallback] = useState(null);
  const [rotation, setRotation] = useState(0), [countdown, setCountdown] = useState(100);
  const [sourceImage, setSourceImage] = useState(''), [sourceSize, setSourceSize] = useState({ width: 1, height: 1 });
  const stageRef = useRef(stage);
  const continueRef = useRef(onContinue);
  useEffect(() => { stageRef.current = stage; }, [stage]);
  useEffect(() => { continueRef.current = onContinue; }, [onContinue]);
  const stop = () => {
    const active = session.current; if (!active) return;
    active.closed = true; clearTimeout(active.timer);
    active.stream?.getTracks().forEach((track) => track.stop());
    if (video.current) video.current.srcObject = null;
    session.current = null;
  };
  const render = async (source, points, angle = 0) => {
    let output = processDocument(cvRef.current, source, points);
    if (angle) { const rotated = document.createElement('canvas'); rotated.width = output.height; rotated.height = output.width; const pen = rotated.getContext('2d'); pen.translate(rotated.width / 2, rotated.height / 2); pen.rotate(angle * Math.PI / 180); pen.drawImage(output, -output.width / 2, -output.height / 2); output = rotated; }
    correctedRef.current = output;
    let enhanced;
    try { enhanced = enhanceDocument(cvRef.current, output); }
    catch (cause) {
      const fallback = await canvasBlob(output);
      setEnhancementFallback(fallback); setPreview(URL.createObjectURL(fallback));
      throw new Error('ENHANCEMENT_FAILED', { cause });
    }
    const blob = await canvasBlob(enhanced); setPreview(URL.createObjectURL(blob)); setRotation(angle); return blob;
  };
  const capture = async () => {
    if (stageRef.current !== 'camera') return;
    stageRef.current = 'processing'; setStage('processing'); setHint('Duke fotografuar');
    const v = video.current, source = document.createElement('canvas'); source.width = v.videoWidth; source.height = v.videoHeight;
    source.getContext('2d').drawImage(v, 0, 0); sourceRef.current = source; setSourceImage(source.toDataURL('image/jpeg')); setSourceSize({ width: source.width, height: source.height });
    const points = cornersRef.current || [{ x: 0, y: 0 }, { x: source.width - 1, y: 0 }, { x: source.width - 1, y: source.height - 1 }, { x: 0, y: source.height - 1 }];
    setCrop(points); stop();
    try { const blob = await render(source, points); onCaptured(new File([blob], `fatura-${Date.now()}.jpg`, { type: 'image/jpeg' }), await canvasBlob(correctedRef.current)); setStage('preview'); }
    catch (cause) {
      if (cause.message === 'ENHANCEMENT_FAILED') { setError('Përmirësimi i imazhit dështoi. Mund ta riprovoni ose të përdorni faturën e prerë.'); setStage('enhancement-failed'); return; }
      stageRef.current = 'error'; setError('Fatura nuk mund të përpunohej. Kamera do të rifillojë.'); setStage('error');
    }
  };
  const start = async () => {
    stop(); setStage('loading'); setError(''); setHint(initialHint); setPreview(''); setCrop(null); setAdjust(false); setRotation(0); setEnhancementFallback(null);
    sourceRef.current = null; correctedRef.current = null; cornersRef.current = null; setSourceImage('');
    const active = { closed: false, timer: null, stream: null, gate: createStabilityGate(), smoother: createCornerSmoother() }; session.current = active;
    try {
      if (!window.isSecureContext || !navigator.mediaDevices?.getUserMedia) throw new Error('Kamera kërkon HTTPS dhe një shfletues që e mbështet.');
      const stream = await navigator.mediaDevices.getUserMedia({ audio: false, video: { facingMode: { ideal: 'environment' }, width: { ideal: 1920 }, height: { ideal: 1080 } } });
      if (active.closed) { stream.getTracks().forEach((track) => track.stop()); return; }
      active.stream = stream; video.current.srcObject = stream; await video.current.play();
      const cv = await loadOpenCv(); if (active.closed) return; cvRef.current = cv;
      setStage('camera');
      const detection = document.createElement('canvas'), context = detection.getContext('2d', { willReadFrequently: true });
      const tick = () => {
        if (active.closed || stageRef.current !== 'camera') return;
        const v = video.current;
        if (v?.videoWidth) {
          const scale = Math.min(1, 480 / v.videoWidth); detection.width = Math.round(v.videoWidth * scale); detection.height = Math.round(v.videoHeight * scale);
          context.drawImage(v, 0, 0, detection.width, detection.height);
          try {
            const result = detectDocument(cv, detection);
            const corners = active.smoother.smooth(result.corners);
            const padded = padCorners(corners, detection.width, detection.height);
            cornersRef.current = padded?.map(({ x, y }) => ({ x: x / scale, y: y / scale })) || null;
            const gate = active.gate.check(corners, detection.width, detection.height);
            const canvas = overlay.current; if (canvas) {
              canvas.width = detection.width; canvas.height = detection.height;
              const pen = canvas.getContext('2d'); pen.clearRect(0, 0, canvas.width, canvas.height);
              if (padded) { pen.beginPath(); padded.forEach((p, i) => i ? pen.lineTo(p.x, p.y) : pen.moveTo(p.x, p.y)); pen.closePath(); pen.strokeStyle = gate.valid ? '#38e9a9' : '#facc15'; pen.lineWidth = 3; pen.stroke(); }
            }
            const quality = result.quality;
            const goodQuality = quality.brightness > SCAN_CONFIG.minBrightness && quality.brightness < SCAN_CONFIG.maxBrightness && quality.sharpness > SCAN_CONFIG.minSharpness;
            setHint(!gate.valid ? gate.hint : !goodQuality ? quality.brightness <= SCAN_CONFIG.minBrightness ? 'Shtoni ndriçimin' : quality.brightness >= SCAN_CONFIG.maxBrightness ? 'Ulni shkëlqimin' : 'Mbajeni pa lëvizur' : gate.ready ? 'Duke fotografuar' : 'Mbajeni pa lëvizur');
            if (gate.ready && goodQuality) { void capture(); return; }
          } catch { setHint('Vendosni faturën në kornizë'); }
        }
        active.timer = setTimeout(tick, SCAN_CONFIG.checkIntervalMs);
      };
      active.timer = setTimeout(tick, SCAN_CONFIG.checkIntervalMs);
    } catch (cause) { if (!active.closed) { stop(); setError(cameraMessage(cause)); setStage('error'); } }
  };
  useEffect(() => {
    if (stage !== 'error' || error !== 'Fatura nuk mund të përpunohej. Kamera do të rifillojë.') return undefined;
    const timer = setTimeout(() => { void start(); }, 3000);
    return () => clearTimeout(timer);
    // The recovery timer is tied to this error state, not to every render of start.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [stage, error]);
  useEffect(() => {
    const timer = setTimeout(() => { void start(); }, 0);
    const visibility = () => { if (document.hidden && stageRef.current === 'camera') { stop(); setStage('paused'); } };
    document.addEventListener('visibilitychange', visibility);
    return () => { clearTimeout(timer); document.removeEventListener('visibilitychange', visibility); stop(); };
    // The scanner session belongs to this mount; retries call start explicitly.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);
  useEffect(() => () => { if (preview) URL.revokeObjectURL(preview); }, [preview]);
  useEffect(() => {
    if (stage !== 'preview' || adjust) return undefined;
    const began = performance.now();
    const interval = setInterval(() => {
      const remaining = Math.max(0, 100 - (performance.now() - began) / 20);
      setCountdown(remaining);
      if (remaining === 0) { clearInterval(interval); continueRef.current(); }
    }, 40);
    return () => clearInterval(interval);
  }, [stage, adjust, preview]);
  const updateCrop = (event, index) => {
    const rect = event.currentTarget.parentElement.getBoundingClientRect(), x = Math.max(0, Math.min(1, (event.clientX - rect.left) / rect.width)), y = Math.max(0, Math.min(1, (event.clientY - rect.top) / rect.height));
    setCrop((old) => old.map((point, i) => i === index ? { x: x * sourceSize.width, y: y * sourceSize.height } : point));
  };
  const emitProcessed = async (points, angle) => {
    setStage('processing');
    try {
      const blob = await render(sourceRef.current, points, angle);
      onCaptured(new File([blob], 'fatura.jpg', { type: 'image/jpeg' }), await canvasBlob(correctedRef.current));
      setCountdown(100); setStage('preview'); setAdjust(false);
    } catch { setError('Fatura nuk mund të përpunohej. Provoni përsëri.'); setStage('preview'); }
  };
  const rotate = () => { void emitProcessed(crop, (rotation + 90) % 360); };
  const retake = () => { onRetake(); void start(); };
  const retryEnhancement = async () => {
    if (!correctedRef.current) return;
    setStage('processing');
    try {
      const enhanced = enhanceDocument(cvRef.current, correctedRef.current);
      const blob = await canvasBlob(enhanced);
      onCaptured(new File([blob], `fatura-${Date.now()}.jpg`, { type: 'image/jpeg' }), await canvasBlob(correctedRef.current));
      setError(''); setCountdown(100); setStage('preview');
    } catch { setError('Përmirësimi i imazhit dështoi përsëri. Mund të përdorni faturën e prerë.'); setStage('enhancement-failed'); }
  };
  const acceptUnenhanced = () => { if (enhancementFallback) { onCaptured(new File([enhancementFallback], 'fatura.jpg', { type: 'image/jpeg' }), enhancementFallback); setError(''); setCountdown(100); setStage('preview'); } };
  return <section className="bt-invoice-scanner" aria-label="Skaneri i dokumenteve">
    <div className="bt-invoice-view">
      {(stage === 'camera' || stage === 'loading') && <><video ref={video} autoPlay muted playsInline /><canvas ref={overlay} className="bt-invoice-outline" />{stage === 'camera' && <strong className="bt-invoice-hint" role="status">{hint}</strong>}</>}
      {stage === 'processing' && <p>Duke përpunuar skanimin…</p>}
      {stage === 'preview' && !adjust && <img src={preview} alt="Pamja e faturës së skanuar" />}
      {stage === 'enhancement-failed' && <img src={preview} alt="Fatura e prerë pa përmirësim" />}
      {stage === 'preview' && adjust && <div className="bt-invoice-adjust" style={{ aspectRatio: `${sourceSize.width} / ${sourceSize.height}` }}><img src={sourceImage} alt="Fatura origjinale për rregullimin e prerjes" /><svg viewBox={`0 0 ${sourceSize.width} ${sourceSize.height}`} preserveAspectRatio="none"><polygon points={crop.map((p) => `${p.x},${p.y}`).join(' ')} /></svg>{crop.map((p, i) => <button key={i} aria-label={`Lëvizni këndin ${i + 1}`} className="bt-invoice-handle" style={{ left: `${p.x / sourceSize.width * 100}%`, top: `${p.y / sourceSize.height * 100}%` }} onPointerDown={(event) => event.currentTarget.setPointerCapture(event.pointerId)} onPointerMove={(event) => { if (event.buttons) updateCrop(event, i); }} />)}</div>}
      {(stage === 'error' || stage === 'paused') && <p role="alert">{error || 'Kamera u ndal. Provoni përsëri.'}</p>}
    </div>
    {stage === 'preview' && !adjust && <div className="bt-invoice-countdown" aria-label="Koha për rregullime" role="progressbar" aria-valuemin="0" aria-valuemax="100" aria-valuenow={Math.round(countdown)}><span style={{ width: `${countdown}%` }} /></div>}
    <div className="bt-invoice-toolbar">
      {stage === 'preview' && <button className="bt-invoice-icon bt-invoice-retake" type="button" aria-label="Rifotografo" title="Rifotografo" onClick={retake}><Undo2 /></button>}
      {stage === 'preview' && <div className="bt-invoice-toolbar-right"><button className="bt-invoice-icon" type="button" aria-label="Rrotullo" title="Rrotullo" onClick={rotate}><RotateCw /></button><button className="bt-invoice-icon" type="button" aria-label={adjust ? 'Kthehu te pamja' : 'Rregullo prerjen'} title="Rregullo prerjen" onClick={() => setAdjust(!adjust)}><Crop /></button></div>}
      <button className="bt-invoice-icon bt-invoice-close" type="button" aria-label="Anulo" title="Anulo" onClick={() => { stop(); onClose(); }}><X /></button>
    </div>
    {stage === 'preview' && <button className="bt-invoice-continue" type="button" aria-label={adjust ? 'Zbato prerjen' : 'Vazhdo te rezultati'} title={adjust ? 'Zbato prerjen' : 'Vazhdo'} onClick={() => adjust ? void emitProcessed(crop, rotation) : onContinue()}><Check /></button>}
    {stage === 'enhancement-failed' && <div className="bt-invoice-enhancement-fallback"><p role="alert">{error}</p><button type="button" onClick={() => { void retryEnhancement(); }}>Riprovo përmirësimin</button><button type="button" onClick={acceptUnenhanced}>Përdor pa përmirësim</button></div>}
    {(stage === 'error' || stage === 'paused') && <button className="bt-invoice-retry" type="button" onClick={start}>Provo përsëri</button>}
    {error && stage === 'preview' && <p className="bt-invoice-error" role="alert">{error}</p>}
  </section>;

}
export default function TaxReturnPage({ autoOpen = false }) {
  const [scannerOpen, setScannerOpen] = useState(autoOpen);
  const [scannerHadCapture, setScannerHadCapture] = useState(false);
  const [file, setFile] = useState(null), [url, setUrl] = useState('');
  const [rawFile, setRawFile] = useState(null), [enhancementMode, setEnhancementMode] = useState('normal');
  const [enhancementError, setEnhancementError] = useState('');
  const [result, setResult] = useState(null), [requestStatus, setRequestStatus] = useState('idle');
  const [requestError, setRequestError] = useState('');
  const [registering, setRegistering] = useState(false);
  const [scanId, setScanId] = useState(null);
  const [displayFile, setDisplayFile] = useState(null);
  const requestRef = useRef(null);
  useEffect(() => () => { if (url) URL.revokeObjectURL(url); }, [url]);
  useEffect(() => () => { const request = requestRef.current; requestRef.current = null; request?.abort(); }, []);
  useEffect(() => {
    if (requestStatus !== 'error' || scannerOpen) return undefined;
    const timer = setTimeout(() => { setScannerHadCapture(false); setScannerOpen(true); }, 3000);
    return () => clearTimeout(timer);
  }, [requestStatus, scannerOpen]);
  const cancelExtraction = () => {
    const request = requestRef.current; requestRef.current = null;
    request?.abort();
  };
  const extract = async (image) => {
    if (requestRef.current) return;
    const controller = new AbortController(); requestRef.current = controller;
    setRequestStatus('loading'); setRequestError(''); setResult(null); setScanId(null);
    const timeout = setTimeout(() => controller.abort(), 60000);
    try {
      const pending = taxReturnApi.scanInvoice(image, { signal: controller.signal });
      const response = await pending;
      if (controller.signal.aborted) return;
      const { scan_id, ...invoiceData } = response;
      setScanId(scan_id); setResult(invoiceData); setRequestStatus('success');
    } catch (cause) {
      if (controller.signal.aborted && requestRef.current !== controller) return;
      const messages = {
        400: 'Fotografia është bosh ose e pavlefshme. Skanoni faturën përsëri.',
        401: 'Sesioni ka skaduar. Hyni përsëri dhe provoni kërkesën.',
        403: 'Nuk keni leje për këtë veprim.',
        413: 'Fotografia tejkalon kufirin prej 10 MB.',
        415: 'Formati i fotografisë nuk mbështetet. Përdorni JPEG, PNG ose WebP.',
        500: 'Serveri nuk mund ta përpunonte faturën. Provoni përsëri.',
        502: 'Shërbimi nuk është i disponueshëm për momentin. Provoni përsëri.',
      };
      setRequestError(controller.signal.aborted ? 'Kërkesa zgjati më shumë se 60 sekonda. Provoni përsëri.' : messages[cause.status] || cause.message || 'Kërkesa dështoi. Provoni përsëri.');
      setRequestStatus('error');
    } finally { clearTimeout(timeout); if (requestRef.current === controller) requestRef.current = null; }
  };
  const acceptCaptured = (image, raw) => {
    cancelExtraction();
    setScannerHadCapture(true);
    setFile(image); setDisplayFile(image); setRawFile(raw); setEnhancementMode('normal'); setUrl(URL.createObjectURL(image));
    setScannerOpen(false);
    void extract(image);
  };
  const changeEnhancement = async (mode) => {
    if (mode === enhancementMode || !rawFile || requestRef.current) return;
    setEnhancementError('');
    try {
      const bitmap = await createImageBitmap(rawFile);
      const canvas = document.createElement('canvas');
      canvas.width = bitmap.width; canvas.height = bitmap.height;
      canvas.getContext('2d').drawImage(bitmap, 0, 0); bitmap.close();
      const config = enhancementModes.find((entry) => entry.id === mode).config;
      const output = config ? enhanceDocument(await loadOpenCv(), canvas, config) : canvas;
      const blob = await canvasBlob(output);
      setEnhancementMode(mode); setDisplayFile(new File([blob], 'fatura.jpg', { type: 'image/jpeg' })); setUrl(URL.createObjectURL(blob));
    } catch { setEnhancementError('Përmirësimi i fotos dështoi. Provoni një nivel tjetër.'); }
  };
  const retake = () => { cancelExtraction(); setScannerHadCapture(false); setRawFile(null); setEnhancementMode('normal'); setScanId(null); setDisplayFile(null); setFile(null); setUrl(''); setResult(null); setRequestStatus('idle'); setRequestError(''); };
  const scanAnother = () => { setRawFile(null); setEnhancementMode('normal'); setScanId(null); setDisplayFile(null); setFile(null); setUrl(''); setResult(null); setRequestStatus('idle'); setRequestError(''); setScannerOpen(true); };
  useEffect(() => {
    const reopen = () => { cancelExtraction(); setRawFile(null); setEnhancementMode('normal'); setScanId(null); setDisplayFile(null); setFile(null); setUrl(''); setResult(null); setRequestStatus('idle'); setRequestError(''); setScannerOpen(true); };
    window.addEventListener('bt-tax-scan-again', reopen);
    return () => window.removeEventListener('bt-tax-scan-again', reopen);
  }, []);
  const editResult = (key, value, nested = false) => {
    const numeric = ['net_amount', 'vat_amount', 'vat_rate', 'gross_amount', 'odometer_km', 'quantity_liters', 'price_per_liter'].includes(key);
    const next = numeric ? value === '' ? null : Number(value) : (['country', 'currency'].includes(key) ? value.trim().toUpperCase() : value) || null;
    setResult((current) => nested ? { ...current, fuel: { ...current.fuel, [key]: next } } : { ...current, [key]: next, ...(key === 'category' ? { fuel: value === 'FUEL' ? current.fuel || { fuel_type: null, quantity_liters: null, price_per_liter: null } : null } : {}) });
  };
  const register = async () => {
    if (!result || !scanId || registering) return;
    if (result.category === 'UNKNOWN') { setRequestError('Zgjidh llojin e faturës para regjistrimit.'); return; }
    if (!['DE', 'AT'].includes(result.country)) { setRequestError('Regjistrohen vetëm faturat nga Gjermania (DE) dhe Austria (AT).'); return; }
    if (!(result.gross_amount > 0)) { setRequestError('Shkruani shumën bruto para regjistrimit.'); return; }
    if (!(result.net_amount > 0)) { setRequestError('Shkruani shumën neto para regjistrimit.'); return; }
    if (result.currency !== 'EUR') { setRequestError('Për Gjermani dhe Austri valuta duhet të jetë EUR.'); return; }
    if (result.category === 'FUEL' && !(result.fuel?.quantity_liters > 0)) { setRequestError('Shkruani litrat para regjistrimit.'); return; }
    setRegistering(true); setRequestError('');
    try {
      if (displayFile && displayFile !== file) await taxReturnApi.updateScanImage(scanId, displayFile);
      await taxReturnApi.register(scanId, result);
      scanAnother();
    } catch (cause) { setRequestError(cause.message || 'Regjistrimi dështoi. Provoni përsëri.'); }
    finally { setRegistering(false); }
  };
  return <div className={`bt-page bt-tax-return${scannerOpen ? ' bt-tax-return--scanning' : ''}`}>{!file && <header className="bt-page-header"><div><h1>Deklarimi tatimor</h1><p>Skanoni dhe kontrolloni faturën në pajisjen tuaj.</p></div><button type="button" className="bt-btn-primary bt-tax-scan-button" disabled={requestStatus === 'loading' || scannerOpen} onClick={() => { setScannerHadCapture(false); setScannerOpen(true); }} aria-label="Skano"><ScanLine size={18} /><span>Skano</span></button></header>}
    {scannerOpen ? createPortal(<DocumentScanner onClose={() => { if (scannerHadCapture) retake(); setScannerOpen(false); }} onRetake={retake} onCaptured={acceptCaptured} onContinue={() => setScannerOpen(false)} />, document.body)
      : file ? <TaxReturnResults imageUrl={url} result={result} status={registering ? 'registering' : requestStatus} error={requestError} registrationError={requestError} enhancementModes={enhancementModes} enhancementMode={enhancementMode} enhancementError={enhancementError} onEnhancementChange={changeEnhancement} onEdit={editResult} onRegister={register} onRetry={() => { void extract(file); }} onScanAnother={scanAnother} />
        : null}
  </div>;
}
