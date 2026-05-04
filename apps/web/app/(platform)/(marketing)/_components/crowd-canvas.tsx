'use client';

/**
 * Adapted from Skiper UI's skiper39 (https://skiper-ui.com/v1/skiper39).
 * Original concept inspired by https://codepen.io/zadvorsky/pen/xxwbBQV,
 * peeps illustrations from https://www.openpeeps.com/. Attribution
 * preserved per Skiper UI's license.
 *
 * Adaptations for modules.fm marketing:
 * 1. Sprite sheet served from `/marketing/all-peeps.png` in `apps/web/public/`
 *    instead of skiper-ui.com so the page works offline / in preview.
 * 2. Wrapped the canvas with explicit prop typing and a sane default size
 *    so it slots into the hero composition without inheriting odd sizing
 *    from a parent.
 *
 * Renders a procedurally-animated crowd of openpeeps walking back and
 * forth across the bottom of the canvas, driven by GSAP timelines.
 */

import { gsap } from 'gsap';
import * as React from 'react';

interface CrowdCanvasProps {
  /** Path to the openpeeps sprite sheet. */
  src?: string;
  /** Number of horizontal sprite cells. */
  rows?: number;
  /** Number of vertical sprite cells. */
  cols?: number;
  /**
   * Render-time scale applied to each peep. `1` draws at the sprite's
   * natural size (~240×324). Values < 1 zoom out the crowd so more
   * figures fit on screen at a smaller silhouette.
   */
  scale?: number;
  className?: string;
}

export function CrowdCanvas({
  src = '/marketing/all-peeps.png',
  rows = 15,
  cols = 7,
  scale = 1,
  className,
}: CrowdCanvasProps) {
  const canvasRef = React.useRef<HTMLCanvasElement>(null);

  React.useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    const randomRange = (min: number, max: number) =>
      min + Math.random() * (max - min);
    const randomIndex = (arr: unknown[]) => Math.floor(randomRange(0, arr.length));
    const removeFromArray = <T,>(arr: T[], i: number): T => arr.splice(i, 1)[0]!;
    const removeItemFromArray = <T,>(arr: T[], item: T) =>
      removeFromArray(arr, arr.indexOf(item));
    const removeRandomFromArray = <T,>(arr: T[]) => removeFromArray(arr, randomIndex(arr));
    const getRandomFromArray = <T,>(arr: T[]): T => arr[randomIndex(arr)]!;

    type Rect = [number, number, number, number];
    interface Peep {
      image: HTMLImageElement;
      rect: Rect;
      width: number;
      height: number;
      x: number;
      y: number;
      anchorY: number;
      scaleX: number;
      walk: gsap.core.Timeline | null;
      setRect: (r: Rect) => void;
      render: (c: CanvasRenderingContext2D) => void;
    }

    const stage = { width: 0, height: 0 };
    const allPeeps: Peep[] = [];
    const availablePeeps: Peep[] = [];
    const crowd: Peep[] = [];

    const createPeep = (image: HTMLImageElement, rect: Rect): Peep => {
      const peep: Peep = {
        image,
        rect: [0, 0, 0, 0],
        width: 0,
        height: 0,
        x: 0,
        y: 0,
        anchorY: 0,
        scaleX: 1,
        walk: null,
        setRect: (r) => {
          peep.rect = r;
          // Apply the user-supplied scale here so layout / hit-testing
          // (which read `peep.width` / `peep.height`) all see the same
          // shrunk size. The sprite source rect stays at full res for
          // crisp downsampling.
          peep.width = r[2] * scale;
          peep.height = r[3] * scale;
        },
        render: (c) => {
          c.save();
          c.translate(peep.x, peep.y);
          c.scale(peep.scaleX, 1);
          c.drawImage(
            peep.image,
            peep.rect[0],
            peep.rect[1],
            peep.rect[2],
            peep.rect[3],
            0,
            0,
            peep.width,
            peep.height,
          );
          c.restore();
        },
      };
      peep.setRect(rect);
      return peep;
    };

    const resetPeep = (peep: Peep) => {
      const direction = Math.random() > 0.5 ? 1 : -1;
      const offsetY = 100 - 250 * gsap.parseEase('power2.in')(Math.random());
      const startY = stage.height - peep.height + offsetY;
      let startX: number;
      let endX: number;
      if (direction === 1) {
        startX = -peep.width;
        endX = stage.width;
        peep.scaleX = 1;
      } else {
        startX = stage.width + peep.width;
        endX = 0;
        peep.scaleX = -1;
      }
      peep.x = startX;
      peep.y = startY;
      peep.anchorY = startY;
      return { startX, startY, endX };
    };

    const normalWalk = (peep: Peep) => {
      const { startY, endX } = resetPeep(peep);
      const xDuration = 10;
      const yDuration = 0.25;
      const tl = gsap.timeline();
      tl.timeScale(randomRange(0.5, 1.5));
      tl.to(peep, { duration: xDuration, x: endX, ease: 'none' }, 0);
      tl.to(
        peep,
        {
          duration: yDuration,
          repeat: xDuration / yDuration,
          yoyo: true,
          y: startY - 10,
        },
        0,
      );
      return tl;
    };

    const walks = [normalWalk];

    const img = document.createElement('img');

    const createPeeps = () => {
      const { naturalWidth: width, naturalHeight: height } = img;
      const total = rows * cols;
      const rectWidth = width / rows;
      const rectHeight = height / cols;
      for (let i = 0; i < total; i++) {
        allPeeps.push(
          createPeep(img, [
            (i % rows) * rectWidth,
            Math.floor(i / rows) * rectHeight,
            rectWidth,
            rectHeight,
          ]),
        );
      }
    };

    const addPeepToCrowd = () => {
      const peep = removeRandomFromArray(availablePeeps);
      const walk = getRandomFromArray(walks)(peep).eventCallback('onComplete', () => {
        removeItemFromArray(crowd, peep);
        availablePeeps.push(peep);
        addPeepToCrowd();
      });
      peep.walk = walk;
      crowd.push(peep);
      crowd.sort((a, b) => a.anchorY - b.anchorY);
      return peep;
    };

    const initCrowd = () => {
      while (availablePeeps.length) {
        addPeepToCrowd().walk?.progress(Math.random());
      }
    };

    const render = () => {
      ctx.clearRect(0, 0, canvas.width, canvas.height);
      ctx.save();
      ctx.scale(window.devicePixelRatio, window.devicePixelRatio);
      crowd.forEach((p) => p.render(ctx));
      ctx.restore();
    };

    const resize = () => {
      stage.width = canvas.clientWidth;
      stage.height = canvas.clientHeight;
      canvas.width = stage.width * window.devicePixelRatio;
      canvas.height = stage.height * window.devicePixelRatio;
      crowd.forEach((p) => p.walk?.kill());
      crowd.length = 0;
      availablePeeps.length = 0;
      availablePeeps.push(...allPeeps);
      initCrowd();
    };

    const init = () => {
      createPeeps();
      resize();
      gsap.ticker.add(render);
    };

    img.onload = init;
    img.src = src;

    const handleResize = () => resize();
    window.addEventListener('resize', handleResize);

    return () => {
      window.removeEventListener('resize', handleResize);
      gsap.ticker.remove(render);
      crowd.forEach((p) => p.walk?.kill());
    };
  }, [src, rows, cols, scale]);

  return <canvas ref={canvasRef} className={className} />;
}
