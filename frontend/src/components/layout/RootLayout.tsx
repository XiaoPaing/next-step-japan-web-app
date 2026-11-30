import { Outlet, ScrollRestoration } from 'react-router'

import { Footer } from './Footer'
import { Header } from './Header'
import { VerifyEmailBanner } from './VerifyEmailBanner'

/** Frame for every public page: header on top, footer at the bottom, page in between. */
export function RootLayout() {
  return (
    <div className="flex min-h-dvh flex-col">
      <Header />
      <VerifyEmailBanner />
      <main id="main" className="flex-1">
        <Outlet />
      </main>
      <Footer />
      <ScrollRestoration />
    </div>
  )
}
