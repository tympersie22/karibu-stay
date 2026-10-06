import { test } from "node:test";
import assert from "node:assert/strict";
import {
  homeView,
  readWorkspaceView,
  workspaceParams,
  parentWorkspaceView,
} from "../src/live/workspace-route.ts";

test("deep links restore a known workspace page and reject unknown views and identifiers", () => {
  assert.equal(readWorkspaceView({ view: "tasks" }).page, "tasks");
  assert.equal(
    readWorkspaceView({ view: "operations", section: "channels" })
      .operationSection,
    "channels",
  );
  assert.equal(
    readWorkspaceView({ view: "operations", section: "reports" })
      .operationSection,
    "reports",
  );
  assert.equal(
    readWorkspaceView({ view: "unknown", work: "<script>" }).page,
    "today",
  );
  assert.equal(
    readWorkspaceView({ view: "rooms", stay: "guest_123" }).selectedId,
    "",
  );
  assert.equal(readWorkspaceView({ view: ["finance", "tasks"] }).page, "today");
});
test("Back from direct links closes the innermost document, stay or work order first", () => {
  const stay = {
    ...homeView,
    page: "reservations" as const,
    selectedId: "stay_123",
    openDocumentId: "doc_456",
  };
  assert.equal(parentWorkspaceView(stay).openDocumentId, "");
  assert.equal(parentWorkspaceView(stay).selectedId, "stay_123");
  assert.equal(
    parentWorkspaceView({ ...stay, openDocumentId: "" }).selectedId,
    "",
  );
  assert.equal(
    parentWorkspaceView({ ...homeView, page: "tasks", workOrderId: "work_123" })
      .page,
    "tasks",
  );
  assert.equal(
    parentWorkspaceView({ ...homeView, page: "team" }).page,
    "today",
  );
});
test("navigation carries opaque identifiers only for the relevant page", () => {
  const view = {
    ...homeView,
    page: "rooms" as const,
    selectedId: "stay_123",
    openDocumentId: "doc_123",
    editingRoomId: "room_123",
  };
  assert.deepEqual(workspaceParams(view), {
    view: "rooms",
    editRoom: "room_123",
  });
  assert.equal(
    readWorkspaceView(workspaceParams(view)).editingRoomId,
    "room_123",
  );
});
