export type PostulacionResumen = {
  id: string
  folio: string
  estado: string
  postulante: { apellido: string; usuario: { nombre: string } }
  cupo: { fecha: string; consultorio: { nombre: string } }
}

export function TablaPostulaciones({
  postulaciones,
  onSeleccionar,
}: {
  postulaciones: PostulacionResumen[]
  onSeleccionar: (id: string) => void
}) {
  if (postulaciones.length === 0) {
    return <p className="font-sans text-gray-600">No hay postulaciones para estos filtros.</p>
  }

  return (
    <table className="font-sans w-full border-collapse">
      <thead>
        <tr className="text-left border-b border-caj-navy">
          <th className="py-2">Folio</th>
          <th className="py-2">Postulante</th>
          <th className="py-2">Consultorio</th>
          <th className="py-2">Fecha</th>
          <th className="py-2">Estado</th>
        </tr>
      </thead>
      <tbody>
        {postulaciones.map((p) => (
          <tr
            key={p.id}
            onClick={() => onSeleccionar(p.id)}
            className="cursor-pointer border-b hover:bg-gray-50"
          >
            <td className="py-2">{p.folio}</td>
            <td className="py-2">{p.postulante.usuario.nombre} {p.postulante.apellido}</td>
            <td className="py-2">{p.cupo.consultorio.nombre}</td>
            <td className="py-2">{p.cupo.fecha}</td>
            <td className="py-2">{p.estado}</td>
          </tr>
        ))}
      </tbody>
    </table>
  )
}
