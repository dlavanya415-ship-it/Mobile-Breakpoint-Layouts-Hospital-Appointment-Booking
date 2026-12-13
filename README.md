# Harborview Clinical — Hospital Appointment Booking

A mobile-first outpatient hospital appointment booking web application enforcing responsive CSS breakpoints (`< 640px`, `640px`, `1024px`), `>= 48px` touch targets, pointer vs. touch hover adaptations, vertical-scroll-preserving swipe gestures, strict input sanitization, and least-privilege container/CI packaging.

---

## One-Command Launch

### Option A — Local Node.js (One Command)
```bash
npm install && npm test && npm run build && npm run preview
```
The production Express server binds to `127.0.0.1:3000` by default and serves the compiled application with Content Security Policy and transport hardening headers.

### Option B — Docker Compose (One Command)
```bash
docker compose up --build
```
The container runs as non-root UID/GID `10001`, mounts a read-only root filesystem with `/tmp` tmpfs, drops all Linux capabilities (`cap_drop: ALL`), enforces `no-new-privileges:true`, and maps strictly to loopback `127.0.0.1:3000:3000`.

### Development Server
```bash
npm run dev
```

---

## Externalized Settings (`.env.example`)

All configurable hospital settings live outside source code in environment variables (see `.env.example`):

| Variable | Default | Purpose |
| :--- | :--- | :--- |
| `PORT` | `3000` | Server HTTP listening port (`1–65535`) |
| `HOST` | `127.0.0.1` | Server bind interface (loopback by default) |
| `VITE_HOSPITAL_NAME` | `Harborview Clinical` | Facility display name |
| `VITE_CLINIC_CAMPUS` | `North Outpatient Pavilion` | Campus/pavilion label |
| `VITE_DEFAULT_TIMEZONE` | `America/Los_Angeles` | Clinic appointment timezone label |
| `VITE_MAX_ADVANCE_DAYS` | `14` | Booking window (`1–90` days) |
| `VITE_SWIPE_THRESHOLD_PX` | `48` | Horizontal date swipe distance (`24–180` px) |
| `VITE_MIN_TOUCH_TARGET_PX` | `48` | Minimum interactive hitbox (`48–72` px) |

`GEMINI_API_KEY` and `APP_URL` remain server-only placeholders in `.env.example` and are never exposed to the Vite client bundle.

---

## Design Notes: Mobile-First Breakpoints & Touch vs. Hover

- **Breakpoint Tiers (`src/index.css`, `src/core/breakpoints.ts`)**:
  - **Mobile base (`240px–639px`)**: Single-column specialist list, 2-column time slot grid, 4-day swipe date strip, and a fixed thumb-zone bottom navigation bar (`56px` height, keeping sticky chrome under 15% of viewport height).
  - **Tablet (`>= 640px`)**: 2-column specialist grid, 3-column time slot grid, 5-day date strip, and split intake form fields.
  - **Desktop (`>= 1024px`)**: Multi-column workspace (`1.65fr / 1fr`) pairing specialist/schedule selection with a sticky right-hand Appointment Summary panel, 4-column time slot grid, and 7-day date strip.
- **Touch Target Discipline**: All interactive buttons, tabs, form fields, date options, and slot buttons enforce `min-height: 48px` (`48x48px` minimum for square icon buttons).
- **Pointer & Hover Adaptation**:
  - `@media (hover: hover) and (pointer: fine)` enables elevated hover transitions and desktop pointer hints.
  - `@media (hover: none), (pointer: coarse)` disables sticky hover states, applies subtle tactile `:active` scale feedback, and surfaces swipe hints.
- **Swipe vs. Vertical Scroll Classification (`src/core/gestureClassifier.ts`)**:
  - The horizontal date carousel applies `touch-action: pan-y manipulation` and `overscroll-behavior-x: contain`.
  - `classifyTouchGesture` conservatively classifies vertical and diagonal movements (`|dy| >= |dx| * 0.75`) as `'vertical-scroll'` so vertical page scrolling is never hijacked. Only intentional horizontal swipes (`|dx| >= 48px` and dominant horizontal ratio) paginate the date window.

---

## Security Architecture & Verification

- **Zero Secrets in Source or Bundle (`scripts/security-check.mjs`, `scripts/verify-bundle-security.mjs`)**:
  - Pre-build and test scripts reject secret-like `VITE_*` variable names (`*SECRET*`, `*TOKEN*`, `*KEY*`, `*PASSWORD*`, `*CREDENTIAL*`, `*PRIVATE*`), hardcoded API/key patterns, and unsafe DOM sinks (`dangerouslySetInnerHTML`, `innerHTML`, `eval`, `new Function`).
  - Post-build verification scans every file in `dist/` before `npm run build` succeeds.
- **Input Sanitization & Bounds Checks (`src/core/sanitizer.ts`, `src/core/errors.ts`)**:
  - Strips ASCII control characters and CR/LF sequences (`stripControlAndCrlf`) and rejects CRLF injection on structured fields (`CONTROL_CHAR_INJECTION`).
  - Explicitly rejects `<`, `>`, `&lt;`, `&gt;`, `javascript:`, and `data:text/html` payloads (`HTML_INJECTION_DETECTED`).
  - Enforces finite viewport bounds (`240px–4096px`), touch-target minimums (`>= 48px`), and swipe coordinate/threshold bounds (`INVALID_VIEWPORT_BOUNDS`, `INVALID_GESTURE_BOUNDS`, `INVALID_GESTURE_THRESHOLDS`).
- **Least-Privilege Runtime & CI (`server.ts`, `Dockerfile`, `docker-compose.yml`, `.github/workflows/ci.yml`)**:
  - Production Express server disables `x-powered-by`, binds to `127.0.0.1` by default, confines static serving to `dist/`, and sets `Content-Security-Policy`, `X-Content-Type-Options: nosniff`, `Referrer-Policy: no-referrer`, `Cross-Origin-Opener-Policy: same-origin`, `X-Frame-Options: SAMEORIGIN`, and restrictive `Permissions-Policy`.
  - GitHub Actions CI runs on every `push` and `pull_request` with minimal `permissions: { contents: read }`.

---

## Measured Execution Times

Measured in the Node.js `v22.23.5` runtime via `scripts/benchmark.mjs` and command wall-clock timers (`2026-12-13`):

### Pipeline Command Timings
| Step | Command | Measured Wall Time | Notes |
| :--- | :--- | :--- | :--- |
| Security + Automated Tests | `npm test` | `1,786.5 ms` | 19 files scanned + 8 tests across 4 suites (`671.5 ms` runner) |
| TypeScript Check | `npm run lint` | `1,532.3 ms` | Zero type errors (`tsc --noEmit`) |
| Production Build + Bundle Scan | `npm run build` | `2,176.2 ms` | Vite bundle `678 ms` (`145.44 kB` JS gzip) + server bundle `7 ms` + `dist/` scan |

### Core Engine Micro-Benchmarks (`10,000` iterations each)
| Operation | Total (`10,000` ops) | Mean Latency |
| :--- | :--- | :--- |
| `resolveBreakpointLayout` (mobile/tablet/desktop) | `12.754 ms` | `1.275 µs/op` |
| `classifyTouchGesture` (horizontal swipe + vertical scroll) | `18.007 ms` | `1.801 µs/op` |
| `validateAppointmentPayload` (sanitization + bounds) | `104.052 ms` | `10.405 µs/op` |

---

## Automated Tests & Continuous Integration

Run the full verification suite locally:
```bash
npm run security:check && npm test && npm run lint && npm run build && npm run benchmark
```

The test suite (`tests/booking.test.ts`) validates:
- Mobile (`375px`), tablet (`640px`), and desktop (`1024px`) breakpoint layout resolution and coarse vs. fine pointer adaptations
- Out-of-range viewport widths (`0`, `239`, `4097`, `NaN`, `Infinity`) and sub-48px touch targets
- Horizontal swipe classification vs. vertical scroll preservation and diagonal drag fallback
- Invalid swipe thresholds and out-of-bounds pointer coordinates
- Valid appointment booking, CRLF/control-char stripping, CRLF header injection rejection, HTML angle-bracket rejection, double-booking conflicts, and out-of-window date validation
- Externalized config security (`VITE_*` secret rejection and bounds validation) and timing instrumentation.
