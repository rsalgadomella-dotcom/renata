import { PrismaClient } from '@prisma/client'
import consultorios from './data/consultorios.json'

const prisma = new PrismaClient()

async function main() {
  await prisma.documento.deleteMany()
  await prisma.postulacion.deleteMany()
  await prisma.cupoConsultorio.deleteMany()
  await prisma.consultorio.deleteMany()
  await prisma.postulante.deleteMany()
  await prisma.usuario.deleteMany()

  for (const c of consultorios as Array<{
    nombre: string
    region: string
    comuna: string
    direccion: string
    horario: string
    contacto: string
  }>) {
    await prisma.consultorio.create({ data: c })
  }

  // Postulante de demostración (rol POSTULANTE por defecto).
  await prisma.usuario.create({
    data: { rut: '11111111-1', nombre: 'Postulante de Prueba', rol: 'POSTULANTE' },
  })

  // Whitelist de encargados: SOLO estos RUTs obtienen rol ENCARGADO. El login
  // nunca crea encargados; deriva el rol de estas filas pre-registradas.
  const encargados = [{ rut: '22222222-2', nombre: 'Encargado de Prueba' }]
  for (const e of encargados) {
    await prisma.usuario.create({ data: { rut: e.rut, nombre: e.nombre, rol: 'ENCARGADO' } })
  }

  console.log(`Sembrados ${consultorios.length} consultorios.`)
}

main()
  .catch((e) => {
    console.error(e)
    process.exit(1)
  })
  .finally(async () => {
    await prisma.$disconnect()
  })
