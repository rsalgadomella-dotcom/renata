import { notFound } from 'next/navigation'
import { Timeline } from '@/components/seguimiento/Timeline'

async function fetchPostulacion(folio: string) {
  const res = await fetch(`${process.env.NEXT_PUBLIC_BASE_URL ?? 'http://localhost:3000'}/api/postulaciones/${folio}`, {
    cache: 'no-store',
  })
  if (res.status === 404) return null
  return res.json()
}

export default async function SeguimientoPage({ params }: { params: { folio: string } }) {
  const data = await fetchPostulacion(params.folio)
  if (!data) notFound()

  const { postulacion } = data

  return (
    <main className="min-h-screen bg-white p-6 max-w-2xl mx-auto">
      <p className="font-sans text-sm text-caj-blue mb-2">Folio {postulacion.folio}</p>
      <Timeline
        estado={postulacion.estado}
        enListaEspera={postulacion.enListaEspera}
        posicionEspera={postulacion.posicionEspera ?? undefined}
        motivoRechazo={postulacion.motivoRechazo ?? undefined}
        inicioFecha={postulacion.inicioFecha ?? undefined}
        inicioHora={postulacion.inicioHora ?? undefined}
        inicioLugar={postulacion.inicioLugar ?? undefined}
      />
    </main>
  )
}
