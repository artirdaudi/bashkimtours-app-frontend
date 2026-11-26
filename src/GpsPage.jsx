import { useMemo, useState } from "react";
import { BusFront, Clock3, Layers3, LocateFixed, MapPin, Navigation, Search, SlidersHorizontal, WifiOff, X } from "lucide-react";
import "./gps.css";

const vehicles = [
  { id: 1, plate: "TE 9562 AM", driver: "Arben Dauti", place: "Tiranë, Shqipëri", status: "moving", speed: 78, updated: "Tani", x: 68, y: 77, heading: -25 },
  { id: 2, plate: "TE 0315 AM", driver: "Besnik Ramadani", place: "München, Gjermani", status: "moving", speed: 94, updated: "10 sek më parë", x: 43, y: 40, heading: 60 },
  { id: 3, plate: "TE 7518 AF", driver: "Ilir Selmani", place: "Köln, Gjermani", status: "stopped", speed: 0, updated: "2 min më parë", x: 35, y: 28, heading: 0 },
  { id: 4, plate: "TE 8708 AM", driver: "Liridon Imeri", place: "Zürich, Zvicër", status: "stopped", speed: 0, updated: "5 min më parë", x: 33, y: 56, heading: 0 },
  { id: 5, plate: "TE 6384 AC", driver: "Valon Osmani", place: "Zagreb, Kroaci", status: "offline", speed: 0, updated: "3 orë më parë", x: 54, y: 63, heading: 0 },
  { id: 6, plate: "TE 4312 AB", driver: "Driton Emini", place: "Warszawa, Poloni", status: "stopped", speed: 0, updated: "12 min më parë", x: 67, y: 25, heading: 0 },
];
const labels = { all: "Të gjitha", moving: "Në lëvizje", stopped: "Të ndalura", offline: "Pa sinjal" };
const cities = [
  ["Londër", 12, 32], ["Paris", 19, 55], ["Amsterdam", 29, 34], ["Köln", 35, 24],
  ["München", 44, 45], ["Zürich", 32, 61], ["Milano", 40, 69], ["Berlin", 52, 26],
  ["Warszawa", 68, 20], ["Pragë", 53, 45], ["Vjenë", 57, 54], ["Budapest", 67, 60],
  ["Zagreb", 53, 68], ["Beograd", 67, 73], ["Tiranë", 67, 84], ["Sofje", 79, 81],
];

export default function GpsPage() {
  const [filter, setFilter] = useState("all");
  const [query, setQuery] = useState("");
  const [selectedId, setSelectedId] = useState(1);
  const [traffic, setTraffic] = useState(true);
  const [listOpen, setListOpen] = useState(true);
  const [zoom, setZoom] = useState(1);
  const visible = useMemo(() => vehicles.filter((vehicle) => (filter === "all" || vehicle.status === filter) && `${vehicle.plate} ${vehicle.driver} ${vehicle.place}`.toLowerCase().includes(query.toLowerCase())), [filter, query]);
  const selected = vehicles.find((vehicle) => vehicle.id === selectedId);
  const counts = { all: vehicles.length, moving: vehicles.filter((v) => v.status === "moving").length, stopped: vehicles.filter((v) => v.status === "stopped").length, offline: vehicles.filter((v) => v.status === "offline").length };

  return <div className="bt-page bt-gps-page">
    <header className="bt-gps-header">
      <div><span className="bt-eyebrow">BASHKIM TOURS / GPS</span><h1>Flota në hartë</h1><p>Vendndodhja dhe gjendja e automjeteve në një vend.</p></div>
      <div className="bt-gps-header-actions"><span className="bt-gps-demo-tag">Pamje demonstruese</span><span className="bt-gps-sync"><span /> Të dhëna shembull</span></div>
    </header>
    <div className="bt-gps-stats" aria-label="Përmbledhje e automjeteve">
      {Object.entries(labels).map(([key, label]) => <button key={key} type="button" className={`bt-gps-stat ${filter === key ? "active" : ""}`} onClick={() => setFilter(key)} aria-pressed={filter === key}><span className={`bt-gps-stat-icon ${key}`}>{key === "offline" ? <WifiOff size={19} /> : key === "all" ? <BusFront size={19} /> : <span className="bt-gps-status-dot" />}</span><span><small>{label}</small><strong>{counts[key]}</strong></span></button>)}
    </div>
    <section className={`bt-gps-workspace ${listOpen ? "" : "list-closed"}`} aria-label="Pamja e flotës">
      <aside className="bt-gps-list-panel">
        <div className="bt-gps-panel-head"><div><span>FLOTA</span><h2>Automjetet <small>{visible.length}</small></h2></div><button type="button" className="bt-gps-icon-button bt-gps-close-list" onClick={() => setListOpen(false)} aria-label="Mbyll listën"><X size={18}/></button></div>
        <label className="bt-gps-search"><Search size={18}/><input value={query} onChange={(event) => setQuery(event.target.value)} placeholder="Kërko targë, shofer ose qytet" aria-label="Kërko automjet" />{query && <button type="button" onClick={() => setQuery("")} aria-label="Pastro kërkimin"><X size={15}/></button>}</label>
        <div className="bt-gps-list-caption"><span><SlidersHorizontal size={14}/> {labels[filter]}</span><span>{visible.length} automjete</span></div>
        <div className="bt-gps-vehicle-list">{visible.length ? visible.map((vehicle) => <button key={vehicle.id} type="button" className={`bt-gps-vehicle ${selectedId === vehicle.id ? "selected" : ""}`} onClick={() => setSelectedId(vehicle.id)}><span className={`bt-gps-vehicle-symbol ${vehicle.status}`}><BusFront size={21}/></span><span className="bt-gps-vehicle-copy"><strong>{vehicle.plate}</strong><span><MapPin size={13}/>{vehicle.place}</span><small>{vehicle.driver}</small></span><span className="bt-gps-vehicle-meta"><i className={`bt-gps-status-dot ${vehicle.status}`}/><small>{vehicle.updated}</small></span></button>) : <div className="bt-gps-no-results">Nuk u gjet asnjë automjet.</div>}</div>
        <div className="bt-gps-list-footer"><Clock3 size={15}/> Përditësimi automatik çdo 10 sekonda pas lidhjes me API</div>
      </aside>
      <div className="bt-gps-map-panel">
        <div className="bt-gps-map-toolbar"><div className="bt-gps-map-toolbar-left">{!listOpen && <button type="button" className="bt-gps-tool" onClick={() => setListOpen(true)}><BusFront size={17}/> Lista e automjeteve</button>}<span className="bt-gps-map-badge"><MapPin size={15}/> Europa</span></div><div className="bt-gps-map-toolbar-right"><button type="button" className={`bt-gps-tool ${traffic ? "on" : ""}`} onClick={() => setTraffic((value) => !value)} aria-pressed={traffic}><Layers3 size={17}/> Trafiku <span>{traffic ? "Aktiv" : "Joaktiv"}</span></button><button type="button" className="bt-gps-tool" onClick={() => { setFilter("all"); setQuery(""); setZoom(1); }}><LocateFixed size={17}/> Shfaq të gjitha</button></div></div>
        <div className={`bt-gps-map ${traffic ? "with-traffic" : ""}`}>
          <div className="bt-gps-map-art" style={{ transform: `scale(${zoom})` }} aria-hidden="true">
            <svg viewBox="0 0 1000 650" preserveAspectRatio="xMidYMid slice"><defs><pattern id="gps-grid" width="44" height="44" patternUnits="userSpaceOnUse"><path d="M 44 0 L 0 0 0 44" fill="none" stroke="#c7d8d8" strokeWidth="1" opacity=".55"/></pattern></defs><rect width="1000" height="650" fill="url(#gps-grid)"/><path d="M0 180C80 130 160 190 240 120S380 110 430 80 570 110 630 90 740 75 820 120 940 90 1000 120M0 360C100 320 150 420 240 350S370 250 430 290 550 390 650 320 800 270 1000 350M0 540C130 510 180 570 270 480S380 430 490 500 620 450 710 500 850 550 1000 490M150 0C200 100 160 220 240 350S260 540 320 650M350 0C320 130 410 190 430 290S370 520 430 650M590 0C550 160 630 220 650 320S560 500 610 650M810 0C780 150 820 220 800 350S760 560 830 650" fill="none" stroke="#fff" strokeWidth="16" strokeLinecap="round" opacity=".9"/><path className="bt-gps-roads" d="M0 180C80 130 160 190 240 120S380 110 430 80 570 110 630 90 740 75 820 120 940 90 1000 120M0 360C100 320 150 420 240 350S370 250 430 290 550 390 650 320 800 270 1000 350M0 540C130 510 180 570 270 480S380 430 490 500 620 450 710 500 850 550 1000 490M150 0C200 100 160 220 240 350S260 540 320 650M350 0C320 130 410 190 430 290S370 520 430 650M590 0C550 160 630 220 650 320S560 500 610 650M810 0C780 150 820 220 800 350S760 560 830 650" fill="none" stroke="#72c9a3" strokeWidth="6" strokeLinecap="round"/><path d="M90 80L240 350 430 290 650 320 800 350M240 350L350 445 490 500 710 500M430 80L590 145 650 320M350 445L430 290 590 145" fill="none" stroke="#fff" strokeWidth="9" strokeLinecap="round" opacity=".9"/><path className="bt-gps-roads" d="M90 80L240 350 430 290 650 320 800 350M240 350L350 445 490 500 710 500M430 80L590 145 650 320M350 445L430 290 590 145" fill="none" stroke="#91d4b0" strokeWidth="3" strokeLinecap="round"/></svg>
            {cities.map(([name, x, y]) => <span key={name} className="bt-gps-city" style={{ left: `${x}%`, top: `${y}%` }}>{name}</span>)}
            {visible.map((vehicle) => <button key={vehicle.id} type="button" className={`bt-gps-map-marker ${vehicle.status} ${selectedId === vehicle.id ? "selected" : ""}`} style={{ left: `${vehicle.x}%`, top: `${vehicle.y}%` }} onClick={() => setSelectedId(vehicle.id)} aria-label={`Zgjidh ${vehicle.plate}, ${vehicle.place}`}><Navigation size={18} style={{ transform: `rotate(${vehicle.heading}deg)` }}/><span>{vehicle.plate}</span></button>)}
          </div>
          <div className="bt-gps-map-note"><span>PARAPAMJE E HARTËS</span><strong>Harta reale shfaqet pas lidhjes me Google Maps</strong></div>
          <div className="bt-gps-zoom"><button type="button" onClick={() => setZoom((value) => Math.min(1.35, +(value + .1).toFixed(2)))} aria-label="Zmadho hartën">+</button><button type="button" onClick={() => setZoom((value) => Math.max(1, +(value - .1).toFixed(2)))} aria-label="Zvogëlo hartën">−</button></div>
          {selected && visible.some((vehicle) => vehicle.id === selected.id) && <div className="bt-gps-detail"><div className="bt-gps-detail-top"><span className={`bt-gps-detail-icon ${selected.status}`}><BusFront size={22}/></span><div><small>AUTOMJETI I ZGJEDHUR</small><strong>{selected.plate}</strong></div><span className={`bt-gps-detail-status ${selected.status}`}>{labels[selected.status]}</span></div><div className="bt-gps-detail-grid"><div><small>Vendndodhja</small><strong>{selected.place}</strong></div><div><small>Shpejtësia</small><strong>{selected.speed} km/h</strong></div><div><small>Shoferi</small><strong>{selected.driver}</strong></div><div><small>Përditësuar</small><strong>{selected.updated}</strong></div></div></div>}
          <div className="bt-gps-map-attribution">Hartë ilustruese · Jo të dhëna reale</div>
        </div>
      </div>
    </section>
  </div>;
}
