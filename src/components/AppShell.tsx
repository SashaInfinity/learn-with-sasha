/**
 * AppShell: top-level layout with auth gating + the persistent 3D Sasha stage.
 *
 *   Landing (hero) -> (not authed) AuthScreen (hero) -> (authed) dashboard
 *
 * The stage is mounted ONCE here and never unmounts, so the model glides
 * between the hero pose (landing/login) and the chat dock as the user moves
 * through the journey. Sasha's mood comes from the VoiceContext.
 *
 * Every screen shares ONE header (AppHeader) — same logo, height and styling;
 * only the contextual actions differ per variant.
 */
import { useEffect, useState } from 'react';
import { useAuth } from '../context/AuthContext';
import { useVoice } from '../context/VoiceContext';
import LandingPage from './LandingPage';
import AuthScreen from './AuthScreen';
import ChatHome from './ChatHome';
import ProfilePage from './ProfilePage';
import SashaStage, { type StageMode } from './SashaStage';
import AppHeader from './AppHeader';
import { LogoMark } from './ui/Logo';
import Spinner from './Spinner';

/** Build initials (e.g. "Sharveshwar R" -> "SR") for the avatar circle. */
function initials(name: string): string {
  const parts = name.trim().split(/\s+/).filter(Boolean);
  if (parts.length === 0) return '?';
  if (parts.length === 1) return parts[0].slice(0, 2).toUpperCase();
  return (parts[0][0] + parts[parts.length - 1][0]).toUpperCase();
}

export default function AppShell() {
  const { user, loading, logout } = useAuth();
  const { mood } = useVoice();
  const [showLanding, setShowLanding] = useState(true);
  const [wasAuthed, setWasAuthed] = useState(false);
  // The navbar "Generate Lesson" CTA opens the modal that lives in ChatHome;
  // a counter trigger lets us fire it from here without prop-drilling state.
  const [lessonTrigger, setLessonTrigger] = useState(0);
  // Authed view: the chat dashboard or the student's profile page.
  const [view, setView] = useState<'chat' | 'profile'>('chat');

  const stageMode: StageMode = loading
    ? 'hidden'
    : showLanding
      ? 'hero'
      : !user
        ? 'hero'
        : 'lesson';

  useEffect(() => {
    setWasAuthed(!!user);
  }, [user, wasAuthed]);

  // Signing out from the profile always returns to a clean chat state.
  useEffect(() => {
    if (!user) setView('chat');
  }, [user]);

  if (loading) {
    return (
      <div>
        <SashaStage mode="hidden" />
        <div className="lws-full-loader">
          <LogoMark size={56} />
          <Spinner size="md" />
          <p className="text-lg font-extrabold tracking-tight text-[color:var(--lws-ink)]">
            Learn With Sasha
          </p>
        </div>
      </div>
    );
  }

  const stage = <SashaStage mode={stageMode} mood={mood} />;

  if (showLanding) {
    return (
      <div className="lws-marketing-shell">
        {stage}
        <AppHeader
          variant="landing"
          onBrandClick={() => {
            document.getElementById('top')?.scrollIntoView({ behavior: 'smooth' });
          }}
        />
        <LandingPage onGetStarted={() => setShowLanding(false)} />
      </div>
    );
  }

  if (!user) {
    return (
      <div className="lws-marketing-shell">
        {stage}
        <AppHeader variant="auth" onBrandClick={() => setShowLanding(true)} />
        <AuthScreen />
      </div>
    );
  }

  // Authenticated dashboard.
  return (
    <div className="min-h-screen flex flex-col">
      {stage}
      <AppHeader
        variant="app"
        onBrandClick={() => setShowLanding(true)}
        onGenerateLesson={() => {
          // The lesson modal lives in ChatHome — make sure it's mounted
          // before firing the trigger.
          setView('chat');
          setLessonTrigger((n) => n + 1);
        }}
        user={{
          initials: initials(user.display_name || user.username || user.email),
          displayName: user.display_name,
        }}
        onOpenProfile={() => setView('profile')}
        onSignOut={() => void logout()}
      />
      {view === 'profile' ? (
        <ProfilePage onBack={() => setView('chat')} />
      ) : (
        <ChatHome lessonTrigger={lessonTrigger} />
      )}
    </div>
  );
}
