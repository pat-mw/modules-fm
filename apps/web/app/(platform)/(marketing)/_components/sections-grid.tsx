import { Button } from '@modules-fm/ui/components/button';

import { Badge, type MarketingBadgeVariant } from './badge';

interface ModuleBlock {
  num: string;
  name: string;
  desc: string;
  variant: '' | 'red' | 'blue' | 'yellow' | 'black';
  pill: { variant: MarketingBadgeVariant; label: string };
}

const BLOCKS: ModuleBlock[] = [
  {
    num: 'A',
    name: 'Links',
    desc: 'The link page, redone. Drag to reorder. Up to twenty. No "Powered by" footer.',
    variant: 'red',
    pill: { variant: 'accent', label: 'Live' },
  },
  {
    num: 'B',
    name: 'Hero',
    desc: 'Headline. Subtitle. Image. Button. The first thing fans see when they land.',
    variant: '',
    pill: { variant: 'accent', label: 'Live' },
  },
  {
    num: 'C',
    name: 'Theme',
    desc: '1,900 fonts. Every colour overrideable. Light + dark. Paste a preset.',
    variant: 'yellow',
    pill: { variant: 'accent', label: 'Live' },
  },
  {
    num: 'D',
    name: 'Tour',
    desc: 'Each show its own URL. Time-zone aware. Featured-show banner.',
    variant: '',
    pill: { variant: 'yellow', label: 'Beta' },
  },
  {
    num: 'E',
    name: 'Music',
    desc: 'Tracks from the usual places. Players that match your theme.',
    variant: 'blue',
    pill: { variant: 'outline', label: 'Q3' },
  },
  {
    num: 'F',
    name: 'Store',
    desc: 'Merch, downloads, pre-orders. Direct payouts.',
    variant: 'black',
    pill: { variant: 'outline', label: 'Q4' },
  },
  {
    num: 'G',
    name: 'Gallery',
    desc: 'A real gallery, not a row of links.',
    variant: '',
    pill: { variant: 'outline', label: 'Soon' },
  },
  {
    num: 'H',
    name: 'Fan club',
    desc: 'Gated content, members-only pages, a list.',
    variant: 'yellow',
    pill: { variant: 'outline', label: 'Soon' },
  },
  {
    num: 'I',
    name: 'Tickets',
    desc: 'Sell direct. Scan at the door. Get paid.',
    variant: 'red',
    pill: { variant: 'outline', label: 'Soon' },
  },
];

export function SectionsGrid() {
  return (
    <div className="cards-grid">
      {BLOCKS.map((b) => (
        <div
          key={b.num}
          className="module-card"
          {...(b.variant ? { 'data-variant': b.variant } : {})}
        >
          <div className="badge-row">
            <Badge variant={b.pill.variant}>{b.pill.label}</Badge>
          </div>
          <span className="ltr">MODULE / {b.num}</span>
          <h3 className="ttl">{b.name}</h3>
          <p className="dsc">{b.desc}</p>
          <div style={{ marginTop: 'auto', display: 'flex', gap: 8 }}>
            <Button
              variant={b.variant === '' ? 'outline' : 'ghost'}
              size="sm"
              style={{
                color: 'currentColor',
                ...(b.variant === '' ? {} : { borderColor: 'currentColor' }),
              }}
            >
              Preview →
            </Button>
          </div>
        </div>
      ))}
    </div>
  );
}
