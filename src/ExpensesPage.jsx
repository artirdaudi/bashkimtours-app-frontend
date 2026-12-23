import { useEffect, useMemo, useState } from "react";
import { ArrowUpRight, CalendarDays, ChevronDown, ChevronRight, Fuel, Layers3, RefreshCw } from "lucide-react";
import DateInput from "./DateInput";
import CharterReferencePicker from "./CharterReferencePicker";
import { Modal } from "./PortalPages";
import { expensesApi } from "./api";
import { taxReturnApi } from "./api/taxReturn";
import { MKD_PER_EUR } from "./charterCurrency";

const monthNames = ["Janar", "Shkurt", "Mars", "Prill", "Maj", "Qershor", "Korrik", "Gusht", "Shtator", "Tetor", "Nëntor", "Dhjetor"];
const today = () => {
  const date = new Date();
  date.setMinutes(date.getMinutes() - date.getTimezoneOffset());
  return date.toISOString().slice(0, 10);
};
const categoryNames = { TANKER_FUEL_INCOMING: "Naftë hyrëse në tanker", TAX_RETURN_FUEL: "Karburant · faturë", TAX_RETURN_TOLL: "Pagesë rruge · faturë", TAX_RETURN_BUS_STATION: "Stacion autobusi · faturë", TAX_RETURN_HOTEL: "Hotel · faturë", TAX_RETURN_OTHER: "Tjetër · faturë", TAX_RETURN_UNKNOWN: "E panjohur · faturë" };
const countryFlags = { MK: "🇲🇰", AT: "🇦🇹", DE: "🇩🇪", SI: "🇸🇮", HR: "🇭🇷", CH: "🇨🇭", RS: "🇷🇸", HU: "🇭🇺", IT: "🇮🇹", XK: "🇽🇰", AL: "🇦🇱", BG: "🇧🇬", GR: "🇬🇷", BA: "🇧🇦", ME: "🇲🇪", CZ: "🇨🇿", SK: "🇸🇰" };
const countryNames = { MK: "Maqedonia e Veriut", AT: "Austria", DE: "Gjermania", SI: "Sllovenia", HR: "Kroacia", CH: "Zvicra", RS: "Serbia", HU: "Hungaria", IT: "Italia", XK: "Kosova", AL: "Shqipëria", BG: "Bullgaria", GR: "Greqia", BA: "Bosnja dhe Hercegovina", ME: "Mali i Zi", CZ: "Çekia", SK: "Sllovakia" };
const invoiceFields = [
  ["category", "Lloji i faturës"], ["country", "Shteti i faturës"], ["date", "Data e faturës"],
  ["time", "Ora"], ["supplier", "Furnizuesi"], ["city", "Qyteti"],
  ["invoice_number", "Numri i faturës"], ["registration_number", "Targa"],
  ["driver_name", "Shoferi"], ["description", "Përshkrimi"],
  ["net_amount", "Shuma neto"], ["vat_amount", "TVSH"],
  ["vat_rate", "Norma e TVSH-së"], ["gross_amount", "Shuma e paguar"],
  ["currency", "Valuta"],
];
const fuelInvoiceFields = [["fuel_type", "Lloji i karburantit"], ["quantity_liters", "Sasia (litra)"], ["price_per_liter", "Çmimi për litër"]];
const invoiceValue = (key, value, currency) => {
  if (value == null || value === "") return "—";
  if (key === "category") return { FUEL: "Karburant", TOLL: "Pagesë rruge", BUS_STATION: "Stacion autobusi", HOTEL: "Hotel", OTHER: "Tjetër", UNKNOWN: "E panjohur" }[value] || value;
  if (key === "country") return countryNames[value] ? `${value} · ${countryNames[value]}` : value;
  if (["net_amount", "vat_amount", "gross_amount", "price_per_liter"].includes(key)) return `${new Intl.NumberFormat("sq-AL", { minimumFractionDigits: 2, maximumFractionDigits: 2 }).format(Number(value))} ${currency || ""}`;
  if (key === "vat_rate") return `${value}%`;
  return String(value);
};
const methodNames = { CASH: "Para në dorë", BANK: "Bankë", CARD: "Kartë", INVOICE: "Faturë", UNKNOWN: "E panjohur" };
const paymentLabel = (method) => method === "UNKNOWN" ? "" : methodNames[method] || method;
const money = (value, currency) => new Intl.NumberFormat("sq-AL", { style: "currency", currency }).format(Number(value || 0));
const amountMKD = (value, currency) => Number(value || 0) * (currency === "EUR" ? MKD_PER_EUR : 1);
const dualMoney = (value, currency = "MKD") => <span className="bt-expense-dual-money"><strong>{money(amountMKD(value, currency), "MKD")}</strong><small>{money(amountMKD(value, currency) / MKD_PER_EUR, "EUR")}</small></span>;
const dateTime = (value) => new Intl.DateTimeFormat("sq-AL", { timeZone: "Europe/Skopje", dateStyle: "short", timeStyle: "short" }).format(new Date(value));
const localParts = (value) => Object.fromEntries(new Intl.DateTimeFormat("en-GB", {
  timeZone: "Europe/Skopje", year: "numeric", month: "2-digit", day: "2-digit", hour: "2-digit", hourCycle: "h23",
}).formatToParts(new Date(value)).map((part) => [part.type, part.value]));
async function getAllExpenses(filters) {
  const first = await expensesApi.list({ ...filters, page: 1, page_size: 100 });
  const items = [...first.items];
  for (let start = 2; start <= first.total_pages; start += 5) {
    const pages = await Promise.all(Array.from({ length: Math.min(5, first.total_pages - start + 1) }, (_, index) =>
      expensesApi.list({ ...filters, page: start + index, page_size: 100 })));
    pages.forEach((response) => items.push(...response.items));
  }
  return items;
}
function buildAnalytics(items) {
  const byDate = new Map();
  const byHour = new Map();
  const byCategory = new Map();
  items.forEach((item) => {
    const parts = localParts(item.expense_date);
    const date = `${parts.year}-${parts.month}-${parts.day}`;
    const hour = Number(parts.hour);
    const amount = amountMKD(item.amount, item.currency);
    byDate.set(date, (byDate.get(date) || 0) + amount);
    byHour.set(hour, (byHour.get(hour) || 0) + amount);
    byCategory.set(item.category, (byCategory.get(item.category) || 0) + amount);
  });
  return { by_date: [...byDate].map(([date, total]) => ({ date, total })),
    by_hour: [...byHour].map(([hour, total]) => ({ hour, total })),
    by_category: [...byCategory].map(([category, total]) => ({ category, total })) };
}
const rangeFor = (period, day, month, year, from, to) => {
  if (period === "day") return [day, day];
  if (period === "range") return [from, to];
  if (period === "month") {
    const [y, m] = month.split("-").map(Number);
    return [`${month}-01`, `${month}-${String(new Date(y, m, 0).getDate()).padStart(2, "0")}`];
  }
  return [`${year}-01-01`, `${year}-12-31`];
};
const expenseTimeline = (analytics, period, month, from, to) => {
  const days = new Map();
  (analytics?.by_date || []).forEach((item) => days.set(item.date, (days.get(item.date) || 0) + item.total));
  if (period === "day") {
    const hours = new Map();
    (analytics?.by_hour || []).forEach((item) => hours.set(item.hour, (hours.get(item.hour) || 0) + item.total));
    return Array.from({ length: 24 }, (_, hour) => ({ key: hour, label: `${String(hour).padStart(2, "0")}:00`, total: hours.get(hour) || 0 }));
  }
  if (period === "month" || (period === "range" && (new Date(`${to}T00:00:00Z`) - new Date(`${from}T00:00:00Z`)) <= 30 * 86400000)) {
    const start = period === "month" ? `${month}-01` : from;
    const end = period === "month" ? `${month}-${String(new Date(Number(month.slice(0, 4)), Number(month.slice(5, 7)), 0).getDate()).padStart(2, "0")}` : to;
    const result = [];
    for (let day = new Date(`${start}T00:00:00Z`); day <= new Date(`${end}T00:00:00Z`); day.setUTCDate(day.getUTCDate() + 1)) {
      const key = day.toISOString().slice(0, 10);
      result.push({ key, label: String(day.getUTCDate()), total: days.get(key) || 0 });
    }
    return result;
  }
  const months = new Map();
  for (let monthIndex = 0; monthIndex < (period === "year" ? 12 : 0); monthIndex++) {
    months.set(`${from.slice(0, 4)}-${String(monthIndex + 1).padStart(2, "0")}`, 0);
  }
  days.forEach((total, day) => months.set(day.slice(0, 7), (months.get(day.slice(0, 7)) || 0) + total));
  return [...months].sort(([a], [b]) => a.localeCompare(b)).map(([key, total]) => ({ key, label: `${monthNames[Number(key.slice(5, 7)) - 1]}${period === "range" ? ` ${key.slice(0, 4)}` : ""}`, total }));
};

export default function ExpensesPage() {
  const currentDay = today();
  const [country, setCountry] = useState("");
  const [category, setCategory] = useState("");
  const [currency, setCurrency] = useState("");
  const [paymentMethod, setPaymentMethod] = useState("");
  const [advancedFiltersOpen, setAdvancedFiltersOpen] = useState(false);
  const [period, setPeriod] = useState("year");
  const [selectedDay, setSelectedDay] = useState(currentDay);
  const [selectedMonth, setSelectedMonth] = useState(currentDay.slice(0, 7));
  const [selectedYear, setSelectedYear] = useState(currentDay.slice(0, 4));
  const [customFrom, setCustomFrom] = useState(`${currentDay.slice(0, 4)}-01-01`);
  const [customTo, setCustomTo] = useState(currentDay);
  const [page, setPage] = useState(1);
  const [pageSize, setPageSize] = useState(20);
  const [data, setData] = useState(null);
  const [summary, setSummary] = useState(null);
  const [analytics, setAnalytics] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [selectedExpense, setSelectedExpense] = useState(null);
  const [detail, setDetail] = useState(null);
  const [detailLoading, setDetailLoading] = useState(false);
  const [detailError, setDetailError] = useState("");
  const [invoicePreview, setInvoicePreview] = useState("");
  const years = Array.from({ length: 9 }, (_, index) => Number(currentDay.slice(0, 4)) + 2 - index);
  const [dateFrom, dateTo] = rangeFor(period, selectedDay, selectedMonth, selectedYear, customFrom, customTo);
  const invalidRange = !dateFrom || !dateTo || dateFrom > dateTo;
  const filters = useMemo(() => ({ country, category, currency, payment_method: paymentMethod, date_from: dateFrom, date_to: dateTo }),
    [country, category, currency, paymentMethod, dateFrom, dateTo]);

  useEffect(() => {
    if (invalidRange) return undefined;
    let cancelled = false;
    Promise.all([expensesApi.summary(filters), getAllExpenses(filters)])
      .then(([totals, allExpenses]) => { if (!cancelled) { setSummary(totals); setAnalytics(buildAnalytics(allExpenses)); setError(""); } })
      .catch((requestError) => { if (!cancelled) setError(requestError.message); })
    return () => { cancelled = true; };
  }, [filters, invalidRange]);

  useEffect(() => {
    if (invalidRange) return undefined;
    let cancelled = false;
    expensesApi.list({ ...filters, page, page_size: pageSize })
      .then((list) => { if (!cancelled) setData(list); })
      .catch((requestError) => { if (!cancelled) setError(requestError.message); })
      .finally(() => { if (!cancelled) setLoading(false); });
    return () => { cancelled = true; };
  }, [filters, invalidRange, page, pageSize]);

  const changeFilter = (setter) => (value) => { setter(value); setPage(1); setLoading(true); };
  const totals = summary?.totals_by_currency || [];
  const totalMKD = totals.reduce((sum, item) => sum + amountMKD(item.total_amount, item.currency), 0);
  const categoryIds = [...new Set([...Object.keys(categoryNames), ...(analytics?.by_category || []).map((item) => item.category)])];
  const categoryTotals = categoryIds.map((id) => ({
    id, name: categoryNames[id] || id, total: (analytics?.by_category || []).find((item) => item.category === id)?.total || 0,
  })).sort((a, b) => b.total - a.total);
  const categoryGrandTotal = categoryTotals.reduce((sum, item) => sum + item.total, 0);
  const timeline = !invalidRange ? expenseTimeline(analytics, period, selectedMonth, dateFrom, dateTo) : [];
  const maxTimeline = Math.max(1, ...timeline.map((item) => item.total));
  const periodLabel = period === "day" ? selectedDay.split("-").reverse().join("/")
    : period === "month" ? `${monthNames[Number(selectedMonth.slice(5, 7)) - 1]} ${selectedMonth.slice(0, 4)}`
      : period === "range" ? `${dateFrom.split("-").reverse().join("/")} – ${dateTo.split("-").reverse().join("/")}` : selectedYear;
  const showExpense = async (item) => {
    setSelectedExpense(item);
    setDetail(null);
    setDetailError("");
    setDetailLoading(true);
    try { setDetail(await expensesApi.details(item.id)); }
    catch (cause) { setDetailError(cause.message); }
    finally { setDetailLoading(false); }
  };

  return (
    <div className="bt-page bt-ops-page bt-finance-page">
      <header className="bt-finance-header">
        <div>
          <h1>Të dalurat</h1>
          <p>Shpenzimet e regjistruara sipas burimit dhe periudhës.</p>
        </div>
      </header>

      <section className={`bt-finance-filterbar bt-expenses-filterbar bt-finance-filterbar--calendar${period === "range" ? " bt-finance-filterbar--range" : ""}`}>
        <label>
          <span>Lloji</span>
          <div>
            <Layers3 />
            <select value={category} onChange={(event) => changeFilter(setCategory)(event.target.value)}>
              <option value="">Të gjitha llojet</option>
              {Object.entries(categoryNames).map(([value, label]) => <option value={value} key={value}>{label}</option>)}
            </select>
          </div>
        </label>
        <div className="bt-finance-period-filter">
          <span>Periudha</span>
          <div>
            <button type="button" className={period === "day" ? "active" : ""} onClick={() => changeFilter(setPeriod)("day")}>Ditë</button>
            <button type="button" className={period === "month" ? "active" : ""} onClick={() => changeFilter(setPeriod)("month")}>Muaj</button>
            <button type="button" className={period === "year" ? "active" : ""} onClick={() => changeFilter(setPeriod)("year")}>Vit</button>
            <button type="button" className={period === "range" ? "active" : ""} onClick={() => changeFilter(setPeriod)("range")}>Afat kohor</button>
          </div>
        </div>
        {period === "range" ? (
          <div className="bt-finance-range-fields">
            <label><span>Nga data</span><div><DateInput value={customFrom} onChange={changeFilter(setCustomFrom)} aria-label="Nga data" required /></div></label>
            <label><span>Deri më datën</span><div><DateInput value={customTo} onChange={changeFilter(setCustomTo)} aria-label="Deri më datën" required /></div></label>
          </div>
        ) : <label>
          <span>{period === "day" ? "Dita" : period === "month" ? "Muaji" : "Viti"}</span>
          <div>
            <CalendarDays />
            {period === "day" ? <DateInput value={selectedDay} onChange={changeFilter(setSelectedDay)} required /> : period === "month" ? (
              <div className="bt-finance-month-picker">
                <select aria-label="Muaji" value={Number(selectedMonth.slice(5, 7))} onChange={(event) => changeFilter(setSelectedMonth)(`${selectedMonth.slice(0, 4)}-${String(event.target.value).padStart(2, "0")}`)}>
                  {monthNames.map((name, index) => <option value={index + 1} key={name}>{name}</option>)}
                </select>
                <select aria-label="Viti i muajit" value={selectedMonth.slice(0, 4)} onChange={(event) => changeFilter(setSelectedMonth)(`${event.target.value}-${selectedMonth.slice(5, 7)}`)}>
                  {years.map((year) => <option value={year} key={year}>{year}</option>)}
                </select>
              </div>
            ) : <select value={selectedYear} onChange={(event) => changeFilter(setSelectedYear)(event.target.value)}>{years.map((year) => <option value={year} key={year}>{year}</option>)}</select>}
          </div>
        </label>}
        <div className="bt-fuel-ledger-filter-toolbar bt-expenses-filter-toolbar">
          <button type="button" className="bt-btn-secondary" aria-expanded={advancedFiltersOpen} aria-controls="bt-expenses-advanced-filters" onClick={() => setAdvancedFiltersOpen((open) => !open)}>Filtra shtesë <ChevronDown size={16} /></button>
        </div>
        {advancedFiltersOpen && <div id="bt-expenses-advanced-filters" className="bt-fuel-ledger-advanced bt-expenses-extra-filters">
          <div className="bt-fuel-filters">
            <div className="bt-external-dropdown"><span>Shteti</span><CharterReferencePicker label="Shteti" value={country} selectedLabel={country ? `${country} · ${countryNames[country]}` : ""} placeholder="Të gjitha shtetet" searchOptions={(query) => Object.entries(countryNames).filter(([code, name]) => `${code} ${name}`.toLocaleLowerCase("sq-AL").includes(query.toLocaleLowerCase("sq-AL"))).map(([id, name]) => ({ id, label: `${id} · ${name}` }))} onSelect={(option) => changeFilter(setCountry)(option?.id || "")} /></div>
            <div className="bt-external-dropdown"><span>Valuta</span><CharterReferencePicker label="Valuta" value={currency} selectedLabel={currency} placeholder="Zgjidh valutën" searchOptions={(query) => ["EUR", "MKD"].filter((value) => value.toLowerCase().includes(query.toLowerCase())).map((value) => ({ id: value, label: value }))} onSelect={(option) => changeFilter(setCurrency)(option?.id || "")} /></div>
            <div className="bt-external-dropdown"><span>Mënyra e pagesës</span><CharterReferencePicker label="Mënyra e pagesës" value={paymentMethod} selectedLabel={methodNames[paymentMethod] || ""} placeholder="Zgjidh mënyrën" searchOptions={(query) => Object.entries(methodNames).filter(([, label]) => label.toLocaleLowerCase("sq-AL").includes(query.toLocaleLowerCase("sq-AL"))).map(([id, label]) => ({ id, label }))} onSelect={(option) => changeFilter(setPaymentMethod)(option?.id || "")} /></div>
          </div>
        </div>}
      </section>

      {invalidRange && <p className="bt-inline-error" role="alert">Zgjidh një datë fillimi që është para ose e njëjtë me datën e mbarimit.</p>}
      {error && <p className="bt-inline-error" role="alert">{error}</p>}
      {loading && <p className="bt-state-message" role="status"><RefreshCw className="bt-spin" /> Duke ngarkuar të dalurat…</p>}
      {!invalidRange && summary && <section className="bt-finance-overview bt-finance-overview--total-only">
        <article className="bt-finance-total-card">
          <div><span>TË DALURAT GJITHSEJ</span><small>{summary.total_count} regjistrime për periudhën e zgjedhur</small></div>
          {dualMoney(totalMKD)}
        </article>
      </section>}
      {!invalidRange && analytics && <>
        <section className="bt-finance-dashboard-grid bt-expense-dashboard-grid">
          <article className="bt-finance-panel bt-finance-monthly-panel"><header><div><span>ECURIA</span><h2>Të dalurat · {periodLabel}</h2></div><CalendarDays /></header>
            {timeline.some((item) => item.total) ? <div className={`bt-finance-month-bars ${period === "month" ? "daily" : period === "day" ? "hourly" : ""}`}>
              {timeline.map((item) => <div key={item.key}>{dualMoney(item.total)}<span><i style={{ height: `${Math.max(4, (item.total / maxTimeline) * 100)}%` }} /></span><small>{item.label}</small></div>)}
            </div> : <p className="bt-income-empty">Nuk ka të dalura për këtë periudhë.</p>}
          </article>
          <article className="bt-finance-panel bt-finance-office-panel"><header><div><span>NDARJA</span><h2>Sipas llojit</h2></div><Layers3 /></header>
            <div className="bt-finance-ranking">{categoryTotals.some((item) => item.total) ? categoryTotals.filter((item) => item.total).map((item) => {
              const percentage = categoryGrandTotal ? (item.total / categoryGrandTotal) * 100 : 0;
              return <div key={item.id}><span className="bt-finance-rank-icon"><Fuel size={18} /></span><div><strong>{item.name}</strong><small>{percentage.toFixed(1)}% e totalit</small><i><b style={{ width: `${percentage}%` }} /></i></div>{dualMoney(item.total)}</div>;
            }) : <p className="bt-income-empty">Nuk ka të dhëna sipas llojit.</p>}</div>
          </article>
        </section>
      </>}
      {!invalidRange && data && <section className="bt-list-panel bt-expenses-list" aria-busy={loading}>
        <div className="bt-accounts-table-wrap bt-expenses-table-wrap"><table className="bt-accounts-table bt-expenses-table">
          <thead><tr><th>Shteti</th><th>Data</th><th>Lloji</th><th>Pagesa</th><th>Shuma</th></tr></thead>
          <tbody>{data.items.map((item) => <tr key={item.id} className="bt-expense-row" role="button" tabIndex={0} aria-label={`Shiko detajet për ${categoryNames[item.category] || item.category}`} onClick={() => showExpense(item)} onKeyDown={(event) => { if (event.key === "Enter" || event.key === " ") { event.preventDefault(); showExpense(item); } }}>
            <td data-label="Shteti"><span className="bt-expense-country"><span className="bt-expense-country-flag" aria-hidden="true">{countryFlags[item.country] || "🌐"}</span><span>{item.country || "MK"}</span></span></td>
            <td data-label="Data"><time dateTime={item.expense_date}>{dateTime(item.expense_date)}</time></td>
            <td data-label="Lloji"><span className="bt-expense-type"><span className="bt-expense-type-icon">{item.category === "TANKER_FUEL_INCOMING" ? <Fuel size={17} /> : <ArrowUpRight size={17} />}</span><strong>{categoryNames[item.category] || item.category}</strong></span></td>
            <td data-label="Pagesa"><span className="bt-expense-method">{paymentLabel(item.payment_method)}</span></td>
            <td data-label="Shuma"><span className="bt-expense-amount">{dualMoney(item.amount, item.currency)}<ChevronRight size={17} aria-hidden="true" /></span></td>
          </tr>)}</tbody>
        </table>{!loading && !data.items.length && <p className="bt-income-empty">Nuk ka të dalura për filtrat e zgjedhur.</p>}</div>
        <div className="bt-fuel-transaction-pagination">
          <button type="button" className="bt-btn-secondary" disabled={loading || page <= 1} onClick={() => { setPage(page - 1); setLoading(true); }}>Mbrapa</button>
          <span>Faqja {data.page} nga {Math.max(1, data.total_pages)} · {data.total} regjistrime</span>
          <button type="button" className="bt-btn-secondary" disabled={loading || page >= data.total_pages} onClick={() => { setPage(page + 1); setLoading(true); }}>Tjetër</button>
          <label>Rreshta <select value={pageSize} onChange={(event) => changeFilter(setPageSize)(Number(event.target.value))}><option value={20}>20</option><option value={50}>50</option><option value={100}>100</option></select></label>
        </div>
      </section>}
      {selectedExpense && <Modal title="Detajet e të dalurës" className="bt-fuel-transaction-modal" onClose={() => { setSelectedExpense(null); setDetail(null); }}>
        {detailLoading && <p role="status">Duke ngarkuar detajet…</p>}
        {detailError && <p className="bt-inline-error" role="alert">{detailError}</p>}
        {detail && <dl className="bt-fuel-transaction-details">
          <div><dt>Shteti</dt><dd>{countryNames[detail.country] ? `${detail.country} · ${countryNames[detail.country]}` : detail.country}</dd></div>
          <div><dt>Lloji</dt><dd>{categoryNames[detail.category] || detail.category}</dd></div>
          <div><dt>Data</dt><dd>{dateTime(detail.expense_date)}</dd></div>
          <div><dt>Pagesa</dt><dd>{paymentLabel(detail.payment_method)}</dd></div>
          <div><dt>Shuma</dt><dd>{dualMoney(detail.amount, detail.currency)}</dd></div>
          {detail.invoice_id && <div><dt>Fatura</dt><dd><button type="button" className="bt-btn-secondary" onClick={async () => { try { const photo = await taxReturnApi.image(detail.invoice_id); setInvoicePreview(URL.createObjectURL(photo)); } catch (cause) { setDetailError(cause.message); } }}>Shiko faturën #{detail.invoice_id}</button></dd></div>}
          {detail.tax_return_invoice && <>
            {invoiceFields.map(([key, label]) => <div key={`invoice-${key}`}><dt>{label}</dt><dd>{invoiceValue(key, detail.tax_return_invoice.data[key], detail.tax_return_invoice.data.currency)}</dd></div>)}
            {detail.tax_return_invoice.data.category === "FUEL" && fuelInvoiceFields.map(([key, label]) => <div key={`fuel-${key}`}><dt>{label}</dt><dd>{invoiceValue(key, detail.tax_return_invoice.data.fuel?.[key], detail.tax_return_invoice.data.currency)}</dd></div>)}
          </>}
          {detail.category === "TANKER_FUEL_INCOMING" && detail.source_detail && <>
            <div><dt>Rezervari</dt><dd>{detail.source_detail.tank_name}</dd></div>
            <div><dt>Furnitori</dt><dd>{detail.source_detail.supplier_name}</dd></div>
            <div><dt>Sasia hyrëse</dt><dd>{new Intl.NumberFormat("sq-AL").format(Number(detail.source_detail.quantity_liters))} L</dd></div>
            <div><dt>Çmimi për litër</dt><dd>{detail.source_detail.unit_price == null ? "—" : dualMoney(detail.source_detail.unit_price, detail.source_detail.currency || detail.currency)}</dd></div>
            <div><dt>Shuma totale</dt><dd>{detail.source_detail.total_amount == null ? "—" : dualMoney(detail.source_detail.total_amount, detail.source_detail.currency || detail.currency)}</dd></div>
            <div><dt>Data e hyrjes</dt><dd>{dateTime(detail.source_detail.transaction_date)}</dd></div>
            {detail.source_detail.comment && <div className="bt-fuel-comment-detail"><dt>Komenti</dt><dd>{detail.source_detail.comment}</dd></div>}
          </>}
          {detail.category === "TANKER_FUEL_INCOMING" && !detail.source_detail && <div className="bt-fuel-comment-detail"><dt>Burimi</dt><dd>Detajet e hyrjes së naftës nuk u gjetën.</dd></div>}
        </dl>}
      </Modal>}
      {invoicePreview && <Modal title="Fatura" onClose={() => { URL.revokeObjectURL(invoicePreview); setInvoicePreview(""); }}><img src={invoicePreview} alt="Fatura e regjistruar" style={{ display: "block", maxWidth: "100%", maxHeight: "80dvh", margin: "auto", objectFit: "contain" }} /></Modal>}
    </div>
  );
}
