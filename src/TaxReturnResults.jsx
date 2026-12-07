import { RotateCcw, ScanLine } from 'lucide-react';

const categories = { FUEL: 'Karburant', TOLL: 'Pagesë rruge', BUS_STATION: 'Stacion autobusi', HOTEL: 'Hotel', OTHER: 'Tjetër', UNKNOWN: 'E panjohur' };
const fuelTypes = { DIESEL: 'Naftë', PETROL: 'Benzinë', ADBLUE: 'AdBlue', LPG: 'LPG', CNG: 'CNG', OTHER: 'Tjetër' };
const labels = {
  supplier: 'Furnizuesi', city: 'Qyteti', invoice_number: 'Numri i faturës',
  registration_number: 'Numri i regjistrimit', driver_name: 'Shoferi', date: 'Data',
  time: 'Ora', description: 'Përshkrimi', net_amount: 'Shuma neto',
  vat_amount: 'TVSH', vat_rate: 'Norma e TVSH-së', gross_amount: 'Shuma bruto',
  currency: 'Valuta', fuel_type: 'Lloji i karburantit',
  quantity_liters: 'Sasia (litra)', price_per_liter: 'Çmimi për litër',
};
const commonFields = ['supplier', 'city', 'date', 'time', 'invoice_number', 'description', 'net_amount', 'vat_rate', 'vat_amount', 'gross_amount', 'currency'];
const vehicleFields = ['registration_number', 'driver_name'];
const visibleFields = (category) => category === 'FUEL' ? [...commonFields, ...vehicleFields] : category === 'TOLL' || category === 'BUS_STATION' ? [...commonFields, ...vehicleFields] : commonFields;
const display = (key, value) => value == null || value === '' ? '—' : key === 'fuel_type' ? fuelTypes[value] || value : key === 'vat_rate' ? `${value}%` : String(value);

export default function TaxReturnResults({ file, imageUrl, result, status, error, seconds, enhancementModes, enhancementMode, enhancementError, onEnhancementChange, onRetry, onScanAnother }) {
  const fields = result && typeof result === 'object' ? visibleFields(result.category) : [];
  return <div className="bt-tax-results">
    <section className="bt-tax-image-panel">
      <div className="bt-tax-image-header"><h2>Fatura e skanuar</h2></div>
      <div className="bt-tax-photo-wrap"><img src={imageUrl} alt="Fatura e skanuar" />{status === 'success' && <><div className="bt-tax-enhancement-modes" role="group" aria-label="Përmirësimi i fotos">{enhancementModes.map((mode) => <button key={mode.id} type="button" className={mode.id === enhancementMode ? 'is-active' : ''} aria-label={mode.label} aria-pressed={mode.id === enhancementMode} title={mode.label} onClick={() => onEnhancementChange(mode.id)}><span aria-hidden="true" /></button>)}</div><div className="bt-tax-result-actions"><button type="button" aria-label="Skano faturë tjetër" title="Skano faturë tjetër" onClick={onScanAnother}><ScanLine size={21} /></button><button type="button" aria-label="Përsërit ekstraktimin" title="Përsërit ekstraktimin" onClick={onRetry}><RotateCcw size={21} /></button></div></>}</div>
      {enhancementError && <p className="bt-inline-error" role="alert">{enhancementError}</p>}
      <div className="bt-tax-image-meta"><p>Madhësia e dërguar: {(file.size / 1024 / 1024).toFixed(2)} MB</p><p>Koha e përpunimit: {seconds.toFixed(2)} s</p></div>
    </section>
    <section className="bt-tax-data-panel" aria-live="polite">
      <h2>Rezultati i ekstraktimit</h2>
      {status === 'loading' && <p className="bt-tax-loading" role="status">Duke përpunuar faturën…</p>}
      {status === 'error' && <p className="bt-inline-error" role="alert">{error}</p>}
      {status === 'success' && result && <>
        <div className="bt-tax-primary-fields"><div><span>Shteti</span><strong>{result.country || '—'}</strong></div><div><span>Lloji</span><strong>{categories[result.category] || result.category || '—'}</strong></div></div>
        <dl className="bt-tax-fields">{fields.filter((key) => result[key] != null && result[key] !== '').map((key) => <div key={key} className="bt-tax-field"><dt>{labels[key]}</dt><dd>{display(key, result[key])}</dd></div>)}
          {result.category === 'FUEL' && result.fuel && Object.entries(result.fuel).filter(([key, value]) => key in labels && value != null).map(([key, value]) => <div key={key} className="bt-tax-field"><dt>{labels[key]}</dt><dd>{display(key, value)}</dd></div>)}
        </dl>
      </>}
    </section>
  </div>;
}
