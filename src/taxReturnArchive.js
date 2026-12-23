import { taxReturnApi } from './api/taxReturn';
import JSZip from 'jszip';

const xml = (value) => String(value ?? '').replace(/[<>&"']/g, (char) => ({ '<': '&lt;', '>': '&gt;', '&': '&amp;', '"': '&quot;', "'": '&apos;' })[char]);
const download = (blob, name) => { const url = URL.createObjectURL(blob); const link = document.createElement('a'); link.href = url; link.download = name; link.click(); setTimeout(() => URL.revokeObjectURL(url), 60000); };
export async function archiveRecords() {
  const first = await taxReturnApi.list({ page: 1, page_size: 100 });
  const records = [...first.items];
  for (let page = 2; page <= Math.ceil(first.total / 100); page++) {
    const next = await taxReturnApi.list({ page, page_size: 100 });
    records.push(...next.items);
  }
  return records;
}
export const recordDate = (record) => {
  const value = record.data?.date || record.created_at?.slice(0, 10);
  if (!value) return null;
  const [year, month, day] = value.split('-').map(Number);
  return new Date(year, month - 1, day);
};
const readInvoiceImage = async (id) => taxReturnApi.image(id);
export async function downloadInvoices(records, year, month, country) { const zip = new JSZip(); let count = 0; for (const [index, record] of records.entries()) { const image = await readInvoiceImage(record.id); if (image) { const name = `${record.data?.date || `${year}-${month}`}-${record.data?.invoice_number || index + 1}-${record.id}`.replace(/[^a-zA-Z0-9._-]/g, '_'); zip.file(`${name}.jpg`, image); count++; } } if (!count) return false; download(await zip.generateAsync({ type: 'blob' }), `invoices-${country}-${year}-${month}.zip`); return true; }
const num = (value) => Number.isFinite(Number(value)) ? Number(value) : 0;
export const reportGroups = (country) => country === 'DE' ? [['HALTESTELLE', 'BUS_STATION'], ['KRAFTSTOFF', 'FUEL'], ['HOTEL', 'HOTEL'], ['ANDERE', 'OTHER']] : country === 'AT' ? [['PUTARINA', 'TOLL'], ['NAFT', 'FUEL'], ['ANDERE', 'OTHER']] : [['FUEL', 'FUEL'], ['TOLL', 'TOLL'], ['HOTEL', 'HOTEL'], ['OTHER', 'OTHER']];
export function reportRows(records, country) { const groups = reportGroups(country); const byDay = new Map(); for (const record of records) { const day = record.data?.date || record.created_at?.slice(0, 10); if (!day) continue; const row = byDay.get(day) || { date: day, groups: Object.fromEntries(groups.map(([, key]) => [key, { net: 0, vat: 0, gross: 0 }])) }; const category = groups.some(([, key]) => key === record.data?.category) ? record.data.category : 'OTHER'; const target = row.groups[category]; target.net += num(record.data?.net_amount); target.vat += num(record.data?.vat_amount); target.gross += num(record.data?.gross_amount); byDay.set(day, row); } return [...byDay.values()].sort((a, b) => a.date.localeCompare(b.date)); }
const excelCell = (value, ref, style) => typeof value === 'number' ? `<c r="${ref}" s="${style}"><v>${value}</v></c>` : `<c r="${ref}" s="${style}" t="inlineStr"><is><t>${xml(value)}</t></is></c>`;
const column = (index) => { let output = ''; for (let n = index + 1; n; n = Math.floor((n - 1) / 26)) output = String.fromCharCode(65 + (n - 1) % 26) + output; return output; };
const stylesXml = `<?xml version="1.0" encoding="UTF-8"?><styleSheet xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main"><fonts count="2"><font><sz val="11"/><name val="Arial"/></font><font><b/><sz val="11"/><name val="Arial"/></font></fonts><fills count="7"><fill><patternFill patternType="none"/></fill><fill><patternFill patternType="solid"><fgColor rgb="FFFBE5D6"/><bgColor indexed="64"/></patternFill></fill><fill><patternFill patternType="solid"><fgColor rgb="FFD9DDE2"/><bgColor indexed="64"/></patternFill></fill><fill><patternFill patternType="solid"><fgColor rgb="FFC6DFB7"/><bgColor indexed="64"/></patternFill></fill><fill><patternFill patternType="solid"><fgColor rgb="FFFFFF00"/><bgColor indexed="64"/></patternFill></fill><fill><patternFill patternType="solid"><fgColor rgb="FFFF1818"/><bgColor indexed="64"/></patternFill></fill><fill><patternFill patternType="gray125"/></fill></fills><borders count="1"><border><left style="thin"><color rgb="FF111111"/></left><right style="thin"><color rgb="FF111111"/></right><top style="thin"><color rgb="FF111111"/></top><bottom style="thin"><color rgb="FF111111"/></bottom></border></borders><cellStyleXfs count="1"><xf numFmtId="0" fontId="0" fillId="0" borderId="0"/></cellStyleXfs><cellXfs count="11"><xf numFmtId="0" fontId="0" fillId="0" borderId="0" xfId="0"/><xf numFmtId="0" fontId="0" fillId="1" borderId="0" xfId="0"/><xf numFmtId="0" fontId="0" fillId="2" borderId="0" xfId="0"/><xf numFmtId="0" fontId="0" fillId="3" borderId="0" xfId="0"/><xf numFmtId="0" fontId="1" fillId="4" borderId="0" xfId="0"/><xf numFmtId="0" fontId="1" fillId="5" borderId="0" xfId="0"/><xf numFmtId="0" fontId="1" fillId="1" borderId="0" xfId="0"/><xf numFmtId="0" fontId="1" fillId="2" borderId="0" xfId="0"/><xf numFmtId="0" fontId="1" fillId="3" borderId="0" xfId="0"/><xf numFmtId="0" fontId="1" fillId="0" borderId="0" xfId="0"/><xf numFmtId="0" fontId="0" fillId="4" borderId="0" xfId="0"/></cellXfs><cellStyles count="1"><cellStyle name="Normal" xfId="0" builtinId="0"/></cellStyles></styleSheet>`;
export async function downloadReport(records, country, year, month, asBlob = false) {
  const groups = reportGroups(country);
  const rows = reportRows(records, country);
  const first = [`${month}-${year}`, ...groups.flatMap(([name]) => [name, '', '']), 'TOTAL', '', ''];
  const second = ['DATE', ...groups.flatMap(() => ['NETTO', 'MWST', 'BRUTTO']), 'NETTO', 'MWST', 'BRUTTO'];
  const body = rows.map((row) => { const amounts = groups.map(([, key]) => row.groups[key]); return [row.date, ...amounts.flatMap((item) => [item.net, item.vat, item.gross]), ...['net', 'vat', 'gross'].map((key) => amounts.reduce((sum, item) => sum + item[key], 0))]; });
  const totals = ['TOTAL', ...Array.from({ length: groups.length * 3 + 3 }, (_, index) => body.reduce((sum, row) => sum + Number(row[index + 1] || 0), 0))];
  const values = [first, second, ...body, totals];
  const styleFor = (row, col) => { if (row === values.length - 1) return col === 0 ? 9 : 5; if (col === 0) return row < 2 ? 9 : 0; if (col > groups.length * 3) return row < 2 ? 4 : 10; const group = Math.floor((col - 1) / 3); const fill = group === 0 ? 1 : group === groups.length - 1 ? 3 : 2; return row < 2 ? fill + 5 : fill; };
  const sheetRows = values.map((row, index) => `<row r="${index + 1}">${row.map((value, col) => excelCell(value, `${column(col)}${index + 1}`, styleFor(index, col))).join('')}</row>`).join('');
  const zip = new JSZip();
  zip.file('[Content_Types].xml', '<?xml version="1.0" encoding="UTF-8"?><Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types"><Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Default Extension="xml" ContentType="application/xml"/><Override PartName="/xl/workbook.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.sheet.main+xml"/><Override PartName="/xl/worksheets/sheet1.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.worksheet+xml"/><Override PartName="/xl/styles.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.styles+xml"/></Types>');
  zip.file('_rels/.rels', '<?xml version="1.0" encoding="UTF-8"?><Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/officeDocument" Target="xl/workbook.xml"/></Relationships>');
  zip.file('xl/workbook.xml', `<?xml version="1.0" encoding="UTF-8"?><workbook xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main" xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships"><sheets><sheet name="${xml(month)}-${xml(year)}" sheetId="1" r:id="rId1"/></sheets></workbook>`);
  zip.file('xl/_rels/workbook.xml.rels', '<?xml version="1.0" encoding="UTF-8"?><Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/worksheet" Target="worksheets/sheet1.xml"/><Relationship Id="rId2" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/styles" Target="styles.xml"/></Relationships>');
  zip.file('xl/styles.xml', stylesXml);
  zip.file('xl/worksheets/sheet1.xml', `<?xml version="1.0" encoding="UTF-8"?><worksheet xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main"><cols><col min="1" max="1" width="17" customWidth="1"/><col min="2" max="${groups.length * 3 + 4}" width="16" customWidth="1"/></cols><sheetData>${sheetRows}</sheetData></worksheet>`);
  const blob = await zip.generateAsync({ type: 'blob', mimeType: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet' });
  if (asBlob) return blob;
  download(blob, `raporti-${country}-${year}-${month}.xlsx`);
}
export async function downloadMonth(records, country, year, month) { const zip = new JSZip(); zip.file(`raporti-${country}-${year}-${month}.xlsx`, await downloadReport(records, country, year, month, true)); const folder = zip.folder('invoices'); for (const [index, record] of records.entries()) { const image = await readInvoiceImage(record.id); if (image) { const name = `${record.data?.date || `${year}-${month}`}-${record.data?.invoice_number || index + 1}-${record.id}`.replace(/[^a-zA-Z0-9._-]/g, '_'); folder.file(`${name}.jpg`, image); } } download(await zip.generateAsync({ type: 'blob' }), `dokumentat-${country}-${year}-${month}.zip`); }
