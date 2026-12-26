const KIND = { 4: 'four', 6: 'six', W: 'wicket' };

export default function BallChip({ symbol }) {
  return <span className={`chip ${KIND[symbol] ?? ''}`}>{symbol === '0' ? '•' : symbol}</span>;
}
