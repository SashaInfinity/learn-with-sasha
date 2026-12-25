/**
 * VisualModal quota banner: when the backend reports the quota exhausted,
 * the EXACT product copy is shown and Generate is disabled until it clears.
 */
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { act } from 'react';
import { createRoot, type Root } from 'react-dom/client';
import type { ReactElement } from 'react';

vi.mock('../../lib/api', () => ({
  api: {
    visualStatus: vi.fn(async () => ({
      quota: { available: false, dailyExhausted: true, retryInMinutes: 1193 },
      usage: { generatedToday: 0, dailyLimit: 20 },
    })),
    recentVisuals: vi.fn(async () => ({ recent: [] })),
    generateVisual: vi.fn(),
  },
}));

vi.mock('../../context/ToastContext', () => ({
  useToast: () => ({ toast: vi.fn() }),
}));

const { default: VisualModal } = await import('../VisualModal');

let cleanups: Array<() => void> = [];
function render(el: ReactElement): HTMLElement {
  const container = document.createElement('div');
  document.body.appendChild(container);
  const root: Root = createRoot(container);
  act(() => root.render(el));
  cleanups.push(() => {
    act(() => root.unmount());
    container.remove();
  });
  return container;
}

beforeEach(() => vi.useFakeTimers({ toFake: ['setTimeout', 'clearTimeout'] }));
afterEach(() => {
  cleanups.forEach((fn) => fn());
  cleanups = [];
  vi.useRealTimers();
});

const COPY =
  'Image generation has temporarily reached its usage limit. Your lessons and learning progress are safe. Please try again after the quota resets.';

describe('VisualModal quota banner', () => {
  it('shows the exact exhausted-quota copy with the real reset hint and disables Generate', async () => {
    const c = render(<VisualModal isOpen onClose={vi.fn()} />);
    await act(async () => {
      vi.runOnlyPendingTimers();
    });
    const banner = c.querySelector('.lws-visual-quota');
    expect(banner).toBeTruthy();
    expect(banner?.textContent).toContain(COPY);
    // Real reset info from the backend (1193 min → ~20 hours), not a guess.
    expect(banner?.textContent).toContain('resets in about 20 hours');
    const generate = [...c.querySelectorAll('button')].find((b) =>
      b.textContent?.includes('Generate Image'),
    ) as HTMLButtonElement;
    expect(generate.disabled).toBe(true);
  });
});
