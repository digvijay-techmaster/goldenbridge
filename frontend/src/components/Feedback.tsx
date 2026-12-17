type LoadingStateProps = {
  message: string
}

type RetryStateProps = {
  message: string
  onRetry: () => void
  busy?: boolean
}

export function LoadingState({ message }: LoadingStateProps) {
  return (
    <div className="feedback-loading" role="status" aria-live="polite">
      <span className="feedback-spinner" aria-hidden="true" />
      <span>{message}</span>
    </div>
  )
}

export function RetryState({ message, onRetry, busy = false }: RetryStateProps) {
  return (
    <div className="feedback-error" role="alert">
      <p>{message}</p>
      <button type="button" className="feedback-retry" onClick={onRetry} disabled={busy}>
        {busy ? 'Retrying…' : 'Try again'}
      </button>
    </div>
  )
}
