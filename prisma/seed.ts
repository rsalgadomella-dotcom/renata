import { PrismaClient } from '@prisma/client'
import consultorios from './data/consultorios.json'

const prisma = new PrismaClient()

async function main() {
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

  await prisma.usuario.create({
    data: { rut: '11111111-1', nombre: 'Postulante de Prueba', rol: 'POSTULANTE' },
  })
  await prisma.usuario.create({
    data: { rut: '22222222-2', nombre: 'Encargado de Prueba', rol: 'ENCARGADO' },
  })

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
