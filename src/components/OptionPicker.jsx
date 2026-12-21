// A segmented-button group — the user picks one value, or reveals a custom
// numeric input when the field allows it.

export const CUSTOM = '__custom__'

export default function OptionPicker({
  options,
  value,
  onChange,
  allowCustom = false,
  customValue = '',
  onCustomChange = () => {},
  custom = {},
  unit = '',
  label = '',
}) {
  const isCustomActive = allowCustom && value === CUSTOM

  return (
    <div className="option-picker">
      <div className="option-picker__options" role="radiogroup" aria-label={label}>
        {options.map((option) => {
          const optionString = String(option)
          const selected = !isCustomActive && value === optionString
          return (
            <button
              key={optionString}
              type="button"
              role="radio"
              aria-checked={selected}
              className={`option-picker__option${selected ? ' is-selected' : ''}`}
              onClick={() => onChange(optionString)}
            >
              {optionString}
            </button>
          )
        })}
        {allowCustom && (
          <button
            type="button"
            role="radio"
            aria-checked={isCustomActive}
            className={`option-picker__option${isCustomActive ? ' is-selected' : ''}`}
            onClick={() => onChange(CUSTOM)}
          >
            Custom
          </button>
        )}
      </div>

      {isCustomActive && (
        <div className="option-picker__custom">
          <input
            type="number"
            min={custom.min}
            max={custom.max}
            step={custom.step ?? 1}
            value={customValue}
            onChange={(event) => onCustomChange(event.target.value)}
            placeholder={`Enter ${unit || 'value'}`}
            aria-label={`Custom ${unit || 'value'}`}
            autoFocus
          />
          {unit && <span className="option-picker__unit">{unit}</span>}
        </div>
      )}
    </div>
  )
}