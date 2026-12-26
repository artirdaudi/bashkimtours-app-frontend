import { api, query } from './client';

const supportedTypes = new Set(['image/jpeg', 'image/png', 'image/webp']);
const maxSize = 10 * 1024 * 1024;

export const taxReturnApi = {
  scanInvoice(file, { signal } = {}) {
    if (!(file instanceof Blob) || file.size === 0) {
      const error = new Error('Fotografia është bosh. Skanoni faturën përsëri.');
      error.status = 400;
      throw error;
    }
    if (!supportedTypes.has(file.type)) {
      const error = new Error('Formati i fotografisë nuk mbështetet. Përdorni JPEG, PNG ose WebP.');
      error.status = 415;
      throw error;
    }
    if (file.size > maxSize) {
      const error = new Error('Fotografia është më e madhe se 10 MB. Skanoni faturën përsëri.');
      error.status = 413;
      throw error;
    }
    const body = new FormData();
    body.append('file', file, file.name || 'fatura.jpg');
    return api('/tax-return/scan', { method: 'POST', body, signal });
  },
  updateScanImage(scanId, file) { const body = new FormData(); body.append('file', file, file.name || 'fatura.jpg'); return api(`/tax-return/scans/${scanId}/image`, { method: 'PUT', body }); },
  register(scanId, data) { return api('/tax-return/invoices', { method: 'POST', body: JSON.stringify({ scan_id: scanId, data }) }); },
  remove(id) { return api(`/tax-return/invoices/${id}`, { method: 'DELETE' }); },
  list(params) { return api(`/tax-return/invoices${query(params)}`); },
  folders(params) { return api(`/tax-return/folders${query(params)}`); },
  image(id) { return api(`/tax-return/invoices/${id}/image`, { responseType: 'blob' }); },
};
