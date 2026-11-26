import { useEffect, useMemo, useRef, useState } from "react";
import { BusFront, Layers3, LocateFixed, MapPin, PanelLeftClose, PanelLeftOpen, RefreshCw, Search, WifiOff } from "lucide-react";
import { safefleetApi } from "./api";
import "./gps.css";

const MAPS_KEY = import.meta.env.GOOGLE_MAPS_API_KEY;
const POLL_INTERVAL = 10_000;
let mapsPromise;

function loadGoogleMaps() {
  if (window.google?.maps) return Promise.resolve(window.google.maps);
  if (!mapsPromise) mapsPromise = new Promise((resolve, reject) => {
    const callback = `btGoogleMapsReady${Date.now()}`;
    const script = document.createElement("script");
    window[callback] = () => { delete window[callback]; resolve(window.google.maps); };
    script.src = `https://maps.googleapis.com/maps/api/js?key=${encodeURIComponent(MAPS_KEY)}&callback=${callback}&loading=async`;
    script.async = true;
    script.onerror = () => { delete window[callback]; script.remove(); mapsPromise = null; reject(new Error("Google Maps nuk mund të ngarkohet. Kontrollo API key dhe kufizimet e domainit.")); };
    document.head.appendChild(script);
  });
  return mapsPromise;
}

function hasPosition(vehicle) {
  const { lat, lng } = vehicle.current_info || {};
  return Number.isFinite(lat) && Number.isFinite(lng) && Math.abs(lat) <= 90 && Math.abs(lng) <= 180;
}

function vehicleState(vehicle) {
  const info = vehicle.current_info;
  if (!hasPosition(vehicle)) return "missing";
  const positionTime = Date.parse(info.moment || "");
  if (!Number.isFinite(positionTime) || Date.now() - positionTime > 30 * 60_000) return "stale";
  if (info.status === -1) return "offline";
  if (info.status === 0) return "stopped";
  if (info.status === 1) {
    const speed = Number(info.speed);
    if (info.speed !== null && info.speed !== undefined && Number.isFinite(speed)) return speed > 3 ? "moving" : "idling";
  }
  return "unknown";
}

function timeLabel(value) {
  if (!value) return "—";
  const time = new Date(value);
  return Number.isNaN(time.getTime()) ? value : time.toLocaleString("sq-AL", { dateStyle: "short", timeStyle: "short" });
}

const markerColors = { moving: "#2aa86b", idling: "#e1a443", stopped: "#de695d", offline: "#8d99a5", stale: "#8d99a5", missing: "#8d99a5", unknown: "#247bc5" };

function busIcon(color, maps, selected) {
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="34" height="43" viewBox="0 0 34 43"><path d="M17 1.5C8.7 1.5 2 8.2 2 16.5c0 11.1 15 24.5 15 24.5s15-13.4 15-24.5C32 8.2 25.3 1.5 17 1.5Z" fill="${color}" stroke="#fff" stroke-width="${selected ? 2.5 : 1.7}"/><circle cx="17" cy="16" r="11" fill="#fff"/><svg x="7" y="6" width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="#19364e" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M4 6 2 7"/><path d="M10 6h4"/><path d="m22 7-2-1"/><rect width="16" height="16" x="4" y="3" rx="2"/><path d="M4 11h16"/><path d="M8 15h.01"/><path d="M16 15h.01"/><path d="M6 19v2"/><path d="M18 21v-2"/></svg></svg>`;
  return { url: `data:image/svg+xml;charset=UTF-8,${encodeURIComponent(svg)}`, scaledSize: new maps.Size(34, 43), anchor: new maps.Point(17, 41), labelOrigin: new maps.Point(17, 51) };
}

function popupField(label, value) {
  const field = document.createElement("div");
  const caption = document.createElement("small");
  const content = document.createElement("strong");
  caption.textContent = label;
  content.textContent = String(value ?? "—");
  field.append(caption, content);
  return field;
}

function popupContent(vehicle, onClose) {
  const root = document.createElement("div");
  root.className = "bt-gps-vehicle-popup";
  const header = document.createElement("div");
  header.className = "bt-gps-popup-header";
  const title = document.createElement("strong");
  title.textContent = vehicle.license_plate || `Automjeti ${vehicle.vehicle_id}`;
  const close = document.createElement("button");
  close.type = "button";
  close.setAttribute("aria-label", "Mbyll detajet");
  close.textContent = "×";
  close.addEventListener("click", onClose);
  header.append(title, close);
  const status = document.createElement("span");
  status.className = `bt-gps-popup-status ${vehicleState(vehicle)}`;
  status.textContent = vehicleLabels[vehicleState(vehicle)];
  const fields = document.createElement("div");
  fields.className = "bt-gps-popup-fields";
  fields.append(
    popupField("Pozicioni", timeLabel(vehicle.current_info?.moment)),
    popupField("Sinkronizuar", timeLabel(vehicle.current_info?.last_sync)),
    popupField("Koordinatat", hasPosition(vehicle) ? `${vehicle.current_info.lat.toFixed(4)}, ${vehicle.current_info.lng.toFixed(4)}` : "—"),
  );
  if (vehicle.current_info?.speed != null) fields.append(popupField("Shpejtësia", `${vehicle.current_info.speed} km/h`));
  root.append(header, status, fields);
  root.addEventListener("click", (event) => event.stopPropagation());
  return root;
}

const stateLabels = { all: "Të gjitha", moving: "Në lëvizje", idling: "Në Vend", stopped: "Të ndalura", offline: "Pa sinjal", stale: "Pozicion i vjetër", missing: "Pa pozicion", unknown: "Status i panjohur" };
const vehicleLabels = { moving: "Në lëvizje", idling: "Në Vend", stopped: "I ndalur", offline: "Pa sinjal", stale: "Pozicion i vjetër", missing: "Pa pozicion", unknown: "Status i panjohur" };

export default function GpsPage() {
  const [vehicles, setVehicles] = useState([]);
  const [filter, setFilter] = useState("all");
  const [query, setQuery] = useState("");
  const [selectedId, setSelectedId] = useState(null);
  const [traffic, setTraffic] = useState(true);
  const [listOpen, setListOpen] = useState(false);
  const [error, setError] = useState("");
  const [mapError, setMapError] = useState(MAPS_KEY ? "" : "Shto GOOGLE_MAPS_API_KEY në konfigurimin lokal dhe rinis aplikacionin.");
  const [loading, setLoading] = useState(true);
  const [lastUpdated, setLastUpdated] = useState(null);
  const [mapReady, setMapReady] = useState(false);
  const mapElement = useRef(null);
  const map = useRef(null);
  const markers = useRef(new Map());
  const trafficLayer = useRef(null);
  const fitted = useRef(false);
  const previousListOpen = useRef(listOpen);

  useEffect(() => {
    let active = true;
    let pending = false;
    async function refresh() {
      if (pending || document.visibilityState === "hidden") return;
      pending = true;
      try {
        const result = await safefleetApi.vehicles();
        if (active) {
          setVehicles(Array.isArray(result) ? result : []);
          setLastUpdated(new Date());
          setError("");
        }
      } catch (cause) { if (active) setError(cause.message || "Nuk u morën të dhënat e automjeteve."); }
      finally { pending = false; if (active) setLoading(false); }
    }
    refresh();
    const timer = window.setInterval(refresh, POLL_INTERVAL);
    const onVisible = () => { if (document.visibilityState === "visible") refresh(); };
    document.addEventListener("visibilitychange", onVisible);
    return () => { active = false; window.clearInterval(timer); document.removeEventListener("visibilitychange", onVisible); };
  }, []);

  useEffect(() => {
    if (!MAPS_KEY) return;
    let active = true;
    const currentMarkers = markers.current;
    loadGoogleMaps().then((maps) => {
      if (!active || !mapElement.current) return;
      map.current = new maps.Map(mapElement.current, { center: { lat: 43.5, lng: 16 }, zoom: 5, mapTypeControl: false, streetViewControl: false, fullscreenControl: true, gestureHandling: "greedy" });
      map.current.addListener("click", () => { setSelectedId(null); setListOpen(false); });
      trafficLayer.current = new maps.TrafficLayer();
      trafficLayer.current.setMap(map.current);
      setMapReady(true);
    }).catch((cause) => { if (active) setMapError(cause.message); });
    return () => { active = false; currentMarkers.forEach((marker) => marker.setMap(null)); currentMarkers.clear(); trafficLayer.current?.setMap(null); map.current = null; };
  }, []);

  useEffect(() => { if (mapReady) trafficLayer.current?.setMap(traffic ? map.current : null); }, [mapReady, traffic]);

  const visible = useMemo(() => vehicles.filter((vehicle) => (filter === "all" || (filter === "offline" ? ["offline", "stale", "missing"].includes(vehicleState(vehicle)) : vehicleState(vehicle) === filter)) && `${vehicle.license_plate || ""} ${vehicle.vehicle_id}`.toLowerCase().includes(query.trim().toLowerCase())), [vehicles, filter, query]);
  const selected = vehicles.find((vehicle) => vehicle.vehicle_id === selectedId);
  const counts = Object.fromEntries(["all", "moving", "idling", "stopped", "offline"].map((state) => [state, state === "all" ? vehicles.length : vehicles.filter((vehicle) => state === "offline" ? ["offline", "stale", "missing"].includes(vehicleState(vehicle)) : vehicleState(vehicle) === state).length]));

  useEffect(() => {
    if (!mapReady || !map.current || previousListOpen.current === listOpen) return;
    previousListOpen.current = listOpen;
    const frame = requestAnimationFrame(() => {
      if (!map.current) return;
      const maps = window.google.maps;
      maps.event.trigger(map.current, "resize");
      if (selected && hasPosition(selected)) {
        map.current.panTo({ lat: selected.current_info.lat, lng: selected.current_info.lng });
        return;
      }
      const bounds = new maps.LatLngBounds();
      visible.forEach((vehicle) => {
        if (hasPosition(vehicle)) bounds.extend({ lat: vehicle.current_info.lat, lng: vehicle.current_info.lng });
      });
      if (!bounds.isEmpty()) map.current.fitBounds(bounds, 60);
    });
    return () => cancelAnimationFrame(frame);
  }, [listOpen, mapReady, selected, visible]);

  useEffect(() => {
    if (!mapReady || !map.current || !selected || !hasPosition(selected) || !visible.some((vehicle) => vehicle.vehicle_id === selectedId)) return;
    const maps = window.google.maps;
    const overlay = new maps.OverlayView();
    const content = popupContent(selected, () => setSelectedId(null));
    overlay.onAdd = () => { overlay.getPanes().floatPane.appendChild(content); maps.OverlayView.preventMapHitsAndGesturesFrom(content); };
    overlay.draw = () => {
      const point = overlay.getProjection()?.fromLatLngToDivPixel(new maps.LatLng(selected.current_info.lat, selected.current_info.lng));
      if (!point || !map.current) return;
      const mapWidth = map.current.getDiv().clientWidth;
      const mapHeight = map.current.getDiv().clientHeight;
      const margin = 10;
      content.style.maxWidth = `${Math.max(0, mapWidth - margin * 2)}px`;
      const width = content.offsetWidth;
      const height = content.offsetHeight;
      const spaceBelow = mapHeight - point.y - 30;
      const spaceAbove = point.y - 50;
      const showAbove = spaceBelow < height + margin && spaceAbove > spaceBelow;
      const preferredTop = showAbove ? point.y - 50 - height : point.y + 30;
      const top = Math.min(Math.max(preferredTop, margin), Math.max(margin, mapHeight - height - margin));
      const left = Math.min(Math.max(point.x, width / 2 + margin), Math.max(width / 2 + margin, mapWidth - width / 2 - margin));
      content.style.left = `${left}px`;
      content.style.top = `${top}px`;
    };
    overlay.onRemove = () => content.remove();
    overlay.setMap(map.current);
    return () => overlay.setMap(null);
  }, [selected, selectedId, visible, mapReady]);

  useEffect(() => {
    if (selectedId == null) return;
    const dismiss = (event) => {
      if (event.target.closest?.(".bt-gps-vehicle-popup, .bt-gps-vehicle")) return;
      setSelectedId(null);
    };
    const escape = (event) => { if (event.key === "Escape") setSelectedId(null); };
    document.addEventListener("pointerdown", dismiss);
    document.addEventListener("keydown", escape);
    return () => { document.removeEventListener("pointerdown", dismiss); document.removeEventListener("keydown", escape); };
  }, [selectedId]);

  useEffect(() => {
    if (!mapReady || !map.current) return;
    const maps = window.google.maps;
    const activeIds = new Set();
    const bounds = new maps.LatLngBounds();
    visible.forEach((vehicle) => {
      if (!hasPosition(vehicle)) return;
      const id = vehicle.vehicle_id;
      activeIds.add(id);
      const position = { lat: vehicle.current_info.lat, lng: vehicle.current_info.lng };
      bounds.extend(position);
      let marker = markers.current.get(id);
      if (!marker) {
        marker = new maps.Marker({ map: map.current, position, title: vehicle.license_plate || `Automjeti ${id}` });
        marker.addListener("click", () => { setSelectedId((current) => current === id ? null : id); setListOpen(false); });
        markers.current.set(id, marker);
      }
      marker.setPosition(position);
      marker.setIcon(busIcon(markerColors[vehicleState(vehicle)] || markerColors.unknown, maps, selectedId === id));
      marker.setLabel({ text: vehicle.license_plate || `#${id}`, className: "bt-gps-marker-label" });
      marker.setZIndex(selectedId === id ? 10 : 1);
    });
    markers.current.forEach((marker, id) => { if (!activeIds.has(id)) { marker.setMap(null); markers.current.delete(id); } });
    if (!fitted.current && !bounds.isEmpty()) { map.current.fitBounds(bounds, 70); fitted.current = true; }
  }, [visible, selectedId, mapReady]);

  function focusVehicle(vehicle) {
    setSelectedId(vehicle.vehicle_id);
    if (hasPosition(vehicle) && map.current) {
      map.current.panTo({ lat: vehicle.current_info.lat, lng: vehicle.current_info.lng });
      if (map.current.getZoom() < 9) map.current.setZoom(9);
    }
  }
  function fitAll() {
    const bounds = new window.google.maps.LatLngBounds();
    visible.forEach((vehicle) => { if (hasPosition(vehicle)) bounds.extend({ lat: vehicle.current_info.lat, lng: vehicle.current_info.lng }); });
    if (!bounds.isEmpty()) map.current.fitBounds(bounds, 70);
  }

  return <div className="bt-page bt-gps-page">
    <header className="bt-gps-header"><div><span className="bt-eyebrow">BASHKIM TOURS / GPS</span><h1>Flota në hartë</h1><p>Vendndodhja e automjeteve nga SafeFleet.</p></div><span className="bt-gps-sync"><span /> {lastUpdated ? `Përditësuar ${lastUpdated.toLocaleTimeString("sq-AL")}` : "Duke u lidhur…"}</span></header>
    {error && <div className="bt-gps-alert" role="alert"><WifiOff size={18}/>{error} {lastUpdated && "Po shfaqen të dhënat e fundit të marra."}</div>}
    <div className="bt-gps-stats" aria-label="Përmbledhje e automjeteve">{Object.entries(counts).map(([key, count]) => <button key={key} type="button" className={`bt-gps-stat ${filter === key ? "active" : ""}`} onClick={() => setFilter(key)} aria-pressed={filter === key}><span className={`bt-gps-stat-icon ${key}`}>{key === "offline" ? <WifiOff size={19}/> : key === "all" ? <BusFront size={19}/> : <span className="bt-gps-status-dot"/>}</span><span><small>{stateLabels[key]}</small><strong>{count}</strong></span></button>)}</div>
    <section className={`bt-gps-workspace ${listOpen ? "list-open" : "list-closed"}`} aria-label="Pamja e flotës"><aside id="bt-gps-vehicle-list" className="bt-gps-list-panel" aria-hidden={!listOpen}><div className="bt-gps-panel-head"><strong>FLOTA</strong><button type="button" className="bt-gps-icon-button" onClick={() => setListOpen(false)} aria-label="Mbyll listën"><PanelLeftClose size={18}/></button></div><label className="bt-gps-search"><Search size={18}/><input value={query} onChange={(event) => setQuery(event.target.value)} placeholder="Kërko targë ose ID" aria-label="Kërko automjet" /></label><div className="bt-gps-list-caption"><span>{stateLabels[filter]}</span><span>{visible.length} automjete</span></div><div className="bt-gps-vehicle-list">{loading ? <div className="bt-gps-no-results">Duke ngarkuar automjetet…</div> : visible.length ? visible.map((vehicle) => <button key={vehicle.vehicle_id} type="button" className={`bt-gps-vehicle ${selectedId === vehicle.vehicle_id ? "selected" : ""}`} onClick={() => focusVehicle(vehicle)}><span className={`bt-gps-vehicle-symbol ${vehicleState(vehicle)}`}><BusFront size={21}/></span><span className="bt-gps-vehicle-copy"><strong>{vehicle.license_plate || `Automjeti ${vehicle.vehicle_id}`}</strong><span><MapPin size={13}/>{!hasPosition(vehicle) ? "Pa koordinata" : `${vehicle.current_info.lat.toFixed(4)}, ${vehicle.current_info.lng.toFixed(4)}`}</span><small>{vehicle.current_info?.moment ? `Raportuar ${timeLabel(vehicle.current_info.moment)}` : `ID ${vehicle.vehicle_id}`}</small></span><span className="bt-gps-vehicle-meta"><i className={`bt-gps-status-dot ${vehicleState(vehicle)}`}/><small>{vehicleLabels[vehicleState(vehicle)] || "—"}</small></span></button>) : <div className="bt-gps-no-results">Nuk u gjet asnjë automjet.</div>}</div><div className="bt-gps-list-footer"><RefreshCw size={15}/> Përditësim automatik çdo 10 sekonda</div></aside>
    <div className="bt-gps-map-panel"><div className="bt-gps-map-toolbar"><span className="bt-gps-map-badge"><MapPin size={15}/> Harta e flotës</span><div className="bt-gps-map-toolbar-right"><button type="button" className={`bt-gps-tool ${traffic ? "on" : ""}`} onClick={() => setTraffic((value) => !value)} aria-pressed={traffic}><Layers3 size={17}/> Trafiku <span>{traffic ? "Aktiv" : "Joaktiv"}</span></button><button type="button" className="bt-gps-tool" onClick={fitAll} disabled={!mapReady}><LocateFixed size={17}/> Shfaq të gjitha</button></div></div><div className="bt-gps-map bt-gps-google-map"><button type="button" className="bt-gps-list-map-toggle" onClick={() => setListOpen((open) => !open)} aria-controls="bt-gps-vehicle-list" aria-expanded={listOpen} aria-label={listOpen ? "Mbyll listën e automjeteve" : "Hap listën e automjeteve"} title={listOpen ? "Mbyll listën" : "Hap listën"}>{listOpen ? <PanelLeftClose size={18}/> : <PanelLeftOpen size={18}/>}</button><div ref={mapElement} className="bt-gps-map-canvas" aria-label="Google Maps me pozicionet e automjeteve" onPointerDownCapture={() => { if (listOpen) setListOpen(false); }}/>{mapError && <div className="bt-gps-map-error" role="alert">{mapError}</div>}</div></div></section>
  </div>;
}
