import { useEffect, useSyncExternalStore } from "react";
import { Navigate, Route, Routes } from "react-router-dom";
import { getAuthStatus, initializeAuth, subscribeAuth } from "./auth";
import LoginPage from "./LoginPage";
import DashboardLayout from "./DashboardLayout";
import MaarifTabs from "./MaarifTabs";
import StudentsPage from "./StudentsPage";
import VehiclesManagementPage from "./VehiclesManagementPage";
import { AccountPage, AreasPage, DriversPage } from "./PortalPages";
import IncomePage from "./IncomePage";
import FuelTanksPage from "./FuelTanksPage";
import FuelSuppliersPage from "./FuelSuppliersPage";
import FuelExternalCustomersPage from "./FuelExternalCustomersPage";
import FuelCustomerManagementPage from "./FuelCustomerManagementPage";
import FuelRefuellingLocationsPage from "./FuelRefuellingLocationsPage";
import FuelExternalRefuellingsPage from "./FuelExternalRefuellingsPage";
import FuelLedgerPage from "./FuelLedgerPage";
import FuelReportsPage from "./FuelReportsPage";
import FuelStaffVehiclesPage from "./FuelStaffVehiclesPage";
import FuelTabs from "./FuelTabs";
import GpsPage from "./GpsPage";
import GpsTabs from "./GpsTabs";
import GpsPlacesPage from "./GpsPlacesPage";
import ShoferatPage from "./ShoferatPage";
import AutobusatPage from "./AutobusatPage";
import ChartersPage from "./ChartersPage";
import CharterTabs from "./CharterTabs";
import CharterFinancePage from "./CharterFinancePage";
import AcademicCalendarPage from "./AcademicCalendarPage";
import StudentCardsPage from "./StudentCardsPage";
import PaymentFollowupRulesPage from "./PaymentFollowupRulesPage";
import MessagesPage from "./MessagesPage";
import AccountsRolesPage from "./AccountsRolesPage";
import CashRegistersPage from "./CashRegistersPage";
import DocumentTypesPage from "./DocumentTypesPage";
import MaarifCashPage from "./MaarifCashPage";
import MonthlyPaymentsPage from "./MonthlyPaymentsPage";
import StudentDebtsPage from "./StudentDebtsPage";
import ScanPage from "./ScanPage";
import TaxReturnPage from "./TaxReturnPage";
import PublicStudentPage from "./PublicStudentPage";
import "./bashkimtours.css";
import logo from "./assets/bashkimtours_logo.png";

const Guard = ({ children }) =>
  getAuthStatus() === "authenticated" ? children : <Navigate to="/" replace />;

export default function BashkimToursApp() {
  const status = useSyncExternalStore(subscribeAuth, getAuthStatus);
  useEffect(() => { initializeAuth(); }, []);
  if (status === "initializing") return (
    <main className="bt-startup" role="status" aria-live="polite" aria-label="Duke hapur Bashkim Tours">
      <div className="bt-startup-glow" aria-hidden="true" />
      <div className="bt-startup-content">
        <div className="bt-startup-logo-wrap">
          <img src={logo} alt="Bashkim Tours" className="bt-startup-logo" />
        </div>
        <div className="bt-startup-copy">
          <h1>Bashkim Tours</h1>
          <p>Udhëtimi juaj fillon këtu.</p>
        </div>
        <div className="bt-startup-progress" aria-hidden="true"><span /></div>
        <p className="bt-startup-status">Duke ngarkuar aplikacionin…</p>
      </div>
    </main>
  );
  if (status === "unavailable") return <main role="status">Nuk mund të lidhemi me serverin. <button onClick={() => window.location.reload()}>Provo përsëri</button></main>;
  return (
    <Routes>
      <Route
        path="/"
        element={
          status === "authenticated" ? (
            <Navigate to="/students" replace />
          ) : (
            <LoginPage />
          )
        }
      />
      <Route path="/student/:qrToken" element={<PublicStudentPage />} />
      <Route
        element={
          <Guard>
            <DashboardLayout />
          </Guard>
        }
      >
        <Route element={<MaarifTabs />}>
          <Route path="students" element={<StudentsPage />} />
          <Route path="debts" element={<StudentDebtsPage />} />
          <Route path="skano" element={<ScanPage />} />
          <Route path="cards" element={<StudentCardsPage />} />
          <Route path="areas" element={<AreasPage />} />
          <Route path="vehicles" element={<VehiclesManagementPage />} />
          <Route path="drivers" element={<DriversPage />} />
          <Route path="calendar" element={<AcademicCalendarPage />} />
          <Route path="followup-rules" element={<PaymentFollowupRulesPage />} />
          <Route path="payments" element={<MonthlyPaymentsPage />} />
          <Route path="arka" element={<MaarifCashPage />} />
        </Route>
        <Route path="account" element={<AccountPage />} />
        <Route path="tax-return/scan" element={<TaxReturnPage autoOpen />} />
        <Route path="tax-return" element={<div className="bt-page bt-tax-return"><header className="bt-page-header"><div><h1>Tax Return Raporte</h1><p>Këtu do të shfaqen raportet e deklarimit tatimor.</p></div></header></div>} />
        <Route path="income" element={<IncomePage />} />
        <Route path="gps" element={<GpsTabs />}>
          <Route index element={<GpsPage />} />
          <Route path="trajectory" element={<GpsPage trajectory />} />
          <Route path="pois" element={<GpsPlacesPage kind="poi" />} />
          <Route path="rois" element={<GpsPlacesPage kind="roi" />} />
        </Route>
        <Route path="fuel" element={<FuelTabs />}>
          <Route path="ledger" element={<FuelLedgerPage />} />
          <Route path="reports" element={<FuelReportsPage />} />
          <Route index element={<FuelTanksPage />} />
          <Route path="external-refuellings" element={<FuelExternalRefuellingsPage />} />
          <Route path="suppliers" element={<FuelSuppliersPage />} />
          <Route path="external-customers" element={<FuelExternalCustomersPage />} />
          <Route path="customer-management" element={<FuelCustomerManagementPage />} />
          <Route path="refuelling-locations" element={<FuelRefuellingLocationsPage />} />
          <Route path="staff-vehicles" element={<FuelStaffVehiclesPage />} />
        </Route>
        <Route path="shoferat" element={<ShoferatPage />} />
        <Route path="autobusat" element={<AutobusatPage />} />
        <Route path="charters" element={<CharterTabs />}>
          <Route index element={<ChartersPage />} />
          <Route path="payments" element={<CharterFinancePage />} />
          <Route path="cash" element={<MaarifCashPage registerType="EXCURSION" />} />
        </Route>
        <Route path="messages" element={<MessagesPage />} />
        <Route path="settings/accounts-roles" element={<AccountsRolesPage />} />
        <Route path="settings/cash-registers" element={<CashRegistersPage />} />
        <Route path="settings/document-types" element={<DocumentTypesPage />} />
      </Route>
      <Route path="*" element={<Navigate to="/" replace />} />
    </Routes>
  );
}
