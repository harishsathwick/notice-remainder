# System UI Design Prompt (Dynamic Route / WhatsApp Engine)

Use the prompt below whenever generating new pages, components, or the separated **WhatsApp Studio** and **Runner / Viewer** frontends so every screen matches the current system UI exactly.

---

```text
Build all UI pages and components using the exact "Dynamic Route (WhatsApp Engine)" Clean White Enterprise Design System:

1. TECH STACK & COMPONENT LIBRARIES
- Next.js App Router (React 19, TypeScript)
- Ant Design v6 (`antd` ConfigProvider) + `lucide-react` icons (14px–20px stroke icons)
- `@xyflow/react` for workflow node graphs and step traces
- CSS Modules (`*.module.css`) + `src/app/globals.css` utility classes (`.glass`, `.glass-strong`, `.btn-primary`, `.btn-secondary`, `GlassCard`)

2. COLOR PALETTE & CSS TOKENS (Light Mode Default)
- Page, Card, & Canvas Background: `#ffffff` (`--bg-page`, `--bg-card`, `--bg-canvas`, `--glass`)
- Primary Text: `#101828` (`--text`, `--text-primary`)
- Secondary / Muted Text: `#475467` (`--text-secondary`, `--muted`); Placeholder: `#94a3b8`
- Borders / Strokes: `#eaecf0` (`--stroke`, `--border`) — 1px solid crisp borders
- Primary Brand (WhatsApp Teal): `#0f9d7a` (`--brand`, `--wa-primary`), hover `#0d8a6b`
- Accent Green (WhatsApp Green): `#25d366` (`--brand2`, `--wa-accent`)
- Secondary Accent (Violet / Flow Links): `#7c5cff` (`--violet`) / `#6366f1`
- Semantic Status Colors:
  - Success: `#16A34A` (soft badge bg `#dcfce7`, text `#15803d`)
  - Warning: `#D97706`
  - Error: `#DC2626` (soft alert bg `#fef3f2`, border `#fecdca`, text `#b42318`)
  - Info / AI (Groq): `#155eef` (soft bg `#eff8ff`)

3. TYPOGRAPHY, RADII & ELEVATION
- Font Stack: `-apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, "Helvetica Neue", Arial, sans-serif`
- Shadows: `0 1px 3px 0 rgba(16, 24, 40, 0.08), 0 1px 2px 0 rgba(16, 24, 40, 0.04)`
- Card Radius: `22px` for top-level `.glass` / `GlassCard` containers; `10px` for Ant Design inputs/tables/cards; `12px` for primary/secondary buttons; `6px–8px` for compact form controls and workflow palette items.
- Primary CTA Buttons: `linear-gradient(135deg, #0f9d7a 0%, #25d366 100%)` with `#ffffff` bold text and `0 4px 14px rgba(15, 157, 122, 0.35)` shadow.
- Secondary Buttons: `#ffffff` background, `1px solid #eaecf0` border, `#101828` text.

4. LAYOUT SHELL
- Fixed/collapsible left Sidebar (`Sidebar.tsx`) + sticky TopNavbar (`TopNavbar.tsx`) with active WABA / Project context switcher and user profile/logout.
- Main workspace padding: `24px`, `gap: 16px–20px`, responsive grid cards on `#ffffff` background (no dark background blobs).
- Tables: Ant Design `<Table />` with `#F9FAFB` header background, `#4B5563` header text, `rgba(15, 157, 122, 0.04)` row hover, monospace `<code>` tags for IDs/WAMIDs, and AntD `<Tag>` status pills.

5. WORKFLOW STUDIO & RUNNER VIEWER CONVENTIONS
- Workflow Canvas: Horizontal left-to-right node layout (`x` spacing `240px`, `y` branch spacing `130px`), smoothstep animated edges, React Flow MiniMap + Controls.
- Right Inspector Panel (`InspectorPanel.tsx`): Two tabs (`Node` palette with `Steps` / `Date` / `Time` sub-tabs + `Node Details` inspector) with `1px solid #eaecf0` dividers and `#f8fafc` subtle section cards.
- Runner / Viewer UI: Strictly read-only workflow view (no editing controls), showing run tables, step-by-step `<Timeline>` traces, and JSON context variable inspectors.
- Real Data Only: Every KPI, table, dropdown, and status badge must be backed by live Meta Graph API or MSSQL database endpoints—never hardcoded mock data.
```
