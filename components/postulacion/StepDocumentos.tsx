'use client'

import { useState, useEffect } from 'react'
import { verificarFormato } from '@/lib/verificacionDocumento'

export type DocumentoUI = {
  tipo: string
  nombreArchivo: string
  tamanioBytes: number
  tipoMime: string
  verificado: boolean
  mensaje: string
  file: File
}

const REQUERIDOS: { tipo: string; etiqueta: string }[] = [
  { tipo: 'SOLICITUD_PRACTICA', etiqueta: 'Solicitud de práctica' },
  { tipo: 'CERTIFICADO_EGRESO', etiqueta: 'Certificado de egreso' },
  { tipo: 'CEDULA', etiqueta: 'Cédula de identidad' },
  { tipo: 'FOTOGRAFIA', etiqueta: 'Fotografía' },
]

export function StepDocumentos({
  value,
  onChange,
  onNext,
  onBack,
}: {
  value: DocumentoUI[]
  onChange: (v: DocumentoUI[]) => void
  onNext: () => void
  onBack: () => void
}) {
  const [error, setError] = useState<string | null>(null)
  const [localValue, setLocalValue] = useState<DocumentoUI[]>(value)

  useEffect(() => {
    setLocalValue(value)
  }, [value])

  function handleFile(tipo: string, file: File) {
    const resultado = verificarFormato({
      nombreArchivo: file.name,
      tamanioBytes: file.size,
      tipoMime: file.type,
    })
    // Filter out existing document of the same type and add the new one
    const siguiente = localValue.filter((d) => d.tipo !== tipo)
    siguiente.push({
      tipo,
      nombreArchivo: file.name,
      tamanioBytes: file.size,
      tipoMime: file.type,
      verificado: resultado.verificado,
      mensaje: resultado.mensaje,
      file,
    })
    setLocalValue(siguiente)
    onChange(siguiente)
  }

  function submit() {
    const todosVerificados = REQUERIDOS.every((r) =>
      localValue.some((d) => d.tipo === r.tipo && d.verificado)
    )
    if (!todosVerificados) {
      setError('Sube y verifica todos los documentos requeridos.')
      return
    }
    setError(null)
    onNext()
  }

  return (
    <div className="font-sans space-y-4">
      <h2 className="font-serif text-xl text-caj-navy">Documentos</h2>
      {REQUERIDOS.map((r) => {
        const doc = localValue.find((d) => d.tipo === r.tipo)
        return (
          <div key={r.tipo}>
            <label htmlFor={r.tipo}>{r.etiqueta}</label>
            <input
              id={r.tipo}
              type="file"
              onChange={(e) => {
                const file = e.target.files?.[0]
                if (file) handleFile(r.tipo, file)
              }}
              className="block"
            />
            {doc && (
              <p className={doc.verificado ? 'text-green-700 text-sm' : 'text-red-600 text-sm'}>
                {doc.mensaje}
              </p>
            )}
          </div>
        )
      })}
      {error && <p className="text-red-600 text-sm">{error}</p>}
      <div className="flex gap-3">
        <button onClick={onBack} className="border border-caj-navy text-caj-navy rounded px-4 py-2">Atrás</button>
        <button onClick={submit} className="bg-caj-blue text-white rounded px-4 py-2">Siguiente</button>
      </div>
    </div>
  )
}
