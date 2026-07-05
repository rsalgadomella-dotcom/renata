import { notFound } from 'next/navigation'
import { Timeline } from '@/components/seguimiento/Timeline'
import { obtenerPorFolio } from '@/lib/services/applicationService'

export default async function SeguimientoPage({ params }: { params: { folio: string } }) {
  // Server component: consulta el servicio directamente (sin self-fetch a una URL
  // absoluta), para que funcione igual en local y en producción sin depender de una
  // NEXT_PUBLIC_BASE_URL.
  const postulacion = await obtenerPorFolio(params.folio)
  if (!postulacion) notFound()

  return (
    <main className="min-h-screen bg-white p-6 max-w-2xl mx-auto">
      <p className="font-sans text-sm text-caj-blue mb-2">Folio {postulacion.folio}</p>
      <Timeline
        estado={postulacion.estado}
        enListaEspera={postulacion.enListaEspera}
        posicionEspera={postulacion.posicionEspera ?? undefined}
        motivoRechazo={postulacion.motivoRechazo ?? undefined}
        inicioFecha={postulacion.inicioFecha ? postulacion.inicioFecha.toISOString() : undefined}
        inicioHora={postulacion.inicioHora ?? undefined}
        inicioLugar={postulacion.inicioLugar ?? undefined}
      />

      {postulacion.documentos.length > 0 && (
        <section className="mt-8">
          <h2 className="font-serif text-lg text-caj-navy mb-2">Documentos</h2>
          <ul className="font-sans text-sm space-y-1">
            {postulacion.documentos.map((d) => (
              <li key={d.id}>
                {d.tipo} —{' '}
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
        </section>
      )}
    </main>
  )
}
