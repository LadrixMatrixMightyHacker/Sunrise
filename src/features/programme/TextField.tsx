import { useState } from 'react'

/** Champ texte enregistré à la sortie du champ. */
export function TextField({ label, value, onSave, required, multiline, placeholder }: {
  label: string
  value: string
  onSave: (v: string) => void
  required?: boolean
  multiline?: boolean
  placeholder?: string
}) {
  const [text, setText] = useState<string | null>(null)
  const props = {
    className: 'input',
    value: text ?? value,
    placeholder,
    onChange: (e: { target: { value: string } }) => setText(e.target.value),
    onBlur: () => {
      const next = text?.trim()
      if (next !== undefined && next !== value && (next || !required)) onSave(next)
      setText(null)
    },
  }
  return (
    <label className="field">
      <span>{label}</span>
      {multiline ? <textarea {...props} /> : <input {...props} />}
    </label>
  )
}