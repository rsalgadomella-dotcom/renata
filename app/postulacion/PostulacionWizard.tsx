'use client'

import { useState } from 'react'
import { useRouter } from 'next/navigation'
import { StepDatosPersonales, type DatosPersonales } from '@/components/postulacion/StepDatosPersonales'
import { StepAcademico, type DatosAcademicos } from '@/components/postulacion/StepAcademico'
import { StepDocumentos, type DocumentoUI } from '@/components/postulacion/StepDocumentos'
import { StepConsultorio, type SeleccionConsultorio } from '@/components/postulacion/StepConsultorio'

export function PostulacionWizard() {
  const router = useRouter()
  const [paso, setPaso] = useState(1)
  const [personales, setPersonales] = useState<DatosPersonales>({
    apellido: '', fechaNacimiento: '', domicilio: '', comuna: '', telefono: '', email: '',
  })
  const [academicos, setAcademicos] = useState<DatosAcademicos>({
    universidad: '', sede: '', situacionAcademica: 'EGRESADO', anioEgreso: '',
  })
  const [documentos, setDocumentos] = useState<DocumentoUI[]>([])
  const [consultorio, setConsultorio] = useState<SeleccionConsultorio>({ region: '', consultorioId: '', fecha: '' })
  const [errorEnvio, setErrorEnvio] = useState<string | null>(null)

  async function enviar() {
    setErrorEnvio(null)
    const res = await fetch('/api/postulaciones', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        consultorioId: consultorio.consultorioId,
        fecha: consultorio.fecha,
        // Placeholder/simulated capacity per the Fase 1 design spec: there is no real cupo
        // capacity data yet, so this hardcoded value seeds CupoConsultorio.cuposTotales on the
        // first request for a given consultorio/date (see obtenerOCrearCupo). Fase 2's
        // encargado admin panel is expected to take real ownership of cupo capacity instead.
        cuposTotales: 5,
        personales: {
          apellido: personales.apellido,
          fechaNacimiento: personales.fechaNacimiento,
          domicilio: personales.domicilio,
          comuna: personales.comuna,
          telefono: personales.telefono,
          email: personales.email,
        },
        academicos: {
          universidad: academicos.universidad,
          sede: academicos.sede,
          situacionAcademica: academicos.situacionAcademica,
          anioEgreso: academicos.anioEgreso,
        },
        documentos: documentos.map((d) => ({
          tipo: d.tipo,
          urlArchivo: d.nombreArchivo,
          verificado: d.verificado,
          mensaje: d.mensaje,
        })),
      }),
    })
    if (!res.ok) {
      const data = await res.json()
      setErrorEnvio(data.error ?? 'No se pudo enviar la postulación.')
      return
    }
    const data = await res.json()
    router.push(`/seguimiento/${data.postulacion.folio}`)
  }

  return (
    <main className="min-h-screen bg-white p-6 max-w-2xl mx-auto">
      {errorEnvio && <p className="text-red-600 mb-4">{errorEnvio}</p>}
      {paso === 1 && (
        <StepDatosPersonales value={personales} onChange={setPersonales} onNext={() => setPaso(2)} />
      )}
      {paso === 2 && (
        <StepAcademico value={academicos} onChange={setAcademicos} onNext={() => setPaso(3)} onBack={() => setPaso(1)} />
      )}
      {paso === 3 && (
        <StepDocumentos value={documentos} onChange={setDocumentos} onNext={() => setPaso(4)} onBack={() => setPaso(2)} />
      )}
      {paso === 4 && (
        <StepConsultorio value={consultorio} onChange={setConsultorio} onSubmit={enviar} onBack={() => setPaso(3)} />
      )}
    </main>
  )
}
