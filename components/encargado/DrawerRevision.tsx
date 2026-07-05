'use client'

import { useState } from 'react'

export type PostulacionDetalle = {
  id: string
  folio: string
  estado: string
  observaciones: string | null
  postulante: {
    apellido: string
    domicilio: string
    comuna: string
    telefono: string
    email: string
    universidad: string
    sede: string
    situacionAcademica: string
    usuario: { nombre: string }
  }
  documentos: { id: string; tipo: string; verificado: boolean; mensaje: string }[]
}

export function DrawerRevision({
  postulacion,
  onClose,
  onActualizado,
}: {
  postulacion: PostulacionDetalle
  onClose: () => void
  onActualizado: () => void
}) {
  const [inicioFecha, setInicioFecha] = useState('')
  const [inicioHora, setInicioHora] = useState('')
  const [inicioLugar, setInicioLugar] = useState('')
  const [motivoRechazo, setMotivoRechazo] = useState('')
  const [observaciones, setObservaciones] = useState(postulacion.observaciones ?? '')
  const [error, setError] = useState<string | null>(null)

  async function enviar(body: Record<string, unknown>) {
    setError(null)
    const res = await fetch(`/api/encargado/postulaciones/${postulacion.id}`, {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(body),
    })
    if (!res.ok) {
      const data = await res.json()
      setError(data.error ?? 'No se pudo actualizar la postulación.')
      return
    }
    onActualizado()
  }

  return (
    <div className="font-sans fixed inset-y-0 right-0 w-96 bg-white border-l border-caj-navy p-6 overflow-y-auto">
      <button onClick={onClose} className="text-caj-navy mb-4">Cerrar</button>
      <h2 className="font-serif text-xl text-caj-navy mb-2">Folio {postulacion.folio}</h2>
      <p className="mb-1">{postulacion.postulante.usuario.nombre} {postulacion.postulante.apellido}</p>
      <p className="mb-1 text-sm text-gray-600">{postulacion.postulante.universidad} — {postulacion.postulante.sede}</p>
      <p className="mb-4 text-sm text-gray-600">{postulacion.postulante.email} · {postulacion.postulante.telefono}</p>

      <h3 className="font-sans font-semibold text-caj-navy mb-2">Documentos</h3>
      <ul className="mb-4">
        {postulacion.documentos.map((d) => (
          <li key={d.id} className={d.verificado ? 'text-green-700' : 'text-red-600'}>
            {d.tipo}: {d.mensaje}{' '}
            <a
              href={`/api/documentos/${d.id}`}
              target="_blank"
              rel="noopener noreferrer"
              className="underline text-caj-blue"
            >
              Ver
            </a>
          </li>
        ))}
      </ul>

      {error && <p className="text-red-600 text-sm mb-2">{error}</p>}

      <h3 className="font-sans font-semibold text-caj-navy mb-2">Aprobar</h3>
      <label htmlFor="inicioFecha">Fecha de inicio</label>
      <input id="inicioFecha" type="date" value={inicioFecha} onChange={(e) => setInicioFecha(e.target.value)} className="w-full border rounded px-3 py-2 mb-2" />
      <label htmlFor="inicioHora">Hora de inicio</label>
      <input id="inicioHora" value={inicioHora} onChange={(e) => setInicioHora(e.target.value)} className="w-full border rounded px-3 py-2 mb-2" />
      <label htmlFor="inicioLugar">Lugar de presentación</label>
      <input id="inicioLugar" value={inicioLugar} onChange={(e) => setInicioLugar(e.target.value)} className="w-full border rounded px-3 py-2 mb-2" />
      <button
        onClick={() => enviar({ estado: 'ACEPTADO', inicioFecha, inicioHora, inicioLugar })}
        className="bg-caj-blue text-white rounded px-4 py-2 mb-4"
      >
        Aprobar
      </button>

      <h3 className="font-sans font-semibold text-caj-navy mb-2">Rechazar</h3>
      <label htmlFor="motivoRechazo">Motivo</label>
      <textarea id="motivoRechazo" value={motivoRechazo} onChange={(e) => setMotivoRechazo(e.target.value)} className="w-full border rounded px-3 py-2 mb-2" />
      <button
        onClick={() => enviar({ estado: 'RECHAZADO', motivoRechazo })}
        className="border border-red-600 text-red-600 rounded px-4 py-2 mb-4"
      >
        Rechazar
      </button>

      <h3 className="font-sans font-semibold text-caj-navy mb-2">Observaciones</h3>
      <textarea value={observaciones} onChange={(e) => setObservaciones(e.target.value)} className="w-full border rounded px-3 py-2 mb-2" />
      <button onClick={() => enviar({ observaciones })} className="bg-caj-gold text-caj-navy rounded px-4 py-2">
        Guardar observaciones
      </button>
    </div>
  )
}
