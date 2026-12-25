# Landing Hero Refinement Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Rebuild the marketing landing page around a real header, a three-column hero grid whose centre column _actually anchors_ the 3D Sasha, a scannable value/CTA column, and a "How Sasha helps you learn" section that consumes the empty lower half.

**Architecture:** Today `SashaStage` renders into a `position: fixed` full-screen WebGL canvas. In `'lesson'` mode it measures a DOM element (`#sasha-dock`) each frame and fits the model into that rect. In `'hero'` mode it ignores the DOM entirely and hardcodes an NDC anchor `(0, 0.35)` with a fixed scale factor — which is why the character is oversized, crops against the top of the viewport, and drifts out of alignment with the headline. **The central change is to make hero mode DOM-anchored too**, reusing the same element-fit maths against a new `#sasha-hero-dock` reserve element that lives in the hero grid. Once Sasha is fitted to a box the layout owns, scale, cropping, overlap, and responsive behaviour all become CSS problems. Everything else is presentational React + Tailwind + a small set of CSS custom properties.

**Tech Stack:** React 19 + TypeScript, Vite, Tailwind 3, three.js 0.183 (raw, no react-three-fiber), Plus Jakarta Sans.

## Global Constraints

- **No test runner exists in this repo.** There is no vitest/jest/playwright. Do **not** add one for this work. The verification gate for every task is: `npm run typecheck` && `npm run lint` && `npm run format:check` (all three are wrapped by `npm run check`), plus the stated manual browser check.
- All commands run from the repo root `/www/wwwroot/learn-with-sasha` (note: the shell may start in `/www/wwwroot/learn-with-sasha/server` — `cd` to the root first).
- Dev server: `npm run dev` (Vite, default port 5173).
- Prettier runs in `check` mode in CI-ish gate — run `npm run format` before committing if `format:check` complains.
- **Never manipulate the `Head` sub-mesh of the GLB by name** unless Task 1's diagnosis explicitly proves the GLB is at fault; the existing file comment warns that the authored transform places the head, and past attempts broke it. Whole-model transforms only.
- Palette tokens (exact values, use everywhere — do not introduce new colours):
  - Deep navy (primary text): `#0f172a` — `--lws-navy`
  - Sasha orange (headline emphasis): `#d97706` — `--lws-amber-dark` (already defined)
  - Teal (accent/character tie-in): `#0d9488` — `--lws-teal`
  - Warm orange (CTA gradient): `#f59e0b` → `#f97316` — `--lws-amber` → `--lws-orange` (already defined)
  - Off-white (hero background): `#fbfaf7` — `--lws-hero-bg`
  - Warm next-section background: `#fdf8f0` — `--lws-section-bg`
- Typography scale (exact): eyebrow `12px / 700 / uppercase / letter-spacing 0.14em`; headline `clamp(40px, 5.2vw, 68px) / 800 / line-height 1.04 / letter-spacing -0.02em`; lede `clamp(16px, 1.5vw, 19px) / 400 / line-height 1.55`; benefit label `15px / 600`; CTA label `16px / 700`; reassurance `13px / 500`.
- Mobile DOM order (spec §11), enforced by source order — no `order-*` juggling: header → eyebrow → headline → Sasha → lede → benefits → CTA → reassurance → next section.
- Every interactive element gets a visible `:focus-visible` ring: `outline: 2px solid var(--lws-amber); outline-offset: 2px`.

---

## File Structure

| File                                         | Responsibility                                                                                                                    |
| -------------------------------------------- | --------------------------------------------------------------------------------------------------------------------------------- |
| `src/components/learnWithSasha/constants.ts` | **Modify** — add `SASHA_HERO_DOCK_ID`.                                                                                            |
| `src/components/SashaStage.tsx`              | **Modify** — generalise dock-fitting to any element id; hero mode fits `#sasha-hero-dock`; contact-shadow under the fitted model. |
| `src/components/landing/SashaMark.tsx`       | **Create** — the brand mark SVG (replaces the placeholder `∞` square).                                                            |
| `src/components/landing/LandingHeader.tsx`   | **Create** — fixed marketing nav: mark + wordmark, links, Log In, Get Started.                                                    |
| `src/components/landing/HeroBenefits.tsx`    | **Create** — the three compact benefit rows.                                                                                      |
| `src/components/landing/HowSashaHelps.tsx`   | **Create** — the "How Sasha helps you learn" three-card section.                                                                  |
| `src/components/landing/SectionCurve.tsx`    | **Create** — the SVG curve that transitions hero → next section.                                                                  |
| `src/components/LandingPage.tsx`             | **Rewrite** — composes header + hero grid + curve + section; owns nothing but layout and copy.                                    |
| `src/index.css`                              | **Modify** — palette tokens, hero grid/background rules, benefit/card/CTA styles, landing header height.                          |
| `tailwind.config.js`                         | **Modify** — expose `navy`/`teal`/`hero`/`section` colours so components use utilities, not inline hex.                           |
| `src/components/AppShell.tsx`                | **Modify** — pass the landing header's `onLogin` alongside `onGetStarted`; both leave the landing screen.                         |

---

### Task 1: Diagnose the head/body gap

The spec's #1 priority is "the head and body look disassembled." Before changing any transform we must know _where_ the gap comes from. Three candidates: (a) the GLB is authored with a floating mask (intentional design), (b) a stray node transform, (c) the per-frame opacity traverse or lighting making the neck read as a gap. Guessing here risks breaking the authored head placement the file comment warns about.

**Files:**

- Create: `/tmp/claude-0/-www-wwwroot-learn-with-sasha-server/ace84ca1-416f-44a7-8e32-b11ca3987d7b/scratchpad/inspect-glb.mjs` (scratch, not committed)
- Read only: `public/models/Sasha-Character.glb`

**Interfaces:**

- Consumes: nothing.
- Produces: a written verdict recorded as a comment block at the top of `SashaStage.tsx` in Task 4 — one of `AUTHORED_FLOATING`, `NODE_OFFSET`, or `RENDER_ARTEFACT`.

- [ ] **Step 1: Write the inspection script**

```js
// inspect-glb.mjs — dump the GLB node tree with per-node world bounding boxes.
import { readFileSync } from 'node:fs';
import { NodeIO } from '@gltf-transform/core';

// If @gltf-transform is unavailable, fall back to the raw JSON chunk of the GLB:
const buf = readFileSync(
  '/www/wwwroot/learn-with-sasha/public/models/Sasha-Character.glb',
);
// GLB header: magic(4) version(4) length(4), then chunk: length(4) type(4) data
const jsonLen = buf.readUInt32LE(12);
const json = JSON.parse(buf.subarray(20, 20 + jsonLen).toString('utf8'));
for (const [i, n] of (json.nodes ?? []).entries()) {
  console.log(
    i,
    JSON.stringify({
      name: n.name,
      translation: n.translation,
      rotation: n.rotation,
      scale: n.scale,
      mesh: n.mesh,
      children: n.children,
    }),
  );
}
console.log('--- meshes ---');
for (const [i, m] of (json.meshes ?? []).entries())
  console.log(i, m.name, m.primitives?.length);
```

- [ ] **Step 2: Run it and read the node tree**

```bash
cd /www/wwwroot/learn-with-sasha && node /tmp/claude-0/-www-wwwroot-learn-with-sasha-server/ace84ca1-416f-44a7-8e32-b11ca3987d7b/scratchpad/inspect-glb.mjs
```

Expected: a list of nodes. Look for a node whose name matches `/head|mask|face/i` and note its `translation` — specifically the Y component relative to the torso node's.

- [ ] **Step 3: Capture the rendered truth**

Start the dev server and screenshot the landing page:

```bash
cd /www/wwwroot/learn-with-sasha && npm run dev
```

Then use the `run` skill (or the claude-in-chrome skill) to open `http://localhost:5173`, wait 3s for the GLB to load, and screenshot at viewport 1440×900. Compare the gap in the screenshot against the node translations from Step 2.

- [ ] **Step 4: Record the verdict**

Decide exactly one:

- **`AUTHORED_FLOATING`** — the GLB genuinely has a detached mask (translation gap present in the file). Fix in Task 4 is _composition_, not geometry: pull the whole model down and slightly reduce hero scale so the float reads as a deliberate levitating mask, and add the contact shadow so it is anchored. Do **not** move the node.
- **`NODE_OFFSET`** — one node carries an unexpected Y translation that no other node compensates for. Fix in Task 4: after `scene.add(model)`, look the node up **by the exact name printed in Step 2** and zero only the offending axis, with a comment citing this task.
- **`RENDER_ARTEFACT`** — node tree shows a continuous body; the gap is visual (lighting/opacity). Fix in Task 4: raise `AmbientLight` intensity from `0.6` to `0.85` and drop `toneMappingExposure` from `1.4` to `1.15` so the neck stops blowing out to background white.

Write the verdict into the scratchpad as `verdict.md` so the next task can read it.

- [ ] **Step 5: Commit (nothing to commit — skip)**

This task produces no repo changes. Do not create an empty commit.

---

### Task 2: Design tokens

**Files:**

- Modify: `src/index.css:13-26` (the `:root` block)
- Modify: `tailwind.config.js:5-13` (`theme.extend`)

**Interfaces:**

- Produces: CSS vars `--lws-navy`, `--lws-teal`, `--lws-hero-bg`, `--lws-section-bg`, `--lws-landing-header-h`; Tailwind colours `navy`, `teal`, `hero`, `section`.

- [ ] **Step 1: Add the tokens**

In `src/index.css`, inside `:root`, after the existing `--lws-orange` line:

```css
/* Landing palette (see docs/superpowers/plans/2026-08-12-landing-hero-refinement.md). */
--lws-navy: #0f172a;
--lws-teal: #0d9488;
--lws-hero-bg: #fbfaf7;
--lws-section-bg: #fdf8f0;

/* Marketing header height — the hero's top padding consumes this. */
--lws-landing-header-h: 72px;
```

- [ ] **Step 2: Expose them to Tailwind**

In `tailwind.config.js`, inside `theme.extend`, alongside `fontFamily`:

```js
      colors: {
        navy: '#0f172a',
        teal: { DEFAULT: '#0d9488', soft: '#ccfbf1' },
        hero: '#fbfaf7',
        section: '#fdf8f0',
      },
```

- [ ] **Step 3: Verify**

```bash
cd /www/wwwroot/learn-with-sasha && npm run check
```

Expected: PASS (no type/lint/format errors).

- [ ] **Step 4: Commit**

```bash
cd /www/wwwroot/learn-with-sasha
git add src/index.css tailwind.config.js
git commit -m "feat(landing): add navy/teal/off-white design tokens"
```

---

### Task 3: Brand mark component

Replaces the placeholder `∞` square (spec §5) with a real mark: a rounded amber square holding a white "S" and a teal dot — the dot is the visual tie to the character's teal accents.

**Files:**

- Create: `src/components/landing/SashaMark.tsx`

**Interfaces:**

- Produces: `export default function SashaMark({ size = 40, className }: { size?: number; className?: string })` — a self-contained inline SVG, no external assets.

- [ ] **Step 1: Write the component**

```tsx
/**
 * SashaMark — the product's brand mark: an amber rounded square with a white
 * "S" and a teal dot (the dot echoes the character's teal accents).
 * Pure inline SVG so it works in the header, the loader, and favicons alike.
 */
interface SashaMarkProps {
  size?: number;
  className?: string;
}

export default function SashaMark({ size = 40, className }: SashaMarkProps) {
  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 40 40"
      fill="none"
      className={className}
      role="img"
      aria-label="Learn With Sasha"
    >
      <rect width="40" height="40" rx="12" fill="url(#lws-mark-grad)" />
      <path
        d="M25.2 14.4c-1.3-1.5-3.2-2.3-5.3-2.3-3.3 0-5.6 1.8-5.6 4.4 0 2.4 1.7 3.7 4.9 4.4 2.4.5 3.1 1 3.1 2 0 1.1-1.1 1.8-2.8 1.8-1.9 0-3.4-.8-4.5-2.2"
        stroke="#ffffff"
        strokeWidth="3"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
      <circle cx="28.5" cy="27.5" r="3.2" fill="#0d9488" />
      <defs>
        <linearGradient id="lws-mark-grad" x1="0" y1="0" x2="40" y2="40">
          <stop stopColor="#f59e0b" />
          <stop offset="1" stopColor="#f97316" />
        </linearGradient>
      </defs>
    </svg>
  );
}
```

- [ ] **Step 2: Verify it compiles**

```bash
cd /www/wwwroot/learn-with-sasha && npm run typecheck
```

Expected: PASS.

- [ ] **Step 3: Swap it into the app header**

In `src/components/AppShell.tsx`, replace the `∞` div (lines 96-98) with:

```tsx
<SashaMark size={40} />
```

and add the import next to the other component imports:

```tsx
import SashaMark from './landing/SashaMark';
```

- [ ] **Step 4: Verify**

```bash
cd /www/wwwroot/learn-with-sasha && npm run check
```

Expected: PASS.

- [ ] **Step 5: Commit**

```bash
cd /www/wwwroot/learn-with-sasha
git add src/components/landing/SashaMark.tsx src/components/AppShell.tsx
git commit -m "feat(landing): add SashaMark brand mark, replace placeholder infinity glyph"
```

---

### Task 4: DOM-anchor hero Sasha (the composition fix)

This is the load-bearing task. Hero mode stops using a hardcoded NDC anchor and instead fits the model into a DOM element the layout owns, exactly like lesson mode already does. It also lands the Task 1 verdict and the contact shadow.

**Files:**

- Modify: `src/components/learnWithSasha/constants.ts`
- Modify: `src/components/SashaStage.tsx:29-39` (constants), `:96-104` (ground), `:165-232` (dock resolution + hero branch)

**Interfaces:**

- Consumes: Task 1's verdict (`scratchpad/verdict.md`).
- Produces: `SASHA_HERO_DOCK_ID = 'sasha-hero-dock'` — Task 5's hero grid renders an element with this id. `SashaStage` requires that element to exist in `'hero'` mode; if it is missing the model stays hidden (fail-soft, no fallback pose).

- [ ] **Step 1: Add the hero dock id**

In `src/components/learnWithSasha/constants.ts`, append:

```ts
/** The id of the hero-grid reserve box on the landing page. In 'hero' mode
 *  SashaStage fits the character into this element the same way it fits
 *  #sasha-dock in 'lesson' mode, so the character is laid out by CSS. */
export const SASHA_HERO_DOCK_ID = 'sasha-hero-dock';
```

- [ ] **Step 2: Generalise the fitting code**

In `src/components/SashaStage.tsx`:

Update the import on line 23:

```ts
import { SASHA_DOCK_ID, SASHA_HERO_DOCK_ID } from './learnWithSasha/constants';
```

Replace the hero constants (lines 36-38):

```ts
/** Hero mode fills more of its reserve box than the lesson dock does. */
const HERO_FILL_Y = 0.98;
const HERO_FILL_X = 0.96;
```

Replace the dock lookup (lines 165-168) with an id-parameterised version:

```ts
let dockEl: HTMLElement | null = null;
let dockElId = '';
const refreshDock = (id: string) => {
  dockElId = id;
  dockEl = document.getElementById(id);
};
```

Update the mode-change hook (lines 192-195):

```ts
const wantDockId = currentMode === 'hero' ? SASHA_HERO_DOCK_ID : SASHA_DOCK_ID;
if (currentMode !== lastMode || dockElId !== wantDockId) {
  refreshDock(wantDockId);
  lastMode = currentMode;
}
```

- [ ] **Step 3: Make both modes share one fit branch**

Replace the whole `if (currentMode === 'lesson') { … } else if (currentMode === 'hero') { … }` block (lines 209-243) with:

```ts
if (currentMode === 'lesson' || currentMode === 'hero') {
  const isHero = currentMode === 'hero';
  if (!dockEl || !dockEl.isConnected) {
    refreshDock(isHero ? SASHA_HERO_DOCK_ID : SASHA_DOCK_ID);
  }
  const rect = dockEl?.getBoundingClientRect();
  if (rect && rect.width > 1 && rect.height > 1) {
    const wpp = worldPerPixel();
    const cx = rect.left + rect.width / 2;
    const cy = rect.top + rect.height / 2;
    anchorToWorld(
      (cx / window.innerWidth) * 2 - 1,
      -((cy / window.innerHeight) * 2 - 1),
      dockTarget,
    );
    const fillY = isHero ? HERO_FILL_Y : DOCK_FILL_Y;
    const fillX = isHero ? HERO_FILL_X : DOCK_FILL_X;
    const fitY = (rect.height * fillY * wpp) / (localSize.y * baseScale || 1);
    const fitX = (rect.width * fillX * wpp) / (localSize.x * baseScale || 1);
    dockScale =
      baseScale *
      THREE.MathUtils.clamp(Math.min(fitY, fitX), MIN_DOCK_SCALE, MAX_DOCK_SCALE);
    haveDockPose = true;
  }
  if (haveDockPose) {
    const pulse = 1 + Math.sin(elapsed * 1.5) * 0.012;
    targetScaleNum = dockScale * pulse;
    targetPos.copy(dockTarget).sub(localCenter.clone().multiplyScalar(targetScaleNum));
    targetOpacity =
      rect && rect.bottom > -50 && rect.top < window.innerHeight + 50 ? 1 : 0;
    if (isHero) targetRotY += Math.sin(elapsed * 0.5) * 0.05; // gentle hero sway
  }
}
```

Because the fit constrains on **both** axes and is centred on the reserve box, the character can no longer crop against the top of the viewport or overlap the headline — the box defines the safe area.

- [ ] **Step 4: Replace the floating ground disc with a contact shadow**

The current ground is a flat disc pinned at world `y = -1.5` regardless of where the model sits, so it never reads as _this character's_ shadow. Replace lines 96-104 with a shadow that is repositioned every frame under the fitted model:

```ts
// Contact shadow: a soft radial sprite kept directly under the model's feet
// so Sasha reads as standing on the page rather than floating.
const shadowCanvas = document.createElement('canvas');
shadowCanvas.width = shadowCanvas.height = 128;
const shadowCtx = shadowCanvas.getContext('2d');
if (shadowCtx) {
  const grad = shadowCtx.createRadialGradient(64, 64, 0, 64, 64, 64);
  grad.addColorStop(0, 'rgba(120, 80, 20, 0.34)');
  grad.addColorStop(0.55, 'rgba(120, 80, 20, 0.12)');
  grad.addColorStop(1, 'rgba(120, 80, 20, 0)');
  shadowCtx.fillStyle = grad;
  shadowCtx.fillRect(0, 0, 128, 128);
}
const groundMat = new THREE.MeshBasicMaterial({
  map: new THREE.CanvasTexture(shadowCanvas),
  transparent: true,
  depthWrite: false,
  opacity: 0.9,
});
const ground = new THREE.Mesh(new THREE.PlaneGeometry(1, 1), groundMat);
ground.rotation.x = -Math.PI / 2;
scene.add(ground);
```

Then replace the ground opacity line (line 326-327) with placement + fade:

```ts
// Park the contact shadow under the model's current feet, scaled with it.
if (model) {
  const footY = curPos.y + (localCenter.y - localSize.y / 2) * curScale.y;
  const spread = localSize.x * curScale.x * 2.1;
  ground.position.set(curPos.x + localCenter.x * curScale.x, footY + 0.01, curPos.z);
  ground.scale.set(spread, spread, 1);
}
groundMat.opacity =
  (0.85 + Math.sin(elapsed * 1.5) * 0.06) * (currentMode === 'hidden' ? 0 : opacity);
```

- [ ] **Step 5: Apply the Task 1 verdict**

Read `verdict.md` from the scratchpad and apply exactly the branch it names (see Task 1 Step 4 for the three concrete edits). Add a one-line comment above the change: `// Head/body gap: see docs/superpowers/plans/2026-08-12-landing-hero-refinement.md Task 1.`

- [ ] **Step 6: Verify**

```bash
cd /www/wwwroot/learn-with-sasha && npm run check
```

Expected: PASS. Note the landing page will show **no** Sasha until Task 5 adds the reserve element — that is the intended fail-soft behaviour, not a regression. Verify the _chat_ dock still renders correctly (sign in, confirm Sasha appears in the mascot card).

- [ ] **Step 7: Commit**

```bash
cd /www/wwwroot/learn-with-sasha
git add src/components/SashaStage.tsx src/components/learnWithSasha/constants.ts
git commit -m "feat(stage): anchor hero Sasha to a DOM reserve box and add a contact shadow"
```

---

### Task 5: Marketing header

**Files:**

- Create: `src/components/landing/LandingHeader.tsx`
- Modify: `src/index.css` (append a `--- landing header ---` block)

**Interfaces:**

- Consumes: `SashaMark` (Task 3).
- Produces: `export default function LandingHeader({ onGetStarted, onLogin }: { onGetStarted: () => void; onLogin: () => void })`.

- [ ] **Step 1: Write the component**

```tsx
/**
 * LandingHeader — the marketing nav above the hero. Establishes the product as
 * a real platform rather than a promo graphic (see the landing refinement plan
 * §4). Section links are in-page anchors; both CTAs leave the landing screen.
 */
import SashaMark from './SashaMark';

interface LandingHeaderProps {
  onGetStarted: () => void;
  onLogin: () => void;
}

const NAV_LINKS = [
  { label: 'How It Works', href: '#how-it-works' },
  { label: 'Topics', href: '#topics' },
  { label: 'About', href: '#about' },
];

export default function LandingHeader({ onGetStarted, onLogin }: LandingHeaderProps) {
  return (
    <header className="lws-landing-header">
      <div className="lws-landing-header-row">
        <a
          href="#top"
          className="flex items-center gap-2.5"
          aria-label="Learn With Sasha — home"
        >
          <SashaMark size={34} />
          <span className="font-extrabold text-[17px] tracking-tight text-navy">
            Learn With <span className="text-amber-600">Sasha</span>
          </span>
        </a>

        <nav className="hidden md:flex items-center gap-8" aria-label="Main">
          {NAV_LINKS.map((link) => (
            <a key={link.href} href={link.href} className="lws-nav-link">
              {link.label}
            </a>
          ))}
        </nav>

        <div className="flex items-center gap-2 sm:gap-3">
          <button type="button" onClick={onLogin} className="lws-btn-ghost">
            Log In
          </button>
          <button
            type="button"
            onClick={onGetStarted}
            className="lws-btn-primary lws-btn-sm"
          >
            Get Started
          </button>
        </div>
      </div>
    </header>
  );
}
```

- [ ] **Step 2: Add the header + button styles**

Append to `src/index.css` (after the existing `--- fixed top header ---` block):

```css
/* --- marketing header (landing page only) -------------------------------- */
.lws-landing-header {
  position: fixed;
  top: 0;
  left: 0;
  width: 100%;
  z-index: 30;
  height: var(--lws-landing-header-h);
  display: flex;
  align-items: center;
  background: rgba(251, 250, 247, 0.88);
  backdrop-filter: blur(10px);
  border-bottom: 1px solid rgba(15, 23, 42, 0.06);
}
.lws-landing-header-row {
  width: 100%;
  max-width: 1200px;
  margin: 0 auto;
  padding: 0 24px;
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 16px;
}
.lws-nav-link {
  font-size: 14px;
  font-weight: 600;
  color: #475569; /* slate-600 */
  transition: color 0.15s ease;
}
.lws-nav-link:hover {
  color: var(--lws-navy);
}
.lws-nav-link:focus-visible,
.lws-btn-ghost:focus-visible,
.lws-btn-primary:focus-visible {
  outline: 2px solid var(--lws-amber);
  outline-offset: 2px;
  border-radius: 8px;
}

/* --- shared landing buttons ---------------------------------------------- */
.lws-btn-primary {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  gap: 8px;
  height: 56px;
  padding: 0 30px;
  border: none;
  border-radius: 14px;
  font-size: 16px;
  font-weight: 700;
  color: #fff;
  background: linear-gradient(135deg, var(--lws-amber), var(--lws-orange));
  box-shadow: 0 10px 24px -8px rgba(249, 115, 22, 0.65);
  cursor: pointer;
  transition:
    transform 0.15s ease,
    box-shadow 0.15s ease;
}
.lws-btn-primary:hover {
  transform: translateY(-2px);
  box-shadow: 0 16px 30px -10px rgba(249, 115, 22, 0.75);
}
.lws-btn-primary:active {
  transform: translateY(0);
}
.lws-btn-primary .lws-btn-arrow {
  transition: transform 0.15s ease;
}
.lws-btn-primary:hover .lws-btn-arrow {
  transform: translateX(3px);
}
/* Compact variant for the header. */
.lws-btn-sm {
  height: 40px;
  padding: 0 18px;
  font-size: 14px;
  border-radius: 11px;
}

.lws-btn-ghost {
  display: inline-flex;
  align-items: center;
  height: 40px;
  padding: 0 14px;
  border: none;
  border-radius: 11px;
  background: transparent;
  font-size: 14px;
  font-weight: 600;
  color: #475569;
  cursor: pointer;
  transition:
    background 0.15s ease,
    color 0.15s ease;
}
.lws-btn-ghost:hover {
  background: rgba(15, 23, 42, 0.05);
  color: var(--lws-navy);
}
```

- [ ] **Step 3: Verify**

```bash
cd /www/wwwroot/learn-with-sasha && npm run check
```

Expected: PASS. (The header is not mounted yet — Task 7 mounts it.)

- [ ] **Step 4: Commit**

```bash
cd /www/wwwroot/learn-with-sasha
git add src/components/landing/LandingHeader.tsx src/index.css
git commit -m "feat(landing): add marketing header with nav, log-in and CTA"
```

---

### Task 6: Hero benefits, section curve, and the "How Sasha helps" section

Three small presentational components built together because they share one CSS block and none is independently useful.

**Files:**

- Create: `src/components/landing/HeroBenefits.tsx`
- Create: `src/components/landing/SectionCurve.tsx`
- Create: `src/components/landing/HowSashaHelps.tsx`
- Modify: `src/index.css`

**Interfaces:**

- Produces: `HeroBenefits()` (no props), `SectionCurve()` (no props), `HowSashaHelps()` (no props, renders `id="how-it-works"`).

- [ ] **Step 1: Write HeroBenefits**

```tsx
/**
 * HeroBenefits — three compact, scannable value rows between the lede and the
 * CTA (landing refinement plan §6). Teal check marks tie back to the character.
 */
const BENEFITS = [
  'Explore concepts your way',
  'Solve problems step by step',
  "Learn with Sasha's voice",
];

export default function HeroBenefits() {
  return (
    <ul className="mt-6 space-y-3">
      {BENEFITS.map((benefit) => (
        <li
          key={benefit}
          className="flex items-center gap-3 justify-center lg:justify-start"
        >
          <span className="lws-benefit-dot" aria-hidden>
            <svg width="12" height="12" viewBox="0 0 12 12" fill="none">
              <path
                d="M2.5 6.2 4.9 8.6 9.5 3.8"
                stroke="currentColor"
                strokeWidth="2"
                strokeLinecap="round"
                strokeLinejoin="round"
              />
            </svg>
          </span>
          <span className="text-[15px] font-semibold text-slate-700">{benefit}</span>
        </li>
      ))}
    </ul>
  );
}
```

- [ ] **Step 2: Write SectionCurve**

```tsx
/**
 * SectionCurve — the wave that turns the old floating decoration into a real
 * transition from the off-white hero into the warmer next section (§9).
 * Purely decorative; hidden from assistive tech.
 */
export default function SectionCurve() {
  return (
    <div className="lws-section-curve" aria-hidden>
      <svg viewBox="0 0 1440 120" preserveAspectRatio="none" width="100%" height="100%">
        <path
          d="M0 60C240 116 480 116 720 88 960 60 1200 4 1440 12V120H0Z"
          fill="var(--lws-section-bg)"
        />
      </svg>
    </div>
  );
}
```

- [ ] **Step 3: Write HowSashaHelps**

```tsx
/**
 * HowSashaHelps — the section that consumes the empty lower half of the page
 * (§8). Three cards mirroring the hero's benefits at more depth.
 */
const STEPS = [
  {
    n: '01',
    title: 'Explore',
    body: 'Choose a math topic — or bring your own question — and Sasha shapes the lesson around it.',
  },
  {
    n: '02',
    title: 'Solve',
    body: 'Work through problems step by step, with hints that adapt to where you actually get stuck.',
  },
  {
    n: '03',
    title: 'Listen',
    body: 'Hear Sasha explain the solution out loud, so the reasoning sticks — not just the answer.',
  },
];

export default function HowSashaHelps() {
  return (
    <section id="how-it-works" className="lws-how-section">
      <div className="mx-auto max-w-[1200px] px-6">
        <h2 className="text-center font-extrabold tracking-tight text-navy text-[clamp(26px,3vw,38px)]">
          How Sasha helps you learn
        </h2>
        <div className="mt-10 grid gap-5 sm:grid-cols-2 lg:grid-cols-3">
          {STEPS.map((step) => (
            <article key={step.n} className="lws-how-card">
              <span className="lws-how-num">{step.n}</span>
              <h3 className="mt-4 text-lg font-bold text-navy">{step.title}</h3>
              <p className="mt-2 text-[15px] leading-relaxed text-slate-600">
                {step.body}
              </p>
            </article>
          ))}
        </div>
      </div>
    </section>
  );
}
```

- [ ] **Step 4: Add their styles**

Append to `src/index.css`:

```css
/* --- hero benefits ------------------------------------------------------- */
.lws-benefit-dot {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  width: 22px;
  height: 22px;
  flex-shrink: 0;
  border-radius: 999px;
  background: var(--lws-teal);
  color: #fff;
}

/* --- hero -> next-section transition ------------------------------------- */
.lws-section-curve {
  position: relative;
  width: 100%;
  height: clamp(60px, 8vw, 120px);
  line-height: 0;
  margin-bottom: -1px; /* kill the sub-pixel seam against the section below */
}

/* --- "How Sasha helps you learn" ----------------------------------------- */
.lws-how-section {
  background: var(--lws-section-bg);
  padding: 8px 0 96px;
}
.lws-how-card {
  background: #fff;
  border: 1px solid rgba(15, 23, 42, 0.07);
  border-radius: 20px;
  padding: 26px 24px;
  box-shadow: 0 12px 30px -22px rgba(15, 23, 42, 0.45);
  transition:
    transform 0.18s ease,
    box-shadow 0.18s ease;
}
.lws-how-card:hover {
  transform: translateY(-3px);
  box-shadow: 0 18px 36px -22px rgba(15, 23, 42, 0.5);
}
.lws-how-num {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  width: 40px;
  height: 40px;
  border-radius: 12px;
  background: var(--lws-amber-light);
  color: var(--lws-amber-dark);
  font-size: 13px;
  font-weight: 800;
  letter-spacing: 0.04em;
}
```

- [ ] **Step 5: Verify**

```bash
cd /www/wwwroot/learn-with-sasha && npm run check
```

Expected: PASS.

- [ ] **Step 6: Commit**

```bash
cd /www/wwwroot/learn-with-sasha
git add src/components/landing src/index.css
git commit -m "feat(landing): add hero benefits, section curve and how-it-works cards"
```

---

### Task 7: Rebuild LandingPage around the grid

**Files:**

- Modify: `src/components/LandingPage.tsx` (full rewrite)
- Modify: `src/components/AppShell.tsx:67` (pass `onLogin`)
- Modify: `src/index.css` (hero grid block; remove the now-dead `.lws-landing-card` rule at lines 316-327)

**Interfaces:**

- Consumes: `LandingHeader`, `HeroBenefits`, `SectionCurve`, `HowSashaHelps`, `SASHA_HERO_DOCK_ID`.
- Produces: `LandingPage({ onGetStarted, onLogin }: { onGetStarted: () => void; onLogin: () => void })`.

- [ ] **Step 1: Write the new LandingPage**

```tsx
/**
 * Landing / hero screen.
 *
 * Layout is a three-column grid: headline (left) | Sasha reserve box (centre) |
 * value + CTA (right). The centre column is an empty element carrying
 * SASHA_HERO_DOCK_ID — the persistent SashaStage measures it every frame and
 * fits the 3D character inside it, so the character is positioned by CSS like
 * any other grid child and can never crop or overlap the copy.
 *
 * Below lg the grid collapses to one column and DOM order becomes the mobile
 * order: eyebrow -> headline -> Sasha -> lede -> benefits -> CTA.
 */
import { useEffect } from 'react';
import { useVoice } from '../context/VoiceContext';
import { SASHA_HERO_DOCK_ID } from './learnWithSasha/constants';
import LandingHeader from './landing/LandingHeader';
import HeroBenefits from './landing/HeroBenefits';
import SectionCurve from './landing/SectionCurve';
import HowSashaHelps from './landing/HowSashaHelps';

interface LandingPageProps {
  onGetStarted: () => void;
  onLogin: () => void;
}

export default function LandingPage({ onGetStarted, onLogin }: LandingPageProps) {
  const { setMood, speak, muted } = useVoice();

  useEffect(() => {
    setMood('wave');
    const t = setTimeout(() => {
      if (!muted) speak("Hi! I'm Sasha. Let's learn together.");
    }, 600);
    const t2 = setTimeout(() => setMood('idle'), 4000);
    return () => {
      clearTimeout(t);
      clearTimeout(t2);
    };
  }, [setMood, speak, muted]);

  return (
    <div id="top" className="lws-landing">
      <LandingHeader onGetStarted={onGetStarted} onLogin={onLogin} />

      <main className="lws-hero">
        <div className="lws-hero-grid">
          {/* Left: eyebrow + headline. */}
          <div className="lws-hero-lead">
            <p className="lws-eyebrow">AI Math Tutor</p>
            <h1 className="lws-headline">
              Learn
              <br />
              <span className="text-amber-600">With Sasha</span>
            </h1>
            <p className="lws-hero-sub">
              Personalized math learning that feels like having a tutor beside you.
            </p>
          </div>

          {/* Centre: the box SashaStage fits the 3D character into. */}
          <div id={SASHA_HERO_DOCK_ID} className="lws-hero-stage" aria-hidden />

          {/* Right: value proposition, benefits, CTA. */}
          <div className="lws-hero-value">
            <p className="lws-lede">
              Your personal AI math tutor, available whenever you need help.
            </p>
            <HeroBenefits />
            <div className="mt-8 flex justify-center lg:justify-start">
              <button type="button" onClick={onGetStarted} className="lws-btn-primary">
                Get Started
                <span className="lws-btn-arrow" aria-hidden>
                  →
                </span>
              </button>
            </div>
            <p className="mt-4 text-[13px] font-medium text-slate-400">
              Personalized lessons · Progress saved automatically
            </p>
          </div>
        </div>
      </main>

      <SectionCurve />
      <HowSashaHelps />
    </div>
  );
}
```

- [ ] **Step 2: Add the hero grid styles**

Append to `src/index.css`, and **delete** the old `--- landing mobile legibility ---` block (lines 316-327) — `.lws-landing-card` no longer exists:

```css
/* --- landing hero -------------------------------------------------------- */
.lws-landing {
  background: var(--lws-hero-bg);
}

.lws-hero {
  max-width: 1200px;
  margin: 0 auto;
  padding: calc(var(--lws-landing-header-h) + 40px) 24px 24px;
}
.lws-hero-grid {
  display: grid;
  grid-template-columns: 1fr;
  gap: 28px;
  align-items: center;
  text-align: center;
}
/* Three-column composition from lg up: copy | character | value+CTA.
   The centre track is fixed-width so the character never steals space from
   the copy columns as the viewport narrows. */
@media (min-width: 1024px) {
  .lws-hero-grid {
    grid-template-columns: minmax(280px, 1fr) clamp(300px, 30vw, 420px) minmax(
        300px,
        1fr
      );
    gap: 48px;
    text-align: left;
    min-height: calc(100vh - var(--lws-landing-header-h) - 64px);
  }
  .lws-hero-lead {
    text-align: right;
  }
}

.lws-eyebrow {
  font-size: 12px;
  font-weight: 700;
  text-transform: uppercase;
  letter-spacing: 0.14em;
  color: var(--lws-amber-dark);
  margin-bottom: 14px;
}
.lws-headline {
  font-size: clamp(40px, 5.2vw, 68px);
  font-weight: 800;
  line-height: 1.04;
  letter-spacing: -0.02em;
  color: var(--lws-navy);
}
.lws-hero-sub {
  margin-top: 18px;
  font-size: 15px;
  line-height: 1.6;
  color: #64748b; /* slate-500 */
  max-width: 34ch;
}
@media (min-width: 1024px) {
  .lws-hero-sub {
    margin-left: auto;
  } /* right-align the block under the headline */
}

/* The 3D reserve box. Height drives the fitted character's scale — the model
   is constrained on both axes inside this rect, so it cannot crop or overlap. */
.lws-hero-stage {
  width: 100%;
  height: clamp(300px, 46vh, 460px);
}
@media (min-width: 1024px) {
  .lws-hero-stage {
    height: min(62vh, 560px);
  }
}

.lws-lede {
  font-size: clamp(16px, 1.5vw, 19px);
  line-height: 1.55;
  color: #334155; /* slate-700 */
  font-weight: 500;
  max-width: 36ch;
  margin-inline: auto;
}
@media (min-width: 1024px) {
  .lws-lede {
    margin-inline: 0;
  }
}
```

- [ ] **Step 3: Wire up AppShell**

In `src/components/AppShell.tsx`, replace line 67 with:

```tsx
<LandingPage
  onGetStarted={() => setShowLanding(false)}
  onLogin={() => setShowLanding(false)}
/>
```

- [ ] **Step 4: Verify**

```bash
cd /www/wwwroot/learn-with-sasha && npm run check
```

Expected: PASS.

- [ ] **Step 5: Commit**

```bash
cd /www/wwwroot/learn-with-sasha
git add src/components/LandingPage.tsx src/components/AppShell.tsx src/index.css
git commit -m "feat(landing): rebuild hero on a three-column grid with header and next section"
```

---

### Task 8: Visual + accessibility verification pass

**Files:**

- Modify (only if the checks below fail): `src/index.css`, `src/components/SashaStage.tsx`

**Interfaces:**

- Consumes: everything above.
- Produces: the final, shippable landing page.

- [ ] **Step 1: Screenshot the three breakpoints**

Run `npm run dev`, then via the `run` or claude-in-chrome skill open `http://localhost:5173` and capture at 1440×900, 1024×768, and 390×844. Wait 3s after load each time so the GLB has settled.

- [ ] **Step 2: Check against the spec's priority list**

For each screenshot confirm, and note any failure with the viewport it occurred at:

1. Sasha sits fully inside the centre column — nothing crops against the header or the viewport top.
2. Head reads as attached (or deliberately levitating with a shadow beneath, if Task 1 returned `AUTHORED_FLOATING`).
3. A contact shadow is visible directly under her feet.
4. The headline is fully readable and does not touch or overlap the character.
5. Header nav, Log In, and Get Started are all visible and clickable.
6. The CTA is the single most prominent element in the right column.
7. At 390px width the order is: header → eyebrow → headline → Sasha → lede → benefits → CTA → cards, with no text sitting over the character.
8. Curve joins hero to the warmer section with no seam line.

- [ ] **Step 3: Keyboard and reduced-motion check**

Tab through the page: header logo → 3 nav links → Log In → Get Started → hero Get Started. Every stop must show the amber focus ring. Then re-load with `prefers-reduced-motion: reduce` forced in devtools and confirm no CSS transition runs (the existing rule at the bottom of `index.css` covers this; the three.js idle motion is intentionally exempt).

- [ ] **Step 4: Fix anything the checks caught**

Adjust `.lws-hero-stage` height / `.lws-hero-grid` track widths / `HERO_FILL_Y` only. Do not reintroduce a hardcoded NDC hero pose.

- [ ] **Step 5: Final gate**

```bash
cd /www/wwwroot/learn-with-sasha && npm run check && npm run build
```

Expected: both PASS.

- [ ] **Step 6: Commit**

```bash
cd /www/wwwroot/learn-with-sasha
git add -A src/
git commit -m "fix(landing): responsive and focus-state polish from the visual QA pass"
```

---

## Spec coverage

| Spec §                    | Task                      |
| ------------------------- | ------------------------- |
| §1 character composition  | 1, 4                      |
| §2 hero grid              | 7                         |
| §3 headline positioning   | 7                         |
| §4 header/navigation      | 5                         |
| §5 icon treatment         | 3                         |
| §6 right-column hierarchy | 6, 7                      |
| §7 CTA treatment          | 5 (styles), 7 (placement) |
| §8 empty lower space      | 6, 7                      |
| §9 intentional background | 2, 6                      |
| §10 visual system         | 2                         |
| §11 responsive            | 7, 8                      |
