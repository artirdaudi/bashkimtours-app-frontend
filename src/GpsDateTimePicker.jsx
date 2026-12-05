import { useState } from "react";
import { CalendarDays, ChevronLeft, ChevronRight } from "lucide-react";
import { formatDate } from "./dateUtils";
import { monthSq } from "./locale";
import useCalendarPopup from "./useCalendarPopup";

const pad = (value) => String(value).padStart(2, "0");
const today = () => { const date = new Date(); return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}`; };

export default function GpsDateTimePicker({ label, value, onChange }) {
  const { rootRef, triggerRef, open, setOpen } = useCalendarPopup();
  const [draft, setDraft] = useState(value);
  const [shown, setShown] = useState((value || today()).slice(0, 7));
  const [year, month] = shown.split("-").map(Number);
  const selectedDate = draft.slice(0, 10);
  const hour = draft.slice(11, 13) || "00";
  const minute = draft.slice(14, 16) || "00";
  const firstWeekday = (new Date(year, month - 1, 1).getDay() + 6) % 7;
  const firstVisible = new Date(year, month - 1, 1 - firstWeekday);

  function toggle() {
    if (!open) {
      setDraft(value || `${today()}T${label === "Deri" ? "23:59" : "00:00"}`);
      setShown((value || today()).slice(0, 7));
    }
    setOpen(!open);
  }
  function changeMonth(delta) {
    const date = new Date(year, month - 1 + delta, 1);
    setShown(`${date.getFullYear()}-${pad(date.getMonth() + 1)}`);
  }
  function changeTime(part, raw) {
    const digits = raw.replace(/\D/g, "").slice(0, 2);
    setDraft(`${selectedDate}T${part === "hour" ? digits : hour}:${part === "minute" ? digits : minute}`);
  }
  function save() {
    const h = Number(hour);
    const m = Number(minute);
    if (!selectedDate || !Number.isInteger(h) || !Number.isInteger(m) || h > 23 || m > 59) return;
    onChange(`${selectedDate}T${pad(h)}:${pad(m)}`);
    setOpen(false);
    triggerRef.current?.focus();
  }

  return <div className="bt-gps-datetime" ref={rootRef}>
    <span className="bt-gps-filter-label">{label}</span>
    <button ref={triggerRef} type="button" className="bt-gps-datetime-trigger" aria-label={`${label}: zgjidh datën dhe orën`} aria-expanded={open} onClick={toggle}><CalendarDays size={17} /><span>{value ? `${formatDate(value.slice(0, 10))} · ${value.slice(11, 16)}` : "Zgjidh datën dhe orën"}</span></button>
    {open && <div className="bt-gps-datetime-popup" role="dialog" aria-label={`${label}: data dhe ora`}>
      <div className="bt-gps-picker-head"><button type="button" aria-label="Muaji i kaluar" onClick={() => changeMonth(-1)}><ChevronLeft size={21} /></button><select aria-label="Muaji" value={month} onChange={(event) => setShown(`${year}-${pad(event.target.value)}`)}>{Array.from({ length: 12 }, (_, index) => <option key={index} value={index + 1}>{monthSq(index + 1)}</option>)}</select><select aria-label="Viti" value={year} onChange={(event) => setShown(`${event.target.value}-${pad(month)}`)}>{Array.from({ length: 151 }, (_, index) => 1950 + index).map((item) => <option key={item} value={item}>{item}</option>)}</select><button type="button" aria-label="Muaji tjetër" onClick={() => changeMonth(1)}><ChevronRight size={21} /></button></div>
      <div className="bt-gps-picker-weekdays">{["H", "M", "M", "E", "P", "SH", "D"].map((day, index) => <span key={index}>{day}</span>)}</div>
      <div className="bt-gps-picker-days">{Array.from({ length: 42 }, (_, index) => { const day = new Date(firstVisible.getFullYear(), firstVisible.getMonth(), firstVisible.getDate() + index); const key = `${day.getFullYear()}-${pad(day.getMonth() + 1)}-${pad(day.getDate())}`; return <button type="button" key={key} className={`${day.getMonth() !== month - 1 ? "outside" : ""} ${key === selectedDate ? "selected" : ""}`} aria-label={formatDate(key)} aria-pressed={key === selectedDate} onClick={() => { setDraft(`${key}T${hour}:${minute}`); setShown(key.slice(0, 7)); }}>{day.getDate()}</button>; })}</div>
      <div className="bt-gps-picker-time"><input inputMode="numeric" aria-label={`${label}: ora`} value={hour} onFocus={(event) => event.target.select()} onChange={(event) => changeTime("hour", event.target.value)} onBlur={() => setDraft((current) => `${current.slice(0, 11)}${pad(Math.min(23, Number(current.slice(11, 13)) || 0))}:${current.slice(14, 16)}`)} /><span>:</span><input inputMode="numeric" aria-label={`${label}: minutat`} value={minute} onFocus={(event) => event.target.select()} onChange={(event) => changeTime("minute", event.target.value)} onBlur={() => setDraft((current) => `${current.slice(0, 14)}${pad(Math.min(59, Number(current.slice(14, 16)) || 0))}`)} /></div>
      <div className="bt-gps-picker-actions"><button type="button" onClick={() => { onChange(""); setOpen(false); }}>Pastro datën</button><button type="button" onClick={save}>Ruaj</button></div>
    </div>}
  </div>;
}
