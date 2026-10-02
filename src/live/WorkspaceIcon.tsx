export type IconName =
  | "dashboard"
  | "calendar"
  | "rooms"
  | "wallet"
  | "tools"
  | "chart"
  | "globe"
  | "search"
  | "arrow"
  | "plus"
  | "chevron"
  | "clock"
  | "check"
  | "close"
  | "sun"
  | "moon"
  | "people"
  | "inbox"
  | "settings"
  | "leaf";
const paths: Record<IconName, string> = {
  dashboard: "M3 3h7v7H3z M14 3h7v7h-7z M3 14h7v7H3z M14 14h7v7h-7z",
  calendar:
    "M5 5h14a2 2 0 0 1 2 2v12a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V7a2 2 0 0 1 2-2z M7 3v4 M17 3v4 M3 11h18 M7 15h3 M14 15h3",
  rooms: "M4 21V3h13v18 M2 21h20 M9 12h1 M17 8h3v13",
  wallet: "M3 6h16v14H3z M3 6V4h14v2 M15 11h6v5h-6z M17.5 13.5h.1",
  tools:
    "M14 6a5 5 0 0 0-6 6L3 17a2.8 2.8 0 0 0 4 4l5-5a5 5 0 0 0 6-6l-3 3-4-4z",
  chart: "M4 3v17h17 M8 15l4-5 4 2 5-8",
  globe:
    "M21 12a9 9 0 1 1-18 0 9 9 0 0 1 18 0 M3 12h18 M12 3c5 5 5 13 0 18-5-5-5-13 0-18",
  search: "M17 10a7 7 0 1 1-14 0 7 7 0 0 1 14 0 M15 15l6 6",
  arrow: "M5 12h14 M13 6l6 6-6 6",
  plus: "M12 5v14 M5 12h14",
  chevron: "M9 5l7 7-7 7",
  clock: "M21 12a9 9 0 1 1-18 0 9 9 0 0 1 18 0 M12 7v5l3 2",
  check: "M5 12l4 4L19 6",
  close: "M6 6l12 12 M6 18L18 6",
  sun: "M16 12a4 4 0 1 1-8 0 4 4 0 0 1 8 0 M12 2v2 M12 20v2 M2 12h2 M20 12h2 M5 5l1.5 1.5 M17.5 17.5L19 19 M5 19l1.5-1.5 M17.5 6.5L19 5",
  moon: "M20 14a8 8 0 0 1-10-10 9 9 0 1 0 10 10z",
  people:
    "M9 8a3 3 0 1 1-6 0 3 3 0 0 1 6 0 M21 8a3 3 0 1 1-6 0 3 3 0 0 1 6 0 M1 20v-2a5 5 0 0 1 10 0v2 M13 20v-2a5 5 0 0 1 10 0v2",
  inbox: "M4 4h16l2 12v4H2v-4z M2 16h6l2 3h4l2-3h6",
  settings:
    "M12 8a4 4 0 1 1 0 8 4 4 0 0 1 0-8 M12 2v3 M12 19v3 M2 12h3 M19 12h3 M5 5l2 2 M17 17l2 2 M5 19l2-2 M17 7l2-2",
  leaf: "M20 3C8 2 2 9 6 16c7 4 14-2 14-13 M4 21L15 10",
};
export function WorkspaceIcon({
  name,
  size = 18,
}: {
  name: IconName;
  size?: number;
}) {
  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.6"
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
    >
      <path d={paths[name]} />
    </svg>
  );
}
