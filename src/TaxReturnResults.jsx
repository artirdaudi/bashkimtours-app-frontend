import { useState } from 'react';
import { RotateCcw, ScanLine } from 'lucide-react';

const labels = {
  category: 'Kategoria', supplier: 'Furnizuesi', country: 'Shteti', city: 'Qyteti',
  invoice_number: 'Numri i faturës', registration_number: 'Numri i regjistrimit',
  driver_name: 'Emri i shoferit', date: 'Data', time: 'Ora', description: 'Përshkrimi',
  net_amount: 'Shuma neto', vat_rate: 'Norma e TVSH-së', vat_amount: 'Shuma e TVSH-së',
  gross_amount: 'Shuma bruto', currency: 'Valuta', fuel: 'Karburanti',
  fuel_type: 'Lloji i karburantit', quantity_liters: 'Sasia (litra)',
  price_per_liter: 'Çmimi për litër',
};
const categories = { FUEL: 'Karburant', TOLL: 'Pagesë rruge', BUS_STATION: 'Stacion autobusi', HOTEL: 'Hotel', OTHER: 'Tjetër', UNKNOWN: 'E panjohur' };
const fuelTypes = { DIESEL: 'Naftë', PETROL: 'Benzinë', ADBLUE: 'AdBlue', LPG: 'LPG', CNG: 'CNG', OTHER: 'Tjetër' };
const label = (key) => labels[key] || key.replaceAll('_', ' ').replace(/^./, (letter) => letter.toUpperCase());
const scalar = (value, key) => value == null ? '—' : key === 'category' ? categories[value] || value : key === 'fuel_type' ? fuelTypes[value] || value : key === 'vat_rate' ? `${value}%` : typeof value === 'boolean' ? value ? 'Po' : 'Jo' : String(value);

function ResultValue({ value, depth = 0, field }) {
  if (Array.isArray(value)) {
    if (!value.length) return <span>—</span>;
    return <div className="bt-tax-array">{value.map((entry, index) => <section key={index} className="bt-tax-array-item"><strong>#{index + 1}</strong><ResultValue value={entry} depth={depth + 1} /></section>)}</div>;
  }
  if (value !== null && typeof value === 'object') {
    const entries = Object.entries(value);
    if (!entries.length) return <span>—</span>;
    return <dl className={`bt-tax-fields${depth ? ' bt-tax-fields-nested' : ''}`}>{entries.map(([key, entry]) => <div key={key} className="bt-tax-field"><dt>{label(key)}</dt><dd><ResultValue value={entry} depth={depth + 1} field={key} /></dd></div>)}</dl>;
  }
  return <span>{scalar(value, field)}</span>;
}
export default function TaxReturnResults({ file, imageUrl, result, status, error, seconds, onRetry, onScanAnother }) {
  const [copyMessage, setCopyMessage] = useState('');
  const copyJson = async () => {
    try { await navigator.clipboard.writeText(JSON.stringify(result, null, 2)); setCopyMessage('JSON u kopjua.'); }
    catch { setCopyMessage('JSON nuk mund të kopjohej.'); }
  };
  return <div className="bt-tax-results">
    <section className="bt-tax-image-panel"><h2>Fatura e skanuar</h2><img src={imageUrl} alt="Fatura e skanuar dhe e dërguar në API" /><div className="bt-tax-image-meta"><p>Madhësia e dërguar: {(file.size / 1024 / 1024).toFixed(2)} MB</p><p>Koha e përpunimit: {seconds.toFixed(2)} s</p></div></section>
    <section className="bt-tax-data-panel" aria-live="polite">
      <h2>Rezultati i ekstraktimit</h2>
      {status === 'loading' && <p className="bt-tax-loading" role="status">Processing invoice…</p>}
      {status === 'error' && <p className="bt-inline-error" role="alert">{error}</p>}
      {status === 'success' && <><ResultValue value={result} /><details className="bt-tax-raw"><summary>Raw JSON response</summary><pre>{JSON.stringify(result, null, 2)}</pre></details><button type="button" className="bt-btn-secondary" onClick={copyJson}>Copy JSON</button>{copyMessage && <span className="bt-tax-copy-message" role="status">{copyMessage}</span>}</>}
      <div className="bt-tax-result-actions"><button type="button" className="bt-btn-secondary" disabled={status === 'loading'} onClick={onRetry}><RotateCcw size={17} /> Përsërit ekstraktimin</button><button type="button" className="bt-btn-primary" disabled={status === 'loading'} onClick={onScanAnother}><ScanLine size={17} /> Skano faturë tjetër</button></div>
    </section>
  </div>;
}
