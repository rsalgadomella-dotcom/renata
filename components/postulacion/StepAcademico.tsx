'use client'

import { useState, useEffect } from 'react'

export type DatosAcademicos = {
  universidad: string
  sede: string
  situacionAcademica: 'EGRESADO' | 'LICENCIADO'
  anioEgreso: string
}

export function StepAcademico({
  value,
  onChange,
  onNext,
  onBack,
}: {
  value: DatosAcademicos
  onChange: (v: DatosAcademicos) => void
  onNext: () => void
  onBack: () => void
}) {
  const [error, setError] = useState<string | null>(null)
  const [localValue, setLocalValue] = useState<DatosAcademicos>(value)

  useEffect(() => {
    setLocalValue(value)
  }, [value])

  function set<K extends keyof DatosAcademicos>(key: K, v: DatosAcademicos[K]) {
    const newValue = { ...localValue, [key]: v }
    setLocalValue(newValue)
    onChange(newValue)
  }

  function submit() {
    if (!localValue.universidad || !localValue.sede) {
      setError('Completa los campos requeridos.')
      return
    }
    setError(null)
    onNext()
  }

  return (
    <div className="font-sans space-y-3">
      <h2 className="font-serif text-xl text-caj-navy">Antecedentes académicos</h2>
      <label htmlFor="universidad">Universidad</label>
      <input id="universidad" value={localValue.universidad} onChange={(e) => set('universidad', e.target.value)} className="w-full border rounded px-3 py-2" />
      <label htmlFor="sede">Sede</label>
      <input id="sede" value={localValue.sede} onChange={(e) => set('sede', e.target.value)} className="w-full border rounded px-3 py-2" />
      <label htmlFor="situacionAcademica">Situación académica</label>
      <select
        id="situacionAcademica"
        value={localValue.situacionAcademica}
        onChange={(e) => set('situacionAcademica', e.target.value as DatosAcademicos['situacionAcademica'])}
        className="w-full border rounded px-3 py-2"
      >
        <option value="EGRESADO">Egresado</option>
        <option value="LICENCIADO">Licenciado</option>
      </select>
      <label htmlFor="anioEgreso">Año de egreso</label>
      <input id="anioEgreso" value={localValue.anioEgreso} onChange={(e) => set('anioEgreso', e.target.value)} className="w-full border rounded px-3 py-2" />
      {error && <p className="text-red-600 text-sm">{error}</p>}
      <div className="flex gap-3">
        <button onClick={onBack} className="border border-caj-navy text-caj-navy rounded px-4 py-2">Atrás</button>
        <button onClick={submit} className="bg-caj-blue text-white rounded px-4 py-2">Siguiente</button>
      </div>
    </div>
  )
}
