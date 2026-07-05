import { redirect } from 'next/navigation'
import { cookies } from 'next/headers'
import { resolvePostulacionAccess } from './guard'
import { PostulacionWizard } from './PostulacionWizard'

export default async function PostulacionPage() {
  const token = cookies().get('caj_session')?.value
  const access = await resolvePostulacionAccess(token)
  if (!access.ok) redirect(access.redirectTo)
  return <PostulacionWizard />
}
