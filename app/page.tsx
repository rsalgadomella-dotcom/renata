import Link from 'next/link'
import { Header } from '@/components/portal/Header'
import { Hero } from '@/components/portal/Hero'
import { GuiaPractica } from '@/components/portal/GuiaPractica'
import { ComoFunciona } from '@/components/portal/ComoFunciona'
import { Footer } from '@/components/portal/Footer'

export default function Page() {
  return (
    <main>
      <Header />
      <Hero />
      <GuiaPractica />
      <ComoFunciona />
      <section className="px-6 py-12 text-center">
        <Link
          href="/login"
          className="inline-block bg-caj-navy text-white font-sans rounded px-8 py-3 text-lg"
        >
          Ingresar con ClaveÚnica
        </Link>
      </section>
      <Footer />
    </main>
  )
}
