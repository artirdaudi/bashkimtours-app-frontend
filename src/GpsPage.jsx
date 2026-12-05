import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { useNavigate } from "react-router-dom";
import { BusFront, Expand, Layers3, LocateFixed, MapPin, Minimize, PanelLeftClose, PanelLeftOpen, RefreshCw, Search, WifiOff } from "lucide-react";
import { safefleetApi } from "./api";
import CharterReferencePicker from "./CharterReferencePicker";
import GpsDateTimePicker from "./GpsDateTimePicker";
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
  if (info.status === -1) return "offline";
  const positionTime = Date.parse(info.moment || "");
  if (!Number.isFinite(positionTime) || Date.now() - positionTime > 30 * 60_000) return "stale";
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

function popupSection(title) {
  const section = document.createElement("section");
  section.className = "bt-gps-popup-section";
  const heading = document.createElement("h3");
  heading.textContent = title;
  section.appendChild(heading);
  return section;
}

function gpsSignal(pdop) {
  if (pdop == null || !Number.isFinite(Number(pdop))) return { text: "—", grade: "unknown" };
  const value = Number(pdop);
  if (value <= 2) return { text: `I fortë · PDOP ${value}`, grade: "good" };
  if (value <= 5) return { text: `Mesatar · PDOP ${value}`, grade: "fair" };
  return { text: `I dobët · PDOP ${value}`, grade: "weak" };
}

function popupContent(vehicle, address, onClose, navigate) {
  const info = vehicle.current_info || {};
  const state = vehicleState(vehicle);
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
  status.className = `bt-gps-popup-status ${state}`;
  status.textContent = vehicleLabels[state];
  const statusSection = popupSection("STATUS");
  if (state === "offline" || state === "stale") statusSection.append(popupField("Offline since", timeLabel(info.last_sync || info.moment)));
  else if (state === "stopped") statusSection.append(popupField("Engine off since", timeLabel(info.engine_since)));
  else if (state === "moving" || state === "idling") statusSection.append(popupField("Engine on since", timeLabel(info.engine_since)));
  if (state !== "offline" && state !== "stale") statusSection.append(popupField("Momenti", timeLabel(info.moment)));
  statusSection.append(popupField("Shpejtësia", info.speed == null ? "—" : `${info.speed} km/h`));
  statusSection.append(popupField("Modeli", ""));

  const locationSection = popupSection("LOKACIONI");
  locationSection.append(popupField("Adresa", address));
  const coordinateRow = popupField("Koordinatat", hasPosition(vehicle) ? `${info.lat.toFixed(5)}, ${info.lng.toFixed(5)}` : "—");
  coordinateRow.classList.add("bt-gps-popup-coordinates");
  if (hasPosition(vehicle)) {
    const streetView = document.createElement("a");
    streetView.href = `https://www.google.com/maps/@?api=1&map_action=pano&viewpoint=${encodeURIComponent(`${info.lat},${info.lng}`)}`;
    streetView.target = "_blank";
    streetView.rel = "noopener noreferrer";
    streetView.textContent = "Street View";
    coordinateRow.appendChild(streetView);
  }
  locationSection.append(coordinateRow, popupField("GPS satellites", info.satellites));
  const signal = gpsSignal(info.pdop);
  const signalRow = popupField("GPS signal", signal.text);
  signalRow.classList.add(`bt-gps-signal-${signal.grade}`);
  locationSection.append(signalRow);

  const actions = document.createElement("nav");
  actions.className = "bt-gps-popup-actions";
  const plate = vehicle.license_plate || "";
  const busLink = document.createElement("a");
  busLink.href = `/autobusat?plate=${encodeURIComponent(plate)}&profile=1`;
  busLink.addEventListener("click", (event) => { event.preventDefault(); navigate(busLink.getAttribute("href")); });
  busLink.title = "Hap profilin e autobusit";
  busLink.setAttribute("aria-label", "Hap profilin e autobusit");
  busLink.innerHTML = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M4 6 2 7"/><path d="M10 6h4"/><path d="m22 7-2-1"/><rect width="16" height="16" x="4" y="3" rx="2"/><path d="M4 11h16"/><path d="M8 15h.01"/><path d="M16 15h.01"/><path d="M6 19v2"/><path d="M18 21v-2"/></svg>';
  const fuelLink = document.createElement("a");
  fuelLink.href = `/fuel/reports?plate=${encodeURIComponent(plate)}`;
  fuelLink.addEventListener("click", (event) => { event.preventDefault(); navigate(fuelLink.getAttribute("href")); });
  fuelLink.title = "Hap raportin e naftës për këtë autobus";
  fuelLink.setAttribute("aria-label", "Hap raportin e naftës për këtë autobus");
  fuelLink.innerHTML = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M14 13h2a2 2 0 0 1 2 2v2a2 2 0 0 0 4 0v-6.998a2 2 0 0 0-.59-1.42L18 5"/><path d="M14 21V5a2 2 0 0 0-2-2H5a2 2 0 0 0-2 2v16"/><path d="M2 21h13"/><path d="M3 9h11"/></svg>';
  actions.append(busLink, fuelLink);
  root.append(header, status, statusSection, locationSection, actions);
  root.addEventListener("click", (event) => event.stopPropagation());
  return root;
}

const stateLabels = { all: "Të gjitha", moving: "Në lëvizje", idling: "Në Vend", stopped: "Të ndalura", offline: "Pa sinjal", stale: "Pozicion i vjetër", missing: "Pa pozicion", unknown: "Status i panjohur" };
const vehicleLabels = { moving: "Në lëvizje", idling: "Në Vend", stopped: "I ndalur", offline: "Pa sinjal", stale: "Pozicion i vjetër", missing: "Pa pozicion", unknown: "Status i panjohur" };

function localDateTime(date) {
  const local = new Date(date.getTime() - date.getTimezoneOffset() * 60_000);
  return local.toISOString().slice(0, 16);
}

function trajectoryPin(kind, maps) {
  const colors = { start: "#299e66", stop: "#d36859", maximum: "#073878" };
  const symbols = { start: '<path d="m13 10 9 6-9 6z" fill="white"/>', stop: '<rect x="12" y="12" width="8" height="8" rx="1" fill="white"/>', maximum: '<path d="M10 20a7 7 0 1 1 12 0M16 17l4-4" fill="none" stroke="white" stroke-width="2" stroke-linecap="round"/><circle cx="16" cy="17" r="1.5" fill="white"/>' };
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="32" height="40" viewBox="0 0 32 40"><path d="M16 1C7.7 1 1 7.7 1 16c0 10 15 23 15 23s15-13 15-23C31 7.7 24.3 1 16 1Z" fill="${colors[kind]}" stroke="white" stroke-width="2"/>${symbols[kind]}</svg>`;
  return { url: `data:image/svg+xml;charset=UTF-8,${encodeURIComponent(svg)}`, scaledSize: new maps.Size(32, 40), anchor: new maps.Point(16, 39) };
}

function trajectoryDetail(title, point, showSpeed = false) {
  const card = document.createElement("div");
  card.className = "bt-gps-trajectory-card";
  const heading = document.createElement("strong");
  heading.textContent = title;
  card.appendChild(heading);
  const rows = [["Momenti", timeLabel(point.moment)], ["Koordinatat", `${point.lat.toFixed(5)}, ${point.lng.toFixed(5)}`], ["Lokacioni", "Duke kërkuar…"]];
  if (showSpeed || point.speed != null) rows.splice(1, 0, ["Shpejtësia", point.speed == null ? "—" : `${point.speed} km/h`]);
  rows.forEach(([label, value]) => {
    const row = document.createElement("div");
    const caption = document.createElement("small");
    const content = document.createElement("span");
    caption.textContent = label;
    content.textContent = value;
    if (label === "Lokacioni") content.className = "bt-gps-trajectory-address";
    row.append(caption, content);
    card.appendChild(row);
  });
  const streetView = document.createElement("a");
  streetView.href = `https://www.google.com/maps/@?api=1&map_action=pano&viewpoint=${encodeURIComponent(`${point.lat},${point.lng}`)}`;
  streetView.target = "_blank";
  streetView.rel = "noopener noreferrer";
  streetView.textContent = "Street View";
  card.appendChild(streetView);
  return card;
}

function TrajectoryTab({ vehicles }) {
  const [vehicleId, setVehicleId] = useState("");
  const [start, setStart] = useState(() => `${localDateTime(new Date()).slice(0, 10)}T00:00`);
  const [stop, setStop] = useState(() => `${localDateTime(new Date()).slice(0, 10)}T23:59`);
  const [presences, setPresences] = useState(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");
  const [mapError, setMapError] = useState(MAPS_KEY ? "" : "Shto GOOGLE_MAPS_API_KEY në konfigurimin lokal dhe rinis aplikacionin.");
  const [mapReady, setMapReady] = useState(false);
  const mapElement = useRef(null);
  const map = useRef(null);
  const overlays = useRef([]);
  const trajectoryAddresses = useRef(new Map());
  const requestId = useRef(0);
  const vehicleOptions = useMemo(() => vehicles.map((vehicle) => ({ id: String(vehicle.vehicle_id), label: vehicle.license_plate || "Pa targë" })), [vehicles]);
  const selectedVehicle = vehicleOptions.find((option) => option.id === vehicleId);
  const searchVehicles = useCallback((query) => vehicleOptions.filter((option) => option.label.toLocaleLowerCase("sq-AL").includes(query.toLocaleLowerCase("sq-AL"))), [vehicleOptions]);

  useEffect(() => {
    if (!MAPS_KEY) return;
    let active = true;
    loadGoogleMaps().then((maps) => {
      if (!active || !mapElement.current) return;
      map.current = new maps.Map(mapElement.current, { center: { lat: 41.8, lng: 21.7 }, zoom: 7, mapTypeControl: false, streetViewControl: false });
      setMapReady(true);
    }).catch((cause) => { if (active) setMapError(cause.message); });
    return () => { active = false; overlays.current.forEach((overlay) => overlay.setMap(null)); overlays.current = []; map.current = null; };
  }, []);

  useEffect(() => {
    if (!mapReady || !map.current || presences === null) return;
    overlays.current.forEach((overlay) => overlay.setMap(null));
    overlays.current = [];
    const maps = window.google.maps;
    const points = presences.filter((point) => Number.isFinite(point.lat) && Number.isFinite(point.lng) && Math.abs(point.lat) <= 90 && Math.abs(point.lng) <= 180).sort((a, b) => Date.parse(a.moment) - Date.parse(b.moment));
    if (!points.length) return;
    const path = points.map(({ lat, lng }) => ({ lat, lng }));
    const line = new maps.Polyline({ map: map.current, path, strokeColor: "#073878", strokeOpacity: 0.92, strokeWeight: 5, zIndex: 1 });
    const hitLine = new maps.Polyline({ map: map.current, path, strokeColor: "#073878", strokeOpacity: 0.01, strokeWeight: 22, zIndex: 2 });
    const hoverPoint = new maps.Marker({ map: null, clickable: false, icon: { path: maps.SymbolPath.CIRCLE, scale: 6, fillColor: "#073878", fillOpacity: 1, strokeColor: "#fff", strokeWeight: 2 }, zIndex: 4 });
    const hoverBubble = document.createElement("div");
    hoverBubble.className = "bt-gps-speed-bubble";
    const hoverOverlay = new maps.OverlayView();
    let hoveredPoint = null;
    hoverOverlay.onAdd = () => hoverOverlay.getPanes().floatPane.appendChild(hoverBubble);
    hoverOverlay.draw = () => {
      if (!hoveredPoint) { hoverBubble.style.display = "none"; return; }
      const pixel = hoverOverlay.getProjection()?.fromLatLngToDivPixel(new maps.LatLng(hoveredPoint.lat, hoveredPoint.lng));
      if (!pixel) return;
      hoverBubble.style.display = "block";
      hoverBubble.style.left = `${pixel.x}px`;
      hoverBubble.style.top = `${pixel.y}px`;
    };
    hoverOverlay.onRemove = () => hoverBubble.remove();
    hoverOverlay.setMap(map.current);
    const detailInfo = new maps.InfoWindow({ maxWidth: 260 });
    const geocoder = new maps.Geocoder();
    const nearestPoint = (event) => {
      if (!event.latLng) return null;
      const latitude = event.latLng.lat();
      const longitude = event.latLng.lng();
      const longitudeScale = Math.cos(latitude * Math.PI / 180);
      let nearest = points[0];
      let distance = Infinity;
      points.forEach((point) => {
        const deltaLat = point.lat - latitude;
        const deltaLng = (point.lng - longitude) * longitudeScale;
        const candidate = deltaLat * deltaLat + deltaLng * deltaLng;
        if (candidate < distance) { nearest = point; distance = candidate; }
      });
      return nearest;
    };
    const showDetails = (point, title, anchor) => {
      const card = trajectoryDetail(title, point, true);
      const address = card.querySelector(".bt-gps-trajectory-address");
      const key = `${point.lat.toFixed(5)},${point.lng.toFixed(5)}`;
      const cached = trajectoryAddresses.current.get(key);
      if (cached) address.textContent = cached;
      else geocoder.geocode({ location: { lat: point.lat, lng: point.lng } }).then(({ results }) => {
        const text = results[0]?.formatted_address || "Lokacioni nuk u gjet";
        trajectoryAddresses.current.set(key, text);
        if (detailInfo.getContent() === card) address.textContent = text;
      }).catch(() => { if (detailInfo.getContent() === card) address.textContent = "Lokacioni nuk është i disponueshëm"; });
      detailInfo.setContent(card);
      if (anchor) detailInfo.open({ map: map.current, anchor });
      else { detailInfo.setPosition({ lat: point.lat, lng: point.lng }); detailInfo.open({ map: map.current }); }
    };
    const showNearest = (event) => {
      const nearest = nearestPoint(event);
      if (!nearest) return;
      hoveredPoint = nearest;
      hoverBubble.textContent = nearest.speed == null ? "Shpejtësia —" : `${Math.round(nearest.speed)} km/h`;
      hoverOverlay.draw();
      hoverPoint.setPosition({ lat: nearest.lat, lng: nearest.lng });
      hoverPoint.setMap(map.current);
    };
    hitLine.addListener("mousemove", showNearest);
    hitLine.addListener("mouseout", () => { hoveredPoint = null; hoverOverlay.draw(); hoverPoint.setMap(null); });
    hitLine.addListener("click", (event) => { const point = nearestPoint(event); if (point) showDetails(point, "Pozicioni"); });
    const makeMarker = (point, title, kind) => {
      const marker = new maps.Marker({ map: map.current, position: { lat: point.lat, lng: point.lng }, icon: trajectoryPin(kind, maps), title: `${title} · ${timeLabel(point.moment)}`, zIndex: 5 });
      marker.addListener("click", () => showDetails(point, title, marker));
      return marker;
    };
    const first = makeMarker(points[0], "Pika fillestare", "start");
    const last = points.length > 1 ? makeMarker(points[points.length - 1], "Pika e ndalimit", "stop") : null;
    const fastest = points.reduce((best, point) => Number.isFinite(point.speed) && (!best || point.speed > best.speed) ? point : best, null);
    const maximum = fastest ? makeMarker(fastest, "Shpejtësia maksimale", "maximum") : null;
    overlays.current = [line, hitLine, hoverPoint, hoverOverlay, first, last, maximum].filter(Boolean);
    const bounds = new maps.LatLngBounds();
    path.forEach((position) => bounds.extend(position));
    map.current.fitBounds(bounds, 50);
    if (path.length === 1) map.current.setZoom(15);
    return () => { detailInfo.close(); [line, hitLine, first, last, maximum].filter(Boolean).forEach((overlay) => maps.event.clearInstanceListeners(overlay)); };
  }, [presences, mapReady]);

  async function searchPresences(event) {
    event.preventDefault();
    const from = new Date(start);
    const to = new Date(stop);
    if (!vehicleId || !Number.isFinite(from.getTime()) || !Number.isFinite(to.getTime()) || to <= from || to - from >= 7 * 86400_000) {
      setError("Zgjidh automjetin dhe një interval pozitiv më të shkurtër se 7 ditë.");
      return;
    }
    const currentRequest = ++requestId.current;
    setLoading(true);
    setError("");
    setPresences(null);
    try {
      const result = await safefleetApi.presences(vehicleId, { start: from.toISOString(), stop: to.toISOString() });
      if (currentRequest === requestId.current) setPresences(Array.isArray(result) ? result : []);
    } catch (cause) {
      if (currentRequest === requestId.current) setError(cause.message || "Trajektorja nuk mund të merret.");
    } finally {
      if (currentRequest === requestId.current) setLoading(false);
    }
  }

  return <section className="bt-gps-trajectory" aria-label="Kërkimi i trajektores">
    <form className="bt-gps-trajectory-form" onSubmit={searchPresences}>
      <div className="bt-gps-vehicle-picker"><span className="bt-gps-filter-label">Automjeti</span><CharterReferencePicker label="Automjeti" value={vehicleId} selectedLabel={selectedVehicle?.label || ""} placeholder="Kërko targën" searchOptions={searchVehicles} onSelect={(option) => setVehicleId(option?.id || "")} required /></div>
      <GpsDateTimePicker label="Prej" value={start} onChange={setStart} />
      <GpsDateTimePicker label="Deri" value={stop} onChange={setStop} />
      <button type="submit" disabled={loading}>{loading ? "Duke kërkuar…" : "Shfaq trajektoren"}</button>
    </form>
    {error && <div className="bt-gps-alert" role="alert">{error}</div>}
    <div className="bt-gps-trajectory-map"><div ref={mapElement} className="bt-gps-map-canvas" aria-label="Harta e trajektores" />{mapError && <div className="bt-gps-map-error" role="alert">{mapError}</div>}</div>
    {presences !== null && <div className="bt-gps-trajectory-results"><h2>{presences.length} pozicione të regjistruara</h2>{presences.length === 0 ? <p>Nuk ka pozicione për këtë interval.</p> : <div className="bt-gps-trajectory-list">{presences.map((point, index) => <div key={point.presence_id || index}><strong>{timeLabel(point.moment)}</strong><span>{point.lat.toFixed(5)}, {point.lng.toFixed(5)}</span><span>{point.speed == null ? "—" : `${point.speed} km/h`}</span></div>)}</div>}</div>}
  </section>;
}

export default function GpsPage({ trajectory = false }) {
  const navigate = useNavigate();
  const [vehicles, setVehicles] = useState([]);
  const [filter, setFilter] = useState("all");
  const [query, setQuery] = useState("");
  const [selectedId, setSelectedId] = useState(null);
  const [selectedDetail, setSelectedDetail] = useState(null);
  const [selectedAddress, setSelectedAddress] = useState(null);
  const addressCache = useRef(new Map());
  const addressLookupVehicle = useRef(null);
  const [traffic, setTraffic] = useState(true);
  const [listOpen, setListOpen] = useState(false);
  const [mapFullscreen, setMapFullscreen] = useState(false);
  const [error, setError] = useState("");
  const [mapError, setMapError] = useState(MAPS_KEY ? "" : "Shto GOOGLE_MAPS_API_KEY në konfigurimin lokal dhe rinis aplikacionin.");
  const [loading, setLoading] = useState(true);
  const [lastUpdated, setLastUpdated] = useState(null);
  const [mapReady, setMapReady] = useState(false);
  const mapElement = useRef(null);
  const popupLayer = useRef(null);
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

  useEffect(() => {
    if (!mapReady || !map.current) return;
    const frame = requestAnimationFrame(() => window.google.maps.event.trigger(map.current, "resize"));
    return () => cancelAnimationFrame(frame);
  }, [mapFullscreen, mapReady]);

  useEffect(() => {
    if (!mapFullscreen) return;
    const onEscape = (event) => { if (event.key === "Escape") setMapFullscreen(false); };
    document.addEventListener("keydown", onEscape);
    return () => document.removeEventListener("keydown", onEscape);
  }, [mapFullscreen]);

  const visible = useMemo(() => vehicles.filter((vehicle) => (filter === "all" || (filter === "offline" ? ["offline", "stale", "missing"].includes(vehicleState(vehicle)) : vehicleState(vehicle) === filter)) && `${vehicle.license_plate || ""} ${vehicle.vehicle_id}`.toLowerCase().includes(query.trim().toLowerCase())), [vehicles, filter, query]);
  const selected = vehicles.find((vehicle) => vehicle.vehicle_id === selectedId);
  const selectedSatellites = selected?.current_info?.satellites;
  const selectedPdop = selected?.current_info?.pdop;
  const selectedLat = selected?.current_info?.lat;
  const selectedLng = selected?.current_info?.lng;
  const popupVehicle = useMemo(() => selected && selectedDetail?.vehicle_id === selectedId ? {
    ...selected,
    current_info: {
      ...selected.current_info,
      satellites: selectedSatellites ?? selectedDetail.current_info?.satellites,
      pdop: selectedPdop ?? selectedDetail.current_info?.pdop,
    },
  } : selected, [selected, selectedDetail, selectedId, selectedSatellites, selectedPdop]);
  const counts = Object.fromEntries(["all", "moving", "idling", "stopped", "offline"].map((state) => [state, state === "all" ? vehicles.length : vehicles.filter((vehicle) => state === "offline" ? ["offline", "stale", "missing"].includes(vehicleState(vehicle)) : vehicleState(vehicle) === state).length]));

  useEffect(() => {
    if (selectedId == null || (selectedSatellites != null && selectedPdop != null)) return;
    let active = true;
    safefleetApi.vehicle(selectedId).then((detail) => { if (active) setSelectedDetail(detail); }).catch(() => {});
    return () => { active = false; };
  }, [selectedId, selectedSatellites, selectedPdop]);

  useEffect(() => {
    if (selectedId == null) { addressLookupVehicle.current = null; return; }
    if (!mapReady || !Number.isFinite(selectedLat) || !Number.isFinite(selectedLng) || addressLookupVehicle.current === selectedId) return;
    addressLookupVehicle.current = selectedId;
    const cacheKey = `${selectedLat.toFixed(5)},${selectedLng.toFixed(5)}`;
    const cached = addressCache.current.get(cacheKey);
    if (cached) {
      setSelectedAddress({ id: selectedId, key: cacheKey, text: cached });
      return;
    }
    const geocoder = new window.google.maps.Geocoder();
    geocoder.geocode({ location: { lat: selectedLat, lng: selectedLng } })
      .then(({ results }) => {
        if (addressLookupVehicle.current !== selectedId) return;
        const text = results[0]?.formatted_address || "Adresa nuk u gjet";
        addressCache.current.set(cacheKey, text);
        setSelectedAddress({ id: selectedId, key: cacheKey, text });
      })
      .catch(() => { if (addressLookupVehicle.current === selectedId) setSelectedAddress({ id: selectedId, key: cacheKey, text: "Adresa nuk është e disponueshme" }); });
  }, [mapReady, selectedId, selectedLat, selectedLng]);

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
    if (!mapReady || !map.current || !popupVehicle || !hasPosition(popupVehicle) || !visible.some((vehicle) => vehicle.vehicle_id === selectedId)) return;
    const maps = window.google.maps;
    const overlay = new maps.OverlayView();
    const address = selectedAddress?.id === selectedId ? selectedAddress.text : "Duke kërkuar adresën…";
    const content = popupContent(popupVehicle, address, () => setSelectedId(null), navigate);
    const projectionAnchor = document.createElement("span");
    overlay.onAdd = () => {
      overlay.getPanes().floatPane.appendChild(projectionAnchor);
      popupLayer.current?.appendChild(content);
    };
    overlay.draw = () => {
      const point = overlay.getProjection()?.fromLatLngToContainerPixel(new maps.LatLng(popupVehicle.current_info.lat, popupVehicle.current_info.lng));
      if (!point || !map.current) return;
      const mapWidth = map.current.getDiv().clientWidth;
      const mapHeight = map.current.getDiv().clientHeight;
      const margin = 10;
      content.style.maxWidth = `${Math.max(0, mapWidth - margin * 2)}px`;
      content.style.maxHeight = `${Math.max(0, mapHeight - margin * 2)}px`;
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
    overlay.onRemove = () => { content.remove(); projectionAnchor.remove(); };
    overlay.setMap(map.current);
    return () => overlay.setMap(null);
  }, [popupVehicle, selectedId, selectedAddress, visible, mapReady, navigate]);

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
      if (map.current.getZoom() < 13) map.current.setZoom(13);
    }
  }
  function fitAll() {
    const bounds = new window.google.maps.LatLngBounds();
    visible.forEach((vehicle) => { if (hasPosition(vehicle)) bounds.extend({ lat: vehicle.current_info.lat, lng: vehicle.current_info.lng }); });
    if (!bounds.isEmpty()) map.current.fitBounds(bounds, 70);
  }

  if (trajectory) return <div className="bt-page bt-gps-page"><header className="bt-gps-header"><div><span className="bt-eyebrow">BASHKIM TOURS / GPS</span><h1>Trajektorja</h1><p>Historiku i pozicioneve të automjetit.</p></div></header><TrajectoryTab vehicles={vehicles} /></div>;

  return <div className={`bt-page bt-gps-page ${mapFullscreen ? "is-fullscreen" : ""}`}>
    <header className="bt-gps-header"><div><span className="bt-eyebrow">BASHKIM TOURS / GPS</span><h1>Pozicionet</h1><p>Vendndodhja e automjeteve nga SafeFleet.</p></div><span className="bt-gps-sync"><span /> {lastUpdated ? `Përditësuar ${lastUpdated.toLocaleTimeString("sq-AL")}` : "Duke u lidhur…"}</span></header>
    {error && <div className="bt-gps-alert" role="alert"><WifiOff size={18}/>{error} {lastUpdated && "Po shfaqen të dhënat e fundit të marra."}</div>}
    <div className="bt-gps-stats" aria-label="Përmbledhje e automjeteve">{Object.entries(counts).map(([key, count]) => <button key={key} type="button" className={`bt-gps-stat ${filter === key ? "active" : ""}`} onClick={() => setFilter(key)} aria-pressed={filter === key}><span className={`bt-gps-stat-icon ${key}`}>{key === "offline" ? <WifiOff size={19}/> : key === "all" ? <BusFront size={19}/> : <span className="bt-gps-status-dot"/>}</span><span><small>{stateLabels[key]}</small><strong>{count}</strong></span></button>)}</div>
    <section className={`bt-gps-workspace ${listOpen ? "list-open" : "list-closed"}`} aria-label="Pamja e flotës"><aside id="bt-gps-vehicle-list" className="bt-gps-list-panel" aria-hidden={!listOpen}><div className="bt-gps-panel-head"><strong>FLOTA</strong><button type="button" className="bt-gps-icon-button" onClick={() => setListOpen(false)} aria-label="Mbyll listën"><PanelLeftClose size={18}/></button></div><label className="bt-gps-search"><Search size={18}/><input value={query} onChange={(event) => setQuery(event.target.value)} placeholder="Kërko targë ose ID" aria-label="Kërko automjet" /></label><div className="bt-gps-list-caption"><span>{stateLabels[filter]}</span><span>{visible.length} automjete</span></div><div className="bt-gps-vehicle-list">{loading ? <div className="bt-gps-no-results">Duke ngarkuar automjetet…</div> : visible.length ? visible.map((vehicle) => <button key={vehicle.vehicle_id} type="button" className={`bt-gps-vehicle ${selectedId === vehicle.vehicle_id ? "selected" : ""}`} onClick={() => focusVehicle(vehicle)}><span className={`bt-gps-vehicle-symbol ${vehicleState(vehicle)}`}><BusFront size={21}/></span><span className="bt-gps-vehicle-copy"><strong>{vehicle.license_plate || `Automjeti ${vehicle.vehicle_id}`}</strong><span><MapPin size={13}/>{!hasPosition(vehicle) ? "Pa koordinata" : `${vehicle.current_info.lat.toFixed(4)}, ${vehicle.current_info.lng.toFixed(4)}`}</span><small>{vehicle.current_info?.moment ? `Raportuar ${timeLabel(vehicle.current_info.moment)}` : `ID ${vehicle.vehicle_id}`}</small></span><span className="bt-gps-vehicle-meta"><i className={`bt-gps-status-dot ${vehicleState(vehicle)}`}/><small>{vehicleLabels[vehicleState(vehicle)] || "—"}</small></span></button>) : <div className="bt-gps-no-results">Nuk u gjet asnjë automjet.</div>}</div><div className="bt-gps-list-footer"><RefreshCw size={15}/> Përditësim automatik çdo 10 sekonda</div></aside>
    <div className="bt-gps-map-panel"><div className="bt-gps-map-toolbar"><span className="bt-gps-map-badge"><MapPin size={15}/> Harta e flotës</span><div className="bt-gps-map-toolbar-right"><button type="button" className={`bt-gps-tool ${traffic ? "on" : ""}`} onClick={() => setTraffic((value) => !value)} aria-pressed={traffic}><Layers3 size={17}/> Trafiku <span>{traffic ? "Aktiv" : "Joaktiv"}</span></button><button type="button" className="bt-gps-tool" onClick={fitAll} disabled={!mapReady}><LocateFixed size={17}/> Shfaq të gjitha</button><button type="button" className="bt-gps-tool bt-gps-pwa-fullscreen" onClick={() => { setListOpen(false); setMapFullscreen((value) => !value); }} aria-label={mapFullscreen ? "Dil nga pamja e plotë" : "Hap hartën në pamje të plotë"} title={mapFullscreen ? "Dil nga pamja e plotë" : "Pamje e plotë"}>{mapFullscreen ? <Minimize size={17}/> : <Expand size={17}/>}</button></div></div><div className="bt-gps-map bt-gps-google-map"><button type="button" className="bt-gps-list-map-toggle" onClick={() => setListOpen((open) => !open)} aria-controls="bt-gps-vehicle-list" aria-expanded={listOpen} aria-label={listOpen ? "Mbyll listën e automjeteve" : "Hap listën e automjeteve"} title={listOpen ? "Mbyll listën" : "Hap listën"}>{listOpen ? <PanelLeftClose size={18}/> : <PanelLeftOpen size={18}/>}</button><div ref={mapElement} className="bt-gps-map-canvas" aria-label="Google Maps me pozicionet e automjeteve" onPointerDownCapture={() => { if (listOpen) setListOpen(false); }}/><div ref={popupLayer} className="bt-gps-popup-layer"/>{loading && !mapError && <div className="bt-gps-map-loading" role="status"><span className="bt-gps-map-spinner" aria-hidden="true" /> Duke ngarkuar pozicionet…</div>}{mapError && <div className="bt-gps-map-error" role="alert">{mapError}</div>}</div></div></section>
  </div>;
}
