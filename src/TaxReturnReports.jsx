import { useEffect, useState } from 'react';
import { ChevronRight, Download, FileSpreadsheet, FileText, Folder, Image as ImageIcon, LayoutGrid, List, MoreVertical, Trash2, X } from 'lucide-react';
import { taxReturnApi } from './api/taxReturn';
import { reportGroups, reportRows, downloadReport, downloadInvoices, downloadMonth, reportFileName, germanDate, hasTemplate, reportLines } from './taxReturnArchive';
import { confirmAction } from './confirmAction';
import './taxReturn.css';

const countries = [['DE', 'Gjermani'], ['AT', 'Austri'], ['IT', 'Itali'], ['SI', 'Slloveni'], ['CH', 'Zvicër']];
const months = ['Janar', 'Shkurt', 'Mars', 'Prill', 'Maj', 'Qershor', 'Korrik', 'Gusht', 'Shtator', 'Tetor', 'Nëntor', 'Dhjetor'];
const countryName = (code) => countries.find(([value]) => value === code)?.[1] || code;
const monthName = (value) => months[Number(value) - 1] || value;
const categoryNames = { FUEL: 'Karburant', TOLL: 'Pagesë rruge', BUS_STATION: 'Stacion autobusi', HOTEL: 'Hotel', OTHER: 'Tjetër', UNKNOWN: 'E panjohur' };
const detailFields = [['date', 'Data'], ['time', 'Ora'], ['country', 'Shteti'], ['category', 'Lloji'], ['supplier', 'Furnizuesi'], ['city', 'Qyteti'], ['invoice_number', 'Numri i faturës'], ['registration_number', 'Targa'], ['driver_name', 'Shoferi'], ['description', 'Përshkrimi'], ['net_amount', 'Shuma neto'], ['vat_amount', 'TVSH'], ['vat_rate', 'Norma TVSH'], ['gross_amount', 'Shuma bruto'], ['currency', 'Valuta']];
const fuelFields = [['fuel_type', 'Lloji i karburantit'], ['quantity_liters', 'Sasia (litra)'], ['price_per_liter', 'Çmimi për litër']];
const detailValue = (key, value) => value == null || value === '' ? '—' : key === 'country' ? countryName(value) : key === 'category' ? categoryNames[value] || value : key === 'vat_rate' ? `${value}%` : String(value);
const euro = (value) => value ? `${new Intl.NumberFormat('de-DE', { minimumFractionDigits: 2, maximumFractionDigits: 2 }).format(value)} €` : '- €';
// Same layout as the company's German and Austrian Excel files.
function TemplateReportTable({ rows, country, year, month }) {
  const groups = reportGroups(country);
  const titles = ['NETTO', 'MWST', 'BRUTTO'];
  const lines = reportLines(rows, country);
  const color = (group) => `bt-tax-report-band-${country === 'AT' && group === 2 ? 3 : group}`;
  const band = (index) => index < groups.length * 3 ? color(Math.floor(index / 3)) : 'bt-tax-report-total';
  const columns = Array.from({ length: (groups.length + 1) * 3 }, (_, index) => index);
  const monthLabel = `${new Date(Number(year), Number(month) - 1).toLocaleString('en-US', { month: 'short' })}-${year.slice(-2)}`;
  return <table className="bt-tax-report-excel"><thead><tr><th rowSpan={country === 'AT' ? 2 : 1}>{monthLabel}</th>{groups.map(([name], index) => <th colSpan="3" className={color(index)} key={name}>{name}</th>)}<th className="bt-tax-report-total" /><th className="bt-tax-report-total" /><th className="bt-tax-report-total">TOTAL</th></tr><tr>{country === 'DE' && <th>DATE</th>}{columns.map((index) => <th className={band(index)} key={index}>{titles[index % 3]}</th>)}</tr></thead><tbody>{lines.map((line) => <tr key={line.date}><td>{germanDate(line.date)}</td>{line.values.map((value, index) => <td className={band(index)} key={index}>{euro(value)}</td>)}</tr>)}{lines.length > 0 && <tr className="bt-tax-report-grand-total"><td />{columns.map((index) => <td key={index}>{euro(lines.reduce((sum, line) => sum + line.values[index], 0))}</td>)}</tr>}</tbody></table>;
}
export default function TaxReturnReports() {
  const [records, setRecords] = useState([]);
  const [total, setTotal] = useState(0);
  const [page, setPage] = useState(1);
  const [pageSize, setPageSize] = useState(50);
  const [folderCache, setFolderCache] = useState({});
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState('');
  const [imagePreview, setImagePreview] = useState(null);
  const [selectedRecord, setSelectedRecord] = useState(null);
  const [thumbnails, setThumbnails] = useState({});
  useEffect(() => {
    if (!selectedRecord && !imagePreview) return undefined;
    const onEscape = (event) => {
      if (event.key !== 'Escape') return;
      if (imagePreview) { URL.revokeObjectURL(imagePreview.url); setImagePreview(null); }
      else setSelectedRecord(null);
    };
    window.addEventListener('keydown', onEscape);
    return () => window.removeEventListener('keydown', onEscape);
  }, [selectedRecord, imagePreview]);
  const [path, setPath] = useState([]);
  const [view, setView] = useState('folders');
  const [reportOpen, setReportOpen] = useState(false);
  const [reportRecords, setReportRecords] = useState([]);
  const [menu, setMenu] = useState('');
  const [actionError, setActionError] = useState('');
  const [reload, setReload] = useState(0);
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
    taxReturnApi.list({ country, year, month, page, page_size: pageSize }).then((result) => {
      if (active) { setRecords(result.items); setTotal(result.total); setLoadError(''); }
    }).catch((error) => { if (active) setLoadError(error.message); })
      .finally(() => { if (active) setLoading(false); });
    return () => { active = false; };
  }, [view, country, year, month, page, pageSize, path, reload]);
  const loadMonthRecords = async () => {
    const first = await taxReturnApi.list({ country, year, month, page: 1, page_size: 100 });
    const all = [...first.items];
    for (let next = 2; next <= Math.ceil(first.total / 100); next++) {
      const result = await taxReturnApi.list({ country, year, month, page: next, page_size: 100 });
      all.push(...result.items);
    }
    return all;
  };
  const invoices = records;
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
  const tableRecords = records;
  const runDownload = async (kind) => { setMenu(''); setActionError(''); try { const all = await loadMonthRecords(); if (kind === 'month') await downloadMonth(all, country, year, month); else if (kind === 'report') await downloadReport(all, country, year, month); else if (!(await downloadInvoices(all, year, month, country))) setActionError('Nuk ka foto të ruajtura për këtë muaj.'); } catch { setActionError('Shkarkimi dështoi. Provoni përsëri.'); } };
  const openReport = async () => { setActionError(''); try { setReportRecords(await loadMonthRecords()); setReportOpen(true); } catch (error) { setActionError(error.message); } };
  const openImage = async (record) => { try { const blob = await taxReturnApi.image(record.id); setImagePreview({ url: URL.createObjectURL(blob), name: record.data?.supplier || record.data?.invoice_number || 'Fatura', record }); } catch (error) { setActionError(error.message); } };
  const removeInvoice = async (record) => {
    const invoice = record.data?.invoice_number || record.data?.supplier || record.id;
    if (!await confirmAction(`Të fshihet fatura ${invoice} e datës ${record.data?.date || '—'}? Fshihen edhe harxhimi, furnizimi dhe fotoja.`)) return;
    setActionError('');
    try {
      await taxReturnApi.remove(record.id);
      // Deleting the last invoice of a month also removes its folders, so read every open level again.
      const open = path.slice(0, 3);
      const levels = [[], ...open.map((_, index) => open.slice(0, index + 1))];
      const entries = await Promise.all(levels.map(async ([c, y, m]) => [[c, y, m].filter(Boolean).join('/'), await taxReturnApi.folders({ country: c, year: y, month: m })]));
      setFolderCache(Object.fromEntries(entries));
      if (page > 1 && records.length === 1) setPage(page - 1); else setReload((value) => value + 1);
    } catch (error) { setActionError(error.message); }
    finally { setSelectedRecord(null); closeImage(); }
  };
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
        {month && path.length === 3 && currentFolders.some((item) => item.value === 'invoices') && <><div className="bt-tax-file bt-tax-concept-file bt-tax-file-action"><button type="button" className="bt-tax-file-main" onClick={() => { void openReport(); }}><FileSpreadsheet size={24} /><span>{hasTemplate(country) ? `${reportFileName(country, year, month)}.xlsx` : 'raporti.xlsx'}</span><small>Shiko raportin</small></button><button type="button" className="bt-tax-file-more" aria-label="Veprimet e raportit" title="Veprimet e raportit" onClick={() => setMenu(menu === 'report' ? '' : 'report')}><MoreVertical size={19} /></button>{menu === 'report' && <div className="bt-tax-file-menu"><button type="button" onClick={() => { void runDownload('report'); }}><Download size={15} /> Download Excel</button></div>}</div><div className="bt-tax-folder bt-tax-file-action"><button type="button" className="bt-tax-file-main" onClick={() => open('invoices')}><Folder size={25} /><span>invoices</span></button><button type="button" className="bt-tax-file-more" aria-label="Veprimet e invoices" title="Veprimet e invoices" onClick={() => setMenu(menu === 'invoices' ? '' : 'invoices')}><MoreVertical size={19} /></button>{menu === 'invoices' && <div className="bt-tax-file-menu"><button type="button" onClick={() => { void runDownload('invoices'); }}><Download size={15} /> Download invoices</button></div>}</div></>}
        {path[3] === 'invoices' && (invoices.length ? invoices.map((record, index) => <div className="bt-tax-file bt-tax-invoice-file" key={record.id || index}><button type="button" className="bt-tax-file-main" onClick={() => { void openImage(record); }} aria-label={`Shiko foton e ${record.data?.supplier || `faturës ${index + 1}`}`}>{thumbnails[record.id] ? <img className="bt-tax-invoice-thumbnail" src={thumbnails[record.id]} alt="" /> : <span className="bt-tax-invoice-thumbnail bt-tax-invoice-thumbnail--empty"><FileText size={28} /></span>}<span className="bt-tax-invoice-name">{record.data?.supplier || record.data?.invoice_number || `Fatura ${index + 1}`}</span><small>{record.data?.gross_amount != null ? `${record.data.gross_amount} ${record.data.currency || ''}` : 'Faturë'}</small></button><button type="button" className="bt-tax-invoice-download" aria-label={`Shkarko foton e faturës ${record.data?.invoice_number || record.id}`} title="Shkarko foton" onClick={() => { void downloadImage(record); }}><Download size={18} /></button></div>) : <p className="bt-tax-files-empty">Nuk ka fatura të regjistruara për këtë muaj.</p>)}
      </div>
    </section>
    : <section className="bt-tax-files bt-tax-table-section" aria-label="Faturat në tabelë" aria-busy={loading}>
      <div className="bt-tax-rows-summary"><strong>{total} fatura</strong><span>{total ? `Duke shfaqur ${(page - 1) * pageSize + 1}–${Math.min(page * pageSize, total)}` : 'Pa fatura për këtë përzgjedhje'}</span></div>
      <div className="bt-tax-table-scroll"><table className="bt-tax-table"><thead><tr><th>Data</th><th>Shteti</th><th>Lloji</th><th>Furnizuesi</th><th>Nr. faturës</th><th>Shuma bruto</th><th>Foto</th></tr></thead><tbody>{tableRecords.map((record) => { const data = record.data || {}; return <tr key={record.id} className="bt-tax-row-clickable" role="button" tabIndex={0} aria-label={`Shiko detajet e faturës ${data.invoice_number || record.id}`} onClick={() => setSelectedRecord(record)} onKeyDown={(event) => { if (event.key === 'Enter' || event.key === ' ') { event.preventDefault(); setSelectedRecord(record); } }}><td>{data.date || '—'}</td><td>{countryName(data.country) || '—'}</td><td>{categoryNames[data.category] || data.category || '—'}</td><td className="bt-tax-table-supplier" title={data.supplier || ''}>{data.supplier || '—'}</td><td>{data.invoice_number || '—'}</td><td className="bt-tax-table-amount">{data.gross_amount != null ? `${new Intl.NumberFormat('sq-AL', { minimumFractionDigits: 2, maximumFractionDigits: 2 }).format(Number(data.gross_amount))} ${data.currency || ''}` : '—'}</td><td><button type="button" className="bt-tax-row-photo" aria-label={`Hap foton e faturës ${data.invoice_number || record.id}`} title="Hap foton" onClick={(event) => { event.stopPropagation(); void openImage(record); }} onKeyDown={(event) => event.stopPropagation()}><ImageIcon size={19} /></button></td></tr>; })}</tbody></table></div>{!loading && tableRecords.length === 0 && <p className="bt-tax-files-empty">Nuk ka fatura të regjistruara për këtë përzgjedhje.</p>}</section>}
    {(view === 'rows' || path[3] === 'invoices') && <div className="bt-tax-pagination"><button type="button" disabled={page <= 1 || loading} onClick={() => { setLoading(true); setPage(page - 1); }}>Mbrapa</button><span>Faqja {page} nga {Math.max(1, Math.ceil(total / pageSize))} · {total} fatura</span><button type="button" disabled={page >= Math.ceil(total / pageSize) || loading} onClick={() => { setLoading(true); setPage(page + 1); }}>Tjetër</button><label>Rreshta <select value={pageSize} onChange={(event) => { setLoading(true); setPage(1); setPageSize(Number(event.target.value)); }}><option value={20}>20</option><option value={50}>50</option><option value={100}>100</option></select></label></div>}
    {selectedRecord && <div className="bt-tax-detail-backdrop" onMouseDown={(event) => { if (event.target === event.currentTarget) setSelectedRecord(null); }}><section className="bt-tax-detail-dialog bt-tax-archive-detail" role="dialog" aria-modal="true" aria-label={`Detajet e faturës ${selectedRecord.data?.invoice_number || selectedRecord.id}`}><header><h2>Detajet e faturës</h2><button type="button" aria-label="Mbyll" onClick={() => setSelectedRecord(null)}><X size={22} /></button></header><div className="bt-tax-detail-body"><dl className="bt-tax-archive-fields">{detailFields.map(([key, label]) => <div key={key}><dt>{label}</dt><dd>{detailValue(key, selectedRecord.data?.[key])}</dd></div>)}{selectedRecord.data?.category === 'FUEL' && fuelFields.map(([key, label]) => <div key={key}><dt>{label}</dt><dd>{detailValue(key, selectedRecord.data?.fuel?.[key])}</dd></div>)}</dl></div><footer><button type="button" className="bt-btn-secondary" onClick={() => { void removeInvoice(selectedRecord); }}><Trash2 size={17} /> Fshij faturën</button><button type="button" className="bt-btn-secondary" onClick={() => { void openImage(selectedRecord); }}><ImageIcon size={17} /> Shiko foton</button></footer></section></div>}
    {imagePreview && <div className="bt-tax-photo-backdrop" onMouseDown={(event) => { if (event.target === event.currentTarget) closeImage(); }}><section className="bt-tax-photo-dialog" role="dialog" aria-modal="true" aria-label={imagePreview.name}><div className="bt-tax-photo-tools"><button type="button" aria-label="Fshij faturën" title="Fshij faturën" onClick={() => { void removeInvoice(imagePreview.record); }}><Trash2 size={21} /></button><button type="button" aria-label="Shkarko foton" title="Shkarko foton" onClick={() => { void downloadImage(imagePreview.record); }}><Download size={22} /></button><button type="button" aria-label="Mbyll foton" title="Mbyll foton" onClick={closeImage}><X size={24} /></button></div><img src={imagePreview.url} alt={imagePreview.name} /></section></div>}
    {reportOpen && <div className="bt-tax-report-backdrop" role="presentation" onMouseDown={(event) => { if (event.target === event.currentTarget) setReportOpen(false); }}><section className={`bt-tax-report-modal ${country === 'AT' ? 'is-austria' : ''}`} role="dialog" aria-modal="true" aria-label={`Raporti ${countryName(country)} ${monthName(month)} ${year}`}><header><div><h2>{hasTemplate(country) ? reportFileName(country, year, month) : `${countryName(country)} · ${monthName(month)} ${year}`}</h2><p>Pasqyrë ditore sipas strukturës së Excel-it</p></div><button type="button" aria-label="Mbyll" onClick={() => setReportOpen(false)}><X size={20} /></button></header><div className="bt-tax-report-sheet">{hasTemplate(country) ? <TemplateReportTable rows={reportRows(reportRecords, country)} country={country} year={year} month={month} /> : <table><thead><tr><th rowSpan="2">{monthName(month)}-{year.slice(-2)}</th>{reportGroups(country).map(([name], index) => <th colSpan="3" className={`bt-tax-report-band-${index}`} key={name}>{name}</th>)}<th colSpan="3" className="bt-tax-report-total">TOTAL</th></tr><tr>{reportGroups(country).map(([name], index) => ['NETTO', 'MWST', 'BRUTTO'].map((title) => <th className={`bt-tax-report-band-${index}`} key={`${name}-${title}`}>{title}</th>))}{['NETTO', 'MWST', 'BRUTTO'].map((title) => <th className="bt-tax-report-total" key={`total-${title}`}>{title}</th>)}</tr></thead><tbody>{reportRows(reportRecords, country).map((row) => { const amounts = reportGroups(country).map(([, key]) => row.groups[key]); return <tr key={row.date}><th>{row.date}</th>{amounts.flatMap((item, index) => ['net', 'vat', 'gross'].map((key) => <td className={`bt-tax-report-band-${index}`} key={`${index}-${key}`}>{item[key] ? item[key].toFixed(2) : '—'}</td>))}{['net', 'vat', 'gross'].map((key) => <td key={`total-${key}`} className="bt-tax-report-total">{amounts.reduce((sum, item) => sum + item[key], 0).toFixed(2)}</td>)}</tr>; })}{reportRecords.length > 0 && <tr className="bt-tax-report-grand-total"><th>TOTAL</th>{reportGroups(country).flatMap(([, key]) => ['net', 'vat', 'gross'].map((amountKey) => <td key={`${key}-${amountKey}`}>{reportRows(reportRecords, country).reduce((sum, row) => sum + row.groups[key][amountKey], 0).toFixed(2)}</td>))}{['net', 'vat', 'gross'].map((amountKey) => <td key={amountKey}>{reportRows(reportRecords, country).reduce((sum, row) => sum + reportGroups(country).reduce((groupSum, [, key]) => groupSum + row.groups[key][amountKey], 0), 0).toFixed(2)}</td>)}</tr>}</tbody></table>}{reportRecords.length === 0 && <p className="bt-tax-files-empty">Nuk ka fatura të regjistruara për këtë muaj.</p>}</div><footer><button type="button" className="bt-btn-secondary" onClick={() => { void runDownload('report'); }}><Download size={16} /> Download Excel</button></footer></section></div>}
  </div>;
}
