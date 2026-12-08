const COUNTS = { light: 36, festive: 72, full: 90 }
const DEPTHS = [
  { name: 'back', minSize: 4, sizeRange: 1.5, seconds: 24, opacity: .46 },
  { name: 'middle', minSize: 5.5, sizeRange: 1.5, seconds: 17, opacity: .64 },
  { name: 'front', minSize: 7, sizeRange: 2, seconds: 12, opacity: .75 },
]

// Stable positions and staggered phases keep the field populated on first paint.
function fraction(seed) {
  const value = Math.sin(seed * 127.1) * 43758.5453
  return value - Math.floor(value)
}

const FLAKES = Array.from({ length: COUNTS.full }, (_, index) => {
  const depth = DEPTHS[index % DEPTHS.length]
  const seed = index + 1
  const seconds = depth.seconds + fraction(seed * 2) * 8
  const rotates = depth.name === 'front' && index % 9 === 2
  return {
    depth: depth.name,
    style: {
      left: `${fraction(seed) * 100}%`,
      '--snow-duration': `${seconds}s`,
      '--snow-delay': `${-seconds * fraction(seed * 3)}s`,
      '--snow-size': `${rotates ? 11 + fraction(seed * 4) * 2 : depth.minSize + fraction(seed * 4) * depth.sizeRange}px`,
      '--snow-opacity': depth.opacity + fraction(seed * 5) * .10,
      '--snow-drift': `${(fraction(seed * 6) - .5) * 80}px`,
      '--snow-spin': rotates ? `${index % 2 ? -110 : 110}deg` : '0deg',
    },
  }
})

export default function ChristmasEffect({ level }) {
  const glints = level === 'full' ? 8 : 4
  return <div className="av-christmas" data-level={level} aria-hidden="true" inert>
    <div className="av-snowfield">
      {FLAKES.slice(0, COUNTS[level]).map((flake, index) => (
        <span key={index} className="av-snowflake" data-depth={flake.depth} style={flake.style} />
      ))}
    </div>
    {level !== 'light' && <div className="av-winter-ambient">
      {Array.from({ length: glints }, (_, index) => (
        <span key={index} className="av-winter-glint" style={{
          left: `${8 + fraction(index + 200) * 84}%`,
          top: `${3 + fraction(index + 300) * 26}%`,
          animationDelay: `${-index * 1.9}s`,
        }} />
      ))}
    </div>}
  </div>
}
