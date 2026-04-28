import ReactMarkdown from 'react-markdown';
import rehypeSanitize, { defaultSchema } from 'rehype-sanitize';
import remarkGfm from 'remark-gfm';

import { cn } from '../lib/utils';

/**
 * `<Markdown>` — renders artist-authored markdown safely.
 *
 * Backed by `react-markdown@9` which is RSC-compatible, so this can
 * render server-side inside module Render components without flipping
 * to a client component (no `'use client'` directive needed).
 *
 * Pipeline:
 *   - `remark-gfm` → GitHub-flavoured markdown extensions (autolinks,
 *     tables, strikethrough, task lists). Matches what artists expect
 *     when they write a show description in plain markdown.
 *   - `rehype-sanitize` (default schema) → strips anything outside the
 *     safe-by-default HTML allowlist. Artists can paste markdown
 *     containing raw HTML and we don't render `<script>`, `onclick=`,
 *     `<iframe>`, etc. Defence-in-depth: remark itself doesn't permit
 *     raw HTML by default, but the sanitizer also covers any future
 *     plugin that re-enables it.
 *
 * Styling: leans on Tailwind's `prose` plugin (already part of the
 * platform's design system through `@modules-fm/tailwind-config`).
 * Callers can append classes via `className` for size / colour
 * variants without re-implementing typography rules.
 *
 * Used by:
 *   - `ShowPage.tsx` (shows module) — gig description rendering.
 *   - Any future module shipping rich-text content (bio, blog posts,
 *     about page).
 *
 * Empty / missing input: callers should guard with their own check
 * (`{description ? <Markdown>{description}</Markdown> : null}`).
 * The component renders a literal empty string as an empty `<div>`,
 * which is acceptable but visually noisy if every empty case ships
 * the wrapping prose container.
 */
export function Markdown({
  children,
  className,
}: {
  children: string;
  className?: string;
}) {
  return (
    <div className={cn('prose prose-sm dark:prose-invert max-w-none', className)}>
      <ReactMarkdown
        remarkPlugins={[remarkGfm]}
        rehypePlugins={[[rehypeSanitize, defaultSchema]]}
      >
        {children}
      </ReactMarkdown>
    </div>
  );
}
