import { useState } from 'react'
import OptionPicker, { CUSTOM } from './OptionPicker.jsx'
import TogglePicker from './TogglePicker.jsx'
import ImagePicker, { RANDOM_IMAGE } from './ImagePicker.jsx'
import { SETTING_TO_GAME_SHAPE } from '../data/settings.js'
import { useSettings } from '../state/SettingsContext.jsx'

function buildInitialValues(fields, shapePref) {
  return fields.reduce((acc, field) => {
    if (field.type === 'toggle') {
      acc[field.key] = field.default ?? false
    } else if (field.type === 'image') {
      acc[field.key] = { kind: RANDOM_IMAGE }
    } else {
      // Shape fields start from the global piece-shape preference when it is
      // one of their options; every other field uses its first option.
      const preferred = SETTING_TO_GAME_SHAPE[shapePref]
      const kind =
        preferred && field.options.some((option) => String(option) === preferred)
          ? preferred
          : String(field.options[0])
      acc[field.key] = {
        kind,
        custom: field.allowCustom ? String(field.defaultCustom ?? '') : '',
      }
    }
    return acc
  }, {})
}

// Turn the UI state of one field into either a clean value or a friendly
// validation error.
function parseField(field, state) {
  if (field.type === 'toggle') {
    return { value: Boolean(state) }
  }
  if (field.type === 'image') {
    return { value: state.kind }
  }
  const preset = field.options.find((option) => String(option) === state.kind)
  if (preset !== undefined) {
    return { value: preset }
  }

  if (state.kind === CUSTOM) {
    const min = field.custom?.min ?? 1
    const max = field.custom?.max ?? 99999
    const raw = (state.custom ?? '').trim()
    if (raw === '') {
      return { error: `Enter a ${field.unit ? field.unit : 'value'} for “${field.label}”.` }
    }
    const num = Number(raw)
    if (!Number.isFinite(num) || !Number.isInteger(num)) {
      return { error: `“${raw}” isn’t a valid whole number.` }
    }
    if (num < min || num > max) {
      return { error: `Choose between ${min} and ${max}.` }
    }
    return { value: num }
  }

  return { error: `Pick a valid ${field.label.toLowerCase()}.` }
}

export default function SetupForm({ game, onSubmit }) {
  const { shape: shapePref } = useSettings()
  const [values, setValues] = useState(() => buildInitialValues(game.fields, shapePref))

  const results = game.fields.map((field) => ({
    field,
    ...parseField(field, values[field.key]),
  }))

  const config = results.reduce((acc, { field, value }) => {
    if (value !== undefined) acc[field.key] = value
    return acc
  }, {})

  const valid = results.every((result) => result.value !== undefined)

  // Option fields store a `{ kind, custom }` object; toggle fields store a raw
  // boolean. Merge for the former, replace for the latter.
  const updateField = (key, patch) =>
    setValues((prev) => {
      const current = prev[key]
      if (current !== null && typeof current === 'object') {
        return { ...prev, [key]: { ...current, ...patch } }
      }
      return { ...prev, [key]: patch }
    })

  const handleSubmit = (event) => {
    event.preventDefault()
    if (valid) onSubmit(config)
  }

  return (
    <form className="setup-form" onSubmit={handleSubmit} noValidate>
      {results.map(({ field, error }) => (
        <div className="setup-form__field" key={field.key}>
          {field.type === 'toggle' ? (
            <TogglePicker
              label={field.label}
              hint={field.hint}
              checked={values[field.key]}
              onChange={(checked) => updateField(field.key, checked)}
            />
          ) : field.type === 'image' ? (
            <>
              <span className="setup-form__label">{field.label}</span>
              <ImagePicker
                value={values[field.key].kind}
                onChange={(kind) => updateField(field.key, { kind })}
              />
            </>
          ) : (
            <>
              <span className="setup-form__label">{field.label}</span>
              <OptionPicker
                options={field.options}
                value={values[field.key].kind}
                onChange={(kind) => updateField(field.key, { kind })}
                allowCustom={field.allowCustom}
                customValue={values[field.key].custom}
                onCustomChange={(custom) => updateField(field.key, { custom })}
                custom={field.custom}
                unit={field.unit}
                label={`${game.name} — ${field.label}`}
              />
            </>
          )}
          {error && <p className="setup-form__error">{error}</p>}
        </div>
      ))}

      <div className="setup-form__actions">
        <button type="submit" className="btn btn--primary btn--large" disabled={!valid}>
          Start Game
        </button>
      </div>
    </form>
  )
}