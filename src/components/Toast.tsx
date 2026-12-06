import { CheckIcon, WarningIcon } from './icons'

export interface ToastMessage {
  id: number
  kind: 'ok' | 'error'
  text: string
}

export function Toast({ toast }: { toast: ToastMessage | null }) {
  if (!toast) return null
  return (
    <div className="toast-wrap" role="status" aria-live="polite">
      <div className={`toast${toast.kind === 'error' ? ' is-error' : ''}`} key={toast.id}>
        {toast.kind === 'error' ? <WarningIcon size={15} /> : <CheckIcon size={15} />}
        <span>{toast.text}</span>
      </div>
    </div>
  )
}
