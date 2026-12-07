import { useState } from 'react';
import { ChevronRight, FileSpreadsheet, FileText, Folder } from 'lucide-react';
import './taxReturn.css';

const years = ['2026', '2025', '2024'];
const countries = [['DE', 'Gjermani'], ['AT', 'Austri'], ['IT', 'Itali'], ['SI', 'Slloveni'], ['CH', 'Zvicër']];
const months = ['Janar', 'Shkurt', 'Mars', 'Prill', 'Maj', 'Qershor', 'Korrik', 'Gusht', 'Shtator', 'Tetor', 'Nëntor', 'Dhjetor'];
const countryName = (code) => countries.find(([value]) => value === code)?.[1] || code;
const monthName = (value) => months[Number(value) - 1] || value;
const storedRecords = () => {
  try {
    const value = JSON.parse(localStorage.getItem('bt_tax_return_records') || '[]');
    return Array.isArray(value) ? value : [];
  } catch { return []; }
};

export default function TaxReturnReports() {
  const [records] = useState(storedRecords);
  const [path, setPath] = useState([]);
  const [country, year, month] = path;
  const invoices = records.filter((record) => {
    const date = new Date(record.created_at);
    return record.data?.country === country && !Number.isNaN(date.getTime()) && String(date.getFullYear()) === year && String(date.getMonth() + 1).padStart(2, '0') === month;
  });
  const open = (value) => setPath([...path, value]);
  const folder = (value, name = value) => <button type="button" key={value} className="bt-tax-folder" onClick={() => open(value)}><Folder size={25} /><span>{name}</span><ChevronRight size={17} /></button>;
  return <div className="bt-page bt-tax-return bt-tax-reports">
    <header className="bt-page-header"><div><h1>Tax Return</h1><p className="bt-tax-concept-note">Kjo faqe është në përpunim. Struktura e dosjeve dhe raporti Excel janë për momentin vetëm koncept.</p></div></header>
    <div className="bt-tax-report-filters">
      <label><span>Shteti</span><div><select aria-label="Shteti" value={country || ''} onChange={(event) => setPath(event.target.value ? [event.target.value] : [])}><option value="">Të gjitha shtetet</option>{countries.map(([value, name]) => <option key={value} value={value}>{name}</option>)}</select></div></label>
      {country && <label><span>Viti</span><div><select aria-label="Viti" value={year || ''} onChange={(event) => setPath(event.target.value ? [country, event.target.value] : [country])}><option value="">Të gjithë vitet</option>{years.map((value) => <option key={value} value={value}>{value}</option>)}</select></div></label>}
      {year && <label><span>Muaji</span><div><select aria-label="Muaji" value={month || ''} onChange={(event) => setPath(event.target.value ? [country, year, event.target.value] : [country, year])}><option value="">Të gjithë muajt</option>{months.map((name, index) => <option key={name} value={String(index + 1).padStart(2, '0')}>{name}</option>)}</select></div></label>}
    </div>
    <section className="bt-tax-files" aria-label="Dosjet e faturave">
      <nav className="bt-tax-breadcrumb" aria-label="Vendndodhja"><button type="button" onClick={() => setPath([])}>Të gjitha shtetet</button>{path.map((value, index) => <span key={`${index}-${value}`}><ChevronRight size={15} /><button type="button" onClick={() => setPath(path.slice(0, index + 1))}>{index === 0 ? countryName(value) : index === 2 ? monthName(value) : value}</button></span>)}</nav>
      <div className="bt-tax-file-grid">
        {!country && countries.map(([value, name]) => folder(value, name))}
        {country && !year && years.map((value) => folder(value))}
        {year && !month && months.map((name, index) => folder(String(index + 1).padStart(2, '0'), name))}
        {month && path.length === 3 && <><div className="bt-tax-file bt-tax-concept-file"><FileSpreadsheet size={24} /><span>raporti.xlsx</span><small>Koncept · Excel</small></div>{folder('invoices', 'invoices')}</>}
        {path[3] === 'invoices' && (invoices.length ? invoices.map((record, index) => <div className="bt-tax-file" key={record.id || index}><FileText size={22} /><span>{record.data?.supplier || record.data?.invoice_number || `Fatura ${index + 1}`}</span><small>{record.data?.gross_amount != null ? `${record.data.gross_amount} ${record.data.currency || ''}` : 'Faturë'}</small></div>) : <p className="bt-tax-files-empty">Nuk ka fatura të regjistruara për këtë muaj.</p>)}
      </div>
    </section>
  </div>;
}
