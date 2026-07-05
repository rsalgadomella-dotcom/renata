'use client'

import { useState, useEffect } from 'react'
import { REGIONES } from '@/lib/regions'

export type Filtros = {
  region: string
  consultorioId: string
  estado: string
  q: string
}

export function FiltrosPanel({ onFiltrosChange }: { onFiltrosChange: (f: Filtros) => void }) {
  const [region, setRegion] = useState('')
  const [consultorioId, setConsultorioId] = useState('')
  const [estado, setEstado] = useState('')
  const [q, setQ] = useState('')
  const [opciones, setOpciones] = useState<{ id: string; nombre: string }[]>([])

  useEffect(() => {
    if (!region) {
      setOpciones([])
      return
    }
    fetch(`/api/consultorios?region=${encodeURIComponent(region)}`)
      .then((r) => r.json())
      .then((data) => setOpciones(data.consultorios ?? []))
  }, [region])

  useEffect(() => {
    onFiltrosChange({ region, consultorioId, estado, q })
  }, [region, consultorioId, estado, q, onFiltrosChange])

  return (
    <div className="font-sans flex flex-wrap gap-3 mb-4">
      <select
        aria-label="Región"
        value={region}
        onChange={(e) => {
          setRegion(e.target.value)
          setConsultorioId('')
        }}
        className="border rounded px-3 py-2"
      >
        <option value="">Todas las regiones</option>
        {REGIONES.map((r) => (
          <option key={r} value={r}>{r}</option>
        ))}
      </select>
      <select
        aria-label="Consultorio"
        value={consultorioId}
        onChange={(e) => setConsultorioId(e.target.value)}
        className="border rounded px-3 py-2"
        disabled={!region}
      >
        <option value="">Todos los consultorios</option>
        {opciones.map((c) => (
          <option key={c.id} value={c.id}>{c.nombre}</option>
        ))}
      </select>
      <select aria-label="Estado" value={estado} onChange={(e) => setEstado(e.target.value)} className="border rounded px-3 py-2">
        <option value="">Todos los estados</option>
        <option value="PENDIENTE">Pendiente</option>
        <option value="ACEPTADO">Aceptado</option>
        <option value="RECHAZADO">Rechazado</option>
      </select>
      <input
        aria-label="Buscar"
        value={q}
        onChange={(e) => setQ(e.target.value)}
        placeholder="Buscar por nombre o folio"
        className="border rounded px-3 py-2 flex-1"
      />
    </div>
  )
}
