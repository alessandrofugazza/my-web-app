import type { TopicWorkspaceCounts } from './topicWorkspaceCounts'

const icons = [
  { key: 'subtopics', label: 'Subtopics to learn', path: 'M4 5h3m-3 5h3m-3 5h3M10 5h10M10 10h10M10 15h10' },
  { key: 'learn', label: 'Learn', path: 'M12 5c-2-2-5-2-9-1v14c4-1 7-1 9 1m0-14c2-2 5-2 9-1v14c-4-1-7-1-9 1m0-14v14' },
  { key: 'resources', label: 'Resources', path: 'M6 3h12v18l-6-4-6 4z' },
  { key: 'notepad', label: 'General notepad', path: 'M6 3h12v18H6zM9 7h6M9 11h6M9 15h6' },
] as const

export default function TopicCountIcons({ counts }: { counts: TopicWorkspaceCounts }) {
  return (
    <div className="d-flex flex-wrap gap-3 mt-1 small">
      {icons.map(({ key, label, path }) => (
        <span key={key} className={`d-inline-flex align-items-center gap-1${counts[key] === 0 ? ' opacity-50' : ''}`}
          role="img" aria-label={`${label}: ${counts[key]}`} title={`${label}: ${counts[key]}`}>
          <svg aria-hidden="true" width="16" height="16" viewBox="0 0 24 24" fill="none"
            stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
            <path d={path} />
          </svg>
          <span aria-hidden="true">{counts[key]}</span>
        </span>
      ))}
    </div>
  )
}
