// Our own 16×16 icons in the spirit of Office 2007 (no Microsoft artwork). Shared ones come from ClassicMail.
// <Icon name="save" size={32} /> scales the same drawing.
import type { JSX } from "react";

const folder = (fill = "#f6d77a", stroke = "#c19a33") => (
  <>
    <path d="M1.5 4.5v8h13v-7H7.5l-1.5-1.5h-4.5z" fill={fill} stroke={stroke} />
    <path d="M1.5 6.5h13" stroke="#fff3c4" />
  </>
);

export const ICONS: Record<string, JSX.Element> = {
  folder: folder(),
  "save-as": (
    <>
      <path d="M1.5 1.500h10l2 2v5l-5 5h-7z" fill="#5b8bd6" stroke="#2a4f8a" />
      <rect x="4" y="1.5" width="7" height="4" fill="#fff" stroke="#2a4f8a" />
      <path d="M7.5 14.500l1-3 5-5 2 2-5 5z" fill="#f7c65b" stroke="#8a5a12" strokeLinejoin="round" />
    </>
  ),
  email: (
    <>
      <rect x="1.5" y="3.5" width="13" height="9" rx=".5" fill="#fff" stroke="#2a4f8a" />
      <path d="M1.5 4l6.5 5 6.5-5M1.5 12.500l4.5-5M14.5 12.500l-4.5-5" fill="none" stroke="#2a4f8a" />
    </>
  ),
  "print-preview": (
    <>
      <path d="M2.5 1.500h6l3 3v10h-9z" fill="#fff" stroke="#8d8d8d" />
      <path d="M4.5 5.500h4M4.5 7.500h3" stroke="#9db7dd" />
      <circle cx="9.5" cy="9.5" r="3" fill="#dbe7f8" stroke="#2a4f8a" strokeWidth="1.2" />
      <path d="M11.8 11.800l2.7 2.7" stroke="#8a5a12" strokeWidth="1.8" />
    </>
  ),
  compare: (
    <>
      <path d="M1.5 1.500h6v10h-6z" fill="#fff" stroke="#8d8d8d" />
      <path d="M8.5 4.500h6v10h-6z" fill="#fff" stroke="#2a4f8a" />
      <path d="M3 4.500h3M3 8.500h3" stroke="#9db7dd" />
      <path d="M3 6.500h3" stroke="#c0392b" />
      <path d="M10 7.500h3M10 11.500h3" stroke="#9db7dd" />
      <path d="M10 9.500h3" stroke="#2e8b3d" />
    </>
  ),
  recipients: (
    <>
      <rect x="1.5" y="2.5" width="13" height="11" fill="#fff" stroke="#2a4f8a" />
      <path d="M1.5 5.500h13" stroke="#2a4f8a" />
      <rect x="2" y="3" width="12" height="2" fill="#dbe7f8" />
      <circle cx="4.5" cy="8" r="1.2" fill="#e0a050" />
      <path d="M2.5 11.500c0-2.5 4-2.5 4 0z" fill="#5b8bd6" />
      <path d="M8.5 8h4M8.5 10.500h4" stroke="#9db7dd" />
    </>
  ),
  "merge-field": (
    <>
      <path d="M2.5 1.500h8l3 3v10h-11z" fill="#fff" stroke="#8d8d8d" />
      <path d="M6.5 6L4 8.5 6.5 11M9.5 6L12 8.5 9.5 11" fill="none" stroke="#2c62b4" strokeWidth="1.5" />
    </>
  ),
  address: (
    <>
      <rect x="1.5" y="2.5" width="13" height="11" fill="#fff" stroke="#8d8d8d" />
      <path d="M4 5.5h5M4 8h7M4 10.5h4" stroke="#2c62b4" />
    </>
  ),
  greeting: (
    <>
      <path d="M2.5 1.5h8l3 3v10h-11z" fill="#fff" stroke="#8d8d8d" />
      <path d="M4.5 5h4.5" stroke="#2c62b4" strokeWidth="1.5" />
      <path d="M4.5 8h7M4.5 10h7M4.5 12h5" stroke="#b9c9df" />
    </>
  ),
  envelope: (
    <>
      <rect x="1.5" y="3.5" width="13" height="9" fill="#fdf6e3" stroke="#8a6d3b" />
      <rect x="11" y="5" width="2" height="2" fill="#d13434" />
      <path d="M6 9h4M6 10.500h3" stroke="#8a6d3b" />
    </>
  ),
  "mail-merge": (
    <>
      <path d="M1.5 1.500h6v8h-6z" fill="#fff" stroke="#8d8d8d" />
      <path d="M3 4h3M3 6h3" stroke="#9db7dd" />
      <rect x="5.5" y="7.5" width="9" height="6" fill="#fff" stroke="#2a4f8a" />
      <path d="M5.5 8l4.5 3 4.5-3" fill="none" stroke="#2a4f8a" />
    </>
  ),
  "folder-open": (
    <>
      <path d="M1.5 4.5v8h11l2-6h-7.5l-1.5-1.5h-4z" fill="#f6d77a" stroke="#c19a33" />
      <path d="M1.5 12.5l2-5.5h11" fill="#fbe7a4" stroke="#c19a33" />
    </>
  ),
  new: (
    <>
      <path d="M3.5 1.5h6l3 3v10h-9z" fill="#fff" stroke="#5579b8" />
      <path d="M9.5 1.5v3h3" fill="#dbe7f8" stroke="#5579b8" />
    </>
  ),
  print: (
    <>
      <rect x="4.5" y="1.5" width="7" height="4" fill="#fff" stroke="#5c5c5c" />
      <rect x="1.5" y="5.5" width="13" height="6" rx="1" fill="#b8c4d4" stroke="#5c5c5c" />
      <rect x="4.5" y="9.5" width="7" height="5" fill="#fff" stroke="#5c5c5c" />
      <circle cx="12.5" cy="7.5" r=".8" fill="#2f9a2f" />
    </>
  ),
  "delete-red": <path d="M3.5 3.5l9 9M12.5 3.5l-9 9" stroke="#d13434" strokeWidth="2.2" strokeLinecap="round" />,
  translate: (
    <>
      <rect x="1.5" y="1.5" width="8" height="8" rx="1" fill="#e8f0fb" stroke="#5579b8" />
      <path d="M3.3 7.6 5.5 3l2.2 4.6M4.1 6h2.8" fill="none" stroke="#2858a5" strokeWidth=".9" />
      <rect x="6.5" y="6.5" width="8" height="8" rx="1" fill="#fff" stroke="#3c8a3c" />
      <path d="M8.6 8.6h3.6v4.2M8.6 12.8h3.9" fill="none" stroke="#2e7d32" strokeWidth=".9" />
    </>
  ),
  find: (
    <>
      <circle cx="6.5" cy="6.5" r="4" fill="#e8f2ff" stroke="#2c62b4" strokeWidth="1.3" />
      <path d="M9.5 9.5l4.5 4.5" stroke="#6b4a1e" strokeWidth="2.4" strokeLinecap="round" />
    </>
  ),
  attachment: <path d="M10.5 4.5v6a2.5 2.5 0 0 1-5 0v-7a1.6 1.6 0 0 1 3.2 0v6.5a.7.7 0 0 1-1.4 0V5" fill="none" stroke="#555" strokeWidth="1.1" strokeLinecap="round" />,
  "arrow-left": <path d="M10 3 5 8l5 5" fill="none" stroke="#15428b" strokeWidth="2" />,
  "arrow-right": <path d="M6 3l5 5-5 5" fill="none" stroke="#15428b" strokeWidth="2" />,
  "arrow-up": <path d="M3 10l5-5 5 5" fill="none" stroke="#15428b" strokeWidth="2" />,
  "arrow-down": <path d="M3 6l5 5 5-5" fill="none" stroke="#15428b" strokeWidth="2" />,
  "chevron-down": <path d="M4.5 6.5 8 10l3.5-3.5" fill="none" stroke="#333" strokeWidth="1.3" />,
  close: <path d="M4 4l8 8M12 4l-8 8" stroke="#333" strokeWidth="1.6" />,
  check: <path d="M3 8.5 6.5 12 13 4.5" fill="none" stroke="#1e1e1e" strokeWidth="1.8" />,
  save: (
    <>
      <rect x="1.5" y="1.5" width="13" height="13" rx="1" fill="#5c87c8" stroke="#2a4f8a" />
      <rect x="4" y="1.5" width="8" height="5" fill="#fff" stroke="#2a4f8a" />
      <rect x="4" y="9.5" width="8" height="5" fill="#dbe7f8" stroke="#2a4f8a" />
      <rect x="9" y="2.5" width="2" height="3" fill="#2a4f8a" />
    </>
  ),
  "save-pdf": (
    <>
      <path d="M3.5 1.5h6l3 3v10h-9z" fill="#fff" stroke="#8d8d8d" />
      <path d="M9.5 1.5v3h3" fill="none" stroke="#8d8d8d" />
      <rect x="1.5" y="8" width="11" height="5" rx=".5" fill="#d13434" />
      <path d="M3 12V9.2h1.1a.7.7 0 0 1 0 1.4H3M5.8 12V9.2h.7c.8 0 1.2.6 1.2 1.4S7.3 12 6.5 12zM9 12V9.2h1.6M9 10.6h1.3" fill="none" stroke="#fff" strokeWidth=".7" />
    </>
  ),
  "clear-format": (
    <>
      <path d="M3 3h8M7 3l-2.5 10" stroke="#1d3f7a" strokeWidth="1.6" fill="none" />
      <path d="M8.5 9.5l5 5M13.5 9.5l-5 5" stroke="#d63c34" strokeWidth="1.6" />
    </>
  ),
  bold: <path d="M4 2.5h4.5a2.7 2.7 0 0 1 0 5.4H4zM4 7.9h5.2a2.8 2.8 0 0 1 0 5.6H4z" fill="none" stroke="#111" strokeWidth="1.8" />,
  italic: <path d="M7 2.5h5M4 13.5h5M10 2.5 6.5 13.5" stroke="#111" strokeWidth="1.4" />,
  underline: <path d="M4.5 2v5.5a3.5 3.5 0 0 0 7 0V2M3.5 14h9" fill="none" stroke="#111" strokeWidth="1.4" />,
  strike: <path d="M11.5 4.5C11 3 9.8 2.5 8 2.5c-2 0-3.5 1-3.5 2.6 0 3.3 7 2 7 5.6 0 1.8-1.6 2.8-3.6 2.8-2 0-3.3-.8-3.8-2.3M2 8h12" fill="none" stroke="#111" strokeWidth="1.2" />,
  bullets: (
    <>
      <circle cx="3" cy="4" r="1.2" fill="#2c62b4" />
      <circle cx="3" cy="8" r="1.2" fill="#2c62b4" />
      <circle cx="3" cy="12" r="1.2" fill="#2c62b4" />
      <path d="M6 4h8M6 8h8M6 12h8" stroke="#333" />
    </>
  ),
  numbering: (
    <>
      <text x="1" y="5.5" fontSize="5" fill="#2c62b4" fontFamily="Segoe UI">
        1
      </text>
      <text x="1" y="9.5" fontSize="5" fill="#2c62b4" fontFamily="Segoe UI">
        2
      </text>
      <text x="1" y="13.5" fontSize="5" fill="#2c62b4" fontFamily="Segoe UI">
        3
      </text>
      <path d="M6 4h8M6 8h8M6 12h8" stroke="#333" />
    </>
  ),
  "align-left": <path d="M2 3h12M2 6h8M2 9h12M2 12h8" stroke="#333" />,
  "align-center": <path d="M2 3h12M4 6h8M2 9h12M4 12h8" stroke="#333" />,
  "align-right": <path d="M2 3h12M6 6h8M2 9h12M6 12h8" stroke="#333" />,
  indent: <path d="M6 3h8M6 6h8M6 9h8M6 12h8M1.5 5.5 4 7.5l-2.5 2" fill="none" stroke="#333" />,
  outdent: <path d="M6 3h8M6 6h8M6 9h8M6 12h8M4 5.5 1.5 7.5l2.5 2" fill="none" stroke="#333" />,
  "font-color": (
    <>
      <path d="M4 11 8 2l4 9M5.5 8h5" fill="none" stroke="#111" strokeWidth="1.3" />
      <rect x="2" y="12.5" width="12" height="2.5" fill="#e0332b" />
    </>
  ),
  highlight: (
    <>
      <path d="M5 10 10.5 3l2.5 2-5.5 7H5z" fill="#fff" stroke="#333" />
      <rect x="2" y="12.5" width="12" height="2.5" fill="#ffe600" />
    </>
  ),
  link: (
    <path
      d="M7 9a2.5 2.5 0 0 0 3.5 0l2.5-2.5a2.5 2.5 0 0 0-3.5-3.5L8.4 4.1M9 7a2.5 2.5 0 0 0-3.5 0L3 9.5A2.5 2.5 0 0 0 6.5 13l1.1-1.1"
      fill="none"
      stroke="#2c62b4"
      strokeWidth="1.3"
    />
  ),
  picture: (
    <>
      <rect x="1.5" y="2.5" width="13" height="11" fill="#e8f2ff" stroke="#5579b8" />
      <circle cx="5" cy="6" r="1.4" fill="#f4c542" />
      <path d="M2 13l4-4.5 3 3 2-2 3.5 3.5" fill="#6aa84f" stroke="#38761d" strokeWidth=".6" />
    </>
  ),
  table: (
    <>
      <rect x="1.5" y="2.5" width="13" height="11" fill="#fff" stroke="#5579b8" />
      <path d="M1.5 5.5h13M1.5 9.5h13M6 2.5v11M10.5 2.5v11" stroke="#5579b8" />
    </>
  ),
  paste: (
    <>
      <rect x="2.5" y="2.5" width="9" height="12" rx="1" fill="#c99a52" stroke="#7a5a26" />
      <rect x="5" y="1.5" width="4" height="2.5" fill="#ccc" stroke="#555" />
      <rect x="6.5" y="6.5" width="8" height="8" fill="#fff" stroke="#5579b8" />
    </>
  ),
  cut: <path d="M4 14a2 2 0 1 0 0-.1M12 14a2 2 0 1 0 0-.1M5.2 12.4 11 2M10.8 12.4 5 2" fill="none" stroke="#333" strokeWidth="1.2" />,
  copy: (
    <>
      <rect x="1.5" y="1.5" width="8" height="10" fill="#fff" stroke="#5579b8" />
      <rect x="6.5" y="4.5" width="8" height="10" fill="#fff" stroke="#5579b8" />
    </>
  ),
  undo: <path d="M5 3 2 6l3 3M2.5 6H10a4 4 0 0 1 0 8H6" fill="none" stroke="#2c62b4" strokeWidth="1.5" />,
  redo: <path d="M11 3l3 3-3 3M13.5 6H6a4 4 0 0 0 0 8h4" fill="none" stroke="#2c62b4" strokeWidth="1.5" />,
  options: (
    <>
      <circle cx="8" cy="8" r="2.3" fill="none" stroke="#555" strokeWidth="1.4" />
      <path d="M8 1v2.5M8 12.5V15M1 8h2.5M12.5 8H15M3 3l1.8 1.8M11.2 11.2 13 13M3 13l1.8-1.8M11.2 4.8 13 3" stroke="#555" strokeWidth="1.6" />
    </>
  ),
  accounts: (
    <>
      <circle cx="6" cy="5" r="2.5" fill="#e9b984" stroke="#a46d36" strokeWidth=".6" />
      <path d="M1.5 13.5c.3-3 2-4.5 4.5-4.5s4.2 1.5 4.5 4.5z" fill="#3c76c4" />
      <rect x="9.5" y="7.5" width="6" height="5" fill="#fff" stroke="#5579b8" />
      <path d="M9.6 7.7 12.5 10l2.9-2.3" fill="none" stroke="#5579b8" />
    </>
  ),
  help: (
    <>
      <circle cx="8" cy="8" r="6.5" fill="#2c62b4" stroke="#174c8a" />
      <path d="M6 6.3a2 2 0 1 1 2.8 1.8c-.5.3-.8.6-.8 1.4" fill="none" stroke="#fff" strokeWidth="1.5" />
      <circle cx="8" cy="11.8" r=".9" fill="#fff" />
    </>
  ),
  info: (
    <>
      <circle cx="8" cy="8" r="6.5" fill="#2c62b4" stroke="#174c8a" />
      <path d="M8 7v4.5" stroke="#fff" strokeWidth="1.6" />
      <circle cx="8" cy="4.8" r="1" fill="#fff" />
    </>
  ),
  warning: (
    <>
      <path d="M8 1.5 15 14H1z" fill="#f4c542" stroke="#a3801d" />
      <path d="M8 6v4" stroke="#333" strokeWidth="1.6" />
      <circle cx="8" cy="12" r=".9" fill="#333" />
    </>
  ),
  error: (
    <>
      <circle cx="8" cy="8" r="6.5" fill="#d13434" stroke="#8f1d1d" />
      <path d="M5.5 5.5l5 5M10.5 5.5l-5 5" stroke="#fff" strokeWidth="1.6" />
    </>
  ),
  accept: <path d="M2.5 8.5l3.5 3.5 7.5-8" fill="none" stroke="#2f9a2f" strokeWidth="2.2" />,
  globe: (
    <>
      <circle cx="8" cy="8" r="6.5" fill="#cfe7fb" stroke="#2c62b4" />
      <path d="M1.5 8h13M8 1.5c-3 3.5-3 9.5 0 13M8 1.5c3 3.5 3 9.5 0 13" fill="none" stroke="#2c62b4" />
    </>
  ),
  refresh: <path d="M13 8a5 5 0 1 1-1.5-3.6M13 1.5v3.5H9.5" fill="none" stroke="#2c62b4" strokeWidth="1.6" />,
  "new-window": (
    <>
      <rect x="1.5" y="3.5" width="10" height="10" fill="#fff" stroke="#5579b8" />
      <rect x="1.5" y="3.5" width="10" height="2" fill="#5579b8" />
      <path d="M9 1.5h5.5V7M14.5 1.5 9 7" fill="none" stroke="#2f9a2f" strokeWidth="1.3" />
    </>
  ),
  dot: <circle cx="8" cy="8" r="2.5" fill="#333" />,
  ltr: <><path d="M7 9.5V2.5M9.5 9.5V2.5M11 2.5H6.5a2 2 0 0 0 0 4H7" fill="none" stroke="#333" strokeWidth="1.2" /><path d="M2.5 13h11M11 10.7 13.5 13 11 15.3" fill="none" stroke="#1f5fbf" strokeWidth="1.4" /></>,
  rtl: <><path d="M7 9.5V2.5M9.5 9.5V2.5M11 2.5H6.5a2 2 0 0 0 0 4H7" fill="none" stroke="#333" strokeWidth="1.2" /><path d="M13.5 13h-11M5 10.7 2.5 13 5 15.3" fill="none" stroke="#1f5fbf" strokeWidth="1.4" /></>,
  sort: <path d="M5 2v12M2.5 11.5 5 14l2.5-2.5M11 14V2M8.5 4.5 11 2l2.5 2.5" fill="none" stroke="#333" strokeWidth="1.2" />,
  spell: <path d="M2 11 4.5 4 7 11M2.8 9h3.4M9 7.5l2 2.5 3.5-5.5" fill="none" stroke="#333" strokeWidth="1.2" />,
  painter: <><path d="M9.5 1.5h5v3.5h-5z" fill="#f3c15b" stroke="#a87516"/><path d="M9.5 3.2H7v3.6h1.6" fill="none" stroke="#7a7a7a"/><path d="M7.4 7h2.4v2.4H7.4z" fill="#d8dde6" stroke="#7a7a7a"/><path d="M6.6 9.4h4l.8 5H5.4z" fill="#f7dd8f" stroke="#a87516"/><path d="M7.6 11v3M9.4 11v3" stroke="#c49a35" strokeWidth=".7"/></>,
  "align-justify": <path d="M2 3.5h12M2 6.5h12M2 9.5h12M2 12.5h12" stroke="#3b4a5e" strokeWidth="1.2"/>,
  super: <><path d="M2.5 5.5l6 8M8.5 5.5l-6 8" stroke="#222" strokeWidth="1.4"/><text x="9.6" y="7" fontSize="7" fontWeight="700" fill="#1f5fbf">2</text></>,
  sub: <><path d="M2.5 2.5l6 8M8.5 2.5l-6 8" stroke="#222" strokeWidth="1.4"/><text x="9.6" y="15" fontSize="7" fontWeight="700" fill="#1f5fbf">2</text></>,
  grow: <><text x="0" y="13.5" fontSize="13" fontWeight="600" fontFamily="Georgia,serif" fill="#222">A</text><path d="M10.5 6l2.5-3.4L15.5 6z" fill="#1f5fbf"/></>,
  shrink: <><text x="1.5" y="13.5" fontSize="10.5" fontWeight="600" fontFamily="Georgia,serif" fill="#222">A</text><path d="M10.5 3l2.5 3.4L15.5 3z" fill="#c0392b"/></>,
  case: <><text x="0" y="12.5" fontSize="11.5" fontFamily="Georgia,serif" fill="#222">A</text><text x="8.3" y="12.5" fontSize="11" fontFamily="Georgia,serif" fill="#1f5fbf">a</text></>,
  borders: <><path d="M2.5 2.5h11v11h-11z" fill="#fff" stroke="#9aa7b8" strokeDasharray="1.5 1"/><path d="M2.5 8h11M8 2.5v11" stroke="#9aa7b8" strokeDasharray="1.5 1"/><path d="M2 13.5h12" stroke="#222" strokeWidth="1.6"/></>,
  shading: <><path d="M3 7.5l4.5-4.5 5 5-4 4a1.2 1.2 0 0 1-1.7 0L3 8.3z" fill="#eef3fa" stroke="#55606e"/><path d="M7.5 3V1.3" stroke="#55606e"/><path d="M13.8 9.3c.9 1.4 1.2 2 .5 2.7-.7.6-1.7.1-1.7-.8 0-.6.5-1.2 1.2-1.9z" fill="#1f7ac8"/><path d="M1.5 13.5h13v1.8h-13z" fill="#ffd34d" stroke="#b08d2b" strokeWidth=".4"/></>,
  "line-spacing": <><path d="M7 3.5h7.5M7 8h7.5M7 12.5h7.5" stroke="#3b4a5e" strokeWidth="1.2"/><path d="M3 2l2 2.7H1zM3 14l2-2.7H1z" fill="#1f5fbf"/><path d="M3 4v8" stroke="#1f5fbf"/></>,
  marks: <path d="M7 2h6M8.5 2v12M11.5 2v12M8.5 8.3C5.5 8.3 4 7 4 5.2S5.5 2 8.5 2z" fill="#222" stroke="#222" strokeWidth="1.2"/>,
  "page-break": <><path d="M3.5 1.5h9V6h-9zM3.5 10h9v4.5h-9z" fill="#fff" stroke="#6b7f9e"/><path d="M1 8h14" stroke="#d4761c" strokeWidth="1.2" strokeDasharray="2 1"/></>,
  "blank-page": <path d="M3.5 1.5h6l3 3v10h-9zM9.5 1.5v3h3" fill="#fff" stroke="#6b7f9e"/>,
  cover: <><path d="M3.5 1.5h9v13h-9z" fill="#fff" stroke="#6b7f9e"/><path d="M4 4h8v3.5H4z" fill="#3a6fc4"/><path d="M5.5 10.5h5M6.5 12.5h3" stroke="#8a9bb5"/></>,
  shapes: <><path d="M1.5 6.5h7v7h-7z" fill="#9cc2ea" stroke="#3a6fc4"/><circle cx="10.5" cy="5.5" r="4" fill="#f7c97a" stroke="#c07a1a"/></>,
  chart: <><path d="M1.5 1.5v13h13" fill="none" stroke="#55606e"/><path d="M3.5 8h2.6v6H3.5z" fill="#4f81bd"/><path d="M7.1 4h2.6v10H7.1z" fill="#c0504d"/><path d="M10.7 6.5h2.6V14h-2.6z" fill="#9bbb59"/></>,
  bookmark: <path d="M4 1.5h8v13l-4-3.2-4 3.2z" fill="#e0564d" stroke="#96302a"/>,
  crossref: <><path d="M2.5 1.5h6v8h-6z" fill="#fff" stroke="#6b7f9e"/><path d="M4 4h3M4 6h3" stroke="#8a9bb5"/><path d="M8.5 6.5h5v8h-5z" fill="#fff" stroke="#6b7f9e"/><path d="M5 11.5c0 1.8 1 2.3 2.5 2.3" fill="none" stroke="#1f7a1f" strokeWidth="1.3"/><path d="M7 12l2 1.8-2 1.7z" fill="#1f7a1f"/></>,
  header: <><path d="M3.5 1.5h9v13h-9z" fill="#fff" stroke="#6b7f9e"/><path d="M4 2h8v3H4z" fill="#f7b45c"/><path d="M5 8h6M5 10h6M5 12h4" stroke="#b7c3d5"/></>,
  footer: <><path d="M3.5 1.5h9v13h-9z" fill="#fff" stroke="#6b7f9e"/><path d="M4 11h8v3H4z" fill="#f7b45c"/><path d="M5 4h6M5 6h6M5 8h4" stroke="#b7c3d5"/></>,
  "page-number": <><path d="M3.5 1.5h9v13h-9z" fill="#fff" stroke="#6b7f9e"/><text x="5.7" y="12" fontSize="9" fontWeight="700" fill="#1f5fbf">1</text></>,
  "text-box": <><path d="M1.5 3.5h13v9h-13z" fill="#fff" stroke="#6b7f9e"/><text x="3" y="11" fontSize="8.5" fontWeight="700" fill="#222">A</text><path d="M9.5 6.5h3.5M9.5 9h3.5" stroke="#8a9bb5"/></>,
  "drop-cap": <><text x="1" y="9.5" fontSize="11" fontWeight="700" fontFamily="Georgia,serif" fill="#1f5fbf">A</text><path d="M10 3h5M10 6h5M10 9h5M1.5 12h13.5M1.5 14.5h9" stroke="#8a9bb5"/></>,
  "date-time": <><path d="M1.5 2.5h10v9h-10z" fill="#fff" stroke="#6b7f9e"/><path d="M1.5 2.5h10v2.5h-10z" fill="#d9534a"/><circle cx="11" cy="11" r="4" fill="#fffbe8" stroke="#8a6d1c"/><path d="M11 8.5V11l1.8 1" fill="none" stroke="#333"/></>,
  equation: <text x="1.5" y="13" fontSize="14" fontWeight="600" fontFamily="Cambria,Georgia,serif" fill="#1f5fbf">π</text>,
  symbol: <text x="1" y="13" fontSize="14" fontWeight="600" fontFamily="Cambria,Georgia,serif" fill="#1f5fbf">Ω</text>,
  margins: <><path d="M3 1.5h10v13H3z" fill="#fff" stroke="#6b7f9e"/><path d="M5.2 1.5v13M10.8 1.5v13M3 4h10M3 12h10" stroke="#d4761c" strokeWidth=".8"/></>,
  orientation: <><path d="M1.5 5.5h13v8h-13z" fill="#dbe8f9" stroke="#6b7f9e"/><path d="M3 1.5h7v10H3z" fill="#fff" stroke="#6b7f9e"/></>,
  size: <><path d="M4.5 3.5h9v11h-9z" fill="#fff" stroke="#6b7f9e"/><path d="M4.5 1.5h9M2 3.5v11" stroke="#1f5fbf"/><path d="M4.5.5v2M13.5.5v2M1 3.5h2M1 14.5h2" stroke="#1f5fbf"/></>,
  columns: <><path d="M2 1.5h12v13H2z" fill="#fff" stroke="#6b7f9e"/><path d="M4 4.5h3M4 6.5h3M4 8.5h3M4 10.5h3M9 4.5h3M9 6.5h3M9 8.5h3M9 10.5h3" stroke="#3a6fc4"/></>,
  breaks: <><path d="M3 1.5h10v5H3zM3 9.5h10v5H3z" fill="#fff" stroke="#6b7f9e"/><path d="M1 8h14" stroke="#d4761c"/><path d="M5 4h6M5 12h6" stroke="#b7c3d5"/></>,
  "line-numbers": <><text x="0.5" y="6" fontSize="5.5" fill="#1f5fbf">1</text><text x="0.5" y="11" fontSize="5.5" fill="#1f5fbf">2</text><text x="0.5" y="16" fontSize="5.5" fill="#1f5fbf">3</text><path d="M5 4h10M5 9h10M5 14h7" stroke="#55606e"/></>,
  hyphenation: <><text x="0" y="7" fontSize="7" fill="#222">bc-</text><text x="0" y="15" fontSize="7" fill="#222">a</text><path d="M12 4v7H7" fill="none" stroke="#1f5fbf"/><path d="M8.5 9l-2.5 2 2.5 2z" fill="#1f5fbf"/></>,
  watermark: <><path d="M3 1.5h10v13H3z" fill="#fff" stroke="#6b7f9e"/><text x="4" y="12" fontSize="9" fontWeight="700" fill="#b9c9e2" transform="rotate(-25 8 9)">A</text></>,
  "page-color": <><path d="M3 1.5h10v13H3z" fill="#cfe6b8" stroke="#6b7f9e"/><path d="M10 8l3.5-3.5 1.5 1.5-3.5 3.5-2 .5z" fill="#f3c15b" stroke="#a87516" strokeWidth=".7"/></>,
  "page-borders": <><path d="M3 1.5h10v13H3z" fill="#fff" stroke="#6b7f9e"/><path d="M5 3.5h6v9H5z" fill="none" stroke="#1f5fbf" strokeWidth="1.3"/></>,
  themes: <><path d="M1.5 1.5h13v13h-13z" fill="#fff" stroke="#6b7f9e"/><path d="M3 9h2.3v4H3z" fill="#4f81bd"/><path d="M5.8 9h2.3v4H5.8z" fill="#c0504d"/><path d="M8.6 9h2.3v4H8.6z" fill="#9bbb59"/><path d="M11.4 9h1.9v4h-1.9z" fill="#8064a2"/><text x="3" y="7.5" fontSize="6.5" fontWeight="700" fill="#1f497d">Aa</text></>,
  "md-style": <><path d="M2.5 1.5h11v13h-11z" fill="#fff" stroke="#6b7f9e"/><path d="M4.500 6.500v-3l1.500 1.800 1.500-1.800v3" fill="none" stroke="#1f5fbf"/><path d="M10.500 3.500v3M9.300 5.300l1.200 1.200 1.200-1.200" fill="none" stroke="#1f5fbf"/><path d="M4.500 9h7M4.500 11h7M4.500 13h4" stroke="#8a9bb5"/></>,
  "theme-colors": <><path d="M1.5 1.5h6v6h-6z" fill="#4f81bd"/><path d="M8.5 1.5h6v6h-6z" fill="#c0504d"/><path d="M1.5 8.500h6v6h-6z" fill="#9bbb59"/><path d="M8.500 8.500h6v6h-6z" fill="#8064a2"/></>,
  "page-layouts": <><path d="M2 1.500h12v13H2z" fill="#fff" stroke="#6b7f9e"/><path d="M4 3.500h8v2H4z" fill="#3a6fc4"/><path d="M4 7.500h3.300M4 9.500h3.300M4 11.500h3.300M8.700 7.500H12M8.700 9.500H12M8.700 11.500H12" stroke="#8a9bb5"/></>,
  toc: <><path d="M2.5 1.5h11v13h-11z" fill="#fff" stroke="#6b7f9e"/><path d="M4 4h5M5 6.5h4M5 9h4M4 11.5h5" stroke="#1f5fbf"/><path d="M11 4h1M11 6.5h1M11 9h1M11 11.5h1" stroke="#222"/></>,
  footnote: <><text x="0" y="13" fontSize="10" fill="#222">AB</text><text x="11.5" y="7" fontSize="7" fontWeight="700" fill="#1f5fbf">1</text></>,
  endnote: <><text x="0" y="13" fontSize="10" fill="#222">AB</text><text x="12.5" y="7" fontSize="7" fontWeight="700" fill="#1f5fbf">i</text></>,
  caption: <><path d="M2.5 1.5h11v8h-11z" fill="#dbe8f9" stroke="#6b7f9e"/><path d="M4 8.5l2.5-3.5 2 2 1.5-1.5 2 3z" fill="#7fae5b"/><path d="M2.5 12h11M4.5 14.5h7" stroke="#222"/></>,
  "table-of-figures": <><path d="M2.5 1.5h11v13h-11z" fill="#fff" stroke="#6b7f9e"/><path d="M4 3.5h3v3H4z" fill="#7fae5b"/><path d="M4 9h3v3H4z" fill="#4f81bd"/><path d="M8 5h4M8 10.5h4" stroke="#222"/></>,
  comment: <path d="M1.5 2.5h13v8H8l-3 3.5v-3.5H1.5z" fill="#fff3b0" stroke="#b08d2b"/>,
  "comment-delete": <><path d="M1.5 2.5h13v8H8l-3 3.5v-3.5H1.5z" fill="#fff3b0" stroke="#b08d2b"/><path d="M9 8l5 5M14 8l-5 5" stroke="#c0392b" strokeWidth="1.7"/></>,
  "comment-prev": <><path d="M3.5 1.5h11v7H9L6.5 11V8.5h-3z" fill="#fff3b0" stroke="#b08d2b"/><path d="M6 10.5L1 13l5 2.5z" fill="#1f5fbf"/></>,
  "comment-next": <><path d="M1.5 1.5h11v7H7L4.5 11V8.5h-3z" fill="#fff3b0" stroke="#b08d2b"/><path d="M10 10.5l5 2.5-5 2.5z" fill="#1f5fbf"/></>,
  track: <><path d="M2.5 1.5h9v13h-9z" fill="#fff" stroke="#6b7f9e"/><path d="M4 4.5h6" stroke="#c0392b"/><path d="M4 7h6M4 9.5h3" stroke="#8a9bb5"/><path d="M8 12.5l5.5-6 1.7 1.5-5.5 6-2.2.6z" fill="#f3c15b" stroke="#a87516" strokeWidth=".7"/></>,
  reject: <><path d="M2.5 1.5h9v13h-9z" fill="#fff" stroke="#6b7f9e"/><path d="M4 4.5h6M4 7h6" stroke="#8a9bb5"/><path d="M8 9l6 6M14 9l-6 6" stroke="#c0392b" strokeWidth="2"/></>,
  approve: <><path d="M2.5 1.5h9v13h-9z" fill="#fff" stroke="#6b7f9e"/><path d="M4 4.5h6M4 7h6" stroke="#8a9bb5"/><path d="M7.5 11.5l2.5 2.7L15 8.5" fill="none" stroke="#2e8b2e" strokeWidth="2"/></>,
  "review-pane": <><path d="M1.5 2.5h13v11h-13z" fill="#fff" stroke="#6b7f9e"/><path d="M10 2.5h4.5v11H10z" fill="#fff3b0" stroke="#b08d2b"/><path d="M3 5h5M3 7.5h5M3 10h3" stroke="#8a9bb5"/></>,
  "print-layout": <><path d="M1 1.5h14v13H1z" fill="#aebfd6" stroke="#6b7f9e"/><path d="M4 3h8v11.5H4z" fill="#fff" stroke="#6b7f9e"/><path d="M5.5 5.5h5M5.5 7.5h5M5.5 9.5h5" stroke="#8a9bb5"/></>,
  reading: <><path d="M8 4C6 2.5 3.5 2.5 1.5 3v10c2-.5 4.5-.5 6.5 1 2-1.5 4.5-1.5 6.5-1V3c-2-.5-4.5-.5-6.5 1z" fill="#fff" stroke="#6b7f9e"/><path d="M8 4v10M3 6h3.5M3 8.5h3.5M9.5 6H13M9.5 8.5H13" stroke="#8a9bb5"/></>,
  ruler: <><path d="M1.5 5.5h13v5h-13z" fill="#fff3c9" stroke="#b08d2b"/><path d="M4 5.5v2M6 5.5v3M8 5.5v2M10 5.5v3M12 5.5v2" stroke="#7a5f14"/></>,
  "doc-map": <><path d="M1.5 2.5h13v11h-13z" fill="#fff" stroke="#6b7f9e"/><path d="M1.5 2.5H6v11H1.5z" fill="#dbe8f9" stroke="#6b7f9e"/><path d="M2.8 5h2M3.5 7.5h1.5M3.5 10h1.5M8 5h5M8 7.5h5M8 10h3" stroke="#3a6fc4"/></>,
  zoom: <><circle cx="6.5" cy="6.5" r="4.5" fill="#e8f2fd" stroke="#55606e" strokeWidth="1.3"/><path d="M10 10l4.5 4.5" stroke="#a87516" strokeWidth="2.2"/></>,
  "zoom-100": <><path d="M3 1.5h10v13H3z" fill="#fff" stroke="#6b7f9e"/><text x="3.8" y="10.5" fontSize="5.5" fontWeight="700" fill="#1f5fbf">100</text></>,
  "one-page": <><path d="M1 1.5h14v13H1z" fill="#d5e1f1" stroke="#9eb3cf"/><path d="M5 3h6v10H5z" fill="#fff" stroke="#6b7f9e"/></>,
  "page-width": <><path d="M3 1.5h10v13H3z" fill="#fff" stroke="#6b7f9e"/><path d="M4.5 8h7" stroke="#1f5fbf"/><path d="M6 6L3.7 8 6 10zM10 6l2.3 2L10 10z" fill="#1f5fbf"/></>,
  "word-count": <><path d="M1.5 2.5h13v11h-13z" fill="#fff" stroke="#6b7f9e"/><text x="2.5" y="7.5" fontSize="5" fill="#222">ABC</text><text x="2.5" y="12.5" fontSize="5" fontWeight="700" fill="#1f5fbf">123</text></>,
  protect: <><path d="M4.5 7V5a3.5 3.5 0 0 1 7 0v2" fill="none" stroke="#7a7a7a" strokeWidth="1.5"/><path d="M3 7h10v7.5H3z" fill="#f3c15b" stroke="#a87516"/><circle cx="8" cy="10.5" r="1.2" fill="#6b4c0c"/></>,
  "row-above": <><path d="M1.5 6.5h13v8h-13zM1.5 10.5h13M8 6.5v8" fill="#fff" stroke="#6b7f9e"/><path d="M1.5 1.5h13v4h-13z" fill="#f7c97a" stroke="#c07a1a"/></>,
  "row-below": <><path d="M1.5 1.5h13v8h-13zM1.5 5.5h13M8 1.5v8" fill="#fff" stroke="#6b7f9e"/><path d="M1.5 10.5h13v4h-13z" fill="#f7c97a" stroke="#c07a1a"/></>,
  "col-left": <><path d="M6.5 1.5h8v13h-8zM10.5 1.5v13M6.5 8h8" fill="#fff" stroke="#6b7f9e"/><path d="M1.5 1.5h4v13h-4z" fill="#f7c97a" stroke="#c07a1a"/></>,
  "col-right": <><path d="M1.5 1.5h8v13h-8zM5.5 1.5v13M1.5 8h8" fill="#fff" stroke="#6b7f9e"/><path d="M10.5 1.5h4v13h-4z" fill="#f7c97a" stroke="#c07a1a"/></>,
  "table-delete": <><path d="M1.5 1.5h12v11h-12zM1.5 5h12M5.5 1.5v11M9.5 1.5v11" fill="#fff" stroke="#6b7f9e"/><path d="M8 8l6.5 6.5M14.5 8L8 14.5" stroke="#c0392b" strokeWidth="2"/></>,
  merge: <><path d="M1.5 3.5h13v9h-13z" fill="#fff" stroke="#6b7f9e"/><path d="M3 8h3.5M9.5 8H13" stroke="#1f5fbf"/><path d="M5.5 6l2 2-2 2zM10.5 6l-2 2 2 2z" fill="#1f5fbf"/></>,
  split: <><path d="M1.5 3.5h13v9h-13zM8 3.5v9" fill="#fff" stroke="#6b7f9e"/><path d="M4.5 6l-2 2 2 2zM11.5 6l2 2-2 2z" fill="#1f5fbf"/></>,
  autofit: <><path d="M1.5 3.5h13v9h-13z" fill="#fff" stroke="#6b7f9e"/><path d="M4 8h8" stroke="#1f5fbf"/><path d="M5 6L2.5 8 5 10zM11 6l2.5 2L11 10z" fill="#1f5fbf"/></>,
  rotate: <><path d="M4 9h7v5.5H4z" fill="#dbe8f9" stroke="#6b7f9e"/><path d="M4 6a4 4 0 0 1 7.5-1" fill="none" stroke="#2e8b2e" strokeWidth="1.5"/><path d="M13 2.5v4H9z" fill="#2e8b2e"/></>,
  crop: <path d="M4 1v11h11M1 4h11v11" fill="none" stroke="#333" strokeWidth="1.6"/>,
  wrap: <><path d="M1.5 2h13M1.5 14h13M10.5 5h4M10.5 8h4M10.5 11h4" stroke="#8a9bb5"/><path d="M1.5 4.5H9v7H1.5z" fill="#9cc2ea" stroke="#3a6fc4"/></>,
  "alt-text": <><path d="M1.5 2.5h13v9h-13z" fill="#dbe8f9" stroke="#6b7f9e"/><text x="3" y="9.5" fontSize="6" fontWeight="700" fill="#222">Alt</text></>,
  "row-height": <><path d="M5.5 3.5h9v9h-9z" fill="#fff" stroke="#6b7f9e"/><path d="M2.5 4v8" stroke="#1f5fbf"/><path d="M2.5 1.5l2 2.7h-4zM2.5 14.5l2-2.7h-4z" fill="#1f5fbf"/></>,
  "text-direction": <><text x="2" y="9" fontSize="9" fontWeight="700" fill="#222" transform="rotate(90 6 6)">A</text><path d="M12.5 3v9" stroke="#1f5fbf"/><path d="M10.5 11l2 3 2-3z" fill="#1f5fbf"/></>,
  formula: <text x="0.5" y="12.5" fontSize="12" fontStyle="italic" fontFamily="Cambria,Georgia,serif" fill="#1f5fbf">fx</text>,
  styles: <><text x="0" y="8" fontSize="9" fontWeight="700" fill="#1f497d">A</text><text x="6" y="14" fontSize="11" fontFamily="Georgia,serif" fill="#4f81bd">A</text></>,
  select: <path d="M4 1.5l8.5 8H8.8l2 4.5-2 .9-2-4.6L4 13z" fill="#fff" stroke="#222"/>,
  replace: <><text x="0" y="7" fontSize="7" fill="#222">ab</text><text x="7" y="15" fontSize="7" fontWeight="700" fill="#1f5fbf">ac</text><path d="M10 3.5c2 0 3 .8 3 3" fill="none" stroke="#2e8b2e" strokeWidth="1.2"/><path d="M11.3 6h3.4L13 8.5z" fill="#2e8b2e"/></>,
  spark: <path d="M7 1.5l1.6 4.4L13 7.5 8.6 9.1 7 13.5 5.4 9.1 1 7.5l4.4-1.6zM12.8 10l.8 2 2 .8-2 .8-.8 2-.8-2-2-.8 2-.8z" fill="#8a5bd1" stroke="#5a2ea6" strokeWidth=".6" strokeLinejoin="round"/>,
  braces: <><text x="0" y="12.5" fontSize="13" fontWeight="700" fill="#5a2ea6">{"{"}</text><text x="10.5" y="12.5" fontSize="13" fontWeight="700" fill="#5a2ea6">{"}"}</text><path d="M8 4.5l.9 2.3 2.3.9-2.3.9L8 11l-.9-2.4-2.3-.9 2.3-.9z" fill="#f2b51b"/></>,
  "run-all": <><path d="M2 2.5l6 5.5-6 5.5z" fill="#2e8b2e"/><path d="M8 2.5l6 5.5-6 5.5z" fill="#2e8b2e"/></>,
  stop: <><circle cx="8" cy="8" r="6.5" fill="#d9534a" stroke="#96302a"/><path d="M5.5 5.5h5v5h-5z" fill="#fff"/></>,
  live: <><circle cx="8" cy="8" r="2.5" fill="#2e8b2e"/><path d="M4.5 4.5a5 5 0 0 0 0 7M11.5 4.5a5 5 0 0 1 0 7M2.5 2.5a7.8 7.8 0 0 0 0 11M13.5 2.5a7.8 7.8 0 0 1 0 11" fill="none" stroke="#2e8b2e"/></>,
  improve: <><path d="M2 13.5l7.5-8 1.8 1.7-7.5 8L1.5 16z" fill="#f3c15b" stroke="#a87516" strokeWidth=".7"/><path d="M12 1l.9 2.1 2.1.9-2.1.9L12 7l-.9-2.1L9 4l2.1-.9z" fill="#8a5bd1"/></>,
  shorter: <><path d="M2 3.5h12M2 7h7M2 10.5h4" stroke="#3b4a5e" strokeWidth="1.3"/><path d="M14.5 10.5h-5" stroke="#8a5bd1" strokeWidth="1.3"/><path d="M10.5 8.2L8 10.5l2.5 2.3z" fill="#8a5bd1"/></>,
  longer: <><path d="M2 3.5h5M2 7h8M2 10.5h12M2 14h12" stroke="#3b4a5e" strokeWidth="1.3"/><path d="M12 1.5v5" stroke="#8a5bd1" strokeWidth="1.3"/><path d="M9.7 4h4.6L12 1z" fill="#8a5bd1"/></>,
  summary: <><path d="M2.5 1.5h11v13h-11z" fill="#fff" stroke="#6b7f9e"/><path d="M4.5 4.5h7M4.5 6.5h7M4.5 8.5h7" stroke="#b7c3d5"/><path d="M4.5 11.5h7" stroke="#8a5bd1" strokeWidth="1.8"/></>,
  continue: <><path d="M2 3.5h12M2 7h9" stroke="#3b4a5e" strokeWidth="1.3"/><path d="M2 11.5h8" stroke="#8a5bd1" strokeWidth="1.3" strokeDasharray="2 1.2"/><path d="M10 9l4 2.5-4 2.5z" fill="#8a5bd1"/></>,
  tone: <><circle cx="8" cy="8" r="6.3" fill="#ffe08a" stroke="#b08d2b"/><circle cx="5.7" cy="6.5" r=".9" fill="#333"/><circle cx="10.3" cy="6.5" r=".9" fill="#333"/><path d="M5 9.8c1.5 2 4.5 2 6 0" fill="none" stroke="#333"/></>,
  app: <><rect x=".9" y=".9" width="14.2" height="14.2" rx="3" fill="#185abd"/><path d="M4.2 4.5h7.6M4.2 6.85h7.6M4.2 9.2h7.6M4.2 11.55h3.5" fill="none" stroke="#fff" strokeWidth="1.3" strokeLinecap="round"/></>,
};

export function Icon({ name, size = 16, className, title }: { name: string; size?: number; className?: string; title?: string }) {
  const g = ICONS[name] ?? ICONS["dot"];
  return (
    <svg width={size} height={size} viewBox="0 0 16 16" className={className} aria-hidden={title ? undefined : true} style={{ flex: "none", display: "block" }}>
      {title && <title>{title}</title>}
      {g}
    </svg>
  );
}
