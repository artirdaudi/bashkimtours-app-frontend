import { useEffect, useState } from 'react';
import { ChevronRight, Download, FileSpreadsheet, FileText, Folder, LayoutGrid, List, MoreVertical, X } from 'lucide-react';
import { taxReturnApi } from './api/taxReturn';
import { recordDate, reportGroups, reportRows, downloadReport, downloadInvoices, downloadMonth } from './taxReturnArchive';
import './taxReturn.css';

const countries = [['DE', 'Gjermani'], ['AT', 'Austri'], ['IT', 'Itali'], ['SI', 'Slloveni'], ['CH', 'Zvicër']];
const months = ['Janar', 'Shkurt', 'Mars', 'Prill', 'Maj', 'Qershor', 'Korrik', 'Gusht', 'Shtator', 'Tetor', 'Nëntor', 'Dhjetor'];
const countryName = (code) => countries.find(([value]) => value === code)?.[1] || code;
const monthName = (value) => months[Number(value) - 1] || value;
const categoryNames = { FUEL: 'Karburant', TOLL: 'Pagesë rruge', BUS_STATION: 'Stacion autobusi', HOTEL: 'Hotel', OTHER: 'Tjetër', UNKNOWN: 'E panjohur' };
const fieldNames = { city: 'Qyteti', time: 'Ora', description: 'Përshkrimi', net_amount: 'Shuma neto', vat_rate: 'Norma TVSH', vat_amount: 'TVSH', registration_number: 'Targa', driver_name: 'Shoferi', fuel_type: 'Lloji i karburantit', quantity_liters: 'Litra', price_per_liter: 'Çmimi për litër' };
export default function TaxReturnReports() {
  const [records, setRecords] = useState([]);
  const [total, setTotal] = useState(0);
  const [page, setPage] = useState(1);
  const [folderCache, setFolderCache] = useState({});
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState('');
  const [imagePreview, setImagePreview] = useState(null);
  const [thumbnails, setThumbnails] = useState({});
  const [path, setPath] = useState([]);
  const [view, setView] = useState('folders');
  const [reportOpen, setReportOpen] = useState(false);
  const [reportRecords, setReportRecords] = useState([]);
  const [menu, setMenu] = useState('');
  const [actionError, setActionError] = useState('');
  const [country, year, month] = path;
  const folderKey = [country, year, month].filter(Boolean).join('/');
  const currentFolders = folderCache[folderKey] || [];
  const availableCountries = folderCache[''] || [];
  const availableYears = folderCache[country] || [];
  const availableMonths = folderCache[[country, year].filter(Boolean).join('/')] || [];
  useEffect(() => {
    if (path.length > 3) return undefined;
    let active = true;
    taxReturnApi.folders({ country, year, month }).then((items) => {
      if (active) { setFolderCache((cache) => ({ ...cache, [folderKey]: items })); setLoadError(''); }
    }).catch((error) => { if (active) setLoadError(error.message); })
      .finally(() => { if (active) setLoading(false); });
    return () => { active = false; };
  }, [country, year, month, folderKey, path.length]);
  useEffect(() => {
    if (view !== 'rows' && path[3] !== 'invoices') return undefined;
    let active = true;
    taxReturnApi.list({ country, year, month, page, page_size: 50 }).then((result) => {
      if (active) { setRecords(result.items); setTotal(result.total); setLoadError(''); }
    }).catch((error) => { if (active) setLoadError(error.message); })
      .finally(() => { if (active) setLoading(false); });
    return () => { active = false; };
  }, [view, country, year, month, page, path]);
  const loadMonthRecords = async () => {
    const first = await taxReturnApi.list({ country, year, month, page: 1, page_size: 100 });
    const all = [...first.items];
    for (let next = 2; next <= Math.ceil(first.total / 100); next++) {
      const result = await taxReturnApi.list({ country, year, month, page: next, page_size: 100 });
      all.push(...result.items);
    }
    return all;
  };
  const invoices = records.filter((record) => {
    const date = recordDate(record);
    return record.data?.country === country && date && String(date.getFullYear()) === year && String(date.getMonth() + 1).padStart(2, '0') === month;
  });
  useEffect(() => {
    if (path[3] !== 'invoices') return undefined;
    let active = true;
    const urls = [];
    const matching = records.filter((record) => record.data?.country === country && record.data?.date?.startsWith(`${year}-${month}-`));
    Promise.all(matching.map(async (record) => {
      try {
        const image = await taxReturnApi.image(record.id);
        const url = URL.createObjectURL(image);
        if (!active) { URL.revokeObjectURL(url); return [record.id, null]; }
        urls.push(url);
        return [record.id, url];
      } catch { return [record.id, null]; }
    })).then((entries) => { if (active) setThumbnails(Object.fromEntries(entries)); });
    return () => { active = false; urls.forEach((url) => URL.revokeObjectURL(url)); };
  }, [records, country, year, month, path]);
  const tableRecords = records.filter((record) => {
    const date = recordDate(record);
    return (!country || record.data?.country === country) && (!year || (date && String(date.getFullYear()) === year)) && (!month || (date && String(date.getMonth() + 1).padStart(2, '0') === month));
  }).sort((a, b) => String(b.created_at).localeCompare(String(a.created_at)));
  const runDownload = async (kind) => { setMenu(''); setActionError(''); try { const all = await loadMonthRecords(); if (kind === 'month') await downloadMonth(all, country, year, month); else if (kind === 'report') await downloadReport(all, country, year, month); else if (!(await downloadInvoices(all, year, month, country))) setActionError('Nuk ka foto të ruajtura për këtë muaj.'); } catch { setActionError('Shkarkimi dështoi. Provoni përsëri.'); } };
  const openReport = async () => { setActionError(''); try { setReportRecords(await loadMonthRecords()); setReportOpen(true); } catch (error) { setActionError(error.message); } };
  const openImage = async (record) => { try { const blob = await taxReturnApi.image(record.id); setImagePreview({ url: URL.createObjectURL(blob), name: record.data?.supplier || record.data?.invoice_number || 'Fatura' }); } catch (error) { setActionError(error.message); } };
  const closeImage = () => { if (imagePreview) URL.revokeObjectURL(imagePreview.url); setImagePreview(null); };
  const downloadImage = async (record) => { try { const blob = await taxReturnApi.image(record.id); const url = URL.createObjectURL(blob); const link = document.createElement('a'); link.href = url; link.download = `${record.data?.date || 'fatura'}-${record.id}.jpg`; link.click(); setTimeout(() => URL.revokeObjectURL(url), 60000); } catch (error) { setActionError(error.message); } };
  const open = (value) => { setLoading(true); setPage(1); setPath([...path, value]); };
  const folder = (value, name = value) => <button type="button" key={value} className="bt-tax-folder" onClick={() => open(value)}><Folder size={25} /><span>{name}</span><ChevronRight size={17} /></button>;
  return <div className="bt-page bt-tax-return bt-tax-reports">
    <header className="bt-page-header"><div><h1>Tax Return</h1></div></header>
    <div className="bt-tax-report-filters">
      <label><span>Shteti</span><div><select aria-label="Shteti" value={country || ''} onChange={(event) => { setLoading(true); setPage(1); setPath(event.target.value ? [event.target.value] : []); }}><option value="">Të gjitha shtetet</option>{availableCountries.map((item) => <option key={item.value} value={item.value}>{countryName(item.value)}</option>)}</select></div></label>
      {country && <label><span>Viti</span><div><select aria-label="Viti" value={year || ''} onChange={(event) => { setLoading(true); setPage(1); setPath(event.target.value ? [country, event.target.value] : [country]); }}><option value="">Të gjithë vitet</option>{availableYears.map((item) => <option key={item.value} value={item.value}>{item.value}</option>)}</select></div></label>}
      {year && <label><span>Muaji</span><div><select aria-label="Muaji" value={month || ''} onChange={(event) => { setLoading(true); setPage(1); setPath(event.target.value ? [country, year, event.target.value] : [country, year]); }}><option value="">Të gjithë muajt</option>{availableMonths.map((item) => <option key={item.value} value={item.value}>{monthName(item.value)}</option>)}</select></div></label>}
    </div>
    <div className="bt-tax-view-bar"><span>Pamja</span><div role="group" aria-label="Mënyra e shfaqjes"><button type="button" className={view === 'folders' ? 'active' : ''} aria-pressed={view === 'folders'} onClick={() => { if (path[3] === 'invoices') setLoading(true); else setLoading(false); setView('folders'); }}><LayoutGrid size={16} /> Dosjet</button><button type="button" className={view === 'rows' ? 'active' : ''} aria-pressed={view === 'rows'} onClick={() => { setLoading(true); setView('rows'); }}><List size={17} /> Rreshtat</button></div></div>
    {month && <div className="bt-tax-month-actions"><button type="button" className="bt-btn-secondary" onClick={() => { void runDownload('month'); }}><Download size={16} /> Download Dokumentat për muajin</button></div>}
    {loading && <p role="status">Duke ngarkuar faturat…</p>}
    {loadError && <p className="bt-inline-error" role="alert">{loadError}</p>}
    {actionError && <p className="bt-inline-error" role="alert">{actionError}</p>}
    {view === 'folders' ?
    <section className="bt-tax-files" aria-label="Dosjet e faturave">
      <nav className="bt-tax-breadcrumb" aria-label="Vendndodhja"><button type="button" onClick={() => { setLoading(true); setPage(1); setPath([]); }}>Të gjitha shtetet</button>{path.map((value, index) => <span key={`${index}-${value}`}><ChevronRight size={15} /><button type="button" onClick={() => { setLoading(true); setPage(1); setPath(path.slice(0, index + 1)); }}>{index === 0 ? countryName(value) : index === 2 ? monthName(value) : value}</button></span>)}</nav>
      <div className="bt-tax-file-grid">
        {!country && currentFolders.map((item) => folder(item.value, countryName(item.value)))}
        {country && !year && currentFolders.map((item) => folder(item.value))}
        {year && !month && currentFolders.map((item) => folder(item.value, monthName(item.value)))}
        {month && path.length === 3 && currentFolders.some((item) => item.value === 'invoices') && <><div className="bt-tax-file bt-tax-concept-file bt-tax-file-action"><button type="button" className="bt-tax-file-main" onClick={() => { void openReport(); }}><FileSpreadsheet size={24} /><span>raporti.xlsx</span><small>Shiko raportin</small></button><button type="button" className="bt-tax-file-more" aria-label="Veprimet e raportit" title="Veprimet e raportit" onClick={() => setMenu(menu === 'report' ? '' : 'report')}><MoreVertical size={19} /></button>{menu === 'report' && <div className="bt-tax-file-menu"><button type="button" onClick={() => { void runDownload('report'); }}><Download size={15} /> Download Excel</button></div>}</div><div className="bt-tax-folder bt-tax-file-action"><button type="button" className="bt-tax-file-main" onClick={() => open('invoices')}><Folder size={25} /><span>invoices</span><ChevronRight size={17} /></button><button type="button" className="bt-tax-file-more" aria-label="Veprimet e invoices" title="Veprimet e invoices" onClick={() => setMenu(menu === 'invoices' ? '' : 'invoices')}><MoreVertical size={19} /></button>{menu === 'invoices' && <div className="bt-tax-file-menu"><button type="button" onClick={() => { void runDownload('invoices'); }}><Download size={15} /> Download invoices</button></div>}</div></>}
        {path[3] === 'invoices' && (invoices.length ? invoices.map((record, index) => <div className="bt-tax-file bt-tax-invoice-file" key={record.id || index}><button type="button" className="bt-tax-file-main" onClick={() => { void openImage(record); }} aria-label={`Shiko foton e ${record.data?.supplier || `faturës ${index + 1}`}`}>{thumbnails[record.id] ? <img className="bt-tax-invoice-thumbnail" src={thumbnails[record.id]} alt="" /> : <span className="bt-tax-invoice-thumbnail bt-tax-invoice-thumbnail--empty"><FileText size={28} /></span>}<span className="bt-tax-invoice-name">{record.data?.supplier || record.data?.invoice_number || `Fatura ${index + 1}`}</span><small>{record.data?.gross_amount != null ? `${record.data.gross_amount} ${record.data.currency || ''}` : 'Faturë'}</small></button><button type="button" className="bt-tax-invoice-download" aria-label={`Shkarko foton e faturës ${record.data?.invoice_number || record.id}`} title="Shkarko foton" onClick={() => { void downloadImage(record); }}><Download size={18} /></button></div>) : <p className="bt-tax-files-empty">Nuk ka fatura të regjistruara për këtë muaj.</p>)}
      </div>
    </section>
    : <section className="bt-tax-files bt-tax-table-section" aria-label="Faturat në tabelë"><div className="bt-tax-table-scroll"><table className="bt-tax-table"><thead><tr><th>Data</th><th>Shteti</th><th>Lloji</th><th>Furnizuesi</th><th>Nr. faturës</th><th>Shuma bruto</th><th>Detaje</th></tr></thead><tbody>{tableRecords.map((record, index) => { const data = record.data || {}; const details = { ...data, ...(data.fuel || {}) }; return <tr key={record.id || index}><td>{data.date || '—'}</td><td>{countryName(data.country) || '—'}</td><td>{categoryNames[data.category] || data.category || '—'}</td><td>{data.supplier || '—'}</td><td>{data.invoice_number || '—'}</td><td className="bt-tax-table-amount">{data.gross_amount != null ? `${data.gross_amount} ${data.currency || ''}` : '—'}</td><td><details><summary>Shiko</summary><dl>{Object.entries(fieldNames).filter(([key]) => details[key] != null && details[key] !== '').map(([key, label]) => <div key={key}><dt>{label}</dt><dd>{String(details[key])}{key === 'vat_rate' ? '%' : ''}</dd></div>)}</dl></details></td></tr>; })}</tbody></table></div>{tableRecords.length === 0 && <p className="bt-tax-files-empty">Nuk ka fatura të regjistruara për këtë përzgjedhje.</p>}</section>}
    {(view === 'rows' || path[3] === 'invoices') && total > 50 && <div className="bt-tax-pagination"><button type="button" disabled={page <= 1 || loading} onClick={() => { setLoading(true); setPage(page - 1); }}>Mbrapa</button><span>Faqja {page} nga {Math.ceil(total / 50)} · {total} fatura</span><button type="button" disabled={page >= Math.ceil(total / 50) || loading} onClick={() => { setLoading(true); setPage(page + 1); }}>Tjetër</button></div>}
    {imagePreview && <div className="bt-tax-photo-backdrop" onMouseDown={(event) => { if (event.target === event.currentTarget) closeImage(); }}><section className="bt-tax-photo-dialog" role="dialog" aria-modal="true" aria-label={imagePreview.name}><button type="button" className="bt-tax-photo-close" aria-label="Mbyll foton" onClick={closeImage}><X size={24} /></button><img src={imagePreview.url} alt={imagePreview.name} /></section></div>}
    {reportOpen && <div className="bt-tax-report-backdrop" role="presentation" onMouseDown={(event) => { if (event.target === event.currentTarget) setReportOpen(false); }}><section className={`bt-tax-report-modal ${country === 'AT' ? 'is-austria' : ''}`} role="dialog" aria-modal="true" aria-label={`Raporti ${countryName(country)} ${monthName(month)} ${year}`}><header><div><h2>{countryName(country)} · {monthName(month)} {year}</h2><p>Pasqyrë ditore sipas strukturës së Excel-it</p></div><button type="button" aria-label="Mbyll" onClick={() => setReportOpen(false)}><X size={20} /></button></header><div className="bt-tax-report-sheet"><table><thead><tr><th rowSpan="2">{monthName(month)}-{year.slice(-2)}</th>{reportGroups(country).map(([name], index) => <th colSpan="3" className={`bt-tax-report-band-${index}`} key={name}>{name}</th>)}<th colSpan="3" className="bt-tax-report-total">TOTAL</th></tr><tr>{reportGroups(country).map(([name], index) => ['NETTO', 'MWST', 'BRUTTO'].map((title) => <th className={`bt-tax-report-band-${index}`} key={`${name}-${title}`}>{title}</th>))}{['NETTO', 'MWST', 'BRUTTO'].map((title) => <th className="bt-tax-report-total" key={`total-${title}`}>{title}</th>)}</tr></thead><tbody>{reportRows(reportRecords, country).map((row) => { const amounts = reportGroups(country).map(([, key]) => row.groups[key]); return <tr key={row.date}><th>{row.date}</th>{amounts.flatMap((item, index) => ['net', 'vat', 'gross'].map((key) => <td className={`bt-tax-report-band-${index}`} key={`${index}-${key}`}>{item[key] ? item[key].toFixed(2) : '—'}</td>))}{['net', 'vat', 'gross'].map((key) => <td key={`total-${key}`} className="bt-tax-report-total">{amounts.reduce((sum, item) => sum + item[key], 0).toFixed(2)}</td>)}</tr>; })}{invoices.length > 0 && <tr className="bt-tax-report-grand-total"><th>TOTAL</th>{reportGroups(country).flatMap(([, key]) => ['net', 'vat', 'gross'].map((amountKey) => <td key={`${key}-${amountKey}`}>{reportRows(reportRecords, country).reduce((sum, row) => sum + row.groups[key][amountKey], 0).toFixed(2)}</td>))}{['net', 'vat', 'gross'].map((amountKey) => <td key={amountKey}>{reportRows(reportRecords, country).reduce((sum, row) => sum + reportGroups(country).reduce((groupSum, [, key]) => groupSum + row.groups[key][amountKey], 0), 0).toFixed(2)}</td>)}</tr>}</tbody></table>{invoices.length === 0 && <p className="bt-tax-files-empty">Nuk ka fatura të regjistruara për këtë muaj.</p>}</div><footer><button type="button" className="bt-btn-secondary" onClick={() => { void runDownload('report'); }}><Download size={16} /> Download Excel</button></footer></section></div>}
  </div>;
}
