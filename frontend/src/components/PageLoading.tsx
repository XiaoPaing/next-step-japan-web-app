/** Shown for a moment while a page's code downloads the first time (lazy routes). */
export function PageLoading() {
  return <div className="min-h-[60vh]" aria-busy="true" data-testid="page-loading" />
}
