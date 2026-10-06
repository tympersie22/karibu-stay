export const workspacePages = [
  "today",
  "reservations",
  "rooms",
  "finance",
  "operations",
  "team",
  "tasks",
] as const;
export const operationSections = [
  "channels",
  "rates",
  "maintenance",
  "inquiries",
  "ota",
  "reconciliation",
  "reports",
  "website",
] as const;
export type WorkspacePage = (typeof workspacePages)[number];
export type WorkspaceView = {
  page: WorkspacePage;
  operationSection: (typeof operationSections)[number];
  selectedId: string;
  workOrderId: string;
  newBooking: boolean;
  newRoom: boolean;
  editingRoomId: string;
  openDocumentId: string;
};
export const homeView: WorkspaceView = {
  page: "today",
  operationSection: "rates",
  selectedId: "",
  workOrderId: "",
  newBooking: false,
  newRoom: false,
  editingRoomId: "",
  openDocumentId: "",
};
type Params = Record<string, string | string[] | undefined>;
const one = (value: string | string[] | undefined) =>
  typeof value === "string" ? value : "";
const id = (value: string | string[] | undefined) =>
  /^[a-zA-Z0-9_-]{1,100}$/.test(one(value)) ? one(value) : "";
export function readWorkspaceView(params: Params): WorkspaceView {
  const page = workspacePages.find((p) => p === one(params.view)) ?? "today";
  return {
    page,
    operationSection:
      operationSections.find((s) => s === one(params.section)) ?? "rates",
    selectedId: page === "reservations" ? id(params.stay) : "",
    workOrderId: id(params.work),
    newBooking: page === "reservations" && params.booking === "new",
    newRoom: page === "rooms" && params.room === "new",
    editingRoomId: page === "rooms" ? id(params.editRoom) : "",
    openDocumentId: page === "reservations" ? id(params.document) : "",
  };
}
export function workspaceParams(view: WorkspaceView): Record<string, string> {
  const params: Record<string, string> = { view: view.page };
  if (view.page === "operations") params.section = view.operationSection;
  if (view.page === "reservations") {
    if (view.selectedId) params.stay = view.selectedId;
    if (view.newBooking) params.booking = "new";
    if (view.openDocumentId && view.selectedId)
      params.document = view.openDocumentId;
  }
  if (view.workOrderId) params.work = view.workOrderId;
  if (view.page === "rooms") {
    if (view.newRoom) params.room = "new";
    if (view.editingRoomId) params.editRoom = view.editingRoomId;
  }
  return params;
}
export function parentWorkspaceView(view: WorkspaceView): WorkspaceView {
  if (view.workOrderId) return { ...view, workOrderId: "" };
  if (view.openDocumentId) return { ...view, openDocumentId: "" };
  if (view.newBooking || view.selectedId)
    return { ...view, newBooking: false, selectedId: "" };
  if (view.newRoom || view.editingRoomId)
    return { ...view, newRoom: false, editingRoomId: "" };
  return homeView;
}
