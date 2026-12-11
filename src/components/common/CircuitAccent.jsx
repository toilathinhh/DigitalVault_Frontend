import '../../styles/premium-circuit.css'

const layouts = {
  hero: ['M0 36H74L112 74H204L250 120H360', 'M48 112H118L154 148H228L254 122', 'M360 44H281L246 79H204', 'M360 188H278L242 152H190'],
  auth: ['M0 154H55L99 110H165L208 67H360', 'M0 68H64L92 96H134', 'M136 178H202L241 139H304L360 83'],
  workspace: ['M0 98H121L159 60H238L298 0H360', 'M64 152H140L183 109H288L360 37', 'M260 164H296L360 100'],
  dashboard: ['M0 124H92L137 79H218L263 34H360', 'M87 180H165L225 120H288L360 48', 'M222 190H291L328 153H360'],
  signal: ['M0 44H92L140 92H220', 'M43 120H105L146 161H190L220 131', 'M360 16H308L257 67H220V92', 'M360 139H294L248 105H220', 'M360 191H283L247 155V107'],
}

const nodes = {
  hero: [[74, 36], [154, 148], [246, 79], [278, 188], [204, 74]],
  auth: [[55, 154], [165, 110], [208, 67], [241, 139]],
  workspace: [[121, 98], [238, 60], [183, 109], [296, 164]],
  dashboard: [[92, 124], [218, 79], [225, 120], [328, 153]],
  signal: [[92, 44], [140, 92], [220, 92], [257, 67], [294, 139], [247, 155]],
}

export default function CircuitAccent({ placement, layout = placement }) {
  const paths = layouts[layout]
  return (
    <div className={`dv-accent dv-accent--${placement}`} aria-hidden="true">
      <svg viewBox="0 0 360 200" focusable="false">
        {paths.map(trace => <path key={trace} className="dv-accent-trace" d={trace} />)}
        <path className="dv-accent-pulse" pathLength="100" d={paths[0]} />
        {nodes[layout].map(([x, y]) => <circle key={`${x}-${y}`} cx={x} cy={y} r="2.6" />)}
      </svg>
    </div>
  )
}
