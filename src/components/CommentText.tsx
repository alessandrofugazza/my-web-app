import { commentParts } from './commentLinks'

export default function CommentText({ text }: { text: string }) {
  return <>{commentParts(text).map((part, index) => part.href
    ? <a key={index} href={part.href} target="_blank" rel="noopener noreferrer">{part.text}</a>
    : part.text)}</>
}
