export interface SiteMapNode {
  label: string
  href?: string
  children?: SiteMapNode[]
}

export const siteMap: SiteMapNode[] = [
  { label: 'Home', href: '/', children: [{ label: 'Dailies' }, { label: 'Weeklies' }] },
  { label: 'Search', href: '/search' },
  {
    label: 'Settings', href: '/settings',
    children: [{ label: 'Dailies' }, { label: 'To do weekly' }, { label: 'Review weekly' }],
  },
  {
    label: 'Background Music', href: '/bg-music',
    children: [{ label: 'Currently playing' }, { label: 'Tracks' }],
  },
  {
    label: 'Progress', href: '/progress',
    children: [
      { label: 'Book progress' },
      { label: "Today's progress" },
      { label: 'Comparison vs yesterday' },
      { label: 'Estimated time to finish' },
      { label: 'Edit reading details' },
    ],
  },
  {
    label: 'To-do', href: '/todo',
    children: [
      {
        label: 'Ongoing tasks', href: '/todo?list=regular',
        children: [
          { label: 'Add a task' },
          { label: 'Remaining tasks' },
          { label: 'Tasks', children: [{ label: 'To do and in progress' }, { label: 'Done' }, { label: 'Subtasks' }] },
        ],
      },
      {
        label: 'Daily tasks', href: '/todo?list=daily',
        children: [
          { label: 'Add a task' },
          { label: 'Remaining tasks' },
          { label: 'Tasks', children: [{ label: 'To do and in progress' }, { label: 'Done' }, { label: 'Subtasks' }] },
        ],
      },
    ],
  },
  {
    label: 'Note Keeping', href: '/note-keeping',
    children: [
      {
        label: 'Topics', href: '/note-keeping?section=topics',
        children: [
          { label: 'Subtopics to learn' },
          { label: 'Learn' },
          { label: 'Resources' },
          { label: 'Less important resources' },
          { label: 'Things to check out' },
          { label: 'General notepad' },
        ],
      },
      { label: 'Notes buffer', href: '/note-keeping?section=buffer' },
      { label: 'Lists', href: '/note-keeping?section=lists' },
      {
        label: 'Projects', href: '/note-keeping?section=projects',
        children: [
          { label: 'Ideas' },
          { label: 'Features to implement' },
          { label: 'Improvements to be made' },
          { label: 'Things to check' },
          { label: 'Things to polish' },
          { label: 'Questions' },
        ],
      },
    ],
  },
  {
    label: 'Life', href: '/life',
    children: [
      {
        label: 'To do', href: '/life?section=effort',
        children: [
          { label: 'Effort', href: '/life?section=effort' },
          { label: 'Menial', href: '/life?section=menial' },
          { label: 'No hurry', href: '/life?section=no+hurry' },
          { label: 'Priorities', href: '/life?section=priorities' },
          { label: 'Unsorted', href: '/life?section=unsorted' },
        ],
      },
      { label: 'Decisions', href: '/life?section=decisions' },
      { label: 'Ideas', href: '/life?section=ideas', children: [{ label: 'Idea tags' }] },
      { label: 'Back of my mind', href: '/life?section=back-of-my-mind' },
      { label: 'Keep in mind', href: '/life?section=keep-in-mind' },
      { label: 'Think through', href: '/life?section=think-through' },
      { label: 'Explore', href: '/life?section=explore' },
      { label: 'Follow up', href: '/life?section=follow-up' },
      { label: 'Try again', href: '/life?section=try-again' },
      { label: 'Proposals', href: '/life?section=proposals' },
      { label: 'Training', href: '/life?section=training' },
      { label: 'Practical projects', href: '/life?section=practical-projects' },
      { label: 'Protocols', href: '/life?section=protocols' },
      { label: 'Things to check out', href: '/life?section=check-out' },
    ],
  },
  {
    label: 'Books', href: '/books',
    children: [{ label: 'Sources' }, { label: 'Genres' }, { label: 'Add a book' }, { label: 'Your books' }],
  },
  {
    label: 'Warehouse', href: '/warehouse',
    children: [
      { label: 'Container types' },
      { label: 'Manage locations', children: [{ label: 'Buildings' }, { label: 'Rooms' }, { label: 'Containers' }] },
      { label: 'Add item' },
      { label: 'Inventory' },
    ],
  },
  {
    label: 'Recovery', href: '/smoking-recovery',
    children: [
      { label: 'Smoking', children: [{ label: 'Smoke-free time' }, { label: 'Next milestone' }, { label: 'Milestones reached' }] },
      { label: 'Alcohol', children: [{ label: 'Alcohol-free time' }, { label: 'Next milestone' }, { label: 'Milestones reached' }] },
    ],
  },
  {
    label: 'Extension Data', href: '/extension-data',
    children: [{ label: 'Pages' }, { label: 'Page notes' }, { label: 'Reading locations' }],
  },
  { label: 'Site map', href: '/site-map' },
]
