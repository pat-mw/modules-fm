'use client';

import * as React from 'react';
import Link from 'next/link';
import { Menu, X } from 'lucide-react';

import { Button } from '@modules-fm/ui/components/button';
import {
  Sheet,
  SheetClose,
  SheetContent,
  SheetHeader,
  SheetTitle,
  SheetTrigger,
} from '@modules-fm/ui/components/sheet';

import { BrandMark } from './brand-mark';
import { ThemeToggleButton } from './skiper-toggle';

/**
 * Hamburger that collapses the auth CTAs on mobile. By design this only
 * holds Login + Get started + the theme toggle — the in-page anchor nav
 * (`Sections / Builder / VS / ...`) is intentionally not duplicated here
 * so the menu stays focused on the conversion path.
 *
 * Wraps shadcn `Sheet`. The trigger is `.mfm-mobile-trigger` so
 * `marketing.css` can square off its corners + apply the Bauhaus border.
 */
export function MobileMenu() {
  const [open, setOpen] = React.useState(false);
  return (
    <Sheet open={open} onOpenChange={setOpen}>
      <SheetTrigger asChild>
        <button
          type="button"
          className="mfm-mobile-trigger"
          aria-label="Open menu"
        >
          <Menu className="size-5" aria-hidden="true" />
        </button>
      </SheetTrigger>
      <SheetContent side="right" className="mfm-mobile-sheet">
        <SheetHeader className="mfm-mobile-sheet-header">
          <SheetTitle asChild>
            <BrandMark />
          </SheetTitle>
          <SheetClose asChild>
            <button
              type="button"
              className="mfm-mobile-close"
              aria-label="Close menu"
            >
              <X className="size-5" aria-hidden="true" />
            </button>
          </SheetClose>
        </SheetHeader>

        <div className="mfm-mobile-actions">
          <Button asChild variant="ghost" onClick={() => setOpen(false)}>
            <Link href="/login">Login</Link>
          </Button>
          <Button asChild onClick={() => setOpen(false)}>
            <Link href="/signup">Get started →</Link>
          </Button>
          <div className="mfm-mobile-theme">
            <span className="font-mono-sm">Theme</span>
            <ThemeToggleButton variant="circle" start="bottom-right" />
          </div>
        </div>
      </SheetContent>
    </Sheet>
  );
}
