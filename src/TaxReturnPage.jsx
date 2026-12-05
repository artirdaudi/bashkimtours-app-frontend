import { useEffect, useRef, useState } from 'react';
import { ScanLine } from 'lucide-react';
import { taxReturnApi } from './api';
import TaxReturnResults from './TaxReturnResults';
import { loadOpenCv, detectDocument, createStabilityGate, processDocument, canvasBlob } from './invoiceScanner';
import './taxReturn.css';

const initialHint = 'Vendosni faturën në kornizë';
function cameraMessage(error) {
  if (error?.name === 'NotAllowedError' || error?.name === 'PermissionDeniedError') return 'Qasja në kamerë u refuzua. Lejojeni kamerën te cilësimet e shfletuesit dhe provoni përsëri.';
  if (error?.name === 'NotFoundError') return 'Nuk u gjet kamerë në këtë pajisje.';
  if (error?.name === 'NotReadableError') return 'Kamera po përdoret nga një aplikacion tjetër.';
  if (error?.message === 'Kamera kërkon HTTPS dhe një shfletues që e mbështet.') return error.message;
  return 'Kamera nuk mund të nisej. Provoni përsëri.';
}
function DocumentScanner({ onConfirm, onClose }) {
  const video = useRef(null), overlay = useRef(null), cvRef = useRef(null), session = useRef(null), cornersRef = useRef(null), sourceRef = useRef(null);
  const [stage, setStage] = useState('loading'), [hint, setHint] = useState(initialHint), [error, setError] = useState('');
  const [preview, setPreview] = useState(''), [crop, setCrop] = useState(null), [adjust, setAdjust] = useState(false);
  const [rotation, setRotation] = useState(0), [saving, setSaving] = useState(false);
  const [sourceImage, setSourceImage] = useState(''), [sourceSize, setSourceSize] = useState({ width: 1, height: 1 });
  const stageRef = useRef(stage);
  useEffect(() => { stageRef.current = stage; }, [stage]);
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
    const blob = await canvasBlob(output); setPreview(URL.createObjectURL(blob)); setRotation(angle); return blob;
  };
  const capture = async () => {
    if (stageRef.current !== 'camera') return;
    stageRef.current = 'processing'; setStage('processing'); setHint('Duke fotografuar');
    const v = video.current, source = document.createElement('canvas'); source.width = v.videoWidth; source.height = v.videoHeight;
    source.getContext('2d').drawImage(v, 0, 0); sourceRef.current = source; setSourceImage(source.toDataURL('image/jpeg')); setSourceSize({ width: source.width, height: source.height });
    const points = cornersRef.current || [{ x: 0, y: 0 }, { x: source.width - 1, y: 0 }, { x: source.width - 1, y: source.height - 1 }, { x: 0, y: source.height - 1 }];
    setCrop(points); stop();
    try { await render(source, points); setStage('preview'); }
    catch { setError('Fatura nuk mund të përpunohej. Provoni përsëri.'); setStage('error'); }
  };
  const start = async () => {
    stop(); setStage('loading'); setError(''); setHint(initialHint); setPreview(''); setCrop(null); setAdjust(false); setRotation(0);
    sourceRef.current = null; cornersRef.current = null; setSourceImage('');
    const active = { closed: false, timer: null, stream: null, gate: createStabilityGate() }; session.current = active;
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
            cornersRef.current = result.corners?.map(({ x, y }) => ({ x: x / scale, y: y / scale })) || null;
            const gate = active.gate.check(result.corners, detection.width, detection.height);
            const canvas = overlay.current; if (canvas) {
              canvas.width = detection.width; canvas.height = detection.height;
              const pen = canvas.getContext('2d'); pen.clearRect(0, 0, canvas.width, canvas.height);
              if (result.corners) { pen.beginPath(); result.corners.forEach((p, i) => i ? pen.lineTo(p.x, p.y) : pen.moveTo(p.x, p.y)); pen.closePath(); pen.strokeStyle = gate.valid ? '#38e9a9' : '#facc15'; pen.lineWidth = 3; pen.stroke(); }
            }
            const quality = result.quality;
            const goodQuality = quality.brightness > 45 && quality.brightness < 225 && quality.sharpness > 35;
            setHint(!gate.valid ? gate.hint : !goodQuality ? quality.brightness <= 45 ? 'Shtoni ndriçimin' : quality.brightness >= 225 ? 'Ulni shkëlqimin' : 'Mbajeni pa lëvizur' : gate.ready ? 'Duke fotografuar' : 'Mbajeni pa lëvizur');
            if (gate.ready && goodQuality) { void capture(); return; }
          } catch { setHint('Vendosni faturën në kornizë'); }
        }
        active.timer = setTimeout(tick, 120);
      };
      active.timer = setTimeout(tick, 120);
    } catch (cause) { if (!active.closed) { stop(); setError(cameraMessage(cause)); setStage('error'); } }
  };
  useEffect(() => {
    const timer = setTimeout(() => { void start(); }, 0);
    const visibility = () => { if (document.hidden && stageRef.current === 'camera') { stop(); setStage('paused'); } };
    document.addEventListener('visibilitychange', visibility);
    return () => { clearTimeout(timer); document.removeEventListener('visibilitychange', visibility); stop(); };
    // The scanner session belongs to this mount; retries call start explicitly.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);
  useEffect(() => () => { if (preview) URL.revokeObjectURL(preview); }, [preview]);
  const updateCrop = (event, index) => {
    const rect = event.currentTarget.parentElement.getBoundingClientRect(), x = Math.max(0, Math.min(1, (event.clientX - rect.left) / rect.width)), y = Math.max(0, Math.min(1, (event.clientY - rect.top) / rect.height));
    setCrop((old) => old.map((point, i) => i === index ? { x: x * sourceSize.width, y: y * sourceSize.height } : point));
  };
  const rotate = async () => { const next = (rotation + 90) % 360; try { await render(sourceRef.current, crop, next); } catch { setError('Fatura nuk mund të rrotullohej. Provoni përsëri.'); } };
  const confirm = async () => { setSaving(true); try { const response = await fetch(preview); const blob = await response.blob(); onConfirm(new File([blob], `fatura-${Date.now()}.jpg`, { type: 'image/jpeg' })); } catch { setError('Skanimi nuk mund të konfirmohej. Provoni përsëri.'); } finally { setSaving(false); } };
  return <section className="bt-invoice-scanner" aria-label="Skaneri i dokumenteve">
    <div className="bt-invoice-view">
      {(stage === 'camera' || stage === 'loading') && <><video ref={video} autoPlay muted playsInline /><canvas ref={overlay} className="bt-invoice-outline" />{stage === 'camera' && <strong className="bt-invoice-hint" role="status">{hint}</strong>}</>}
      {stage === 'processing' && <p>Duke përpunuar skanimin…</p>}
      {stage === 'preview' && !adjust && <img src={preview} alt="Pamja e faturës së skanuar" />}
      {stage === 'preview' && adjust && <div className="bt-invoice-adjust" style={{ aspectRatio: `${sourceSize.width} / ${sourceSize.height}` }}><img src={sourceImage} alt="Fatura origjinale për rregullimin e prerjes" /><svg viewBox={`0 0 ${sourceSize.width} ${sourceSize.height}`} preserveAspectRatio="none"><polygon points={crop.map((p) => `${p.x},${p.y}`).join(' ')} /></svg>{crop.map((p, i) => <button key={i} aria-label={`Lëvizni këndin ${i + 1}`} className="bt-invoice-handle" style={{ left: `${p.x / sourceSize.width * 100}%`, top: `${p.y / sourceSize.height * 100}%` }} onPointerDown={(event) => { event.currentTarget.setPointerCapture(event.pointerId); }} onPointerMove={(event) => { if (event.buttons) updateCrop(event, i); }} />)}</div>}
      {(stage === 'error' || stage === 'paused') && <p role="alert">{error || 'Kamera u ndal. Shtypni Provo përsëri për të vazhduar.'}</p>}
    </div>
    <div className="bt-invoice-actions">
      {stage === 'camera' && <button onClick={capture}>Fotografo manualisht</button>}
      {(stage === 'error' || stage === 'paused') && <button onClick={start}>Provo përsëri</button>}
      {stage === 'preview' && <><button onClick={start}>Rifotografo</button><button onClick={() => setAdjust(!adjust)}>{adjust ? 'Kthehu te pamja' : 'Rregullo prerjen'}</button>{adjust ? <button onClick={async () => { try { await render(sourceRef.current, crop, rotation); setAdjust(false); } catch { setError('Prerja nuk mund të zbatohej. Provoni përsëri.'); } }}>Zbato prerjen</button> : <><button onClick={rotate}>Rrotullo</button><button className="bt-btn-primary" disabled={saving} onClick={confirm}>Konfirmo skanimin</button></>}</>}
      <button onClick={() => { stop(); onClose(); }}>Anulo</button>
    </div>{error && stage === 'preview' && <p role="alert">{error}</p>}
  </section>;
}
export default function TaxReturnPage() {
  const [scannerOpen, setScannerOpen] = useState(false);
  const [file, setFile] = useState(null), [url, setUrl] = useState('');
  const [result, setResult] = useState(null), [requestStatus, setRequestStatus] = useState('idle');
  const [requestError, setRequestError] = useState(''), [seconds, setSeconds] = useState(0);
  const requestRef = useRef(null), timerRef = useRef(null);
  useEffect(() => () => { if (url) URL.revokeObjectURL(url); }, [url]);
  useEffect(() => () => { const request = requestRef.current; requestRef.current = null; request?.abort(); clearInterval(timerRef.current); }, []);
  const extract = async (image) => {
    if (requestRef.current) return;
    const controller = new AbortController(); requestRef.current = controller;
    setRequestStatus('loading'); setRequestError(''); setResult(null); setSeconds(0);
    const timeout = setTimeout(() => controller.abort(), 60000);
    const started = performance.now();
    try {
      const pending = taxReturnApi.scanInvoice(image, { signal: controller.signal });
      timerRef.current = setInterval(() => setSeconds((performance.now() - started) / 1000), 100);
      const response = await pending;
      const elapsed = (performance.now() - started) / 1000;
      if (controller.signal.aborted) return;
      setSeconds(elapsed);
      setResult(response); setRequestStatus('success');
    } catch (cause) {
      const elapsed = (performance.now() - started) / 1000;
      if (controller.signal.aborted && requestRef.current !== controller) return;
      setSeconds(elapsed);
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
    } finally { clearTimeout(timeout); clearInterval(timerRef.current); timerRef.current = null; if (requestRef.current === controller) requestRef.current = null; }
  };
  const confirmScan = (image) => {
    setFile(image); setUrl(URL.createObjectURL(image)); setScannerOpen(false);
    void extract(image);
  };
  const scanAnother = () => { setFile(null); setUrl(''); setResult(null); setRequestStatus('idle'); setRequestError(''); setScannerOpen(true); };
  return <div className="bt-page bt-tax-return"><header className="bt-page-header"><div><h1>Deklarimi tatimor</h1><p>Skanoni dhe kontrolloni faturën në pajisjen tuaj.</p></div><button type="button" className="bt-btn-primary" disabled={requestStatus === 'loading' || scannerOpen} onClick={() => setScannerOpen(true)}><ScanLine size={18} /> Skano</button></header>
    {scannerOpen ? <DocumentScanner onClose={() => setScannerOpen(false)} onConfirm={confirmScan} />
      : file ? <TaxReturnResults file={file} imageUrl={url} result={result} status={requestStatus} error={requestError} seconds={seconds} onRetry={() => { void extract(file); }} onScanAnother={scanAnother} />
        : null}
  </div>;
}
