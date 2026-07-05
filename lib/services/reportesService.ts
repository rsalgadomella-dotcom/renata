import { prisma } from '@/lib/db/prisma'
import { REGIONES } from '@/lib/regions'

export type KPIs = {
  total: number
  pendientes: number
  aceptadas: number
  rechazadas: number
  enListaEspera: number
  tasaAprobacion: number
}

export async function obtenerKPIs(): Promise<KPIs> {
  const [total, pendientes, aceptadas, rechazadas, enListaEspera] = await Promise.all([
    prisma.postulacion.count(),
    prisma.postulacion.count({ where: { estado: 'PENDIENTE' } }),
    prisma.postulacion.count({ where: { estado: 'ACEPTADO' } }),
    prisma.postulacion.count({ where: { estado: 'RECHAZADO' } }),
    prisma.postulacion.count({ where: { enListaEspera: true } }),
  ])
  const decididas = aceptadas + rechazadas
  const tasaAprobacion = decididas > 0 ? Math.round((aceptadas / decididas) * 100) : 0
  return { total, pendientes, aceptadas, rechazadas, enListaEspera, tasaAprobacion }
}

export async function obtenerVolumenPorRegion(): Promise<{ region: string; total: number }[]> {
  const postulaciones = await prisma.postulacion.findMany({
    select: { cupo: { select: { consultorio: { select: { region: true } } } } },
  })
  const counts = new Map<string, number>(REGIONES.map((r) => [r, 0]))
  for (const p of postulaciones) {
    const region = p.cupo.consultorio.region
    counts.set(region, (counts.get(region) ?? 0) + 1)
  }
  return REGIONES.map((region) => ({ region, total: counts.get(region) ?? 0 }))
}

export async function obtenerVolumenPorMes(): Promise<{ mes: string; total: number }[]> {
  const postulaciones = await prisma.postulacion.findMany({ select: { createdAt: true } })
  const counts = new Map<string, number>()
  for (const p of postulaciones) {
    const mes = p.createdAt.toISOString().slice(0, 7)
    counts.set(mes, (counts.get(mes) ?? 0) + 1)
  }
  return Array.from(counts.entries())
    .sort(([a], [b]) => a.localeCompare(b))
    .map(([mes, total]) => ({ mes, total }))
}
