# XakuFinance Design System

XakuFinance uses a unified visual and interaction design language shared between the public landing experience (`/`, `/landing`, `/download`) and the Tauri 2 desktop application (`/app/*`).

## 1. Brand & Theme Palette

All surface, text, border, status, and data visualization colors are defined as CSS custom properties in [tokens.css](../../app/src/styles/tokens.css) and mapped in [tailwind.css](../../app/src/styles/tailwind.css).

### Foundational Surface & Brand Colors

| Role | Dark Mode (`html.dark`) | Light Mode (`:root`) | Notes |
| --- | --- | --- | --- |
| Primary Brand Gold (`--accent`) | `#F0B90B` | `#F0B90B` | Brand surfaces, primary CTAs, active indicators |
| Accessible Gold Text (`--accent-text`) | `#F0B90B` | `#8A6508` | WCAG AA contrast for small text & light-mode accents |
| Canvas Background (`--bg`) | `#0B0E11` | `#F6F4EF` | Obsidian vs warm alabaster paper |
| Base Card Surface (`--surface`) | `#12161C` | `#FFFFFF` | Primary containers & panels |
| Raised Surface (`--surface-raised`) | `#181E26` | `#FAF8F4` | Secondary groups, chart cards, inputs |
| Sunken Surface (`--surface-sunken`) | `#090C0F` | `#EFECE4` | Sidebars, alternating bands |
| Text Primary (`--text`) | `#F3F4F6` | `#111827` | Headings and high-contrast numbers |
| Text Muted (`--text-muted`) | `#9CA3AF` | `#4B5563` | Field labels, secondary metadata |

### Semantic Status & Financial Polarity

- Income / Favorable (`--positive`): emerald spectrum (`--positive-bg`, `--positive-border`)
- Expense / Unfavorable (`--negative`): coral/crimson spectrum (`--negative-bg`, `--negative-border`)
- Warning (`--warning`): amber spectrum (`--warning-bg`, `--warning-border`)
- Informational (`--info`): slate/azure spectrum (`--info-bg`, `--info-border`)

## 2. Typography

All font weights are bundled locally via WOFF2-only Latin subsets of `@fontsource/plus-jakarta-sans`, `@fontsource/inter`, and `@fontsource/jetbrains-mono` in [main.tsx](../../app/src/main.tsx) to keep bundle weight minimal and comply with the offline Tauri CSP (`font-src 'self' data:`).

| Role | Font Family | CSS Class / Token | Intended Usage |
| --- | --- | --- | --- |
| Page Titles & Display | Plus Jakarta Sans (500–800) | `.font-display` / `.workspace-page-title` | Hero headlines, page headers, dialog titles |
| Body & UI Chrome | Inter (400–700) | `--font-sans` | Navigation, descriptions, form labels, body copy |
| Financial Figures | Inter (`tabular-nums lining-nums`) | `.font-tabular` / `.type-kpi` | Account balances, KPI cards, ledger table amounts |
| Technical Monospace | JetBrains Mono (400–600) | `.font-mono` | Currency codes, FX rates, SHA-256 hashes, SQL paths |

## 3. Spacing, Radii & Layout System

- **Spacing Scale**: 4px base grid (`--space-1: 4px` through `--space-16: 64px` — `4, 8, 12, 16, 20, 24, 32, 40, 48, 64px`).
- **Corner Radii**: Compact controls (`--radius-sm: 6px`), standard buttons & inputs (`--radius-md: 8px`), elevated panels (`--radius-lg: 10px`), top-level cards & dialogs (`--radius-xl: 12px`).
- **Desktop Shell**: Collapsible left navigation rail (`232px` expanded / `64px` collapsed), sticky `56px` top toolbar, standardized `PageHeader`, and responsive 12-column grids tested down to the `960×640` minimum Tauri window size.

## 4. Shared UI Primitive Library

Reusable primitives live under `app/src/components/ui/`:

- **Layout**: `PageHeader`, `SectionHeader`, `Card` (`CardHeader`, `CardTitle`, `CardDescription`, `CardContent`, `CardFooter`), `DataTableContainer`, `FilterBar`
- **Actions & Controls**: `Button`, `IconButton`, `SegmentedControl`, `AnimatedThemeToggler`
- **Data Display**: `MetricCard` (with optional `sparkline` slot), `StatusBadge`, `ProgressIndicator` (supporting values above 100% and optional 80% threshold ticks)
- **Shared Motion Primitives**: [motion-primitives.tsx](../../app/src/components/ui/motion-primitives.tsx) provides `MotionStagger`, `MotionStaggerItem`, `MotionCard`, and `PageFadeIn` wrapped under `<MotionConfig reducedMotion="user">` in [providers.tsx](../../app/src/app/providers.tsx). `SegmentedControl` adds an animated `layoutId` pill.
- **Overlays & Forms**: `DialogShell`, `DrawerShell` (Radix Dialog-backed), `ConfirmDialog`, `Field` (`TextInput`, `SelectInput`, `TextareaInput`, `CheckboxField`)
- **Feedback States**: `EmptyState`, `ErrorState`, `Skeleton`

## 5. Financial Data Visualization System

All charts live in `app/src/components/charts/` and share `chart-theme.ts` and `ChartCard`:

- **Primitives**: `KpiSparkline`, `FinancialLineAreaChart` (supporting optional translucent `showBackdropBars` and stroke halos), `CashFlowForecastChart` (3-tab metric selector + animated gradient columns with percentage and compact value cap badges), `GroupedBarChart`, `DivergingBarChart`, `WaterfallChart`, `RankedHorizontalBarChart`, `FinancialDonutChart` (radial sweep entrance + active slice SVG glow filter), and `StackedComparisonBar`.
- **Financial Accuracy Rules**:
  - Linear segment paths split cleanly across `null` gaps — never smoothed into unsupported intermediate values.
  - Ordinary financial comparisons always anchor to a zero baseline; diverging bars highlight positive vs negative net flow around a crisp zero rule.
  - Projections and simulations render with dashed lines distinct from solid posted ledger actuals.
  - `ChartCard` includes an accessible tabular view toggle (`Chart` / `Table`) and Left/Right arrow keyboard inspection so series data is never conveyed by color alone.
  - Categorical series palette (`--chart-1` through `--chart-8`, plus `--chart-income` / `--chart-expense`) remains consistent across views and dark/light themes.

## 6. Theme Synchronization & Motion

- `ThemeProvider` ([theme-context.tsx](../../app/src/lib/theme-context.tsx)) synchronizes `light`, `dark`, and `system` (via `prefers-color-scheme`) across the desktop shell, toolbar, visual preview cards in Settings, floating Radix portals, and the landing page.
- Theme changes trigger a race-safe View Transitions API circular reveal synchronized to `520ms` (`cubic-bezier(0.4, 0, 0.2, 1)`) across both desktop and landing page from the toggled button using percentage viewport coordinates (compatible with Windows DPI scaling at 100%, 125%, and 150%), falling back cleanly when unsupported or when `prefers-reduced-motion: reduce` is active.
- Standard UI interactions use `120–180ms` transitions; animated charts use `400–780ms` `ease-out` draws/sweeps; desktop sidebar active indicators use spring `layoutId` motion.
- The public landing page uses a self-contained Three.js WebGL orbital architecture canvas ([hero-three-canvas.tsx](../../app/src/features/landing/components/hero-three-canvas.tsx)) paired with GSAP + `ScrollTrigger` reveals (`useGSAP` + `gsap.matchMedia()`) instead of static application mockups.
