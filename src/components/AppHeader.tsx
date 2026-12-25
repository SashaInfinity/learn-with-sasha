/**
 * AppHeader — the ONE header for every screen (landing, auth, dashboard).
 * Same brand lockup (the original logo), same height, same glass treatment;
 * only the contextual actions change per variant:
 *
 *   landing — centered section nav (pill) + mobile menu
 *   auth    — "Back to home" (closes the dead-end in the flow)
 *   app     — Generate Lesson CTA + user identity + sign out
 */
import { useState } from 'react';
import Logo from './ui/Logo';
import Button from './ui/Button';
import { LogoutIcon, MenuIcon, PlusIcon, XIcon } from './IconComponents';

export type AppHeaderVariant = 'landing' | 'auth' | 'app';

interface AppHeaderUser {
  initials: string;
  displayName: string;
}

interface AppHeaderProps {
  variant: AppHeaderVariant;
  /** Brand click: landing scrolls top; auth/app return to the landing view. */
  onBrandClick: () => void;
  /** app variant: opens the lesson generator. */
  onGenerateLesson?: () => void;
  /** app variant: the signed-in user, rendered as initials + name. */
  user?: AppHeaderUser | null;
  /** app variant: opens the student's profile page. */
  onOpenProfile?: () => void;
  /** app variant: signs out. */
  onSignOut?: () => void;
}

const NAV_LINKS: { label: string; href: string }[] = [
  { label: 'How It Works', href: '#how' },
  { label: 'Topics', href: '#topics' },
  { label: 'About', href: '#about' },
];

export default function AppHeader({
  variant,
  onBrandClick,
  onGenerateLesson,
  user,
  onOpenProfile,
  onSignOut,
}: AppHeaderProps) {
  const [menuOpen, setMenuOpen] = useState(false);

  // Marketing header mirrors the hero's container math exactly: the hero grid
  // is max-w-1200 inside 24px section padding, so a 1248px row with 24px
  // gutters puts the logo on the very same left edge at every viewport width.
  // The dashboard uses its wider grid with matching gutters.
  const containerClass =
    variant === 'app' ? 'max-w-[1320px] px-4 sm:px-6' : 'max-w-[1248px] px-6';

  return (
    <header className="lws-header">
      <div className={`mx-auto w-full ${containerClass} lws-header-row`}>
        {/* Cell 1 — brand (original logo + wordmark), pinned left. */}
        <button
          type="button"
          className="lws-brand focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#FF7A00] focus-visible:ring-offset-2 rounded-xl"
          onClick={onBrandClick}
          aria-label="Learn With Sasha — home"
        >
          <Logo size={36} />
        </button>

        {/* Cell 2 — section nav (landing, desktop). The wrapper is ALWAYS
            rendered so the grid's centre cell exists at every breakpoint. */}
        <div className="lws-header-navcell">
          {variant === 'landing' && (
            <nav className="lws-site-nav" aria-label="Section">
              {NAV_LINKS.map((link, idx) => (
                <a
                  key={link.href}
                  href={link.href}
                  className="lws-site-nav-link inline-flex items-center gap-1.5 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#FF7A00] focus-visible:ring-offset-1"
                >
                  <span
                    aria-hidden="true"
                    className="font-mono text-[10px] font-bold text-[#FF7A00]/80"
                  >
                    0{idx + 1}
                  </span>
                  <span>{link.label}</span>
                </a>
              ))}
            </nav>
          )}
        </div>

        {/* Cell 3 — contextual actions, pinned right. */}
        <div className="lws-header-actions">
          {variant === 'auth' && (
            <Button
              variant="secondary"
              size="sm"
              className="lws-btn-back"
              onClick={onBrandClick}
            >
              ← Back to Home
            </Button>
          )}

          {variant === 'app' && user && (
            <>
              {/* The wrapper owns the responsive visibility: Tailwind's
                  `hidden` utility is outranked by .lws-btn's own display
                  rule, so hiding the button itself would not work. */}
              <span className="hidden md:inline-flex">
                <Button variant="primary" size="sm" onClick={onGenerateLesson}>
                  <PlusIcon width={15} height={15} />
                  Generate Lesson
                </Button>
              </span>
              <span
                className="hidden md:block h-5 w-px bg-[color:var(--lws-line-strong)]"
                aria-hidden
              />
              {/* Identity opens the profile page — the avatar/name is a
                  button, with a "Profile" label on narrow screens. */}
              <button
                type="button"
                onClick={onOpenProfile}
                className="flex items-center gap-2 rounded-xl px-1.5 py-1 hover:bg-[color:var(--lws-surface-muted)] transition-colors"
                aria-label="Open my profile"
                title="My profile"
              >
                <span
                  className="w-9 h-9 rounded-full bg-primary-soft text-primary border border-primary-softline font-bold flex items-center justify-center text-[13px]"
                  aria-hidden
                >
                  {user.initials}
                </span>
                <span className="hidden lg:inline text-sm font-semibold leading-none text-[color:var(--lws-ink-700)]">
                  {user.displayName}
                </span>
                <span className="hidden xl:inline text-[11px] font-bold uppercase tracking-wide text-[color:var(--lws-muted)]">
                  Profile
                </span>
              </button>
              <Button variant="ghost" size="sm" onClick={onSignOut} aria-label="Sign out">
                <LogoutIcon width={15} height={15} />
                <span className="hidden sm:inline">Sign out</span>
              </Button>
            </>
          )}

          {/* Mobile menu toggle (landing only). */}
          {variant === 'landing' && (
            <button
              type="button"
              className="lws-site-menubtn focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#FF7A00]"
              aria-label={menuOpen ? 'Close menu' : 'Open menu'}
              aria-expanded={menuOpen}
              onClick={() => setMenuOpen((o) => !o)}
            >
              {menuOpen ? (
                <XIcon width={20} height={20} />
              ) : (
                <MenuIcon width={20} height={20} />
              )}
            </button>
          )}
        </div>
      </div>

      {/* Mobile dropdown of section links (landing only). */}
      {variant === 'landing' && menuOpen && (
        <nav className="lws-site-mobile-nav" aria-label="Section (mobile)">
          {NAV_LINKS.map((link, idx) => (
            <a
              key={link.href}
              href={link.href}
              className="lws-site-mobile-link inline-flex items-center gap-2 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#FF7A00]"
              onClick={() => setMenuOpen(false)}
            >
              <span
                aria-hidden="true"
                className="font-mono text-[10px] font-bold text-[#FF7A00]"
              >
                0{idx + 1}
              </span>
              <span>{link.label}</span>
            </a>
          ))}
        </nav>
      )}
    </header>
  );
}
