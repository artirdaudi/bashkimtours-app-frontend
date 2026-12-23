import { useEffect, useMemo, useState } from "react";
import { ArrowUpRight, CalendarDays, ChevronDown, Layers3, RefreshCw } from "lucide-react";
import DateInput from "./DateInput";
import CharterReferencePicker from "./CharterReferencePicker";
import { Modal } from "./PortalPages";
import { expensesApi } from "./api";

const monthNames = ["Janar", "Shkurt", "Mars", "Prill", "Maj", "Qershor", "Korrik", "Gusht", "Shtator", "Tetor", "Nëntor", "Dhjetor"];
const today = () => {
  const date = new Date();
  date.setMinutes(date.getMinutes() - date.getTimezoneOffset());
  return date.toISOString().slice(0, 10);
};
const categoryNames = { TANKER_FUEL_INCOMING: "Naftë hyrëse në tanker" };
const methodNames = { CASH: "Para në dorë", BANK: "Bankë", CARD: "Kartë", INVOICE: "Faturë" };
const money = (value, currency) => new Intl.NumberFormat("sq-AL", { style: "currency", currency }).format(Number(value || 0));
const dateTime = (value) => new Intl.DateTimeFormat("sq-AL", { timeZone: "Europe/Skopje", dateStyle: "short", timeStyle: "short" }).format(new Date(value));
const rangeFor = (period, day, month, year, from, to) => {
  if (period === "day") return [day, day];
  if (period === "range") return [from, to];
  if (period === "month") {
    const [y, m] = month.split("-").map(Number);
    return [`${month}-01`, `${month}-${String(new Date(y, m, 0).getDate()).padStart(2, "0")}`];
  }
  return [`${year}-01-01`, `${year}-12-31`];
};

export default function ExpensesPage() {
  const currentDay = today();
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
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [selectedExpense, setSelectedExpense] = useState(null);
  const [detail, setDetail] = useState(null);
  const [detailLoading, setDetailLoading] = useState(false);
  const [detailError, setDetailError] = useState("");
  const years = Array.from({ length: 9 }, (_, index) => Number(currentDay.slice(0, 4)) + 2 - index);
  const [dateFrom, dateTo] = rangeFor(period, selectedDay, selectedMonth, selectedYear, customFrom, customTo);
  const invalidRange = !dateFrom || !dateTo || dateFrom > dateTo;
  const filters = useMemo(() => ({ category, currency, payment_method: paymentMethod, date_from: dateFrom, date_to: dateTo }),
    [category, currency, paymentMethod, dateFrom, dateTo]);

  useEffect(() => {
    if (invalidRange) return undefined;
    let cancelled = false;
    Promise.all([expensesApi.list({ ...filters, page, page_size: pageSize }), expensesApi.summary(filters)])
      .then(([list, totals]) => { if (!cancelled) { setData(list); setSummary(totals); setError(""); } })
      .catch((requestError) => { if (!cancelled) setError(requestError.message); })
      .finally(() => { if (!cancelled) setLoading(false); });
    return () => { cancelled = true; };
  }, [filters, invalidRange, page, pageSize]);

  const changeFilter = (setter) => (value) => { setter(value); setPage(1); setLoading(true); };
  const totals = summary?.totals_by_currency || [];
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
          <span>Burimi</span>
          <div>
            <Layers3 />
            <select value={category} onChange={(event) => changeFilter(setCategory)(event.target.value)}>
              <option value="">Të gjitha burimet</option>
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
          <strong>{totals.length ? totals.map((item) => money(item.total_amount, item.currency)).join(" · ") : "0,00 €"}</strong>
          <div className="bt-finance-total-meta">
            <span><ArrowUpRight /> Totalet sipas valutës</span>
          </div>
        </article>
      </section>}
      {!invalidRange && data && <section className="bt-list-panel bt-expenses-list" aria-busy={loading}>
        <div className="bt-accounts-table-wrap"><table className="bt-accounts-table">
          <thead><tr><th>Data</th><th>Lloji</th><th>Pagesa</th><th>Shuma</th></tr></thead>
          <tbody>{data.items.map((item) => <tr key={item.id} className="bt-expense-row" role="button" tabIndex={0} aria-label={`Shiko detajet për ${categoryNames[item.category] || item.category}`} onClick={() => showExpense(item)} onKeyDown={(event) => { if (event.key === "Enter" || event.key === " ") { event.preventDefault(); showExpense(item); } }}><td>{dateTime(item.expense_date)}</td><td>{categoryNames[item.category] || item.category}</td><td>{methodNames[item.payment_method] || item.payment_method}</td><td>{money(item.amount, item.currency)}</td></tr>)}</tbody>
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
          <div><dt>Lloji</dt><dd>{categoryNames[detail.category] || detail.category}</dd></div>
          <div><dt>Data</dt><dd>{dateTime(detail.expense_date)}</dd></div>
          <div><dt>Pagesa</dt><dd>{methodNames[detail.payment_method] || detail.payment_method}</dd></div>
          <div><dt>Shuma</dt><dd>{money(detail.amount, detail.currency)}</dd></div>
          {detail.category === "TANKER_FUEL_INCOMING" && detail.source_detail && <>
            <div><dt>Rezervari</dt><dd>{detail.source_detail.tank_name}</dd></div>
            <div><dt>Furnitori</dt><dd>{detail.source_detail.supplier_name}</dd></div>
            <div><dt>Sasia hyrëse</dt><dd>{new Intl.NumberFormat("sq-AL").format(Number(detail.source_detail.quantity_liters))} L</dd></div>
            <div><dt>Çmimi për litër</dt><dd>{detail.source_detail.unit_price == null ? "—" : money(detail.source_detail.unit_price, detail.source_detail.currency || detail.currency)}</dd></div>
            <div><dt>Shuma totale</dt><dd>{detail.source_detail.total_amount == null ? "—" : money(detail.source_detail.total_amount, detail.source_detail.currency || detail.currency)}</dd></div>
            <div><dt>Data e hyrjes</dt><dd>{dateTime(detail.source_detail.transaction_date)}</dd></div>
            {detail.source_detail.comment && <div className="bt-fuel-comment-detail"><dt>Komenti</dt><dd>{detail.source_detail.comment}</dd></div>}
          </>}
          {detail.category === "TANKER_FUEL_INCOMING" && !detail.source_detail && <div className="bt-fuel-comment-detail"><dt>Burimi</dt><dd>Detajet e hyrjes së naftës nuk u gjetën.</dd></div>}
        </dl>}
      </Modal>}
    </div>
  );
}
