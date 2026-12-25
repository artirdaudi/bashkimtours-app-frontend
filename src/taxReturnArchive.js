import { taxReturnApi } from './api/taxReturn';
import JSZip from 'jszip';
import germanStylesXml from './assets/germanReportStyles.xml?raw';
import austrianStylesXml from './assets/austrianReportStyles.xml?raw';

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
// When the scan did not read the VAT, it is the difference between gross and net.
const vatAmount = (data) => { const missing = (value) => value === null || value === undefined || value === ''; if (!missing(data?.vat_amount)) return num(data.vat_amount); return missing(data?.net_amount) || missing(data?.gross_amount) ? 0 : Math.round((num(data.gross_amount) - num(data.net_amount)) * 100) / 100; };
export function reportRows(records, country) { const groups = reportGroups(country); const byDay = new Map(); for (const record of records) { const day = record.data?.date || record.created_at?.slice(0, 10); if (!day) continue; const row = byDay.get(day) || { date: day, groups: Object.fromEntries(groups.map(([, key]) => [key, { net: 0, vat: 0, gross: 0 }])) }; const category = groups.some(([, key]) => key === record.data?.category) ? record.data.category : 'OTHER'; const target = row.groups[category]; target.net += num(record.data?.net_amount); target.vat += vatAmount(record.data); target.gross += num(record.data?.gross_amount); byDay.set(day, row); } return [...byDay.values()].sort((a, b) => a.date.localeCompare(b.date)); }
const excelCell = (value, ref, style) => typeof value === 'number' ? `<c r="${ref}" s="${style}"><v>${value}</v></c>` : `<c r="${ref}" s="${style}" t="inlineStr"><is><t>${xml(value)}</t></is></c>`;
const column = (index) => { let output = ''; for (let n = index + 1; n; n = Math.floor((n - 1) / 26)) output = String.fromCharCode(65 + (n - 1) % 26) + output; return output; };
const stylesXml = `<?xml version="1.0" encoding="UTF-8"?><styleSheet xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main"><fonts count="2"><font><sz val="11"/><name val="Arial"/></font><font><b/><sz val="11"/><name val="Arial"/></font></fonts><fills count="7"><fill><patternFill patternType="none"/></fill><fill><patternFill patternType="solid"><fgColor rgb="FFFBE5D6"/><bgColor indexed="64"/></patternFill></fill><fill><patternFill patternType="solid"><fgColor rgb="FFD9DDE2"/><bgColor indexed="64"/></patternFill></fill><fill><patternFill patternType="solid"><fgColor rgb="FFC6DFB7"/><bgColor indexed="64"/></patternFill></fill><fill><patternFill patternType="solid"><fgColor rgb="FFFFFF00"/><bgColor indexed="64"/></patternFill></fill><fill><patternFill patternType="solid"><fgColor rgb="FFFF1818"/><bgColor indexed="64"/></patternFill></fill><fill><patternFill patternType="gray125"/></fill></fills><borders count="1"><border><left style="thin"><color rgb="FF111111"/></left><right style="thin"><color rgb="FF111111"/></right><top style="thin"><color rgb="FF111111"/></top><bottom style="thin"><color rgb="FF111111"/></bottom></border></borders><cellStyleXfs count="1"><xf numFmtId="0" fontId="0" fillId="0" borderId="0"/></cellStyleXfs><cellXfs count="11"><xf numFmtId="0" fontId="0" fillId="0" borderId="0" xfId="0"/><xf numFmtId="0" fontId="0" fillId="1" borderId="0" xfId="0"/><xf numFmtId="0" fontId="0" fillId="2" borderId="0" xfId="0"/><xf numFmtId="0" fontId="0" fillId="3" borderId="0" xfId="0"/><xf numFmtId="0" fontId="1" fillId="4" borderId="0" xfId="0"/><xf numFmtId="0" fontId="1" fillId="5" borderId="0" xfId="0"/><xf numFmtId="0" fontId="1" fillId="1" borderId="0" xfId="0"/><xf numFmtId="0" fontId="1" fillId="2" borderId="0" xfId="0"/><xf numFmtId="0" fontId="1" fillId="3" borderId="0" xfId="0"/><xf numFmtId="0" fontId="1" fillId="0" borderId="0" xfId="0"/><xf numFmtId="0" fontId="0" fillId="4" borderId="0" xfId="0"/></cellXfs><cellStyles count="1"><cellStyle name="Normal" xfId="0" builtinId="0"/></cellStyles></styleSheet>`;
const englishMonths = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'];
// Countries whose report follows the company's own Excel file.
export const hasTemplate = (country) => country === 'DE' || country === 'AT';
export const reportFileName = (country, year, month) => hasTemplate(country) ? `${country === 'DE' ? 'Deutsche Rechnunge' : 'AUS RACUNA'} ${englishMonths[Number(month) - 1]} ${year}` : `raporti-${country}-${year}-${month}`;
export const germanDate = (date) => date.split('-').reverse().join('.');
// Each day: net, VAT and gross of every group, followed by the three totals.
export const reportLines = (rows, country) => rows.map((row) => { const amounts = reportGroups(country).flatMap(([, key]) => ['net', 'vat', 'gross'].map((part) => row.groups[key][part])); return { date: row.date, values: [...amounts, ...[0, 1, 2].map((part) => amounts.reduce((sum, value, index) => index % 3 === part ? sum + value : sum, 0))] }; });
// Cell style ids, column widths and merged cells of each workbook, by row position.
const templates = {
  DE: {
    styles: germanStylesXml,
    widths: [[1, 1, 17.140625], [2, 10, 14.28515625], [11, 16, 15]],
    merges: ['A1:A2', 'B2:D2', 'E2:G2', 'H2:J2', 'K2:M2'],
    groups: [72, 73, 74, 75, 76, 76, 77, 78, 79, 80, 81, 82, 83, 1, 2, 3],
    titles: [7, 15, 16, 36, 39, 39, 37, 8, 8, 8, 42, 42, 43, 45, 26, 25],
    first: [9, 51, 10, 52, 33, 20, 34, 62, 21, 63, 60, 11, 47, 29, 22, 23],
    middle: [13, 53, 4, 54, 35, 31, 40, 64, 32, 65, 61, 5, 28, 30, 19, 24],
    last: [12, 57, 58, 59, 49, 50, 46, 68, 69, 70, 61, 5, 27, 30, 19, 24],
    total: [0, 6, 6, 6, 6, 6, 41, 38, 6, 6, 6, 6, 6, 6, 6, 6],
  },
  AT: {
    styles: austrianStylesXml,
    widths: [[1, 1, 18], [2, 2, 13.42578125], [3, 3, 17.42578125], [4, 4, 16.28515625], [5, 5, 19.85546875], [6, 6, 18.140625], [7, 9, 13.42578125], [10, 10, 17.42578125], [11, 13, 15.42578125]],
    merges: ['A1:A2', 'B1:D1', 'E1:G1', 'H1:J1'],
    groups: [55, 56, 56, 57, 58, 59, 60, 61, 62, 63, 1, 2, 3],
    titles: [64, 38, 39, 40, 19, 20, 21, 22, 23, 24, 25, 26, 27],
    first: [41, 33, 34, 45, 47, 31, 48, 29, 4, 52, 18, 5, 32],
    middle: [42, 44, 37, 46, 49, 6, 50, 30, 15, 52, 51, 16, 17],
    last: [54, 28, 14, 46, 49, 6, 50, 30, 15, 52, 53, 35, 36],
    total: [0, 7, 7, 7, 8, 7, 9, 10, 10, 11, 12, 12, 13],
  },
};
function templateSheet(rows, country, year, month) {
  const layout = templates[country];
  const groups = reportGroups(country);
  const xmlRow = (number, styles, values, height) => `<row r="${number}"${height ? ` ht="${height}" customHeight="1"` : ''}>${values.map((value, col) => {
    const ref = `r="${column(col)}${number}" s="${styles[col]}"`;
    if (value === null || value === '') return `<c ${ref}/>`;
    if (typeof value === 'object') return `<c ${ref}><f>${value.formula}</f><v>${value.value}</v></c>`;
    return excelCell(value, `${column(col)}${number}`, styles[col]);
  }).join('')}</row>`;
  // The German file has the month on its own row; the Austrian file puts it beside the group names.
  const monthSerial = Date.UTC(Number(year), Number(month) - 1, 1) / 86400000 + 25569;
  const groupNames = [country === 'AT' ? monthSerial : null, ...groups.flatMap(([name]) => [name, null, null]), null, null, 'TOTAL'];
  const headerRows = country === 'DE'
    ? [`<row r="1"><c r="A1" s="71"><v>${monthSerial}</v></c></row>`, xmlRow(2, layout.groups, groupNames, 29.25), xmlRow(3, layout.titles, ['DATE', ...Array.from({ length: groups.length + 1 }, () => ['NETTO', 'MWST', 'BRUTTO']).flat()])]
    : [xmlRow(1, layout.groups, groupNames, 29.25), xmlRow(2, layout.titles, [null, ...Array.from({ length: groups.length + 1 }, () => ['NETTO', 'MWST', 'BRUTTO']).flat()])];
  const data = reportLines(rows, country).map((line) => [germanDate(line.date), ...line.values]);
  const first = headerRows.length + 1;
  const last = headerRows.length + data.length;
  const totalStart = 1 + groups.length * 3;
  const sheetRows = [
    ...headerRows,
    ...data.map((values, index) => {
      const number = first + index;
      const styles = index === 0 ? layout.first : index === data.length - 1 ? layout.last : layout.middle;
      return xmlRow(number, styles, values.map((value, col) => col < totalStart ? value : { formula: groups.map((_, group) => `${column(1 + group * 3 + col - totalStart)}${number}`).join('+'), value }));
    }),
  ];
  if (data.length) sheetRows.push(xmlRow(last + 1, layout.total, data[0].map((_, col) => col === 0 ? null : { formula: `SUM(${column(col)}${first}:${column(col)}${last})`, value: data.reduce((sum, values) => sum + values[col], 0) })));
  return `<?xml version="1.0" encoding="UTF-8"?><worksheet xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main"><cols>${layout.widths.map(([min, max, width]) => `<col min="${min}" max="${max}" width="${width}" customWidth="1"/>`).join('')}</cols><sheetData>${sheetRows.join('')}</sheetData><mergeCells count="${layout.merges.length}">${layout.merges.map((ref) => `<mergeCell ref="${ref}"/>`).join('')}</mergeCells></worksheet>`;
}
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
  zip.file('xl/styles.xml', hasTemplate(country) ? templates[country].styles : stylesXml);
  zip.file('xl/worksheets/sheet1.xml', hasTemplate(country) ? templateSheet(rows, country, year, month) : `<?xml version="1.0" encoding="UTF-8"?><worksheet xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main"><cols><col min="1" max="1" width="17" customWidth="1"/><col min="2" max="${groups.length * 3 + 4}" width="16" customWidth="1"/></cols><sheetData>${sheetRows}</sheetData></worksheet>`);
  const blob = await zip.generateAsync({ type: 'blob', mimeType: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet' });
  if (asBlob) return blob;
  download(blob, `${reportFileName(country, year, month)}.xlsx`);
}
export async function downloadMonth(records, country, year, month) { const zip = new JSZip(); zip.file(`${reportFileName(country, year, month)}.xlsx`, await downloadReport(records, country, year, month, true)); const folder = zip.folder('invoices'); for (const [index, record] of records.entries()) { const image = await readInvoiceImage(record.id); if (image) { const name = `${record.data?.date || `${year}-${month}`}-${record.data?.invoice_number || index + 1}-${record.id}`.replace(/[^a-zA-Z0-9._-]/g, '_'); folder.file(`${name}.jpg`, image); } } download(await zip.generateAsync({ type: 'blob' }), `dokumentat-${country}-${year}-${month}.zip`); }
