'use client'

import { useState, useEffect, useCallback } from 'react'
import { FiltrosPanel, type Filtros } from '@/components/encargado/FiltrosPanel'
import { TablaPostulaciones, type PostulacionResumen } from '@/components/encargado/TablaPostulaciones'
import { DrawerRevision, type PostulacionDetalle } from '@/components/encargado/DrawerRevision'

export function EncargadoPanel() {
  const [filtros, setFiltros] = useState<Filtros>({ region: '', consultorioId: '', estado: '', q: '' })
  const [postulaciones, setPostulaciones] = useState<PostulacionResumen[]>([])
  const [seleccionId, setSeleccionId] = useState<string | null>(null)

  const cargar = useCallback(() => {
    const params = new URLSearchParams()
    if (filtros.region) params.set('region', filtros.region)
    if (filtros.consultorioId) params.set('consultorioId', filtros.consultorioId)
    if (filtros.estado) params.set('estado', filtros.estado)
    if (filtros.q) params.set('q', filtros.q)
    fetch(`/api/encargado/postulaciones?${params.toString()}`)
      .then((r) => r.json())
      .then((data) => setPostulaciones(data.postulaciones ?? []))
  }, [filtros])

  useEffect(() => {
    cargar()
  }, [cargar])

  const seleccionada = (postulaciones.find((p) => p.id === seleccionId) as unknown as PostulacionDetalle) ?? null

  return (
    <main className="min-h-screen bg-white p-6">
      <h1 className="font-serif text-2xl text-caj-navy mb-4">Panel del encargado</h1>
      <FiltrosPanel onFiltrosChange={setFiltros} />
      <TablaPostulaciones postulaciones={postulaciones} onSeleccionar={setSeleccionId} />
      {seleccionada && (
        <DrawerRevision
          postulacion={seleccionada}
          onClose={() => setSeleccionId(null)}
          onActualizado={() => {
            setSeleccionId(null)
            cargar()
          }}
        />
      )}
    </main>
  )
}
