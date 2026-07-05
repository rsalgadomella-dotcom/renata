'use client'

import { useState, useEffect } from 'react'
import { BarChart, Bar, XAxis, YAxis, CartesianGrid, Tooltip, ResponsiveContainer } from 'recharts'

type KPIs = {
  total: number
  pendientes: number
  aceptadas: number
  rechazadas: number
  enListaEspera: number
  tasaAprobacion: number
}

type VolumenRegion = { region: string; total: number }
type VolumenMes = { mes: string; total: number }

export function ReportesDashboard() {
  const [kpis, setKpis] = useState<KPIs | null>(null)
  const [volumenPorRegion, setVolumenPorRegion] = useState<VolumenRegion[]>([])
  const [volumenPorMes, setVolumenPorMes] = useState<VolumenMes[]>([])

  useEffect(() => {
    fetch('/api/reportes')
      .then((r) => r.json())
      .then((data) => {
        setKpis(data.kpis)
        setVolumenPorRegion(data.volumenPorRegion ?? [])
        setVolumenPorMes(data.volumenPorMes ?? [])
      })
  }, [])

  if (!kpis) {
    return (
      <main className="min-h-screen bg-white p-6">
        <p className="font-sans">Cargando...</p>
      </main>
    )
  }

  return (
    <main className="min-h-screen bg-white p-6">
      <h1 className="font-serif text-2xl text-caj-navy mb-6">Dashboard de reportes</h1>

      <div className="grid grid-cols-2 md:grid-cols-3 gap-4 mb-8">
        <div className="border rounded p-4">
          <p className="font-sans text-sm text-gray-600">Total postulaciones</p>
          <p className="font-serif text-3xl text-caj-navy">{kpis.total}</p>
        </div>
        <div className="border rounded p-4">
          <p className="font-sans text-sm text-gray-600">Pendientes</p>
          <p className="font-serif text-3xl text-caj-navy">{kpis.pendientes}</p>
        </div>
        <div className="border rounded p-4">
          <p className="font-sans text-sm text-gray-600">Aceptadas</p>
          <p className="font-serif text-3xl text-caj-navy">{kpis.aceptadas}</p>
        </div>
        <div className="border rounded p-4">
          <p className="font-sans text-sm text-gray-600">Rechazadas</p>
          <p className="font-serif text-3xl text-caj-navy">{kpis.rechazadas}</p>
        </div>
        <div className="border rounded p-4">
          <p className="font-sans text-sm text-gray-600">En lista de espera</p>
          <p className="font-serif text-3xl text-caj-navy">{kpis.enListaEspera}</p>
        </div>
        <div className="border rounded p-4">
          <p className="font-sans text-sm text-gray-600">Tasa de aprobación</p>
          <p className="font-serif text-3xl text-caj-gold">{kpis.tasaAprobacion}%</p>
        </div>
      </div>

      <h2 className="font-serif text-xl text-caj-navy mb-2">Volumen por región</h2>
      <div className="mb-8" style={{ width: '100%', height: 300 }}>
        <ResponsiveContainer>
          <BarChart data={volumenPorRegion}>
            <CartesianGrid strokeDasharray="3 3" />
            <XAxis dataKey="region" />
            <YAxis allowDecimals={false} />
            <Tooltip />
            <Bar dataKey="total" fill="#1E5C97" />
          </BarChart>
        </ResponsiveContainer>
      </div>

      <h2 className="font-serif text-xl text-caj-navy mb-2">Volumen por mes</h2>
      <div style={{ width: '100%', height: 300 }}>
        <ResponsiveContainer>
          <BarChart data={volumenPorMes}>
            <CartesianGrid strokeDasharray="3 3" />
            <XAxis dataKey="mes" />
            <YAxis allowDecimals={false} />
            <Tooltip />
            <Bar dataKey="total" fill="#C9A227" />
          </BarChart>
        </ResponsiveContainer>
      </div>
    </main>
  )
}
