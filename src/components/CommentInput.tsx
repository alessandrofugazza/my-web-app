import { useState } from 'react'
import Form from 'react-bootstrap/Form'
import Alert from 'react-bootstrap/Alert'
import CommentText from './CommentText'
import { commentParts, linkedClipboardText } from './commentLinks'

export default function CommentInput({ value, onChange, disabled, maxLength, rows = 2, id, placeholder, 'aria-label': ariaLabel }: {
  value: string
  onChange: (value: string) => void
  disabled?: boolean
  maxLength?: number
  rows?: number
  id?: string
  placeholder?: string
  'aria-label'?: string
}) {
  const [pasteError, setPasteError] = useState<string | null>(null)
  return (
    <>
      <Form.Control as="textarea" id={id} aria-label={ariaLabel} rows={rows} value={value} disabled={disabled}
        maxLength={maxLength} placeholder={placeholder}
        onChange={(event) => { setPasteError(null); onChange(event.target.value) }}
        onPaste={(event) => {
          const html = event.clipboardData.getData('text/html')
          if (!html) return
          const pasted = linkedClipboardText(html)
          if (pasted === null) return
          event.preventDefault()
          const input = event.currentTarget
          if (!(input instanceof HTMLTextAreaElement)) return
          const start = input.selectionStart
          const next = value.slice(0, start) + pasted + value.slice(input.selectionEnd)
          if (maxLength !== undefined && next.length > maxLength) {
            setPasteError(`Pasting with links would exceed the ${maxLength}-character limit. Paste a smaller selection.`)
            return
          }
          setPasteError(null)
          onChange(next)
          requestAnimationFrame(() => input.setSelectionRange(start + pasted.length, start + pasted.length))
        }} />
      {pasteError && <Alert variant="warning" className="mt-2 py-2">{pasteError}</Alert>}
      {commentParts(value).some((part) => part.href) && (
        <div className="small text-break mt-2" style={{ whiteSpace: 'pre-wrap' }}>
          <span className="text-secondary">Link preview: </span><CommentText text={value} />
        </div>
      )}
    </>
  )
}
