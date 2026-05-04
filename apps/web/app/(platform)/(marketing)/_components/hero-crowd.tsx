import { CrowdCanvas } from './crowd-canvas';
import { ClaimForm } from './claim-form';

/**
 * "Stand out from the crowd" hero variant — sits above the v6 hero
 * grid as a tall poster section. The Bauhaus dot grid keeps the
 * background pattern from the existing hero comp; the GSAP-driven
 * `<CrowdCanvas>` paints openpeeps walking along the bottom edge.
 *
 * The headline uses the same `.font-helv` + `.hero-headline` rules
 * as the v6 hero so this section reads as a stacked variation, not
 * a foreign module.
 */
export function HeroCrowd() {
  return (
    <section className="hero-crowd">
      <div className="hero-crowd-grid" aria-hidden="true" />
      <div className="hero-crowd-inner">
        <h1 className="hero-headline hero-crowd-headline">
          <span className="hero-crowd-line">Stand out from</span>
          <span className="hero-crowd-line">
            the <span className="punch">crowd.</span>
          </span>
        </h1>
        <div className="hero-crowd-claim">
          <ClaimForm id="hero-crowd-claim" />
        </div>
      </div>
      <div className="hero-crowd-canvas-wrap" aria-hidden="true">
        <CrowdCanvas className="hero-crowd-canvas" rows={15} cols={7} scale={0.45} />
      </div>
    </section>
  );
}
