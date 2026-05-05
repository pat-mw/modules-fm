'use client';

/**
 * Three.js cable renderer for the modules physics grid. Mounts a
 * single fixed-position canvas behind the page content and renders
 * verlet-rope cables between caller-supplied screen-space anchors.
 *
 * Design:
 *   - Canvas is z-index 0 (positioned behind the grid which sits at
 *     z-index 10) and `pointer-events: none`. Drag interaction lives
 *     on the parent's DOM, not on the canvas.
 *   - Cables are described by callbacks (`getStart` / `getEnd`)
 *     resolved every animation frame. This avoids a React re-render
 *     for every pixel of pointer motion — the parent updates a ref
 *     and the canvas reads it on the next tick.
 *   - Lazy-loaded by `physics-grid.tsx` via `next/dynamic({ ssr:
 *     false })` so the ~200 KB gzipped Three runtime only ships to
 *     `/dashboard/modules`, not other dashboard surfaces.
 *
 * The `getCablesRef` indirection (vs. passing `getCables` directly
 * as a hook dep) keeps the WebGL context alive across renders.
 * Every effect re-run would dispose + recreate the renderer, which
 * would drop the existing scene and re-init Three on every parent
 * state change. The ref pattern lets the canvas mount once and
 * read fresh data per frame.
 */

import { useEffect, useRef } from 'react';
import * as THREE from 'three';

export type CableEndpoint = { x: number; y: number };

export type CableDescriptor = {
  id: string;
  getStart: () => CableEndpoint | null;
  getEnd: () => CableEndpoint | null;
};

export function CableCanvas({
  getCables,
}: {
  getCables: () => CableDescriptor[];
}) {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const getCablesRef = useRef(getCables);
  getCablesRef.current = getCables;

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;

    const renderer = new THREE.WebGLRenderer({
      canvas,
      antialias: true,
      alpha: true,
    });
    renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
    renderer.setSize(window.innerWidth, window.innerHeight);
    renderer.setClearColor(0x000000, 0);

    const scene = new THREE.Scene();
    const camera = new THREE.OrthographicCamera(
      -window.innerWidth / 2,
      window.innerWidth / 2,
      window.innerHeight / 2,
      -window.innerHeight / 2,
      0.1,
      100,
    );
    camera.position.z = 10;

    const onResize = () => {
      renderer.setSize(window.innerWidth, window.innerHeight);
      camera.left = -window.innerWidth / 2;
      camera.right = window.innerWidth / 2;
      camera.top = window.innerHeight / 2;
      camera.bottom = -window.innerHeight / 2;
      camera.updateProjectionMatrix();
    };
    window.addEventListener('resize', onResize);

    const ropes = new Map<string, ThickCable>();
    let raf = 0;

    const animate = () => {
      const cables = getCablesRef.current();
      const seen = new Set<string>();

      for (const c of cables) {
        const startScreen = c.getStart();
        const endScreen = c.getEnd();
        if (!startScreen || !endScreen) continue;

        const start = screenToCam(startScreen);
        const end = screenToCam(endScreen);

        let rope = ropes.get(c.id);
        if (!rope) {
          rope = new ThickCable(start, end, 18);
          scene.add(rope.group);
          ropes.set(c.id, rope);
        }
        rope.setStart(start);
        rope.setEnd(end);
        rope.simulate();
        seen.add(c.id);
      }

      for (const [id, rope] of ropes) {
        if (!seen.has(id)) {
          scene.remove(rope.group);
          rope.dispose();
          ropes.delete(id);
        }
      }

      renderer.render(scene, camera);
      raf = requestAnimationFrame(animate);
    };
    raf = requestAnimationFrame(animate);

    return () => {
      cancelAnimationFrame(raf);
      window.removeEventListener('resize', onResize);
      ropes.forEach((r) => {
        scene.remove(r.group);
        r.dispose();
      });
      ropes.clear();
      renderer.dispose();
    };
  }, []);

  return (
    <canvas
      ref={canvasRef}
      className="pointer-events-none fixed inset-0 z-0"
      aria-hidden
    />
  );
}

function screenToCam(s: CableEndpoint): THREE.Vector2 {
  return new THREE.Vector2(
    s.x - window.innerWidth / 2,
    -(s.y - window.innerHeight / 2),
  );
}

/**
 * Verlet-integrated rope. Constraint passes keep segment lengths
 * close to `restLength`. Gravity gives the cable its hanging-bow
 * shape; `damping` keeps oscillations from running away.
 */
class VerletRope {
  segmentCount: number;
  points: THREE.Vector2[];
  prevPoints: THREE.Vector2[];
  gravity = new THREE.Vector2(0, -0.6);
  damping = 0.98;
  stiffness = 0.8;
  restLength: number;
  geometry: THREE.BufferGeometry;
  material: THREE.LineBasicMaterial;
  line: THREE.Line;

  constructor(start: THREE.Vector2, end: THREE.Vector2, segmentCount = 20) {
    this.segmentCount = segmentCount;
    this.points = [];
    this.prevPoints = [];
    for (let i = 0; i <= segmentCount; i++) {
      const t = i / segmentCount;
      const x = start.x + (end.x - start.x) * t;
      const y = start.y + (end.y - start.y) * t;
      this.points.push(new THREE.Vector2(x, y));
      this.prevPoints.push(new THREE.Vector2(x, y));
    }
    this.restLength = start.distanceTo(end) / segmentCount;

    const positions = new Float32Array((segmentCount + 1) * 3);
    this.geometry = new THREE.BufferGeometry();
    this.geometry.setAttribute(
      'position',
      new THREE.BufferAttribute(positions, 3),
    );

    this.material = new THREE.LineBasicMaterial({
      color: 0xffffff,
      transparent: true,
      opacity: 0.7,
    });
    this.line = new THREE.Line(this.geometry, this.material);
    this.line.frustumCulled = false;
  }

  setStart(p: THREE.Vector2) {
    this.points[0]!.copy(p);
    this.prevPoints[0]!.copy(p);
  }

  setEnd(p: THREE.Vector2) {
    const last = this.points.length - 1;
    this.points[last]!.copy(p);
    this.prevPoints[last]!.copy(p);
  }

  // The inner loops index points/prevPoints with verified bounds —
  // both arrays have exactly `segmentCount + 1` entries. The `!`
  // assertions are safe; TS just can't narrow array indexing under
  // `noUncheckedIndexedAccess`.
  simulate() {
    const n = this.points.length;
    for (let i = 1; i < n - 1; i++) {
      const p = this.points[i]!;
      const pp = this.prevPoints[i]!;
      const vx = (p.x - pp.x) * this.damping;
      const vy = (p.y - pp.y) * this.damping;
      pp.x = p.x;
      pp.y = p.y;
      p.x += vx + this.gravity.x;
      p.y += vy + this.gravity.y;
    }
    for (let iter = 0; iter < 8; iter++) {
      for (let i = 0; i < n - 1; i++) {
        const a = this.points[i]!;
        const b = this.points[i + 1]!;
        const dx = b.x - a.x;
        const dy = b.y - a.y;
        const dist = Math.sqrt(dx * dx + dy * dy);
        if (dist < 0.001) continue;
        const diff = ((this.restLength - dist) / dist) * this.stiffness;
        const ox = dx * diff * 0.5;
        const oy = dy * diff * 0.5;
        if (i > 0) {
          a.x -= ox;
          a.y -= oy;
        }
        if (i < n - 2) {
          b.x += ox;
          b.y += oy;
        }
      }
    }
    const positions = this.geometry.attributes.position!.array as Float32Array;
    for (let i = 0; i < this.points.length; i++) {
      const p = this.points[i]!;
      positions[i * 3] = p.x;
      positions[i * 3 + 1] = p.y;
      positions[i * 3 + 2] = 0;
    }
    this.geometry.setDrawRange(0, this.points.length);
    this.geometry.attributes.position!.needsUpdate = true;
  }

  dispose() {
    this.geometry.dispose();
    this.material.dispose();
  }
}

/**
 * Composite cable: the verlet rope as a thin centerline plus a
 * `TubeGeometry` mesh wrapped around the same curve so the cable
 * has visual weight. Tube is recreated per frame because
 * `TubeGeometry` doesn't expose a per-vertex update API; for
 * <= ~12 cables this is well under 1 ms/frame.
 */
class ThickCable {
  rope: VerletRope;
  group: THREE.Group;
  curve: THREE.CatmullRomCurve3;
  tubeMaterial: THREE.MeshBasicMaterial;
  tubeGeometry: THREE.TubeGeometry;
  tube: THREE.Mesh;
  tubeSegments: number;

  constructor(start: THREE.Vector2, end: THREE.Vector2, segmentCount = 20) {
    this.tubeSegments = segmentCount;
    this.rope = new VerletRope(start, end, segmentCount);
    this.group = new THREE.Group();
    this.group.add(this.rope.line);

    const pts3d = this.rope.points.map(
      (p) => new THREE.Vector3(p.x, p.y, 0),
    );
    this.curve = new THREE.CatmullRomCurve3(pts3d);
    this.tubeMaterial = new THREE.MeshBasicMaterial({
      color: 0xffffff,
      transparent: true,
      opacity: 0.18,
      side: THREE.DoubleSide,
    });
    this.tubeGeometry = new THREE.TubeGeometry(
      this.curve,
      segmentCount * 2,
      2,
      4,
      false,
    );
    this.tube = new THREE.Mesh(this.tubeGeometry, this.tubeMaterial);
    this.tube.frustumCulled = false;
    this.group.add(this.tube);
  }

  setStart(p: THREE.Vector2) {
    this.rope.setStart(p);
  }

  setEnd(p: THREE.Vector2) {
    this.rope.setEnd(p);
  }

  simulate() {
    this.rope.simulate();
    const pts3d = this.rope.points.map(
      (p) => new THREE.Vector3(p.x, p.y, 0),
    );
    this.curve.points = pts3d;
    this.tubeGeometry.dispose();
    this.tubeGeometry = new THREE.TubeGeometry(
      this.curve,
      this.tubeSegments * 2,
      2,
      4,
      false,
    );
    this.tube.geometry = this.tubeGeometry;
  }

  dispose() {
    this.rope.dispose();
    this.tubeGeometry.dispose();
    this.tubeMaterial.dispose();
  }
}
