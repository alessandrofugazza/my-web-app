import { commentParts } from './commentLinks'

export default function CommentText({ text }: { text: string }) {
  return <>{commentParts(text).map((part, index) => part.href
    ? <a key={index} href={part.href} target="_blank" rel="noopener noreferrer">{part.text}</a>
    : part.text)}</>
}

export function CommentBlock({ text, label = 'Comment' }: { text: string; label?: string }) {
  return (
    <div className="entry-comment my-2">
      <div className="small text-secondary mb-1">{label}</div>
      <div className="entry-comment-content"><CommentText text={text} /></div>
    </div>
  )
}
