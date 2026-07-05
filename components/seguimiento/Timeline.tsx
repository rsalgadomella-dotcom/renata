export function Timeline({
  estado,
  enListaEspera,
  posicionEspera,
  motivoRechazo,
  inicioFecha,
  inicioHora,
  inicioLugar,
}: {
  estado: 'PENDIENTE' | 'ACEPTADO' | 'RECHAZADO'
  enListaEspera: boolean
  posicionEspera?: number
  motivoRechazo?: string
  inicioFecha?: string
  inicioHora?: string
  inicioLugar?: string
}) {
  return (
    <div className="font-sans space-y-4">
      <h2 className="font-serif text-xl text-caj-navy">Estado: {estado === 'PENDIENTE' ? 'Pendiente' : estado === 'ACEPTADO' ? 'Aceptado' : 'Rechazado'}</h2>

      {enListaEspera && posicionEspera !== undefined && (
        <p className="text-caj-blue">En lista de espera — posición {posicionEspera}.</p>
      )}

      {estado === 'ACEPTADO' && (
        <div className="bg-caj-navy/5 border border-caj-navy rounded p-4">
          <p>Día de inicio: {inicioFecha ?? 'por confirmar'}</p>
          <p>Hora de inicio: {inicioHora ?? 'por confirmar'}</p>
          <p>Lugar de presentación: {inicioLugar ?? 'por confirmar'}</p>
        </div>
      )}

      {estado === 'RECHAZADO' && (
        <div className="bg-red-50 border border-red-300 rounded p-4">
          <p>Motivo del rechazo: {motivoRechazo ?? 'No especificado'}</p>
        </div>
      )}
    </div>
  )
}
