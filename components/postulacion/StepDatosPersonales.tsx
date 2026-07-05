'use client'

import { useState, useEffect } from 'react'

export type DatosPersonales = {
  nombre: string
  apellido: string
  rut: string
  fechaNacimiento: string
  domicilio: string
  comuna: string
  telefono: string
  email: string
}

export function StepDatosPersonales({
  value,
  onChange,
  onNext,
}: {
  value: DatosPersonales
  onChange: (v: DatosPersonales) => void
  onNext: () => void
}) {
  const [error, setError] = useState<string | null>(null)
  const [localValue, setLocalValue] = useState<DatosPersonales>(value)

  useEffect(() => {
    setLocalValue(value)
  }, [value])

  function set<K extends keyof DatosPersonales>(key: K, v: string) {
    const newValue = { ...localValue, [key]: v }
    setLocalValue(newValue)
    onChange(newValue)
  }

  function submit() {
    const required: (keyof DatosPersonales)[] = ['nombre', 'apellido', 'rut', 'email']
    if (required.some((k) => !localValue[k])) {
      setError('Completa los campos requeridos.')
      return
    }
    setError(null)
    onNext()
  }

  return (
    <div className="font-sans space-y-3">
      <h2 className="font-serif text-xl text-caj-navy">Datos personales</h2>
      <label htmlFor="nombre">Nombre</label>
      <input id="nombre" value={value.nombre} onChange={(e) => set('nombre', e.target.value)} className="w-full border rounded px-3 py-2" />
      <label htmlFor="apellido">Apellido</label>
      <input id="apellido" value={value.apellido} onChange={(e) => set('apellido', e.target.value)} className="w-full border rounded px-3 py-2" />
      <label htmlFor="rut">RUT</label>
      <input id="rut" value={value.rut} onChange={(e) => set('rut', e.target.value)} className="w-full border rounded px-3 py-2" />
      <label htmlFor="fechaNacimiento">Fecha de nacimiento</label>
      <input id="fechaNacimiento" type="date" value={value.fechaNacimiento} onChange={(e) => set('fechaNacimiento', e.target.value)} className="w-full border rounded px-3 py-2" />
      <label htmlFor="domicilio">Domicilio</label>
      <input id="domicilio" value={value.domicilio} onChange={(e) => set('domicilio', e.target.value)} className="w-full border rounded px-3 py-2" />
      <label htmlFor="comuna">Comuna</label>
      <input id="comuna" value={value.comuna} onChange={(e) => set('comuna', e.target.value)} className="w-full border rounded px-3 py-2" />
      <label htmlFor="telefono">Teléfono</label>
      <input id="telefono" value={value.telefono} onChange={(e) => set('telefono', e.target.value)} className="w-full border rounded px-3 py-2" />
      <label htmlFor="email">Email</label>
      <input id="email" value={value.email} onChange={(e) => set('email', e.target.value)} className="w-full border rounded px-3 py-2" />
      {error && <p className="text-red-600 text-sm">{error}</p>}
      <button onClick={submit} className="bg-caj-blue text-white rounded px-4 py-2">Siguiente</button>
    </div>
  )
}
