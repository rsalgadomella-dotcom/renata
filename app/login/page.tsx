'use client'

import { useState } from 'react'
import { useRouter } from 'next/navigation'

export default function LoginPage() {
  const router = useRouter()
  const [rut, setRut] = useState('')
  const [nombre, setNombre] = useState('')
  const [error, setError] = useState<string | null>(null)

  async function ingresar(rol: 'POSTULANTE' | 'ENCARGADO') {
    setError(null)
    const res = await fetch('/api/auth/login', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ rut, nombre, rol }),
    })
    if (!res.ok) {
      setError('No se pudo ingresar. Verifica tu RUT y nombre.')
      return
    }
    router.push(rol === 'POSTULANTE' ? '/postulacion' : '/encargado')
  }

  return (
    <main className="min-h-screen bg-caj-navy text-white flex items-center justify-center p-6">
      <div className="bg-white text-caj-navy rounded-lg p-8 w-full max-w-md">
        <h1 className="font-serif text-2xl mb-6">Ingresar con ClaveÚnica (simulado)</h1>

        <label htmlFor="rut" className="block text-sm font-sans mb-1">RUT</label>
        <input
          id="rut"
          value={rut}
          onChange={(e) => setRut(e.target.value)}
          className="w-full border rounded px-3 py-2 mb-4"
          placeholder="11.111.111-1"
        />

        <label htmlFor="nombre" className="block text-sm font-sans mb-1">Nombre completo</label>
        <input
          id="nombre"
          value={nombre}
          onChange={(e) => setNombre(e.target.value)}
          className="w-full border rounded px-3 py-2 mb-6"
          placeholder="Ana Soto"
        />

        {error && <p className="text-red-600 text-sm mb-4">{error}</p>}

        <div className="flex gap-3">
          <button
            onClick={() => ingresar('POSTULANTE')}
            className="flex-1 bg-caj-blue text-white rounded py-2 font-sans"
          >
            Postulante
          </button>
          <button
            onClick={() => ingresar('ENCARGADO')}
            className="flex-1 bg-caj-gold text-caj-navy rounded py-2 font-sans"
          >
            Encargado
          </button>
        </div>
      </div>
    </main>
  )
}
