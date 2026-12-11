import { useId } from 'react'
import '../../styles/atmosphere.css'

const TRACES = [
  'M0 110H48L88 150H160L210 200H320',
  'M0 252H90L132 294H220L258 332H320',
  'M0 610H70L114 566H188L228 526H320',
  'M0 856H40L96 800H178L228 750H320',
]
const NODES = [[48, 110], [160, 150], [90, 252], [220, 294], [70, 610], [188, 566], [40, 856], [178, 800]]
export default function CircuitBackdrop({ variant = 'business' }) {
  const id = useId().replace(/:/g, '')
  return <div className="dv-atmosphere" data-variant={variant} aria-hidden="true">
    <div className="dv-atmosphere-haze" />
    {['left', 'right'].map(side => <svg key={side} className={`dv-circuit dv-circuit-${side}`} viewBox="0 0 320 1000" preserveAspectRatio="none" focusable="false">
      <defs><pattern id={`${id}-${side}`} width="32" height="32" patternUnits="userSpaceOnUse"><path d="M32 0H0V32" className="dv-circuit-grid" /></pattern></defs>
      <rect width="320" height="1000" fill={`url(#${id}-${side})`} />
      {TRACES.map((d, index) => <g key={d} style={{ '--circuit-delay': `${index * -5}s` }}><path d={d} className="dv-circuit-track" /><path d={d} className="dv-circuit-signal" /></g>)}
      {NODES.map(([cx, cy], index) => <circle key={`${cx}-${cy}`} cx={cx} cy={cy} r={index % 2 ? 2 : 3} className="dv-circuit-node" style={{ '--circuit-delay': `${index * -.8}s` }} />)}
    </svg>)}
  </div>
}
