import { MapPin, MapPinned, Pentagon } from "lucide-react";
import { NavLink, Outlet, useLocation } from "react-router-dom";

export default function GpsTabs() {
  const location = useLocation();
  return <div className="bt-maarif-shell bt-gps-shell">
    <nav className="bt-maarif-tabs bt-gps-module-tabs" aria-label="Modulet GPS">
      <NavLink to="/gps" end><MapPin size={17} /><span>Pozicionet</span></NavLink>
      <NavLink to="/gps/trajectory"><svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d="M4 5h16M4 19C4 11 8 5 12 5s8 6 8 14"/><circle cx="4" cy="5" r="2" fill="white"/><circle cx="12" cy="5" r="2" fill="white"/><circle cx="20" cy="5" r="2" fill="white"/><circle cx="4" cy="19" r="2" fill="white"/><circle cx="20" cy="19" r="2" fill="white"/></svg><span>Trajektorja</span></NavLink>
      <NavLink to="/gps/pois"><MapPinned size={17} /><span>Pikat e interesit</span></NavLink>
      <NavLink to="/gps/rois"><Pentagon size={17} /><span>Zonat e interesit</span></NavLink>
    </nav>
    <div className="bt-route-stage" key={location.pathname}><Outlet /></div>
  </div>;
}
