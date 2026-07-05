'use client'

import { useState } from 'react'
import { useRouter } from 'next/navigation'

export default function LoginPage() {
  const router = useRouter()
  const [rut, setRut] = useState('')
  const [nombre, setNombre] = useState('')
  const [error, setError] = useState<string | null>(null)

  async function ingresar() {
    setError(null)
    const res = await fetch('/api/auth/login', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ rut, nombre }),
    })
    if (!res.ok) {
      setError('No se pudo ingresar. Verifica tu RUT y nombre.')
      return
    }
    const data = await res.json()
    router.push(data.usuario.rol === 'ENCARGADO' ? '/encargado' : '/postulacion')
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
          className="w-full border rounded px-3 py-2 mb-2"
          placeholder="Ana Soto"
        />
        <p className="text-xs text-gray-500 mb-6">Tu nombre se usa solo si es tu primer ingreso.</p>

        {error && <p className="text-red-600 text-sm mb-4">{error}</p>}

        <button
          onClick={ingresar}
          className="w-full bg-caj-blue text-white rounded py-2 font-sans"
        >
          Ingresar
        </button>
      </div>
    </main>
  )
}
