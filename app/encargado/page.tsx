import { redirect } from 'next/navigation'
import { cookies } from 'next/headers'
import { resolveEncargadoAccess } from './guard'
import { EncargadoPanel } from './EncargadoPanel'

export default async function EncargadoPage() {
  const token = cookies().get('caj_session')?.value
  const access = await resolveEncargadoAccess(token)
  if (!access.ok) redirect(access.redirectTo)
  return <EncargadoPanel />
}
