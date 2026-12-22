export function ToggleRow({ label, desc, value, onChange }) {
  return <div className="df-setting">
    <div><strong>{label}</strong><small>{desc}</small></div>
    <button type="button" className="df-switch" onClick={() => onChange(!value)} aria-label={label} aria-pressed={value}><span /></button>
  </div>;
}

export function SegmentRow({ label, desc, value, options, onChange }) {
  return <div className="df-setting">
    <div><strong>{label}</strong><small>{desc}</small></div>
    <div className="df-segment" role="group" aria-label={label}>
      {options.map(o => <button type="button" className="df-btn" key={o.value} aria-pressed={value === o.value}
        onClick={() => onChange(o.value)}>{o.label}</button>)}
    </div>
  </div>;
}

export function ActionRow({ label, desc, btnLabel, danger = false, onClick }) {
  return <div className="df-setting">
    <div><strong>{label}</strong><small>{desc}</small></div>
    <button type="button" className={'df-btn' + (danger ? ' danger' : '')} onClick={onClick}>{btnLabel}</button>
  </div>;
}

export function SectionTitle({ children }) {
  return <h3>{children}</h3>;
}
