import { Badge, type MarketingBadgeVariant } from './badge';

interface RoadmapItem {
  num: string;
  title: string;
  desc: string;
  label: string;
  variant: MarketingBadgeVariant;
}

const ITEMS: RoadmapItem[] = [
  { num: '01', title: 'Links', desc: 'The link page, redone.', label: 'LIVE', variant: 'accent' },
  {
    num: '02',
    title: 'Hero + Theme',
    desc: 'Pages, type, colour.',
    label: 'LIVE',
    variant: 'accent',
  },
  {
    num: '03',
    title: 'Tour Dates',
    desc: 'Per-show pages, time-zone aware.',
    label: 'IN BETA',
    variant: 'yellow',
  },
  {
    num: '04',
    title: 'Music Embeds',
    desc: 'Players that match your theme.',
    label: 'Q3',
    variant: 'outline',
  },
  {
    num: '05',
    title: 'Store',
    desc: 'Merch, downloads, pre-orders.',
    label: 'Q4',
    variant: 'outline',
  },
  {
    num: '06',
    title: 'Tickets',
    desc: 'Sell direct. Scan at the door.',
    label: 'NEXT',
    variant: 'outline',
  },
  {
    num: '07',
    title: 'Fan club',
    desc: 'Gated pages. A real list.',
    label: 'NEXT',
    variant: 'outline',
  },
];

export function Roadmap() {
  return (
    <div className="roadmap">
      {ITEMS.map((it) => (
        <div className="roadmap-row" key={it.num}>
          <span className="num">{it.num}</span>
          <span className="title">{it.title}</span>
          <span className="desc">{it.desc}</span>
          <Badge variant={it.variant}>{it.label}</Badge>
        </div>
      ))}
    </div>
  );
}
