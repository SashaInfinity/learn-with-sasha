/**
 * InterestPicker — free-form interest tags for preferences and the lesson
 * generator. There is NO preset list: students type any interest, add it as
 * a chip, and can remove or replace chips at any time. The value is a plain
 * string[] (what the preferences API stores), so switching between this and
 * the old comma-separated input is lossless.
 */
import { useRef, useState, type KeyboardEvent } from 'react';
import { PlusIcon, XIcon } from './IconComponents';

interface InterestPickerProps {
  id: string;
  interests: string[];
  onChange: (next: string[]) => void;
  disabled?: boolean;
  placeholder?: string;
}

const MAX_INTERESTS = 12;

export default function InterestPicker({
  id,
  interests,
  onChange,
  disabled = false,
  placeholder = 'Type any interest and press Enter — e.g. football, space, cooking',
}: InterestPickerProps) {
  const [draft, setDraft] = useState('');
  const inputRef = useRef<HTMLInputElement | null>(null);

  const add = (raw: string) => {
    const value = raw.trim().replace(/,+$/, '');
    if (!value) return;
    const next = interests.find((i) => i.toLowerCase() === value.toLowerCase())
      ? interests // already picked — ignore duplicates
      : [...interests, value].slice(0, MAX_INTERESTS);
    onChange(next);
    setDraft('');
  };

  const remove = (interest: string) => {
    onChange(interests.filter((i) => i !== interest));
    inputRef.current?.focus();
  };

  const onKeyDown = (e: KeyboardEvent<HTMLInputElement>) => {
    if (e.key === 'Enter' || e.key === ',') {
      e.preventDefault(); // never submit the surrounding form on Enter
      add(draft);
    } else if (e.key === 'Backspace' && !draft && interests.length > 0) {
      onChange(interests.slice(0, -1));
    }
  };

  return (
    <div className="lws-interests" data-testid="interest-picker">
      {interests.length > 0 && (
        <ul className="lws-interests-list" aria-label="Your interests">
          {interests.map((interest) => (
            <li key={interest} className="lws-interest-chip">
              <span>{interest}</span>
              <button
                type="button"
                onClick={() => remove(interest)}
                disabled={disabled}
                aria-label={`Remove interest: ${interest}`}
                className="lws-interest-remove"
              >
                <XIcon width={11} height={11} />
              </button>
            </li>
          ))}
        </ul>
      )}
      <div className="lws-interests-entry">
        <input
          ref={inputRef}
          id={id}
          type="text"
          value={draft}
          onChange={(e) => setDraft(e.target.value)}
          onKeyDown={onKeyDown}
          disabled={disabled}
          placeholder={placeholder}
          aria-label="Add an interest"
          className="lws-interest-input"
        />
        <button
          type="button"
          onClick={() => add(draft)}
          disabled={disabled || !draft.trim()}
          className="lws-interest-add"
          aria-label="Add interest"
        >
          <PlusIcon width={14} height={14} />
          Add
        </button>
      </div>
      <p className="lws-interests-hint">
        Any interest you like — add or remove them anytime. Sasha ties lesson examples to
        them.
      </p>
    </div>
  );
}
