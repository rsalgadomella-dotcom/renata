const PASOS = [
  { n: '01', titulo: 'Ingresa con ClaveÚnica', desc: 'Autentícate con tu ClaveÚnica y completa tu postulación en línea.' },
  { n: '02', titulo: 'Sube los documentos', desc: 'Adjunta solicitud, certificado de egreso, cédula y fotografía.' },
  { n: '03', titulo: 'La CAJ revisa', desc: 'Un funcionario valida tus antecedentes y registra observaciones.' },
  { n: '04', titulo: 'Recibe el resultado', desc: 'Conoce el estado en tiempo real y haz seguimiento del proceso.' },
]

export function ComoFunciona() {
  return (
    <section className="bg-gray-50 px-6 py-12">
      <div className="max-w-3xl mx-auto">
        <p className="text-caj-blue font-sans text-sm tracking-wide mb-1">PROCESO DE POSTULACIÓN EN LÍNEA</p>
        <h2 className="font-serif text-3xl text-caj-navy mb-6">¿Cómo funciona?</h2>
        <div className="space-y-4">
          {PASOS.map((p) => (
            <div key={p.n} className="bg-white border rounded-lg p-4">
              <p className="text-caj-gold font-serif text-2xl font-bold">{p.n}</p>
              <h3 className="font-sans font-semibold text-caj-navy">{p.titulo}</h3>
              <p className="text-gray-600 text-sm">{p.desc}</p>
            </div>
          ))}
        </div>
      </div>
    </section>
  )
}
