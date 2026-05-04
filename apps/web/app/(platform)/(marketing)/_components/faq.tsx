'use client';

import {
  Accordion,
  AccordionContent,
  AccordionItem,
  AccordionTrigger,
} from '@modules-fm/ui/components/accordion';

const ITEMS = [
  {
    q: 'How is this different from Linktree?',
    a: "Linktree gives you one page of links. modules.fm gives you a full site — multiple pages, your own domain, sections for things like tour dates and music. The links page is one part. The rest is everything Linktree doesn't do.",
  },
  {
    q: 'Can I bring my own domain?',
    a: 'Yes. Use yourname.modules.fm while you set up. Point your own domain whenever. TLS handled.',
  },
  {
    q: 'Do I need to know code?',
    a: 'No. Drag-and-drop builder, sliders for theme. If you can use Notion, you can use this.',
  },
  {
    q: 'What happens if you go away?',
    a: 'Your content is yours. Pages, links, assets — exportable. We send you your data on request.',
  },
  {
    q: 'How much will it cost?',
    a: "Free during private beta. Pricing isn't set. Beta users get a fair grandfather rate when paid plans land.",
  },
  {
    q: 'Can I run more than one site?',
    a: 'Yes — one account, several sites. Useful for managers and labels.',
  },
] as const;

export function Faq() {
  return (
    <div
      style={{
        padding: '0 clamp(20px, 3.2vw, 48px)',
        borderTop: '2px solid hsl(var(--mfm-border))',
        borderBottom: '2px solid hsl(var(--mfm-border))',
      }}
    >
      <Accordion type="single" collapsible defaultValue="item-0">
        {ITEMS.map((it, i) => (
          <AccordionItem key={it.q} value={`item-${i}`}>
            <AccordionTrigger>
              <span className="ix">{String(i + 1).padStart(2, '0')}</span>
              <span>{it.q}</span>
              <span className="chev" aria-hidden="true">
                +
              </span>
            </AccordionTrigger>
            <AccordionContent className="mfm-faq-body">{it.a}</AccordionContent>
          </AccordionItem>
        ))}
      </Accordion>
    </div>
  );
}
