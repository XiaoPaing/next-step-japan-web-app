import { Outlet, ScrollRestoration } from 'react-router'

import { Footer } from './Footer'
import { Header } from './Header'
import { SkipLink } from './SkipLink'
import { VerifyEmailBanner } from './VerifyEmailBanner'

/** Frame for every public page: header on top, footer at the bottom, page in between. */
export function RootLayout() {
  return (
    <div className="flex min-h-dvh flex-col">
      <SkipLink />
      <Header />
      <VerifyEmailBanner />
      {/* tabIndex -1: the skip link can move keyboard focus here */}
      <main id="main" tabIndex={-1} className="flex-1 outline-none">
        <Outlet />
      </main>
      <Footer />
      <ScrollRestoration />
    </div>
  )
}
