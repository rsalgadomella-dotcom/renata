'use client'

import { useEffect, useState } from 'react'
import { REGIONES } from '@/lib/regions'

export type SeleccionConsultorio = { region: string; consultorioId: string; fecha: string }

type ConsultorioOpcion = { id: string; nombre: string }

export function StepConsultorio({
  value,
  onChange,
  onSubmit,
  onBack,
}: {
  value: SeleccionConsultorio
  onChange: (v: SeleccionConsultorio) => void
  onSubmit: () => void
  onBack: () => void
}) {
  const [opciones, setOpciones] = useState<ConsultorioOpcion[]>([])
  const [error, setError] = useState<string | null>(null)
  const [localValue, setLocalValue] = useState<SeleccionConsultorio>(value)

  useEffect(() => {
    setLocalValue(value)
  }, [value])

  useEffect(() => {
    if (!localValue.region) {
      setOpciones([])
      return
    }
    fetch(`/api/consultorios?region=${encodeURIComponent(localValue.region)}`)
      .then((r) => r.json())
      .then((data) => setOpciones(data.consultorios ?? []))
  }, [localValue.region])

  function set<K extends keyof SeleccionConsultorio>(key: K, v: string) {
    const newValue = { ...localValue, [key]: v }
    setLocalValue(newValue)
    onChange(newValue)
  }

  function setRegion(region: string) {
    const newValue = { ...localValue, region, consultorioId: '' }
    setLocalValue(newValue)
    onChange(newValue)
  }

  function submit() {
    if (!localValue.region || !localValue.consultorioId || !localValue.fecha) {
      setError('Selecciona región, consultorio y fecha.')
      return
    }
    setError(null)
    onSubmit()
  }

  return (
    <div className="font-sans space-y-3">
      <h2 className="font-serif text-xl text-caj-navy">Consultorio jurídico de preferencia</h2>

      <label htmlFor="region">Región</label>
      <select
        id="region"
        value={localValue.region}
        onChange={(e) => setRegion(e.target.value)}
        className="w-full border rounded px-3 py-2"
      >
        <option value="">Selecciona una región</option>
        {REGIONES.map((r) => (
          <option key={r} value={r}>{r}</option>
        ))}
      </select>

      <label htmlFor="consultorio">Consultorio</label>
      <select
        id="consultorio"
        value={localValue.consultorioId}
        onChange={(e) => set('consultorioId', e.target.value)}
        className="w-full border rounded px-3 py-2"
        disabled={!localValue.region}
      >
        <option value="">Selecciona un consultorio</option>
        {opciones.map((c) => (
          <option key={c.id} value={c.id}>{c.nombre}</option>
        ))}
      </select>

      <label htmlFor="fecha">Fecha deseada</label>
      <input
        id="fecha"
        type="date"
        value={localValue.fecha}
        onChange={(e) => set('fecha', e.target.value)}
        className="w-full border rounded px-3 py-2"
      />

      {error && <p className="text-red-600 text-sm">{error}</p>}

      <div className="flex gap-3">
        <button onClick={onBack} className="border border-caj-navy text-caj-navy rounded px-4 py-2">Atrás</button>
        <button onClick={submit} className="bg-caj-blue text-white rounded px-4 py-2">Postular</button>
      </div>
    </div>
  )
}
