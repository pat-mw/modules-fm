'use client';

import * as React from 'react';
import { useRouter } from 'next/navigation';

const RESERVED = ['admin', 'modules', 'support', 'help', 'api', 'www', 'beta', 'app', 'root'];
const TAKEN = [
  'ariana',
  'drake',
  'sza',
  'taylor',
  'kendrick',
  'beyonce',
  'frank',
  'phoebe',
  'mitski',
  'kanye',
  'rosalia',
  'aphex',
];

type Status =
  | { state: 'empty'; msg: string }
  | { state: 'short'; msg: string }
  | { state: 'reserved'; msg: string }
  | { state: 'taken'; msg: string; suggestion?: string }
  | { state: 'available'; msg: string };

function evaluate(value: string): Status {
  const x = value.trim().toLowerCase();
  if (!x) return { state: 'empty', msg: 'PICK A NAME · A–Z · 0–9 · HYPHEN' };
  if (x.length < 2) return { state: 'short', msg: 'AT LEAST TWO CHARACTERS' };
  if (RESERVED.includes(x)) return { state: 'reserved', msg: 'RESERVED — TRY ANOTHER' };
  if (TAKEN.includes(x)) {
    return { state: 'taken', msg: 'TAKEN — TRY', suggestion: `${x}music` };
  }
  if (!/^[a-z0-9-]+$/.test(x)) return { state: 'taken', msg: 'A–Z · 0–9 · HYPHEN ONLY' };
  return { state: 'available', msg: 'AVAILABLE — YOURS FOR THE CLAIMING' };
}

interface ClaimFormProps {
  id: string;
}

/**
 * Inline claim form — the hero CTA. Validation is purely client-side and
 * illustrative; on submit we hand off to /signup with the chosen name as a
 * query param so signup can prefill it. Real availability is checked there.
 */
export function ClaimForm({ id }: ClaimFormProps) {
  const router = useRouter();
  const [value, setValue] = React.useState('');
  const [debounced, setDebounced] = React.useState('');

  React.useEffect(() => {
    const t = window.setTimeout(() => setDebounced(value), 250);
    return () => window.clearTimeout(t);
  }, [value]);

  const status = React.useMemo(() => evaluate(debounced), [debounced]);

  function submit(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    if (status.state !== 'available') return;
    const params = new URLSearchParams({ subdomain: debounced });
    router.push(`/signup?${params.toString()}`);
  }

  return (
    <form className="claim-shell" onSubmit={submit}>
      <label className="claim-input" htmlFor={id}>
        <input
          id={id}
          type="text"
          placeholder="yourname"
          value={value}
          autoComplete="off"
          spellCheck={false}
          onChange={(e) => setValue(e.target.value.replace(/\s+/g, '').toLowerCase())}
        />
        <span className="suffix">.modules.fm</span>
      </label>
      <button className="claim-submit" type="submit">
        Claim<span aria-hidden="true">→</span>
      </button>
      <div className="claim-status" data-state={status.state}>
        <span className="pip" />
        <span>
          {status.msg}
          {status.state === 'taken' && status.suggestion ? (
            <>
              {' '}
              <span
                className="suggest"
                onClick={() => setValue(status.suggestion ?? '')}
                role="button"
                tabIndex={0}
                onKeyDown={(e) => {
                  if (e.key === 'Enter') setValue(status.suggestion ?? '');
                }}
              >
                {(status.suggestion ?? '').toUpperCase()}
              </span>
            </>
          ) : null}
        </span>
      </div>
    </form>
  );
}
