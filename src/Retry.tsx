import { t } from './i18n.ts'

export function Retry({ onClick }: { onClick: () => void }) {
  return <button className="btn" onClick={onClick}>{t.retry}</button>
}

export function PageStatus({ busy, failed, retry }: { busy: boolean; failed: boolean; retry: () => void }) {
  if (busy) return <p role="status">{t.loading}</p>
  return failed ? <div role="alert"><p>{t.failedTitle}</p><Retry onClick={retry} /></div> : null
}
