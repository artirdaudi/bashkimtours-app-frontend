import { useCallback, useEffect, useRef, useState } from "react";
import { CalendarDays, ChevronLeft, ChevronRight, LoaderCircle, Pencil, Plus, Search, UserRoundCheck, UserRoundX, UsersRound, X } from "lucide-react";
import { documentsApi, jobPositionsApi, shoferiApi, usersApi } from "./api";
import { Modal } from "./PortalPages";
import DriverDocuments from "./DriverDocuments";
import DateInput from "./DateInput";
import CharterReferencePicker from "./CharterReferencePicker";
import { formatDate as formatNumericDate } from "./dateUtils";
import { confirmAction } from "./confirmAction";

const emptyForm = { emri: "", telefoni: "", embg: "", llogaria: "", rroga: "", cd: "", licenca_transport_nderkombtar: "", job_position_id: "", user_id: "" };
const fields = [
  { key: "emri", label: "Emri dhe mbiemri", required: true },
  { key: "telefoni", label: "Telefoni", type: "tel" },
  { key: "embg", label: "EMBG", required: true },
  { key: "llogaria", label: "Llogaria", required: true },
  { key: "rroga", label: "Rroga", type: "number", step: "0.01" },
  { key: "cd", label: "Afati i CD", type: "date" },
  { key: "licenca_transport_nderkombtar", label: "Licenca Transport Nderkombtar", type: "date" },
  { key: "job_position_id", label: "Pozicioni i punës", type: "select" },
  { key: "user_id", label: "Përdoruesi", type: "select" },
];
const formatDate = (value) => formatNumericDate(value) || "—";
const hiddenSalary = (value) => value == null || value === "" ? "—" : "••••••";
const positionOrder = ["SHOFER", "OFFICE", "MANAGER", "PRONAR"];
const tableName = (name) => {
  const parts = name.trim().split(/[\s-]+/).filter(Boolean);
  return parts.length < 3 ? name : <><span>{parts.slice(0, 2).join(" ")}</span><span>{parts.slice(2).join(" ")}</span></>;
};

export default function ShoferatPage() {
  const [search, setSearch] = useState("");
  const [queryText, setQueryText] = useState("");
  const [page, setPage] = useState(1);
  const [positionTab, setPositionTab] = useState("all");
  const [data, setData] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [refresh, setRefresh] = useState(0);
  const [selected, setSelected] = useState(null);
  const [form, setForm] = useState(null);
  const [saving, setSaving] = useState(false);
  const [formError, setFormError] = useState("");
  const [showInactive, setShowInactive] = useState(false);
  const [inactivePage, setInactivePage] = useState(1);
  const [inactiveData, setInactiveData] = useState(null);
  const [inactiveLoading, setInactiveLoading] = useState(false);
  const [inactiveError, setInactiveError] = useState("");
  const [changingId, setChangingId] = useState(null);
  const [savingPositionId, setSavingPositionId] = useState(null);
  const [suggestions, setSuggestions] = useState([]);
  const [documentsByDriver, setDocumentsByDriver] = useState({});
  const [jobPositions, setJobPositions] = useState([]);
  const [users, setUsers] = useState([]);
  const [referenceError, setReferenceError] = useState("");
  const documentsCache = useRef({});
  const documentRequests = useRef(new Map());

  useEffect(() => {
    let active = true;
    Promise.allSettled([jobPositionsApi.list({ include_inactive: true }), usersApi.list()])
      .then(([positions, userList]) => {
        if (!active) return;
        if (positions.status === "fulfilled") {
          setJobPositions(positions.value);
          const first = positions.value.find((position) => position.name.trim().toUpperCase() === "SHOFER") || positions.value[0];
          setPositionTab(first ? String(first.id) : "unassigned");
        }
        if (userList.status === "fulfilled") setUsers(userList.value);
        setReferenceError([positions, userList].filter((result) => result.status === "rejected").map((result) => result.reason.message).join("; "));
      });
    return () => { active = false; };
  }, []);

  const loadDocuments = useCallback(async (id, force = false) => {
    const key = String(id);
    if (!force && Object.hasOwn(documentsCache.current, key)) return documentsCache.current[key];
    if (documentRequests.current.has(key)) {
      if (!force) return documentRequests.current.get(key);
      await documentRequests.current.get(key).catch(() => {});
    }
    const request = (async () => {
      const items = [];
      let documentPage = 1;
      while (true) {
        const result = await documentsApi.list({ entity_type: "SHOFER_STAFF", entity_id: key, page: documentPage, page_size: 200 });
        items.push(...result.items);
        if (items.length >= result.total || !result.items.length) break;
        documentPage += 1;
      }
      documentsCache.current = { ...documentsCache.current, [key]: items };
      setDocumentsByDriver(documentsCache.current);
      return items;
    })();
    documentRequests.current.set(key, request);
    try { return await request; }
    finally { documentRequests.current.delete(key); }
  }, []);

  useEffect(() => {
    const timer = setTimeout(() => { setPage(1); setQueryText(search.trim()); }, 300);
    return () => clearTimeout(timer);
  }, [search]);

  useEffect(() => {
    let active = true;
    if (!queryText) return () => { active = false; };
    shoferiApi.select({ search: queryText, limit: 6 })
      .then((items) => { if (active) setSuggestions(items.filter((item) => item.is_active !== false)); })
      .catch(() => { if (active) setSuggestions([]); });
    return () => { active = false; };
  }, [queryText]);

  useEffect(() => {
    let active = true;
    async function loadAll(searchText) {
      const items = [];
      let nextPage = 1;
      while (true) {
        const result = await shoferiApi.list({ page: nextPage, page_size: 200, search: searchText, is_active: true });
        items.push(...result.items);
        if (items.length >= result.total || !result.items.length) return { items, total: items.length };
        nextPage += 1;
      }
    }
    loadAll(queryText)
      .then((result) => { if (active) { setData(result); setError(""); } })
      .catch(async (requestError) => {
        if (requestError.status === 422) {
          try {
            const result = await loadAll(undefined);
            if (active) { setData(result); setError("Filtrat nuk u pranuan nga serveri; po shfaqet lista bazë."); }
            return;
          } catch (retryError) { requestError = retryError; }
        }
        if (active) { setData(null); setError(requestError.message); }
      })
      .finally(() => { if (active) setLoading(false); });
    return () => { active = false; };
  }, [queryText, refresh]);

  useEffect(() => {
    if (!showInactive) return;
    let active = true;
    queueMicrotask(() => { if (active) setInactiveLoading(true); });
    shoferiApi.list({ page: inactivePage, page_size: 20, is_active: false })
      .then((result) => { if (active) { setInactiveData(result); setInactiveError(""); } })
      .catch((requestError) => { if (active) setInactiveError(requestError.message); })
      .finally(() => { if (active) setInactiveLoading(false); });
    return () => { active = false; };
  }, [showInactive, inactivePage, refresh]);

  async function changeActive(driver, isActive) {
    if (!isActive && !await confirmAction(`A dëshironi ta çaktivizoni shoferin/staff ${driver.emri}?`)) return;
    setChangingId(driver.id);
    setInactiveError("");
    setFormError("");
    try {
      await shoferiApi.setActive(driver.id, isActive);
      setData((current) => current ? { ...current, items: current.items.filter((item) => item.id !== driver.id), total: Math.max(0, current.total + (isActive ? 1 : -1)) } : current);
      setInactiveData((current) => current ? { ...current, items: current.items.filter((item) => item.id !== driver.id), total: Math.max(0, current.total + (isActive ? -1 : 1)) } : current);
      setLoading(true);
      if (!isActive && data?.items?.length === 1 && page > 1) setPage(page - 1);
      if (isActive && inactiveData?.items?.length === 1 && inactivePage > 1) setInactivePage(inactivePage - 1);
      setSelected(null);
      setRefresh((value) => value + 1);
    } catch (requestError) {
      if (isActive) setInactiveError(requestError.message);
      else setError(requestError.message);
    } finally { setChangingId(null); }
  }

  async function changePosition(driver, positionId) {
    if (savingPositionId !== null || (driver.job_position_id ?? null) === positionId) return;
    setSavingPositionId(driver.id);
    setError("");
    try {
      const updated = await shoferiApi.update(driver.id, { job_position_id: positionId });
      setData((current) => current ? { ...current, items: current.items.map((item) => item.id === driver.id ? updated : item) } : current);
      setSelected((current) => current?.id === driver.id ? updated : current);
      if (positionTab === "unassigned" && positionId !== null && data?.items.filter((item) => item.job_position_id == null).length === 1) {
        setPositionTab(String(positionId));
        setPage(1);
      }
    } catch (requestError) {
      setError(`Pozicioni i ${driver.emri} nuk u ruajt: ${requestError.message}`);
    } finally {
      setSavingPositionId(null);
    }
  }

  async function openDriver(driver) {
    setFormError("");
    const listed = data?.items?.find((item) => item.id === driver.id);
    if (listed || driver.embg !== undefined) { setSelected(listed || driver); return; }
    try { setSelected(await shoferiApi.get(driver.id)); }
    catch (requestError) { setError(requestError.message); }
  }

  function startEdit(driver) {
    setForm({ id: driver?.id, originalJobPositionId: driver?.job_position_id ?? null, originalUserId: driver?.user_id ?? null, existingLicense: driver?.licenca_transport_nderkombtar ?? null, ...Object.fromEntries(Object.keys(emptyForm).map((key) => [key, key === "licenca_transport_nderkombtar" ? "" : driver?.[key] ?? ""])) });
    setFormError("");
  }

  async function save(event) {
    event.preventDefault();
    setSaving(true);
    setFormError("");
    const body = Object.fromEntries(Object.keys(emptyForm).map((key) => [key, form[key] === "" && !["emri", "embg", "llogaria"].includes(key) ? null : form[key].trim?.() ?? form[key]]));
    for (const key of ["job_position_id", "user_id"]) {
      if (body[key] !== null) body[key] = Number(body[key]);
    }
    if (!form.id) delete body.user_id;
    if (form.id && body.job_position_id === form.originalJobPositionId) delete body.job_position_id;
    if (form.id && body.user_id === form.originalUserId) delete body.user_id;
    if (form.id && !form.licenca_transport_nderkombtar) delete body.licenca_transport_nderkombtar;
    if (body.rroga !== null) {
      if (!Number.isFinite(Number(body.rroga))) {
        setFormError("Rroga duhet të jetë numër i vlefshëm.");
        setSaving(false);
        return;
      }
      body.rroga = Number(body.rroga);
    }
    try {
      const result = form.id ? await shoferiApi.update(form.id, body) : await shoferiApi.create(body);
      setForm(null);
      setSelected(result);
      setRefresh((value) => value + 1);
    } catch (requestError) { setFormError(requestError.message); }
    finally { setSaving(false); }
  }

  function changePage(nextPage) {
    if (loading || nextPage < 1 || nextPage > pageCount) return;
    setPage(nextPage);
    window.scrollTo({ top: 0, behavior: "smooth" });
  }

  const sortedPositions = [...jobPositions].sort((a, b) => {
    const aRank = positionOrder.indexOf(a.name.trim().toUpperCase());
    const bRank = positionOrder.indexOf(b.name.trim().toUpperCase());
    return (aRank < 0 ? positionOrder.length : aRank) - (bRank < 0 ? positionOrder.length : bRank) || a.name.localeCompare(b.name, "sq");
  });
  const hideDriverDates = ["OFFICE", "MANAGER", "PRONAR"].includes(jobPositions.find((position) => String(position.id) === positionTab)?.name.trim().toUpperCase());
  const hasUnassigned = (data?.items ?? []).some((driver) => driver.job_position_id == null);
  const matchingItems = (data?.items ?? []).filter((driver) => positionTab === "all" || (positionTab === "unassigned" ? driver.job_position_id == null : String(driver.job_position_id) === positionTab));
  const pageCount = Math.max(1, Math.ceil(matchingItems.length / 20));
  const currentPage = Math.min(page, pageCount);
  const items = loading ? [] : matchingItems.slice((currentPage - 1) * 20, currentPage * 20);
  const positionName = (id) => jobPositions.find((item) => item.id === id)?.name || (id == null ? "—" : `#${id}`);
  const userName = (id) => users.find((item) => item.id === id)?.username || (id == null ? "—" : `#${id}`);
  return <div className="bt-page bt-shoferat-page">
    <header className="bt-page-header"><div><h1>Shoferat dhe Staff</h1><p>Regjistri i shoferëve dhe dokumenteve të tyre.</p></div><div className="bt-shoferat-header-actions"><button className="bt-btn-primary" onClick={() => startEdit(null)}><Plus size={18} /> Shto shofer</button><button type="button" className="bt-btn-secondary bt-shoferat-inactive-button" aria-label="Shiko shoferët joaktivë" onClick={() => { setInactivePage(1); setInactiveLoading(true); setShowInactive(true); }}><UserRoundX size={16} /> Joaktivë</button></div></header>
    <div className="bt-shoferat-notice" role="note">Faqja ende është në përpunim.</div>
    {referenceError && <p className="bt-inline-error" role="alert">Pozicionet ose përdoruesit nuk u ngarkuan: {referenceError}</p>}
    {!!jobPositions.length && <div className="bt-shoferat-position-tabs" role="tablist" aria-label="Pozicionet e punës">
      {sortedPositions.map((position) => <button key={position.id} type="button" role="tab" aria-selected={positionTab === String(position.id)} className={positionTab === String(position.id) ? "active" : ""} onClick={() => { setPositionTab(String(position.id)); setPage(1); }}>{position.name}</button>)}
      {hasUnassigned && <button type="button" role="tab" aria-selected={positionTab === "unassigned"} className={positionTab === "unassigned" ? "active" : ""} onClick={() => { setPositionTab("unassigned"); setPage(1); }}>Pa pozicion</button>}
    </div>}
    <section className="bt-shoferat-toolbar">
      <label className="bt-shoferat-search"><Search size={19} /><input value={search} onChange={(event) => setSearch(event.target.value)} placeholder="Kërko sipas emrit, telefonit, EMBG…" aria-label="Kërko shoferët" />{search && <button type="button" onClick={() => setSearch("")} aria-label="Pastro kërkimin"><X size={16} /></button>}</label>
    </section>
    {queryText && suggestions.length > 0 && <div className="bt-shoferat-suggestions"><span>Hap shpejt:</span>{suggestions.map((driver) => <button key={driver.id} onClick={() => openDriver(driver)}>{driver.emri}</button>)}</div>}
    {error && <p className="bt-inline-error" role="alert">{error} <button type="button" onClick={() => { setLoading(true); setRefresh((value) => value + 1); }}>Provo përsëri</button></p>}
    <div className="bt-shoferat-summary"><UsersRound size={20} /><strong>{matchingItems.length}</strong> në këtë pozicion</div>
    <div className="bt-shoferat-table-wrap" aria-busy={loading}><table className={`bt-shoferat-table${hideDriverDates ? " hide-driver-dates" : ""}`}><thead><tr><th>Shoferi</th><th>Telefoni</th><th>EMBG</th><th>Llogaria</th><th>Rroga</th><th>CD</th><th>Licenca Transport Nderkombtar</th><th>Pozicioni i punës</th><th>Dokumenta</th><th></th></tr></thead><tbody>
      {items.map((driver) => <tr key={driver.id} className="bt-shoferat-row" onClick={() => openDriver(driver)}><td><button type="button" className="bt-shoferat-name" aria-label={driver.emri} onClick={(event) => { event.stopPropagation(); openDriver(driver); }}>{tableName(driver.emri)}</button></td><td title={driver.telefoni || ""}>{driver.telefoni || "—"}</td><td title={driver.embg || ""}>{driver.embg || "—"}</td><td title={driver.llogaria || ""}>{driver.llogaria || "—"}</td><td>{hiddenSalary(driver.rroga)}</td><td>{formatDate(driver.cd)}</td><td>{formatDate(driver.licenca_transport_nderkombtar)}</td><td className="bt-shoferat-position-cell" onClick={(event) => event.stopPropagation()}><CharterReferencePicker label={`Pozicioni i punës për ${driver.emri}`} value={driver.job_position_id ?? ""} selectedLabel={driver.job_position_id == null ? "" : positionName(driver.job_position_id)} placeholder="Pozicioni" showSearchIcon={false} showClearButton={false} portalOptions disabled={savingPositionId !== null} searchOptions={(query) => jobPositions.filter((position) => position.is_active || position.id === driver.job_position_id).filter((position) => position.name.toLocaleLowerCase("sq-AL").includes(query.toLocaleLowerCase("sq-AL"))).map((position) => ({ id: position.id, label: position.name }))} onSelect={(position, details) => { if (position || details?.reason === "clear") changePosition(driver, position ? position.id : null); }} />{savingPositionId === driver.id && <span className="bt-shoferat-position-saving" role="status">Duke ruajtur…</span>}</td><td onClick={(event) => event.stopPropagation()}><DriverDocuments driver={driver} defer addLabel="Shto" documents={documentsByDriver[String(driver.id)]} loadDocuments={loadDocuments} /></td><td><div className="bt-shoferat-row-actions"><button type="button" className="bt-shoferat-icon" onClick={(event) => { event.stopPropagation(); openDriver(driver); }} aria-label={`Hap profilin e ${driver.emri}`}><Pencil size={17} /></button><button type="button" className="bt-shoferat-icon bt-shoferat-deactivate" disabled={changingId === driver.id} onClick={(event) => { event.stopPropagation(); changeActive(driver, false); }} aria-label={`Çaktivizo ${driver.emri}`} title="Çaktivizo shoferin"><UserRoundX size={17} /></button></div></td></tr>)}
    </tbody></table>{!loading && !items.length && !error && <div className="bt-shoferat-empty">Nuk u gjet asnjë shofer.</div>}{loading && <div className="bt-shoferat-empty bt-shoferat-loading" role="status"><LoaderCircle size={22} /> Duke ngarkuar shoferët…</div>}</div>
    {data && pageCount > 1 && <nav className="bt-shoferat-pages" aria-label="Faqet e shoferëve"><button type="button" aria-label="Faqja e mëparshme" disabled={loading || currentPage <= 1} onClick={() => changePage(currentPage - 1)}><ChevronLeft size={19} /></button><span>Faqja {currentPage} nga {pageCount}</span><button type="button" aria-label="Faqja tjetër" disabled={loading || currentPage >= pageCount} onClick={() => changePage(currentPage + 1)}><ChevronRight size={19} /></button></nav>}
    {showInactive && <Modal title="Shoferët joaktivë" className="bt-shoferat-inactive-modal" onClose={() => setShowInactive(false)}><div className="bt-shoferat-inactive-list">{inactiveError && <p className="bt-inline-error" role="alert">{inactiveError}</p>}{inactiveLoading && <p role="status">Duke ngarkuar shoferët…</p>}{!inactiveLoading && !inactiveData?.items?.length && !inactiveError && <p>Nuk ka shoferë joaktivë.</p>}{!inactiveLoading && inactiveData?.items?.map((driver) => <div className="bt-shoferat-inactive-row" key={driver.id}><div><strong>{driver.emri}</strong><small>{driver.telefoni || driver.embg || ""}</small></div><button type="button" className="bt-btn-primary" disabled={changingId === driver.id} onClick={() => changeActive(driver, true)}><UserRoundCheck size={17} /> {changingId === driver.id ? "Duke aktivizuar…" : "Aktivizo"}</button></div>)}{inactiveData?.pages > 1 && <nav className="bt-shoferat-pages" aria-label="Faqet e shoferëve joaktivë"><button type="button" disabled={inactiveLoading || inactivePage <= 1} onClick={() => { setInactiveLoading(true); setInactivePage(inactivePage - 1); }} aria-label="Faqja e mëparshme"><ChevronLeft size={19} /></button><span>Faqja {inactivePage} nga {inactiveData.pages}</span><button type="button" disabled={inactiveLoading || inactivePage >= inactiveData.pages} onClick={() => { setInactiveLoading(true); setInactivePage(inactivePage + 1); }} aria-label="Faqja tjetër"><ChevronRight size={19} /></button></nav>}</div></Modal>}
    {selected && !form && <Modal title={selected.emri} className="bt-shoferat-profile-modal" onClose={() => setSelected(null)}><div className="bt-shoferat-detail"><h3>Të dhënat e shoferit</h3><div className="bt-shoferat-detail-grid">{fields.map((field) => <div key={field.key}><span>{field.label}</span><strong>{field.key === "rroga" ? hiddenSalary(selected[field.key]) : field.key === "job_position_id" ? positionName(selected[field.key]) : field.key === "user_id" ? userName(selected[field.key]) : field.type === "date" ? formatDate(selected[field.key]) : selected[field.key] || "—"}</strong></div>)}</div><section className="bt-shoferat-profile-documents"><h3>Dokumentet</h3><DriverDocuments driver={selected} documents={documentsByDriver[String(selected.id)]} loadDocuments={loadDocuments} /></section>{formError && <p className="bt-inline-error">{formError}</p>}<div className="bt-shoferat-actions"><button className="bt-btn-primary" onClick={() => startEdit(selected)}><Pencil size={17} /> Ndrysho</button></div></div></Modal>}
    {form && <Modal title={form.id ? "Ndrysho shoferin" : "Shto shofer"} className="bt-shoferat-form-modal" onClose={() => { if (!saving) setForm(null); }}><form className="bt-shoferat-form" onSubmit={save}>{fields.filter((field) => form.id || field.key !== "user_id").map((field) => <label key={field.key}><span>{field.type === "date" && <CalendarDays size={15} />}{field.label}</span>{field.type === "date" ? <DateInput value={form[field.key]} onChange={(value) => setForm({ ...form, [field.key]: value })} required={field.required} /> : field.type === "select" ? <CharterReferencePicker label={field.label} value={form[field.key]} selectedLabel={field.key === "job_position_id" ? positionName(Number(form[field.key]) || null).replace(/^—$/, "") : userName(Number(form[field.key]) || null).replace(/^—$/, "")} placeholder={`Kërko ${field.label.toLocaleLowerCase("sq-AL")}`} searchOptions={(query) => (field.key === "job_position_id" ? jobPositions : users).filter((item) => item.is_active || String(item.id) === String(form[field.key])).map((item) => ({ id: item.id, label: field.key === "job_position_id" ? item.name : item.username, meta: item.is_active ? "" : "Joaktiv" })).filter((item) => item.label.toLocaleLowerCase("sq-AL").includes(query.toLocaleLowerCase("sq-AL")))} onSelect={(option) => setForm((current) => ({ ...current, [field.key]: option ? String(option.id) : "" }))} /> : <input type={field.key === "rroga" ? "password" : field.type || "text"} inputMode={field.key === "rroga" ? "decimal" : field.key === "telefoni" ? "tel" : undefined} enterKeyHint="next" autoComplete={field.key === "rroga" ? "off" : undefined} step={field.step} value={form[field.key]} required={field.required} onChange={(event) => setForm({ ...form, [field.key]: event.target.value })} />}{field.key === "licenca_transport_nderkombtar" && form.id && <small>Data ekzistuese: {formatDate(form.existingLicense)}. Zgjidhni datë vetëm nëse doni ta ndryshoni.</small>}</label>)}{formError && <p className="bt-inline-error" role="alert">{formError}</p>}<div className="bt-shoferat-actions"><button className="bt-btn-primary" disabled={saving}>{saving ? "Duke ruajtur…" : "Ruaj"}</button><button type="button" className="bt-btn-secondary" disabled={saving} onClick={() => setForm(null)}>Anulo</button></div></form></Modal>}
  </div>;
}
