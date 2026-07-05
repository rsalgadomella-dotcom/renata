const TARJETAS = [
  { titulo: 'Información relevante', desc: 'Requisitos, plazos y condiciones generales.' },
  { titulo: 'Documentos de postulación', desc: 'Listado y formatos descargables.' },
  { titulo: '¿En qué lugares puedo realizar mi práctica?', desc: 'Áreas, instituciones y modalidades disponibles.' },
  { titulo: 'Preguntas frecuentes', desc: 'Respuestas rápidas a dudas comunes.' },
]

export function GuiaPractica() {
  return (
    <section className="px-6 py-12 max-w-3xl mx-auto">
      <h2 className="font-serif text-3xl text-caj-navy mb-2">Guía de Práctica Profesional</h2>
      <p className="text-gray-600 mb-6">Información oficial de la Corporación de Asistencia Judicial</p>
      <div className="space-y-4">
        {TARJETAS.map((t) => (
          <div key={t.titulo} className="border rounded-lg p-4">
            <h3 className="font-sans font-semibold text-caj-blue">{t.titulo}</h3>
            <p className="text-gray-600 text-sm">{t.desc}</p>
          </div>
        ))}
      </div>
    </section>
  )
}
