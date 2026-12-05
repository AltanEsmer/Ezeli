import { t } from './i18n.ts'

export function Retry({ onClick }: { onClick: () => void }) {
  return <button className="btn" onClick={onClick}>{t.retry}</button>
}

export function ListFailure({ retry }: { retry: () => void }) {
  return (
    <section className="tl-note" role="alert">
      <h2>{t.failedTitle}</h2>
      <p>{t.failedBody}</p>
      <Retry onClick={retry} />
    </section>
  )
}

export function PageStatus({ busy, failed, retry }: { busy: boolean; failed: boolean; retry: () => void }) {
  if (busy) return <p role="status">{t.loading}</p>
  return failed ? <div role="alert"><p>{t.failedTitle}</p><Retry onClick={retry} /></div> : null
}
