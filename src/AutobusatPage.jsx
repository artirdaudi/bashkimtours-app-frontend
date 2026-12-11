import { useCallback, useEffect, useMemo, useState } from "react";
import { Bus, ChevronLeft, ChevronRight, LoaderCircle, Pencil, Plus, UserRoundCheck, UserRoundX } from "lucide-react";
import { autobusiApi, busExtApi } from "./api";
import { confirmAction } from "./confirmAction";
import { Modal } from "./PortalPages";
import CharterReferencePicker from "./CharterReferencePicker";

const baseFields = [
  { key: "Targat", label: "Targat", required: true },
  { key: "Ulse", label: "Ulëse", type: "number", required: true },
  { key: "Tipi", label: "Tipi" },
];
const extendedFields = [
  { key: "targa", label: "Targa" },
  { key: "marka", label: "Marka" },
  { key: "tipi", label: "Tipi" },
  { key: "nrshasise", label: "Numri i shasisë" },
  { key: "nrmotorit", label: "Numri i motorit" },
  { key: "viti", label: "Viti", type: "number" },
  { key: "ulse", label: "Ulëse", type: "number" },
  { key: "firma", label: "Firma" },
  { key: "regjistrimi", label: "Regjistrimi", type: "date" },
  { key: "gjashtemujorshi", label: "Gjashtëmujori", type: "date" },
  { key: "zk", label: "ZK", type: "date" },
  { key: "pp", label: "PP", type: "date" },
  { key: "taho", label: "Taho", type: "date" },
  { key: "alert", label: "Alert", type: "number" },
  { key: "kasko", label: "Kasko", type: "date" },
  { key: "pjp", label: "PJP", type: "date" },
  { key: "llrn", label: "LLRN", type: "date" },
  { key: "llrsn", label: "LLRSN", type: "date" },
  { key: "lljrn", label: "LLJRN", type: "date" },
  { key: "lljrsn", label: "LLJRSN", type: "date" },
];
const pageSize = 100;
const defaultFilter = { key: "targa", operator: "contains", value: "", valueTo: "" };
const emptyFilter = { ...defaultFilter, key: "" };
const partialSearchFields = new Set(["targa", "marka", "tipi", "nrshasise", "nrmotorit", "firma"]);
const textOperators = [["contains", "Përmban"], ["equals", "E barabartë"], ["starts", "Fillon me"], ["not_contains", "Nuk përmban"], ["empty", "Është bosh"], ["not_empty", "Nuk është bosh"]];
const numberOperators = [["equals", "E barabartë"], ["gt", "Më e madhe"], ["gte", "Më e madhe ose baraz"], ["lt", "Më e vogël"], ["lte", "Më e vogël ose baraz"], ["between", "Nga–deri"], ["empty", "Është bosh"], ["not_empty", "Nuk është bosh"]];
const dateOperators = [["equals", "Në këtë datë"], ["lt", "Para datës"], ["lte", "Deri në datë"], ["gt", "Pas datës"], ["gte", "Nga kjo datë"], ["between", "Mes dy datave"], ["empty", "Pa datë"], ["not_empty", "Me datë"]];
const operatorsFor = (field) => field?.type === "number" ? numberOperators : field?.type === "date" ? dateOperators : textOperators;

function matchesFilter(item, filter) {
  if (!filter.key) return true;
  const raw = item[filter.key];
  const empty = raw == null || String(raw).trim() === "";
  if (filter.operator === "empty") return empty;
  if (filter.operator === "not_empty") return !empty;
  if (empty) return false;
  const field = extendedFields.find((entry) => entry.key === filter.key);
  if (field?.type === "number" || field?.type === "date") {
    const actual = field.type === "number" ? Number(raw) : String(raw).slice(0, 10);
    const value = field.type === "number" ? Number(filter.value) : filter.value;
    const valueTo = field.type === "number" ? Number(filter.valueTo) : filter.valueTo;
    if (filter.operator === "gt") return actual > value;
    if (filter.operator === "gte") return actual >= value;
    if (filter.operator === "lt") return actual < value;
    if (filter.operator === "lte") return actual <= value;
    if (filter.operator === "between") return actual >= value && actual <= valueTo;
    return actual === value;
  }
  const actual = String(raw).toLocaleLowerCase("sq-AL");
  const value = filter.value.trim().toLocaleLowerCase("sq-AL");
  if (filter.operator === "equals") return actual === value;
  if (filter.operator === "starts") return actual.startsWith(value);
  if (filter.operator === "not_contains") return !actual.includes(value);
  return actual.includes(value);
}

export default function AutobusatPage() {
  const [linkedPlate] = useState(() => new URLSearchParams(window.location.search).get("plate")?.trim() || "");
  const [openLinkedProfile] = useState(() => new URLSearchParams(window.location.search).get("profile") === "1");
  const [profile, setProfile] = useState(null);
  const [profileNotFound, setProfileNotFound] = useState(false);
  const [profileHandled, setProfileHandled] = useState(false);
  const [records, setRecords] = useState([]);
  const [offset, setOffset] = useState(0);
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [form, setForm] = useState(null);
  const [refresh, setRefresh] = useState(0);
  const [showInactive, setShowInactive] = useState(false);
  const [inactiveItems, setInactiveItems] = useState([]);
  const [inactiveOffset, setInactiveOffset] = useState(0);
  const [inactiveLoading, setInactiveLoading] = useState(false);
  const [inactiveError, setInactiveError] = useState("");
  const [filterDraft, setFilterDraft] = useState(() => ({ ...defaultFilter, value: openLinkedProfile ? "" : linkedPlate }));
  const [appliedFilter, setAppliedFilter] = useState(() => linkedPlate && !openLinkedProfile ? { ...defaultFilter, value: linkedPlate } : emptyFilter);
  const api = busExtApi;
  const fields = extendedFields;
  const selectedField = fields.find((field) => field.key === filterDraft.key);
  const operators = operatorsFor(selectedField);
  const filteredItems = useMemo(() => records.filter((item) => matchesFilter(item, appliedFilter)), [records, appliedFilter]);
  const items = useMemo(() => filteredItems.slice(offset, offset + pageSize), [filteredItems, offset]);

  const load = useCallback(async () => {
    setLoading(true);
    try {
      const all = [];
      while (true) {
        const result = await busExtApi.list({
          limit: 1000, offset: all.length, is_active: true, targa: openLinkedProfile ? linkedPlate : undefined,
        });
        all.push(...result);
        if (result.length < 1000) break;
      }
      setRecords(all);
      setError("");
    } catch (requestError) {
      setError(requestError.message);
    } finally {
      setLoading(false);
    }
  }, [openLinkedProfile, linkedPlate]);

  useEffect(() => {
    const timer = window.setTimeout(load, 0);
    return () => window.clearTimeout(timer);
  }, [load, refresh]);

  useEffect(() => {
    if (!showInactive) return;
    let active = true;
    queueMicrotask(() => { if (active) setInactiveLoading(true); });
    busExtApi.list({ limit: pageSize, offset: inactiveOffset, is_active: false })
      .then((result) => { if (active) { setInactiveItems(result); setInactiveError(""); } })
      .catch((requestError) => { if (active) setInactiveError(requestError.message); })
      .finally(() => { if (active) setInactiveLoading(false); });
    return () => { active = false; };
  }, [showInactive, inactiveOffset, refresh]);

  useEffect(() => {
    if (!openLinkedProfile || !linkedPlate || loading || error || profile || profileNotFound || profileHandled) return;
    const normalizePlate = (value) => String(value || "").replace(/[^A-Z0-9]/gi, "").toUpperCase();
    const match = records.find((item) => normalizePlate(item.Targat || item.targa) === normalizePlate(linkedPlate));
    if (match) { queueMicrotask(() => { setProfile({ item: match, source: "busext" }); setProfileHandled(true); }); return; }
    let active = true;
    autobusiApi.list({ limit: 1000, offset: 0, is_active: true, Targat: linkedPlate })
      .then((legacyItems) => {
        if (!active) return;
        const legacyMatch = legacyItems.find((item) => normalizePlate(item.Targat) === normalizePlate(linkedPlate));
        if (legacyMatch) setProfile({ item: legacyMatch, source: "autobusi" });
        else setProfileNotFound(true);
        setProfileHandled(true);
      })
      .catch(() => { if (active) { setProfileNotFound(true); setProfileHandled(true); } });
    return () => { active = false; };
  }, [openLinkedProfile, linkedPlate, loading, error, profile, profileNotFound, profileHandled, records]);

  function openForm(item = null) {
    setError("");
    setForm({ ID: item?.ID ?? null, ...Object.fromEntries(fields.map(({ key }) => [key, item?.[key] ?? ""])) });
  }

  function applyFilter(event) {
    event.preventDefault();
    setOffset(0);
    setAppliedFilter(filterDraft);
  }

  async function save(event) {
    event.preventDefault();
    if (busy) return;
    setBusy(true);
    setError("");
    const body = Object.fromEntries(fields.map(({ key, type }) => [key,
      form[key] === "" ? null
        : type === "number" ? Number(form[key]) : form[key].trim(),
    ]));
    try {
      if (form.ID != null) await api.update(form.ID, body);
      else await api.create(body);
      setForm(null);
      setRefresh((value) => value + 1);
    } catch (requestError) {
      setError(requestError.message);
    } finally {
      setBusy(false);
    }
  }

  async function changeActive(item, isActive) {
    if (busy || (!isActive && !await confirmAction(`A dëshironi ta çaktivizoni autobusin ${item.Targat || item.targa || `#${item.ID}`}?`))) return;
    setBusy(true);
    setError("");
    setInactiveError("");
    try {
      await api.setActive(item.ID, isActive);
      if (!isActive) setRecords((current) => current.filter((entry) => entry.ID !== item.ID));
      else setInactiveItems((current) => current.filter((entry) => entry.ID !== item.ID));
      if (!isActive && items.length === 1 && offset > 0) setOffset(offset - pageSize);
      if (isActive && inactiveItems.length === 1 && inactiveOffset > 0) setInactiveOffset(inactiveOffset - pageSize);
      setRefresh((value) => value + 1);
    } catch (requestError) {
      if (isActive) setInactiveError(requestError.message);
      else setError(requestError.message);
    } finally {
      setBusy(false);
    }
  }

  return <div className="bt-page bt-shoferat-page bt-autobusat-page">
    <header className="bt-page-header"><div><h1>Autobusët</h1><p>Regjistri i autobusëve.</p></div><div className="bt-shoferat-header-actions"><button type="button" className="bt-btn-secondary" onClick={() => { setInactiveOffset(0); setInactiveLoading(true); setShowInactive(true); }}><Bus size={18} /> Autobusët joaktivë</button><button type="button" className="bt-btn-primary" onClick={() => openForm()}><Plus size={18} /> Shto autobus</button></div></header>
    <div className="bt-shoferat-notice" role="note">Faqja ende është në përpunim.</div>
    <form className="bt-autobusat-advanced-filter" onSubmit={applyFilter}>
      <div className="bt-autobusat-filter-field"><span>Kolona</span><CharterReferencePicker label="Kolona e filtrit" value={filterDraft.key} selectedLabel={selectedField?.label || ""} placeholder="Zgjidh kolonën" showSearchIcon={false} showClearButton={false} searchOptions={(query) => fields.filter((field) => field.label.toLocaleLowerCase("sq-AL").includes(query.toLocaleLowerCase("sq-AL"))).map((field) => ({ id: field.key, label: field.label }))} onSelect={(option) => { if (!option) return; const field = fields.find((entry) => entry.key === option.id); setFilterDraft({ key: option.id, operator: field?.type === "number" || field?.type === "date" ? "equals" : "contains", value: "", valueTo: "" }); }} /></div>
      {filterDraft.key && <>{!partialSearchFields.has(filterDraft.key) && <div className="bt-autobusat-filter-field"><span>Krahasimi</span><CharterReferencePicker label="Krahasimi" value={filterDraft.operator} selectedLabel={operators.find(([value]) => value === filterDraft.operator)?.[1] || ""} placeholder="Zgjidh krahasimin" showSearchIcon={false} showClearButton={false} searchOptions={(query) => operators.filter(([, label]) => label.toLocaleLowerCase("sq-AL").includes(query.toLocaleLowerCase("sq-AL"))).map(([id, label]) => ({ id, label }))} onSelect={(option) => { if (option) setFilterDraft((current) => ({ ...current, operator: option.id })); }} /></div>}
        {!["empty", "not_empty"].includes(filterDraft.operator) && <label>{selectedField?.type === "date" ? "Data" : selectedField?.type === "number" ? "Numri" : selectedField?.label || "Vlera"}<input type={selectedField?.type || "text"} step={selectedField?.type === "number" ? "any" : undefined} placeholder={selectedField?.key === "targa" ? "Shkruaj targën" : undefined} value={filterDraft.value} required onChange={(event) => setFilterDraft({ ...filterDraft, value: event.target.value })} /></label>}
        {filterDraft.operator === "between" && <label>Deri në<input type={selectedField?.type || "text"} step={selectedField?.type === "number" ? "any" : undefined} min={filterDraft.value || undefined} value={filterDraft.valueTo} required onChange={(event) => setFilterDraft({ ...filterDraft, valueTo: event.target.value })} /></label>}</>}
      <div className="bt-autobusat-filter-actions"><button type="submit" className="bt-btn-primary" disabled={!filterDraft.key}>Filtro</button><button type="button" className="bt-btn-secondary" onClick={() => { setFilterDraft(defaultFilter); setAppliedFilter(emptyFilter); setOffset(0); }}>Pastro</button></div>
    </form>
    {error && !form && <p className="bt-inline-error" role="alert">{error}</p>}
    <div className="bt-shoferat-summary"><Bus size={20} /><strong>{filteredItems.length}</strong> autobusë aktivë{appliedFilter.key ? " sipas filtrit" : ""}</div>
    <div className="bt-shoferat-table-wrap" aria-busy={loading}><table className="bt-shoferat-table bt-autobusat-table"><thead><tr>{fields.map((field) => <th key={field.key}>{field.label}</th>)}<th>Veprimet</th></tr></thead><tbody>
      {!loading && items.map((item) => <tr key={item.ID}>{fields.map((field) => <td key={field.key} data-label={field.label}>{item[field.key] ?? "—"}</td>)}<td data-label="Veprimet"><div className="bt-role-actions"><button type="button" className="bt-btn-secondary" onClick={() => openForm(item)}><Pencil size={16} /> Ndrysho</button><button type="button" className="bt-autobusat-deactivate" disabled={busy} onClick={() => changeActive(item, false)} aria-label={`Çaktivizo autobusin ${item.Targat || item.targa || `#${item.ID}`}`} title="Çaktivizo autobusin"><UserRoundX size={17} /></button></div></td></tr>)}
    </tbody></table>{loading && <div className="bt-shoferat-empty bt-shoferat-loading" role="status"><LoaderCircle size={22} /> Duke ngarkuar autobusët…</div>}{!loading && !items.length && !error && <div className="bt-shoferat-empty">{appliedFilter.key ? "Nuk u gjet asnjë autobus sipas filtrit." : "Nuk ka autobusë në këtë regjistër."}</div>}</div>
    <nav className="bt-shoferat-pages" aria-label="Faqet e autobusëve"><button type="button" aria-label="Faqja e mëparshme" disabled={loading || offset === 0} onClick={() => setOffset(Math.max(0, offset - pageSize))}><ChevronLeft size={19} /></button><span>Faqja {offset / pageSize + 1}</span><button type="button" aria-label="Faqja tjetër" disabled={loading || offset + pageSize >= filteredItems.length} onClick={() => setOffset(offset + pageSize)}><ChevronRight size={19} /></button></nav>
    {profileNotFound && <p className="bt-inline-error" role="status">Nuk u gjet autobus me targën {linkedPlate} në regjistër.</p>}
    {profile && <Modal title={`Profili i autobusit · ${profile.item.Targat || profile.item.targa}`} className="bt-autobusat-profile-modal" onClose={() => setProfile(null)}><dl className="bt-autobusat-profile-list">{(profile.source === "autobusi" ? baseFields : extendedFields).map(({ key, label }) => <div key={key}><dt>{label}</dt><dd>{profile.item[key] || "—"}</dd></div>)}</dl></Modal>}
    {showInactive && <Modal title="Autobusët joaktivë" className="bt-autobusat-inactive-modal" onClose={() => setShowInactive(false)}><div className="bt-shoferat-inactive-list">{inactiveError && <p className="bt-inline-error" role="alert">{inactiveError}</p>}{inactiveLoading && <p role="status">Duke ngarkuar autobusët…</p>}{!inactiveLoading && !inactiveItems.length && !inactiveError && <p>Nuk ka autobusë joaktivë.</p>}{!inactiveLoading && inactiveItems.map((item) => <div className="bt-shoferat-inactive-row" key={item.ID}><div><strong>{item.Targat || item.targa || `#${item.ID}`}</strong><small>{item.Tipi || item.tipi || item.marka || ""}</small></div><button type="button" className="bt-btn-primary" disabled={busy} onClick={() => changeActive(item, true)}><UserRoundCheck size={17} /> Aktivizo</button></div>)}<nav className="bt-shoferat-pages" aria-label="Faqet e autobusëve joaktivë"><button type="button" aria-label="Faqja e mëparshme" disabled={inactiveLoading || inactiveOffset === 0} onClick={() => setInactiveOffset(Math.max(0, inactiveOffset - pageSize))}><ChevronLeft size={19} /></button><span>Faqja {inactiveOffset / pageSize + 1}</span><button type="button" aria-label="Faqja tjetër" disabled={inactiveLoading || inactiveItems.length < pageSize} onClick={() => setInactiveOffset(inactiveOffset + pageSize)}><ChevronRight size={19} /></button></nav></div></Modal>}
    {form && <Modal title={form.ID != null ? "Ndrysho autobusin" : "Shto autobus"} className="bt-shoferat-form-modal" onClose={() => { if (!busy) setForm(null); }}><form className="bt-shoferat-form" onSubmit={save}>
      {fields.map(({ key, label, type, required }) => <label key={key}><span>{label}</span><input type={type || "text"} min={type === "number" ? 0 : undefined} required={required} value={form[key]} onChange={(event) => setForm({ ...form, [key]: event.target.value })} /></label>)}
      {error && <p className="bt-inline-error" role="alert">{error}</p>}
      <div className="bt-modal-actions"><button type="submit" className="bt-btn-primary" disabled={busy}>{busy ? "Duke ruajtur…" : "Ruaj"}</button></div>
    </form></Modal>}
  </div>;
}
