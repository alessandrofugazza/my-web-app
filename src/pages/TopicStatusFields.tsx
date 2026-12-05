import Form from 'react-bootstrap/Form'
import CommentInput from '../components/CommentInput'

export default function TopicStatusFields({ idPrefix, relevance, onHold, holdComment, disabled, onRelevanceChange, onHoldChange, onCommentChange }: {
  idPrefix: string
  relevance: number | null
  onHold: boolean
  holdComment: string
  disabled: boolean
  onRelevanceChange: (value: number | null) => void
  onHoldChange: (value: boolean) => void
  onCommentChange: (value: string) => void
}) {
  return (
    <>
      <Form.Group controlId={`${idPrefix}-relevance`} className="mt-3">
        <Form.Label>Relevance (optional)</Form.Label>
        <Form.Select value={relevance ?? ''} disabled={disabled}
          onChange={(event) => onRelevanceChange(event.target.value ? Number(event.target.value) : null)}>
          <option value="">Not set</option>
          {[1, 2, 3, 4, 5].map((rating) => <option key={rating} value={rating}>{rating}</option>)}
        </Form.Select>
      </Form.Group>
      <Form.Check id={`${idPrefix}-on-hold`} type="switch" className="mt-3" label="On hold"
        checked={onHold} disabled={disabled} onChange={(event) => onHoldChange(event.target.checked)} />
      <Form.Group controlId={`${idPrefix}-hold-comment`} className="mt-2">
        <Form.Label>Reason for hold (optional)</Form.Label>
        <CommentInput maxLength={2000} value={holdComment}
          disabled={!onHold || disabled} onChange={onCommentChange} />
        <Form.Text>When off, the comment is kept for later.</Form.Text>
      </Form.Group>
    </>
  )
}
