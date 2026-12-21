import { useId } from 'react'

// A single read-at-a-glance tick box — used by the setup form for yes/no
// options (e.g. "allow Rotation"). The native input stays in the DOM for
// keyboard + screen-reader support while a styled box shows the checkmark.
export default function TogglePicker({ label, hint = '', checked, onChange }) {
  const id = useId()

  return (
    <div className="toggle-picker">
      <input
        id={id}
        className="toggle-picker__input"
        type="checkbox"
        checked={checked}
        onChange={(event) => onChange(event.target.checked)}
      />
      <label className="toggle-picker__label" htmlFor={id}>
        <span className="toggle-picker__box" aria-hidden="true">
          {checked ? '✓' : ''}
        </span>
        <span className="toggle-picker__text">
          {label}
          {hint && <span className="toggle-picker__hint">{hint}</span>}
        </span>
      </label>
    </div>
  )
}
