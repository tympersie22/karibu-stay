import { useEffect, useRef, type RefObject, type SetStateAction } from "react";
import { router, useGlobalSearchParams } from "expo-router";
import {
  homeView,
  parentWorkspaceView,
  readWorkspaceView,
  workspaceParams,
  type WorkspaceView,
} from "./workspace-route";

/** Coalesces changes made by one interaction into one Expo Router entry. */
export function useWorkspaceNavigation(content: RefObject<HTMLElement | null>) {
  const params = useGlobalSearchParams();
  const view = readWorkspaceView(params);
  const routeKey = JSON.stringify(workspaceParams(view));
  const draft = useRef(view);
  const scheduled = useRef(false);
  const active = useRef(true);
  const scrollPositions = useRef(new Map<string, number>());
  useEffect(() => {
    draft.current = readWorkspaceView(JSON.parse(routeKey));
    const frame = requestAnimationFrame(() => {
      content.current?.scrollTo({
        top: scrollPositions.current.get(routeKey) ?? 0,
      });
    });
    return () => cancelAnimationFrame(frame);
  }, [routeKey, content]);
  useEffect(() => {
    active.current = true;
    return () => {
      active.current = false;
    };
  }, []);
  const set = <K extends keyof WorkspaceView>(
    key: K,
    value: SetStateAction<WorkspaceView[K]>,
  ) => {
    if (!scheduled.current)
      scrollPositions.current.set(routeKey, content.current?.scrollTop ?? 0);
    draft.current = {
      ...draft.current,
      [key]:
        typeof value === "function"
          ? (value as (old: WorkspaceView[K]) => WorkspaceView[K])(
              draft.current[key],
            )
          : value,
    };
    if (scheduled.current) return;
    scheduled.current = true;
    queueMicrotask(() => {
      scheduled.current = false;
      if (!active.current) return;
      const next = workspaceParams(draft.current);
      if (JSON.stringify(next) !== routeKey)
        router.push({ pathname: "/workspace", params: next });
    });
  };
  const back = (locale: "en" | "sw") => {
    scrollPositions.current.set(routeKey, content.current?.scrollTop ?? 0);
    if (router.canGoBack()) router.back();
    else if (routeKey !== JSON.stringify(workspaceParams(homeView)))
      router.replace({
        pathname: "/workspace",
        params: workspaceParams(parentWorkspaceView(view)),
      });
    else
      window.location.assign(
        `https://karibu-stay-public.mbwanaally1088.workers.dev/karibu/${locale}/`,
      );
  };
  return {
    ...view,
    back,
    setPage: (value: SetStateAction<WorkspaceView["page"]>) =>
      set("page", value),
    setOperationSection: (
      value: SetStateAction<WorkspaceView["operationSection"]>,
    ) => set("operationSection", value),
    setSelectedId: (value: SetStateAction<string>) => set("selectedId", value),
    setWorkOrderId: (value: SetStateAction<string>) =>
      set("workOrderId", value),
    setNewBooking: (value: SetStateAction<boolean>) => set("newBooking", value),
    setNewRoom: (value: SetStateAction<boolean>) => set("newRoom", value),
    setEditingRoomId: (value: SetStateAction<string>) =>
      set("editingRoomId", value),
    setOpenDocumentId: (value: SetStateAction<string>) =>
      set("openDocumentId", value),
  };
}
