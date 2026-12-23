import { api, query, resource } from "./client";
import { loadUserProfile } from "../auth";

export const authApi = {
  me: loadUserProfile,
  changePassword: (b) =>
    api("/auth/change-password", { method: "POST", body: JSON.stringify(b) }),
};
export const expensesApi = {
  list: (params) => api(`/expenses${query(params)}`),
  summary: (params) => api(`/expenses/summary${query(params)}`),
  get: (id) => api(`/expenses/${id}`),
  details: (id) => api(`/expenses/${id}/details`),
  getBySource: (category, expenseId) => api(`/expenses/source/${category}/${expenseId}`),
  create: (body) => api("/expenses", { method: "POST", body: JSON.stringify(body) }),
  update: (id, body) => api(`/expenses/${id}`, { method: "PATCH", body: JSON.stringify(body) }),
  remove: (id) => api(`/expenses/${id}`, { method: "DELETE" }),
};
export const rolesApi = {
  list: () => api("/auth/roles"),
  create: (body) => api("/auth/roles", { method: "POST", body: JSON.stringify(body) }),
  update: (id, body) => api(`/auth/roles/${id}`, { method: "PATCH", body: JSON.stringify(body) }),
  deactivate: (id) => api(`/auth/roles/${id}`, { method: "DELETE" }),
};
export const usersApi = {
  list: () => api("/auth/users"),
  get: (id) => api(`/auth/users/${id}`),
  create: (body) => api("/auth/users", { method: "POST", body: JSON.stringify(body) }),
  update: (id, body) => api(`/auth/users/${id}`, { method: "PATCH", body: JSON.stringify(body) }),
  cashRegisterAssignments: (id) => api(`/auth/users/${id}/cash-register-assignments`),
  createCashRegisterAssignment: (id, body) => api(`/auth/users/${id}/cash-register-assignments`, { method: "POST", body: JSON.stringify(body) }),
  deleteCashRegisterAssignment: (id, assignmentId) => api(`/auth/users/${id}/cash-register-assignments/${assignmentId}`, { method: "DELETE" }),
  assignRole: (id, roleId) => api(`/auth/users/${id}/role`, { method: "PATCH", body: JSON.stringify({ role_id: roleId }) }),
};
export const documentTypesApi = {
  list: () => api("/documents/document-types?include_inactive=true"),
  create: (body) => api("/documents/document-types", { method: "POST", body: JSON.stringify(body) }),
  update: (id, body) => api(`/documents/document-types/${id}`, { method: "PATCH", body: JSON.stringify(body) }),
};
export const documentsApi = {
  list: (params) => api(`/documents${query(params)}`),
  upload: (formData) => api("/documents", { method: "POST", body: formData }),
  remove: (id) => api(`/documents/${id}`, { method: "DELETE" }),
  view: (id) => api(`/documents/${id}/view`, { responseType: "blob" }),
  download: (id) => api(`/documents/${id}/download`, { responseType: "blob" }),
};
export const vehiclesApi = resource("/vehicles");
export const autobusiApi = {
  list: (params) => api(`/autobusi${query(params)}`),
  create: (body) => api("/autobusi", { method: "POST", body: JSON.stringify(body) }),
  update: (id, body) => api(`/autobusi/${id}`, { method: "PUT", body: JSON.stringify(body) }),
  setActive: (id, isActive) => api(`/autobusi/${id}/active`, { method: "PATCH", body: JSON.stringify({ is_active: isActive }) }),
  remove: (id) => api(`/autobusi/${id}`, { method: "DELETE" }),
};
export const busExtApi = {
  list: (params) => api(`/busext${query(params)}`),
  create: (body) => api("/busext", { method: "POST", body: JSON.stringify(body) }),
  update: (id, body) => api(`/busext/${id}`, { method: "PUT", body: JSON.stringify(body) }),
  setActive: (id, isActive) => api(`/busext/${id}/active`, { method: "PATCH", body: JSON.stringify({ is_active: isActive }) }),
  remove: (id) => api(`/busext/${id}`, { method: "DELETE" }),
};
export const chartersApi = {
  list: (params) => api(`/charters${query(params)}`),
  overview: (params) => api(`/charters/overview${query(params)}`),
  get: (id) => api(`/charters/${id}`),
  create: (body) => api("/charters", { method: "POST", body: JSON.stringify(body) }),
  update: (id, body) => api(`/charters/${id}`, { method: "PUT", body: JSON.stringify(body) }),
  remove: (id) => api(`/charters/${id}`, { method: "DELETE" }),
};
export const fuelTanksApi = {
  list: (params) => api(`/fuel/tanks${query(params)}`),
  get: (id) => api(`/fuel/tanks/${id}`),
  create: (body) => api("/fuel/tanks", { method: "POST", body: JSON.stringify(body) }),
  update: (id, body) => api(`/fuel/tanks/${id}`, { method: "PUT", body: JSON.stringify(body) }),
  remove: (id) => api(`/fuel/tanks/${id}`, { method: "DELETE" }),
};
export const fuelTransactionsApi = {
  list: (params) => api(`/fuel/transactions${query(params)}`),
  listUnmapped: (params) => api(`/fuel/transactions/unmapped${query(params)}`),
  get: (id) => api(`/fuel/transactions/${id}`),
  createIncoming: (body) => api("/fuel/transactions/incoming", { method: "POST", body: JSON.stringify(body) }),
};
export const fuelSuppliersApi = {
  list: (params) => api(`/fuel/suppliers${query(params)}`),
  get: (id) => api(`/fuel/suppliers/${id}`),
  create: (body) => api("/fuel/suppliers", { method: "POST", body: JSON.stringify(body) }),
  update: (id, body) => api(`/fuel/suppliers/${id}`, { method: "PUT", body: JSON.stringify(body) }),
  remove: (id) => api(`/fuel/suppliers/${id}`, { method: "DELETE" }),
};
export const fuelRefuellingLocationsApi = {
  list: () => api("/fuel/refuelling-locations"),
  get: (id) => api(`/fuel/refuelling-locations/${id}`),
  create: (body) => api("/fuel/refuelling-locations", { method: "POST", body: JSON.stringify(body) }),
  update: (id, body) => api(`/fuel/refuelling-locations/${id}`, { method: "PUT", body: JSON.stringify(body) }),
  remove: (id) => api(`/fuel/refuelling-locations/${id}`, { method: "DELETE" }),
};
export const fuelExternalRefuellingsApi = {
  list: (params) => api(`/fuel/external-refuellings${query(params)}`),
  get: (id) => api(`/fuel/external-refuellings/${id}`),
  create: (body) => api("/fuel/external-refuellings", { method: "POST", body: JSON.stringify(body) }),
  update: (id, body) => api(`/fuel/external-refuellings/${id}`, { method: "PUT", body: JSON.stringify(body) }),
  remove: (id) => api(`/fuel/external-refuellings/${id}`, { method: "DELETE" }),
};
export const fuelLedgerApi = {
  list: (params) => api(`/fuel/ledger${query(params)}`),
};
export const fuelReportsApi = {
  monthlyBuses: (params) => api(`/fuel/raports/buses/monthly${query(params)}`),
  busLast12Months: (registration, params) => api(`/fuel/raports/buses/${encodeURIComponent(registration)}/monthly${query(params)}`),
};
export const fuelStaffVehiclesApi = {
  list: (params) => api(`/fuel/staff-vehicles${query(params)}`),
  get: (id) => api(`/fuel/staff-vehicles/${id}`),
  create: (body) => api("/fuel/staff-vehicles", { method: "POST", body: JSON.stringify(body) }),
  update: (id, body) => api(`/fuel/staff-vehicles/${id}`, { method: "PATCH", body: JSON.stringify(body) }),
};
export const fuelExternalCustomersApi = resource("/fuel/external-customers");
export const fuelExternalTransactionsApi = {
  list: (params) => api(`/fuel/external-transactions${query(params)}`),
  summary: () => api("/fuel/external-transactions/summary"),
  customerSummaries: () => api("/fuel/external-transactions/customer-summaries"),
  get: (transactionId) => api(`/fuel/external-transactions/${transactionId}`),
  update: (transactionId, body) => api(`/fuel/external-transactions/${transactionId}`, { method: "PATCH", body: JSON.stringify(body) }),
};
export const charterAssignmentsApi = {
  buses: (charterId, params) => api(`/charters/${charterId}/bus-assignments${query(params)}`),
  assignBus: (charterId, busId) => api(`/charters/${charterId}/bus-assignments`, { method: "POST", body: JSON.stringify({ bus_id: busId }) }),
  bus: (assignmentId) => api(`/charter-bus-assignments/${assignmentId}`),
  removeBus: (assignmentId) => api(`/charter-bus-assignments/${assignmentId}`, { method: "DELETE" }),
  drivers: (busAssignmentId, params) => api(`/charter-bus-assignments/${busAssignmentId}/drivers${query(params)}`),
  assignDriver: (busAssignmentId, driverId) => api(`/charter-bus-assignments/${busAssignmentId}/drivers`, { method: "POST", body: JSON.stringify({ driver_id: driverId }) }),
  driver: (assignmentId) => api(`/charter-driver-bus-assignments/${assignmentId}`),
  removeDriver: (assignmentId) => api(`/charter-driver-bus-assignments/${assignmentId}`, { method: "DELETE" }),
};
export const charterPaymentsApi = {
  all: (params) => api(`/charters/payments${query(params)}`),
  list: (charterId) => api(`/charters/${charterId}/payments`),
  summary: (charterId) => api(`/charters/${charterId}/payments/summary`),
  create: (charterId, body) => api(`/charters/${charterId}/payments`, { method: "POST", body: JSON.stringify(body) }),
};
export const patenNalogsApi = {
  list: (params) => api(`/paten-nalogs${query(params)}`),
  create: (busAssignmentId, body) => api(`/charter-bus-assignments/${busAssignmentId}/paten-nalog`, { method: "POST", body: JSON.stringify(body) }),
  pdf: (id) => api(`/paten-nalogs/${id}/pdf`, { responseType: "blob" }),
};
export const driversApi = resource("/drivers");
export const shoferiApi = {
  ...resource("/shoferi"),
  select: (params) => api(`/shoferi/select${query(params)}`),
  setActive: (id, isActive) => api(`/shoferi/${id}/active`, { method: "PATCH", body: JSON.stringify({ is_active: isActive }) }),
};
export const jobPositionsApi = {
  list: (params) => api(`/job-positions${query(params)}`),
  create: (body) => api("/job-positions", { method: "POST", body: JSON.stringify(body) }),
  update: (id, body) => api(`/job-positions/${id}`, { method: "PATCH", body: JSON.stringify(body) }),
  remove: (id) => api(`/job-positions/${id}`, { method: "DELETE" }),
};

export const transportCardsApi = {
  getForStudent: (studentId) => api(`/transport-cards/students/${studentId}`),
  issue: (studentId, body) => api(`/transport-cards/students/${studentId}`, {
    method: "POST", body: JSON.stringify(body),
  }),
  update: (studentId, body) => api(`/transport-cards/students/${studentId}`, {
    method: "PATCH", body: JSON.stringify(body),
  }),
  remove: (studentId) => api(`/transport-cards/students/${studentId}`, { method: "DELETE" }),
};

export const cardPaymentsApi = {
  forStudent: (studentId) => api(`/card-payments/students/${studentId}`),
  create: (studentId, body) => api(`/card-payments/students/${studentId}`, {
    method: "POST", body: JSON.stringify(body),
  }),
  update: (paymentId, body) => api(`/card-payments/${paymentId}`, {
    method: "PATCH", body: JSON.stringify(body),
  }),
  remove: (paymentId) => api(`/card-payments/${paymentId}`, { method: "DELETE" }),
};

export const safefleetApi = {
  vehicles: () => api("/safefleet/vehicles"),
  vehicle: (id) => api(`/safefleet/vehicles/${id}`),
  presences: (id, params) => api(`/safefleet/vehicles/${id}/presences${query(params)}`),
  journeys: (id, params) => api(`/safefleet/vehicles/${id}/journeys${query(params)}`),
  pois: () => api("/safefleet/pois"),
  poi: (id) => api(`/safefleet/pois/${id}`),
  createPoi: (body) => api("/safefleet/fleets/mine/pois", { method: "POST", body: JSON.stringify(body) }),
  deletePoi: (id) => api(`/safefleet/pois/${id}`, { method: "DELETE" }),
  rois: () => api("/safefleet/rois"),
  roi: (id) => api(`/safefleet/rois/${id}`),
  createRoi: (body) => api("/safefleet/fleets/mine/rois", { method: "POST", body: JSON.stringify(body) }),
  deleteRoi: (id) => api(`/safefleet/rois/${id}`, { method: "DELETE" }),
};
