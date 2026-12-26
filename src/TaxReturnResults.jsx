import { useEffect, useState } from 'react';
import { createPortal } from 'react-dom';
import { RotateCcw, ScanLine, X } from 'lucide-react';

const categories = { FUEL: 'Karburant', TOLL: 'Pagesë rruge', BUS_STATION: 'Stacion autobusi', HOTEL: 'Hotel', OTHER: 'Tjetër', UNKNOWN: 'E panjohur' };
const fuelTypes = { DIESEL: 'Naftë', PETROL: 'Benzinë', ADBLUE: 'AdBlue', LPG: 'LPG', CNG: 'CNG', OTHER: 'Tjetër' };
const labels = {
  supplier: 'Furnizuesi', city: 'Qyteti', invoice_number: 'Numri i faturës',
  registration_number: 'Numri i regjistrimit', driver_name: 'Shoferi', date: 'Data',
  time: 'Ora', description: 'Përshkrimi', net_amount: 'Shuma neto',
  vat_amount: 'TVSH', vat_rate: 'Norma e TVSH-së', gross_amount: 'Shuma bruto',
  currency: 'Valuta', fuel_type: 'Lloji i karburantit',
  quantity_liters: 'Sasia (litra)', price_per_liter: 'Çmimi për litër', odometer_km: 'Kilometrazha',
};
const commonFields = ['supplier', 'city', 'date', 'time', 'invoice_number', 'description', 'net_amount', 'vat_rate', 'vat_amount', 'gross_amount', 'currency'];
const vehicleFields = ['registration_number', 'driver_name'];
const visibleFields = (category) => category === 'FUEL' ? [...commonFields, ...vehicleFields, 'odometer_km'] : category === 'TOLL' || category === 'BUS_STATION' ? [...commonFields, ...vehicleFields] : commonFields;
const display = (key, value) => value == null || value === '' ? '—' : key === 'fuel_type' ? fuelTypes[value] || value : key === 'vat_rate' ? `${value}%` : String(value);
const categoryColors = { FUEL: 'fuel', TOLL: 'toll', BUS_STATION: 'station', HOTEL: 'hotel', OTHER: 'other', UNKNOWN: 'unknown' };
const countryColors = ['blue', 'green', 'violet', 'orange', 'rose', 'teal'];
const countryColor = (country) => countryColors[[...String(country || '')].reduce((sum, character) => sum + character.codePointAt(0), 0) % countryColors.length];
const scrollIntoCenter = (node) => node?.scrollIntoView({ block: 'center' });
const amount = (value, currency) => value == null || value === '' ? '—' : `${value} ${currency || ''}`.trim();

export default function TaxReturnResults({ imageUrl, result, status, error, registrationError, enhancementModes, enhancementMode, enhancementError, onEnhancementChange, onRetry, onScanAnother, onEdit, onRegister }) {
  const [editing, setEditing] = useState('');
  const [detailsOpen, setDetailsOpen] = useState(false);
  const [photoOpen, setPhotoOpen] = useState(false);
  useEffect(() => {
    if (!detailsOpen && !photoOpen) return undefined;
    const onEscape = (event) => { if (event.key === 'Escape') { setDetailsOpen(false); setPhotoOpen(false); } };
    window.addEventListener('keydown', onEscape);
    return () => window.removeEventListener('keydown', onEscape);
  }, [detailsOpen, photoOpen]);
  const editField = (key, value, nested = false) => <span className="bt-tax-editable">{editing === `${nested ? 'fuel.' : ''}${key}` ? <input autoFocus aria-label={labels[key] || key} type={['net_amount', 'vat_amount', 'vat_rate', 'gross_amount', 'odometer_km', 'quantity_liters', 'price_per_liter'].includes(key) ? 'number' : key === 'date' ? 'date' : 'text'} step="any" value={value ?? ''} onChange={(event) => onEdit(key, event.target.value, nested)} onBlur={() => setEditing('')} onKeyDown={(event) => { if (event.key === 'Enter') setEditing(''); }} /> : <button type="button" title="Klikoni për ta ndryshuar" onClick={() => setEditing(`${nested ? 'fuel.' : ''}${key}`)}>{display(key, value)}</button>}</span>;
  const fields = result && typeof result === 'object' ? visibleFields(result.category) : [];
  const missing = {};
  if (result && !(result.net_amount > 0)) missing.net_amount = 'Shkruani shumën neto para regjistrimit.';
  if (result && !(result.gross_amount > 0)) missing.gross_amount = 'Shkruani shumën bruto para regjistrimit.';
  if (result && result.currency !== 'EUR') missing.currency = 'Për Gjermani dhe Austri valuta duhet të jetë EUR.';
  if (result?.category === 'FUEL' && !(result.fuel?.quantity_liters > 0)) missing.quantity_liters = 'Shkruani litrat para regjistrimit.';
  const firstMissing = Object.keys(missing)[0];
  const missingMessage = (key) => missing[key] && <p className="bt-inline-error" role="alert">{missing[key]}</p>;
  const unsupportedCountry = !['DE', 'AT'].includes(result?.country);
  const [previousStatus, setPreviousStatus] = useState(status);
  if (status !== previousStatus) {
    setPreviousStatus(status);
    if (status === 'success' && firstMissing) setDetailsOpen(true);
  }
  return <div className="bt-tax-results">
    <section className="bt-tax-image-panel">
      <div className="bt-tax-photo-wrap"><button type="button" className="bt-tax-photo-open" aria-label="Zmadho foton e faturës" onClick={() => setPhotoOpen(true)}><img src={imageUrl} alt="Fatura e skanuar" /></button>{status === 'success' && <><div className="bt-tax-enhancement-modes" role="group" aria-label="Përmirësimi i fotos">{enhancementModes.map((mode) => <button key={mode.id} type="button" className={mode.id === enhancementMode ? 'is-active' : ''} aria-label={mode.label} aria-pressed={mode.id === enhancementMode} title={mode.label} onClick={() => onEnhancementChange(mode.id)}><span aria-hidden="true" /></button>)}</div><div className="bt-tax-result-actions"><button type="button" aria-label="Skano faturë tjetër" title="Skano faturë tjetër" onClick={onScanAnother}><ScanLine size={21} /></button><button type="button" aria-label="Përsërit ekstraktimin" title="Përsërit ekstraktimin" onClick={onRetry}><RotateCcw size={21} /></button></div></>}</div>
      {enhancementError && <p className="bt-inline-error" role="alert">{enhancementError}</p>}
    </section>
    <section className="bt-tax-data-panel" aria-live="polite">
      {status === 'loading' && <p className="bt-tax-loading" role="status">Duke përpunuar faturën…</p>}
      {status === 'registering' && <p className="bt-tax-loading" role="status">Duke regjistruar faturën…</p>}
      {status === 'error' && <p className="bt-inline-error" role="alert">{error}</p>}
      {status === 'success' && result && <button type="button" className="bt-tax-summary" onClick={() => setDetailsOpen(true)} aria-label="Hap të gjitha të dhënat e faturës">
        <span className="bt-tax-summary-date"><small>Data</small><strong>{display('date', result.date)}</strong></span>
        <span className="bt-tax-summary-top"><span className={`bt-tax-summary-badge is-country-${countryColor(result.country)}`}><small>Shteti</small><strong>{display('country', result.country)}</strong></span><span className={`bt-tax-summary-badge is-category-${categoryColors[result.category] || 'unknown'}`}><small>Lloji</small><strong>{categories[result.category] || categories.UNKNOWN}</strong></span></span>
        <span className="bt-tax-summary-amounts"><span><small>Neto</small><strong>{amount(result.net_amount, result.currency)}</strong></span><span><small>TVSH</small><strong>{amount(result.vat_amount, result.currency)}</strong></span><span className="bt-tax-summary-total"><small>Bruto</small><strong>{amount(result.gross_amount, result.currency)}</strong></span></span>
      </button>}
      {registrationError && status === 'success' && <p className="bt-inline-error" role="alert">{registrationError}</p>}
      {status === 'success' && result && <button type="button" className="bt-btn-primary bt-tax-summary-register" disabled={result.category === 'UNKNOWN' || Boolean(firstMissing) || unsupportedCountry} onClick={onRegister}>Regjistro</button>}
      {status === 'success' && result?.category === 'UNKNOWN' && <p className="bt-inline-error" role="alert">Zgjidh llojin e faturës para regjistrimit.</p>}
      {status === 'success' && result && unsupportedCountry && <p className="bt-inline-error" role="alert">Regjistrohen vetëm faturat nga Gjermania (DE) dhe Austria (AT).</p>}
      {status === 'success' && firstMissing && missingMessage(firstMissing)}
    </section>
    {photoOpen && createPortal(<div className="bt-tax-photo-backdrop" onMouseDown={(event) => { if (event.target === event.currentTarget) setPhotoOpen(false); }}><section className="bt-tax-photo-dialog" role="dialog" aria-modal="true" aria-label="Fotoja e faturës"><button type="button" className="bt-tax-photo-close" aria-label="Mbyll foton" onClick={() => setPhotoOpen(false)}><X size={24} /></button><img src={imageUrl} alt="Fatura e skanuar e zmadhuar" /></section></div>, document.body)}
    {detailsOpen && result && createPortal(<div className="bt-tax-detail-backdrop" onMouseDown={(event) => { if (event.target === event.currentTarget) setDetailsOpen(false); }}><section className="bt-tax-detail-dialog" role="dialog" aria-modal="true" aria-labelledby="bt-tax-detail-title"><header><h2 id="bt-tax-detail-title">Të dhënat e faturës</h2><button type="button" aria-label="Mbyll" onClick={() => setDetailsOpen(false)}><X size={22} /></button></header><div className="bt-tax-detail-body"><div className="bt-tax-primary-fields"><div><span>Shteti</span>{editField('country', result.country)}</div><div><span>Lloji</span><select aria-label="Lloji" value={result.category || 'UNKNOWN'} onChange={(event) => onEdit('category', event.target.value)}>{Object.entries(categories).map(([value, name]) => <option key={value} value={value}>{name}</option>)}</select></div></div><dl className="bt-tax-fields">{fields.map((key) => <div key={key} className="bt-tax-field" ref={key === firstMissing ? scrollIntoCenter : undefined}><dt>{labels[key]}</dt><dd>{editField(key, result[key])}{missingMessage(key)}</dd></div>)}{result.category === 'FUEL' && ['fuel_type', 'quantity_liters', 'price_per_liter'].map((key) => <div key={key} className="bt-tax-field" ref={key === firstMissing ? scrollIntoCenter : undefined}><dt>{labels[key]}</dt><dd>{key === 'fuel_type' ? <select aria-label={labels[key]} value={result.fuel?.[key] || ''} onChange={(event) => onEdit(key, event.target.value, true)}><option value="">—</option>{Object.entries(fuelTypes).map(([value, name]) => <option key={value} value={value}>{name}</option>)}</select> : editField(key, result.fuel?.[key], true)}{missingMessage(key)}</dd></div>)}</dl></div></section></div>, document.body)}
  </div>;
}
