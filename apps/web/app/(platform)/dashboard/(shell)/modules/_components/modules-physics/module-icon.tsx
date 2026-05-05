/**
 * Module icon used by the physics grid + dock. Keys off the slug
 * first (deterministic per shipped module), then falls back to a
 * generic `Box`.
 *
 * Intentionally separate from the Skiper variants' picsum imagery —
 * the physics grid wants stark monochrome icons over the cable
 * aesthetic, not photographic previews.
 */

import {
  Activity,
  BarChart3,
  Box,
  CalendarDays,
  Cog,
  Home,
  Link2,
  Music2,
  Radio,
  ShoppingBag,
  Users,
  type LucideIcon,
} from 'lucide-react';

const SLUG_ICONS: Record<string, LucideIcon> = {
  hero: Home,
  shows: CalendarDays,
  links: Link2,
  releases: Music2,
  community: Users,
  merch: ShoppingBag,
  streams: Radio,
  automations: Cog,
  analytics: BarChart3,
  pulse: Activity,
};

export function ModuleIcon({
  slug,
  className,
}: {
  slug: string;
  className?: string;
}) {
  const Icon = SLUG_ICONS[slug] ?? Box;
  return <Icon className={className} strokeWidth={1.2} />;
}
