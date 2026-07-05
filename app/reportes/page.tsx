import { redirect } from 'next/navigation'
import { cookies } from 'next/headers'
import { resolveEncargadoAccess } from '@/app/encargado/guard'
import { ReportesDashboard } from './ReportesDashboard'

export default async function ReportesPage() {
  const token = cookies().get('caj_session')?.value
  const access = await resolveEncargadoAccess(token)
  if (!access.ok) redirect(access.redirectTo)
  return <ReportesDashboard />
}
