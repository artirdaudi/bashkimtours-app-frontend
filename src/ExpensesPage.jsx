import { useState } from "react";
import { ArrowUpRight, CalendarDays, Info, Layers3 } from "lucide-react";
import DateInput from "./DateInput";

const monthNames = ["Janar", "Shkurt", "Mars", "Prill", "Maj", "Qershor", "Korrik", "Gusht", "Shtator", "Tetor", "Nëntor", "Dhjetor"];
const today = () => {
  const date = new Date();
  date.setMinutes(date.getMinutes() - date.getTimezoneOffset());
  return date.toISOString().slice(0, 10);
};

export default function ExpensesPage() {
  const currentDay = today();
  const [sourceId, setSourceId] = useState("all");
  const [period, setPeriod] = useState("year");
  const [selectedDay, setSelectedDay] = useState(currentDay);
  const [selectedMonth, setSelectedMonth] = useState(currentDay.slice(0, 7));
  const [selectedYear, setSelectedYear] = useState(currentDay.slice(0, 4));
  const [customFrom, setCustomFrom] = useState(`${currentDay.slice(0, 4)}-01-01`);
  const [customTo, setCustomTo] = useState(currentDay);
  const years = Array.from({ length: 9 }, (_, index) => Number(currentDay.slice(0, 4)) + 2 - index);
  const invalidRange = period === "range" && (!customFrom || !customTo || customFrom > customTo);

  return (
    <div className="bt-page bt-ops-page bt-finance-page">
      <header className="bt-finance-header">
        <div>
          <h1>Të dalurat</h1>
          <p>Përmbledhja e të dalurave sipas burimit dhe periudhës.</p>
        </div>
      </header>

      <div className="bt-income-notice" role="status">
        <Info aria-hidden="true" />
        <div>
          <strong>Kjo faqe është ende në përpunim</strong>
          <p>Faqja e të dalurave kërkon ende punë shtesë për të qenë plotësisht funksionale. Disa të dhëna dhe funksione mund të mos jenë ende të plota.</p>
        </div>
      </div>

      <section className={`bt-finance-filterbar bt-finance-filterbar--calendar${period === "range" ? " bt-finance-filterbar--range" : ""}`}>
        <label>
          <span>Burimi</span>
          <div>
            <Layers3 />
            <select value={sourceId} onChange={(event) => setSourceId(event.target.value)}>
              <option value="all">Të gjitha burimet</option>
              <option value="maarif">Maarif</option>
              <option value="charters">Charterët</option>
            </select>
          </div>
        </label>
        <div className="bt-finance-period-filter">
          <span>Periudha</span>
          <div>
            <button type="button" className={period === "day" ? "active" : ""} onClick={() => setPeriod("day")}>Ditë</button>
            <button type="button" className={period === "month" ? "active" : ""} onClick={() => setPeriod("month")}>Muaj</button>
            <button type="button" className={period === "year" ? "active" : ""} onClick={() => setPeriod("year")}>Vit</button>
            <button type="button" className={period === "range" ? "active" : ""} onClick={() => setPeriod("range")}>Afat kohor</button>
          </div>
        </div>
        {period === "range" ? (
          <div className="bt-finance-range-fields">
            <label><span>Nga data</span><div><DateInput value={customFrom} onChange={setCustomFrom} aria-label="Nga data" required /></div></label>
            <label><span>Deri më datën</span><div><DateInput value={customTo} onChange={setCustomTo} aria-label="Deri më datën" required /></div></label>
          </div>
        ) : <label>
          <span>{period === "day" ? "Dita" : period === "month" ? "Muaji" : "Viti"}</span>
          <div>
            <CalendarDays />
            {period === "day" ? <DateInput value={selectedDay} onChange={setSelectedDay} required /> : period === "month" ? (
              <div className="bt-finance-month-picker">
                <select aria-label="Muaji" value={Number(selectedMonth.slice(5, 7))} onChange={(event) => setSelectedMonth(`${selectedMonth.slice(0, 4)}-${String(event.target.value).padStart(2, "0")}`)}>
                  {monthNames.map((name, index) => <option value={index + 1} key={name}>{name}</option>)}
                </select>
                <select aria-label="Viti i muajit" value={selectedMonth.slice(0, 4)} onChange={(event) => setSelectedMonth(`${event.target.value}-${selectedMonth.slice(5, 7)}`)}>
                  {years.map((year) => <option value={year} key={year}>{year}</option>)}
                </select>
              </div>
            ) : <select value={selectedYear} onChange={(event) => setSelectedYear(event.target.value)}>{years.map((year) => <option value={year} key={year}>{year}</option>)}</select>}
          </div>
        </label>}
      </section>

      {invalidRange && <p className="bt-inline-error" role="alert">Zgjidh një datë fillimi që është para ose e njëjtë me datën e mbarimit.</p>}
      <section className="bt-finance-overview bt-finance-overview--total-only">
        <article className="bt-finance-total-card">
          <div><span>{sourceId === "all" ? "TË DALURAT GJITHSEJ" : `TË DALURAT NGA ${sourceId === "maarif" ? "MAARIF" : "CHARTERËT"}`}</span></div>
          <strong>0,00 €</strong>
          <div className="bt-finance-total-meta">
            <span><ArrowUpRight /> Gjithsej për periudhën e zgjedhur</span>
          </div>
        </article>
      </section>
    </div>
  );
}
