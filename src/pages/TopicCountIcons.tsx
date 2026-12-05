import type { TopicWorkspaceCounts } from './topicWorkspaceCounts'

const icons = [
  { key: 'subtopics', label: 'Subtopics to learn', path: 'M4 5h3m-3 5h3m-3 5h3M10 5h10M10 10h10M10 15h10' },
  { key: 'learn', label: 'Learn', path: 'M12 5c-2-2-5-2-9-1v14c4-1 7-1 9 1m0-14c2-2 5-2 9-1v14c-4-1-7-1-9 1m0-14v14' },
  { key: 'resources', label: 'Resources', path: 'M6 3h12v18l-6-4-6 4z' },
  { key: 'check_out', label: 'Things to check out', path: 'M11 19a8 8 0 1 1 0-16 8 8 0 0 1 0 16z M17 17l4 4' },
  { key: 'notepad', label: 'General notepad', path: 'M6 3h12v18H6zM9 7h6M9 11h6M9 15h6' },
] as const

export function TopicSectionNavigation() {
  const sections = [
    { key: 'details', label: 'Topic details', path: 'M4 7h10m4 0h2M4 17h2m4 0h10M14 4v6M10 14v6' },
    ...icons,
  ]

  function navigate(key: string) {
    const target = document.getElementById(`topic-subsection-${key}`) ?? document.getElementById('topic-workspace')
    if (!target) {
      console.error(`Topic subsection target not found: ${key}`)
      return
    }
    target.focus({ preventScroll: true })
    target.scrollIntoView({ block: 'start' })
  }

  return (
    <nav aria-label="Topic subsection navigation" className="d-flex flex-wrap align-items-center gap-2 mt-3">
      <span className="small text-secondary">Jump to:</span>
      {sections.map(({ key, label, path }) => (
        <button key={key} type="button" className="btn btn-sm btn-outline-secondary"
          aria-label={`Go to ${label}`} title={`Go to ${label}`} onClick={() => navigate(key)}>
          <svg aria-hidden="true" width="20" height="20" viewBox="0 0 24 24" fill="none"
            stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
            <path d={path} />
          </svg>
        </button>
      ))}
    </nav>
  )
}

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
