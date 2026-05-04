'use client';

import * as React from 'react';

import { Button } from '@modules-fm/ui/components/button';
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from '@modules-fm/ui/components/card';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@modules-fm/ui/components/tabs';

/**
 * The right-hand modular composition — coloured grid blocks with a
 * shadcn Card and Tabs floated on top. Pure visual demo, not interactive
 * data. Marked 'use client' because Tabs needs state.
 */
export function HeroComp() {
  return (
    <div className="hero-right">
      <div className="hr-cell hr-red" style={{ gridColumn: '1 / 4', gridRow: '1 / 4' }} />
      <div className="hr-cell hr-yellow" style={{ gridColumn: '4 / 7', gridRow: '1 / 3' }} />
      <div className="hr-cell hr-blue" style={{ gridColumn: '7 / 9', gridRow: '1 / 6' }} />
      <div className="hr-cell hr-black" style={{ gridColumn: '4 / 6', gridRow: '3 / 5' }} />
      <div className="hr-cell hr-dots" style={{ gridColumn: '1 / 4', gridRow: '4 / 7' }} />
      <div className="hr-cell hr-yellow" style={{ gridColumn: '6 / 8', gridRow: '5 / 7' }} />
      <div className="hr-cell hr-red" style={{ gridColumn: '1 / 3', gridRow: '7 / 11' }} />
      <div className="hr-cell hr-black" style={{ gridColumn: '7 / 9', gridRow: '8 / 11' }} />

      <div style={{ gridColumn: '3 / 7', gridRow: '6 / 9', zIndex: 2 }}>
        <Card>
          <CardHeader>
            <CardTitle style={{ fontSize: 14 }}>Sections / Links</CardTitle>
            <CardDescription>Drag · 12 of ∞</CardDescription>
          </CardHeader>
          <CardContent>
            <div style={{ display: 'flex', flexDirection: 'column', gap: 6 }}>
              <Button variant="outline" size="sm" style={{ justifyContent: 'flex-start' }}>
                ► Spotify
              </Button>
              <Button size="sm" style={{ justifyContent: 'flex-start' }}>
                ▶ YouTube
              </Button>
              <Button variant="outline" size="sm" style={{ justifyContent: 'flex-start' }}>
                ⌖ Tour 2026
              </Button>
            </div>
          </CardContent>
        </Card>
      </div>

      <div style={{ gridColumn: '4 / 8', gridRow: '8 / 11', zIndex: 3 }}>
        <HeroTabsDemo />
      </div>
    </div>
  );
}

function HeroTabsDemo() {
  const [tab, setTab] = React.useState('design');
  return (
    <div
      style={{
        background: 'hsl(0 0% 7%)',
        color: 'hsl(44 18% 93%)',
        border: '2px solid hsl(var(--mfm-border))',
        padding: 14,
      }}
    >
      <div className="font-mono-sm" style={{ fontSize: 9, opacity: 0.6, marginBottom: 10 }}>
        EDITOR · TABS
      </div>
      <Tabs value={tab} onValueChange={setTab}>
        <TabsList>
          <TabsTrigger value="design">Design</TabsTrigger>
          <TabsTrigger value="theme">Theme</TabsTrigger>
          <TabsTrigger value="ship">Ship</TabsTrigger>
        </TabsList>
        <TabsContent value="design">
          <div style={{ fontSize: 11, opacity: 0.7, paddingTop: 8 }}>Drag a section.</div>
        </TabsContent>
        <TabsContent value="theme">
          <div style={{ fontSize: 11, opacity: 0.7, paddingTop: 8 }}>Pick fonts + colour.</div>
        </TabsContent>
        <TabsContent value="ship">
          <div style={{ fontSize: 11, opacity: 0.7, paddingTop: 8 }}>Hit publish. Live.</div>
        </TabsContent>
      </Tabs>
    </div>
  );
}
