import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { CornerDownLeft, MapPin, Pentagon, Plus, RefreshCw, Search, Trash2, X } from "lucide-react";
import { authApi, safefleetApi } from "./api";
import { API_BASE_URL } from "./auth";
import { loadGoogleMaps, MAPS_KEY } from "./gpsMaps";
import { Modal } from "./PortalPages";
import "./gps.css";

const emptyAddress = { country: "", county: "", city: "", street: "", number: "", postal_code: "", phone: "", email: "" };
const emptyPoi = () => ({ name: "", category: "", comment: "", business: false, visible_upwards: true, visible_downwards: true, lat: "", lng: "", delta_lat: "", delta_lng: "", address: { ...emptyAddress } });
const emptyRoi = () => ({ name: "", category: "", visible_upwards: true, visible_downwards: true, polygon: [] });
const validPoint = (point) => Number.isFinite(Number(point?.lat)) && Number.isFinite(Number(point?.lng)) && Math.abs(Number(point.lat)) <= 90 && Math.abs(Number(point.lng)) <= 180;
const itemId = (kind, item) => kind === "poi" ? item.poi_id : item.roi_id;
const fieldLabels = { country: "Shteti", county: "Rajoni", city: "Qyteti", street: "Rruga", number: "Numri", postal_code: "Kodi postar", phone: "Telefoni", email: "Email" };

function PlaceEditorMap({ isPoi, form, onPick }) {
  const canvas = useRef(null);
  const map = useRef(null);
  const overlays = useRef([]);
  const onPickRef = useRef(onPick);
  const initialPoint = useRef(isPoi ? form : form.polygon[0]);
  const [ready, setReady] = useState(false);
  const [error, setError] = useState(MAPS_KEY ? "" : "Harta nuk është e disponueshme pa Google Maps API key.");
  useEffect(() => { onPickRef.current = onPick; }, [onPick]);
  useEffect(() => {
    if (!MAPS_KEY) return;
    let active = true;
    loadGoogleMaps().then((maps) => {
      if (!active || !canvas.current) return;
      const first = initialPoint.current;
      map.current = new maps.Map(canvas.current, { center: validPoint(first) && first?.lat !== "" && first?.lng !== "" ? { lat: Number(first.lat), lng: Number(first.lng) } : { lat: 41.8, lng: 21.7 }, zoom: 8, mapTypeControl: false, streetViewControl: false });
      map.current.addListener("click", ({ latLng }) => onPickRef.current({ lat: Number(latLng.lat().toFixed(6)), lng: Number(latLng.lng().toFixed(6)) }));
      setReady(true);
    }).catch((cause) => { if (active) setError(cause.message); });
    return () => { active = false; overlays.current.forEach((overlay) => overlay.setMap(null)); overlays.current = []; map.current = null; };
  }, [isPoi]);
  useEffect(() => {
    if (!ready || !map.current) return;
    overlays.current.forEach((overlay) => overlay.setMap(null)); overlays.current = [];
    const maps = window.google.maps;
    if (isPoi && form.lat !== "" && form.lng !== "" && validPoint(form)) overlays.current.push(new maps.Marker({ map: map.current, position: { lat: Number(form.lat), lng: Number(form.lng) } }));
    if (!isPoi && form.polygon.length) {
      overlays.current.push(form.polygon.length >= 3 ? new maps.Polygon({ map: map.current, paths: form.polygon, strokeColor: "#299e66", strokeWeight: 3, fillColor: "#299e66", fillOpacity: 0.18 }) : new maps.Polyline({ map: map.current, path: form.polygon, strokeColor: "#299e66", strokeWeight: 3 }));
      form.polygon.forEach((point) => overlays.current.push(new maps.Marker({ map: map.current, position: point, icon: { path: maps.SymbolPath.CIRCLE, scale: 5, fillColor: "#299e66", fillOpacity: 1, strokeColor: "#fff", strokeWeight: 2 } })));
    }
  }, [ready, isPoi, form]);
  return <div className="bt-gps-place-editor-map"><div ref={canvas} className="bt-gps-map-canvas" aria-label={isPoi ? "Zgjidh pikën në hartë" : "Vizato zonën në hartë"} />{error && <div className="bt-gps-map-error" role="alert">{error}</div>}</div>;
}

export default function GpsPlacesPage({ kind }) {
  const isPoi = kind === "poi";
  const title = isPoi ? "Pikat e interesit" : "Zonat e interesit";
  const [items, setItems] = useState([]);
  const [selectedId, setSelectedId] = useState(null);
  const [detail, setDetail] = useState(null);
  const [creating, setCreating] = useState(false);
  const [form, setForm] = useState(isPoi ? emptyPoi : emptyRoi);
  const [query, setQuery] = useState("");
  const [vertex, setVertex] = useState({ lat: "", lng: "" });
  const [loading, setLoading] = useState(true);
  const [detailLoading, setDetailLoading] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [formError, setFormError] = useState("");
  const [deleteConfirmOpen, setDeleteConfirmOpen] = useState(false);
  const [password, setPassword] = useState("");
  const [deleteError, setDeleteError] = useState("");
  const [mapError, setMapError] = useState(MAPS_KEY ? "" : "Shto GOOGLE_MAPS_API_KEY në konfigurim për të shfaqur hartën.");
  const [mapReady, setMapReady] = useState(false);
  const mapElement = useRef(null);
  const map = useRef(null);
  const overlays = useRef([]);
  const fitted = useRef(false);
  const selected = detail || items.find((item) => itemId(kind, item) === selectedId);
  const visible = useMemo(() => items.filter((item) => `${item.name || ""} ${item.category || ""}`.toLocaleLowerCase("sq-AL").includes(query.toLocaleLowerCase("sq-AL"))), [items, query]);

  const refresh = useCallback(async () => {
    setLoading(true);
    setError("");
    try { const result = await (isPoi ? safefleetApi.pois() : safefleetApi.rois()); setItems(Array.isArray(result) ? result : []); }
    catch (cause) { setError(cause.message || "Të dhënat nuk u morën."); }
    finally { setLoading(false); }
  }, [isPoi]);

  useEffect(() => { const timer = window.setTimeout(refresh, 0); return () => window.clearTimeout(timer); }, [refresh]);
  useEffect(() => {
    if (selectedId == null) return;
    let active = true;
    (isPoi ? safefleetApi.poi(selectedId) : safefleetApi.roi(selectedId)).then((result) => { if (active) setDetail(result); }).catch((cause) => { if (active) setError(cause.message || "Detajet nuk u morën."); }).finally(() => { if (active) setDetailLoading(false); });
    return () => { active = false; };
  }, [isPoi, selectedId]);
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
    if (!mapReady || !map.current || !creating) return;
    const listener = map.current.addListener("click", ({ latLng }) => {
      const point = { lat: Number(latLng.lat().toFixed(6)), lng: Number(latLng.lng().toFixed(6)) };
      if (isPoi) setForm((current) => ({ ...current, ...point }));
      else setForm((current) => ({ ...current, polygon: [...current.polygon, point] }));
    });
    return () => listener.remove();
  }, [mapReady, creating, isPoi]);
  const choose = useCallback((item) => {
    const id = itemId(kind, item);
    if (id === selectedId && !creating) return;
    setSelectedId(id);
    setDetail(null);
    setDetailLoading(true);
    setCreating(false);
    if (!map.current) return;
    if (isPoi && validPoint(item)) { map.current.panTo({ lat: item.lat, lng: item.lng }); if (map.current.getZoom() < 13) map.current.setZoom(13); }
    if (!isPoi && item.polygon?.length) { const bounds = new window.google.maps.LatLngBounds(); item.polygon.forEach((point) => bounds.extend(point)); map.current.fitBounds(bounds, 60); }
  }, [kind, isPoi, selectedId, creating]);
  useEffect(() => {
    if (!mapReady || !map.current) return;
    overlays.current.forEach((overlay) => overlay.setMap(null));
    overlays.current = [];
    const maps = window.google.maps;
    const bounds = new maps.LatLngBounds();
    const addPoint = (point) => { if (validPoint(point)) bounds.extend({ lat: Number(point.lat), lng: Number(point.lng) }); };
    items.forEach((item) => {
      if (isPoi && validPoint(item)) {
        const marker = new maps.Marker({ map: map.current, position: { lat: item.lat, lng: item.lng }, title: item.name, icon: { path: maps.SymbolPath.CIRCLE, scale: item.poi_id === selectedId ? 10 : 7, fillColor: "#073878", fillOpacity: 1, strokeColor: "#fff", strokeWeight: 2 } });
        marker.addListener("click", () => choose(item));
        overlays.current.push(marker);
        addPoint(item);
      } else if (!isPoi && Array.isArray(item.polygon) && item.polygon.length >= 3) {
        const polygon = new maps.Polygon({ map: map.current, paths: item.polygon, strokeColor: "#073878", strokeOpacity: 0.9, strokeWeight: item.roi_id === selectedId ? 4 : 2, fillColor: "#073878", fillOpacity: item.roi_id === selectedId ? 0.24 : 0.1 });
        polygon.addListener("click", () => choose(item));
        overlays.current.push(polygon);
        item.polygon.forEach(addPoint);
      }
    });
    if (creating) {
      if (isPoi && form.lat !== "" && form.lng !== "" && validPoint(form)) overlays.current.push(new maps.Marker({ map: map.current, position: { lat: Number(form.lat), lng: Number(form.lng) }, title: "Pika e re" }));
      if (!isPoi && form.polygon.length) {
        const path = form.polygon;
        overlays.current.push(path.length >= 3 ? new maps.Polygon({ map: map.current, paths: path, strokeColor: "#299e66", strokeWeight: 3, fillColor: "#299e66", fillOpacity: 0.18 }) : new maps.Polyline({ map: map.current, path, strokeColor: "#299e66", strokeWeight: 3 }));
        path.forEach((point) => overlays.current.push(new maps.Marker({ map: map.current, position: point, icon: { path: maps.SymbolPath.CIRCLE, scale: 5, fillColor: "#299e66", fillOpacity: 1, strokeColor: "#fff", strokeWeight: 2 } })));
      }
    }
    if (!fitted.current && !bounds.isEmpty()) { map.current.fitBounds(bounds, 55); fitted.current = true; }
  }, [mapReady, items, selectedId, creating, form, isPoi, choose]);
  function beginCreate() { setSelectedId(null); setDetail(null); setForm(isPoi ? emptyPoi() : emptyRoi()); setVertex({ lat: "", lng: "" }); setFormError(""); setCreating(true); }
  function addVertex() {
    if (!validPoint(vertex) || vertex.lat === "" || vertex.lng === "") { setFormError("Shkruaj koordinata të vlefshme."); return; }
    setForm((current) => ({ ...current, polygon: [...current.polygon, { lat: Number(vertex.lat), lng: Number(vertex.lng) }] }));
    setVertex({ lat: "", lng: "" }); setFormError("");
  }
  async function save(event) {
    event.preventDefault();
    if (!form.name.trim()) { setFormError("Shkruaj emrin."); return; }
    if (isPoi && (form.lat === "" || form.lng === "" || !validPoint(form))) { setFormError("Zgjidh një pikë të vlefshme në hartë."); return; }
    if (!isPoi && form.polygon.length < 3) { setFormError("Zona duhet të ketë të paktën 3 pika."); return; }
    const common = { name: form.name.trim(), category: form.category.trim() || null, visible_upwards: form.visible_upwards, visible_downwards: form.visible_downwards };
    const body = isPoi ? { ...common, comment: form.comment.trim() || null, business: form.business, lat: Number(form.lat), lng: Number(form.lng), delta_lat: form.delta_lat === "" ? null : Number(form.delta_lat), delta_lng: form.delta_lng === "" ? null : Number(form.delta_lng), address: Object.values(form.address).some(Boolean) ? Object.fromEntries(Object.entries(form.address).map(([key, value]) => [key, value.trim() || null])) : null } : { ...common, polygon: form.polygon };
    setBusy(true); setFormError("");
    try {
      const created = await (isPoi ? safefleetApi.createPoi(body) : safefleetApi.createRoi(body));
      setCreating(false); await refresh(); setDetailLoading(true); setSelectedId(itemId(kind, created));
    } catch (cause) { setFormError(cause.message || "Krijimi dështoi."); }
    finally { setBusy(false); }
  }
  async function remove(event) {
    event.preventDefault();
    if (!selected || !password || busy) return;
    setBusy(true); setError("");
    try {
      const user = await authApi.me();
      const response = await fetch(`${API_BASE_URL}/auth/login`, { method: "POST", cache: "no-store", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ username: user.username, password }) });
      if (!response.ok) throw new Error("Fjalëkalimi është i pasaktë ose verifikimi dështoi.");
      await (isPoi ? safefleetApi.deletePoi(selectedId) : safefleetApi.deleteRoi(selectedId));
      setDeleteConfirmOpen(false); setPassword(""); setDeleteError(""); setSelectedId(null); setDetail(null); await refresh();
    } catch (cause) { setDeleteError(cause.message || "Fshirja dështoi."); }
    finally { setBusy(false); }
  }
  const coordinateInput = (key, label, value, onChange) => <label key={key}>{label}<input type="number" step="any" min={key === "lat" ? -90 : -180} max={key === "lat" ? 90 : 180} value={value} onChange={(event) => onChange(event.target.value)} /></label>;

  return <div className="bt-page bt-gps-page bt-gps-places-page">
    <header className="bt-gps-header"><div><h1>{title}</h1><p>{isPoi ? "Ruaj dhe shiko vendet e rëndësishme në hartë." : "Krijo dhe shiko zonat e flotës në hartë."}</p></div><button type="button" className="bt-btn-primary" onClick={beginCreate}><Plus size={17} /> {isPoi ? "Shto pikë" : "Shto zonë"}</button></header>
    {error && <div className="bt-gps-alert" role="alert">{error}</div>}
    <section className="bt-gps-places-workspace" aria-label={title}>
      <aside className="bt-gps-places-sidebar">
        <div className="bt-gps-places-list-head"><strong>{title}</strong><button type="button" aria-label="Rifresko listën" onClick={refresh} disabled={loading}><RefreshCw size={16} /></button></div>
        <label className="bt-gps-search"><Search size={17} /><input value={query} onChange={(event) => setQuery(event.target.value)} placeholder="Kërko sipas emrit ose kategorisë" /></label>
        <div className="bt-gps-places-list">{loading ? <p className="bt-gps-no-results">Duke ngarkuar…</p> : visible.length ? visible.map((item) => <button key={itemId(kind, item)} type="button" className={selectedId === itemId(kind, item) ? "active" : ""} onClick={() => choose(item)}>{isPoi ? <MapPin size={17} /> : <Pentagon size={17} />}<span><strong>{item.name}</strong><small>{item.category || (isPoi ? "Pikë interesi" : "Zonë interesi")}</small></span></button>) : <p className="bt-gps-no-results">Nuk u gjet asnjë {isPoi ? "pikë" : "zonë"}.</p>}</div>

      </aside>
      <div className="bt-gps-places-map"><div ref={mapElement} className="bt-gps-map-canvas" aria-label={`Harta e ${title.toLowerCase()}`} />{mapError && <div className="bt-gps-map-error" role="alert">{mapError}</div>}</div>
    </section>
        {creating && <Modal title={isPoi ? "Shto pikë interesi" : "Shto zonë interesi"} className="bt-gps-place-modal" onClose={() => { if (!busy) setCreating(false); }}><form className="bt-gps-place-form" onSubmit={save}><p className="bt-gps-place-hint">{isPoi ? "Kliko hartën për të zgjedhur koordinatat." : "Kliko hartën për të shtuar kulmet e zonës."}</p><PlaceEditorMap isPoi={isPoi} form={form} onPick={(point) => setForm((current) => isPoi ? { ...current, ...point } : { ...current, polygon: [...current.polygon, point] })} /><label>Emri<input required value={form.name} onChange={(event) => setForm({ ...form, name: event.target.value })} /></label><label>Kategoria<input value={form.category} onChange={(event) => setForm({ ...form, category: event.target.value })} /></label>{isPoi ? <>{["lat", "lng"].map((key) => coordinateInput(key, key === "lat" ? "Gjerësia gjeografike" : "Gjatësia gjeografike", form[key], (value) => setForm({ ...form, [key]: value })))}<label>Koment<textarea rows={2} value={form.comment} onChange={(event) => setForm({ ...form, comment: event.target.value })} /></label><label className="bt-gps-place-check"><input type="checkbox" checked={form.business} onChange={(event) => setForm({ ...form, business: event.target.checked })} /> Biznes</label><details><summary>Vendndodhja dhe adresa shtesë</summary><div className="bt-gps-place-extra">{["delta_lat", "delta_lng"].map((key) => coordinateInput(key, key === "delta_lat" ? "Delta lat" : "Delta lng", form[key], (value) => setForm({ ...form, [key]: value })))}{Object.entries(fieldLabels).map(([key, label]) => <label key={key}>{label}<input value={form.address[key]} onChange={(event) => setForm({ ...form, address: { ...form.address, [key]: event.target.value } })} /></label>)}</div></details></> : <><div className="bt-gps-place-vertex-head"><strong>Kulmet ({form.polygon.length})</strong><button type="button" onClick={() => setForm({ ...form, polygon: form.polygon.slice(0, -1) })} disabled={!form.polygon.length}>Hiq të fundit</button></div><div className="bt-gps-place-vertices">{form.polygon.map((point, index) => <div key={index}><span>{index + 1}. {point.lat.toFixed(5)}, {point.lng.toFixed(5)}</span><button type="button" aria-label={`Hiq pikën ${index + 1}`} onClick={() => setForm({ ...form, polygon: form.polygon.filter((_, pointIndex) => pointIndex !== index) })}><X size={14} /></button></div>)}</div><div className="bt-gps-place-manual">{["lat", "lng"].map((key) => coordinateInput(key, key.toUpperCase(), vertex[key], (value) => setVertex({ ...vertex, [key]: value })))}<button type="button" onClick={addVertex} aria-label="Shto koordinatat"><CornerDownLeft size={17} /></button></div></>}
          <label className="bt-gps-place-check"><input type="checkbox" checked={form.visible_upwards} onChange={(event) => setForm({ ...form, visible_upwards: event.target.checked })} /> E dukshme lart</label><label className="bt-gps-place-check"><input type="checkbox" checked={form.visible_downwards} onChange={(event) => setForm({ ...form, visible_downwards: event.target.checked })} /> E dukshme poshtë</label>{formError && <p className="bt-gps-place-error" role="alert">{formError}</p>}<button type="submit" className="bt-btn-primary" disabled={busy}>{busy ? "Duke ruajtur…" : "Ruaj"}</button></form></Modal>}
        {!creating && selected && !deleteConfirmOpen && <Modal title={selected.name} className="bt-gps-place-detail-modal" onClose={() => { if (!busy) { setSelectedId(null); setDetail(null); } }}><div className="bt-gps-place-detail">{detailLoading && <p>Duke ngarkuar detajet…</p>}<dl><div><dt>Kategoria</dt><dd>{selected.category || "—"}</dd></div>{isPoi ? <><div><dt>Koordinatat</dt><dd>{selected.lat}, {selected.lng}</dd></div><div><dt>Koment</dt><dd>{selected.comment || "—"}</dd></div><div><dt>Biznes</dt><dd>{selected.business ? "Po" : "Jo"}</dd></div>{Object.entries(fieldLabels).filter(([key]) => selected.address?.[key]).map(([key, label]) => <div key={key}><dt>{label}</dt><dd>{selected.address[key]}</dd></div>)}</> : <div><dt>Kulmet</dt><dd>{selected.polygon?.length || 0}</dd></div>}<div><dt>E dukshme lart</dt><dd>{selected.visible_upwards ? "Po" : "Jo"}</dd></div><div><dt>E dukshme poshtë</dt><dd>{selected.visible_downwards ? "Po" : "Jo"}</dd></div></dl><button type="button" className="bt-btn-danger" disabled={busy} onClick={() => { setPassword(""); setDeleteError(""); setDeleteConfirmOpen(true); }}><Trash2 size={16} /> Fshij</button></div></Modal>}
    {deleteConfirmOpen && selected && <Modal title={`Fshij ${isPoi ? "pikën" : "zonën"}`} className="bt-gps-place-password-modal" onClose={() => { if (!busy) { setDeleteConfirmOpen(false); setPassword(""); setDeleteError(""); } }}><form className="bt-gps-place-password" onSubmit={remove}><p>Shkruaj fjalëkalimin tënd për të fshirë “{selected.name}”.</p><label>Fjalëkalimi<input type="password" autoComplete="current-password" value={password} onChange={(event) => setPassword(event.target.value)} required autoFocus /></label>{deleteError && <p className="bt-inline-error" role="alert">{deleteError}</p>}<div className="bt-modal-actions"><button type="button" className="bt-btn-secondary" disabled={busy} onClick={() => { setDeleteConfirmOpen(false); setPassword(""); setDeleteError(""); }}>Anulo</button><button type="submit" className="bt-btn-danger" disabled={busy || !password}>{busy ? "Duke fshirë…" : "Konfirmo fshirjen"}</button></div></form></Modal>}
  </div>;
}
