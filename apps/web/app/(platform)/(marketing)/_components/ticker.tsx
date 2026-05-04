const ITEMS = [
  ['BUTTON', 'r'],
  ['INPUT', 'b'],
  ['CARD', 'y'],
  ['BADGE', 'r'],
  ['TABS', 'b'],
  ['SHEET', 'y'],
  ['SLIDER', 'r'],
  ['SWITCH', 'b'],
  ['ACCORDION', 'y'],
  ['TOOLTIP', 'r'],
  ['SEPARATOR', 'b'],
] as const;

function Track({ ariaHidden = false }: { ariaHidden?: boolean }) {
  return (
    <span aria-hidden={ariaHidden}>
      {ITEMS.map(([word, color], i) => (
        <span key={`${word}-${i}`}>
          {word}
          <span className={`blob ${color}`} />
        </span>
      ))}
    </span>
  );
}

export function Ticker() {
  return (
    <div className="ticker" aria-hidden="true">
      <div className="ticker-track">
        <Track />
        <Track ariaHidden />
      </div>
    </div>
  );
}
