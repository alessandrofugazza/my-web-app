import { useEffect, useState } from 'react'
import Alert from 'react-bootstrap/Alert'
import Button from 'react-bootstrap/Button'
import Modal from 'react-bootstrap/Modal'
import Spinner from 'react-bootstrap/Spinner'
import { supabase } from '../supabase'
import { parseTopicDeletionSummary } from './topicDeletion'
import type { TopicDeletionSummary } from './topicDeletion'

export default function TopicDeleteModal({ topicId, source, detach, onCancel, onDeleted }: {
  topicId: string
  source: 'windows' | 'website'
  detach: boolean
  onCancel: () => void
  onDeleted: () => void
}) {
  const [summary, setSummary] = useState<TopicDeletionSummary | null>(null)
  const [error, setError] = useState<string | null>(null)
  const [deleting, setDeleting] = useState(false)

  useEffect(() => {
    let active = true
    async function load() {
      const { data, error } = await supabase.rpc(
        source === 'windows' ? 'website_windows_topic_deletion_summary' : 'website_topic_deletion_summary', { p_topic_id: topicId })
      if (!active) return
      if (error) setError(`Could not check topic contents: ${error.message}`)
      else {
        try { setSummary(parseTopicDeletionSummary(data)) }
        catch (reason) { setError(reason instanceof Error ? reason.message : 'Could not read the topic contents.') }
      }
    }
    void load()
    return () => { active = false }
  }, [topicId, source])

  async function remove() {
    if (!summary || deleting) return
    setDeleting(true)
    setError(null)
    const operation = detach ? 'website_detach_windows_topic'
      : source === 'windows' ? 'website_delete_windows_topic' : 'website_delete_note_topic'
    const { error } = await supabase.rpc(operation, {
      p_topic_id: topicId, p_fingerprint: summary.fingerprint,
    })
    if (error) {
      setError(`Could not ${detach ? 'remove the Windows association' : 'delete topic'}: ${error.message}`)
      setSummary(null)
      setDeleting(false)
    } else onDeleted()
  }

  const otherSections = summary && Object.entries(summary.sections).filter(([section]) =>
    !['learn', 'sources', 'less_relevant_sources', 'resource_origins', 'check_out'].includes(section))
  return (
    <Modal show onHide={() => { if (!deleting) onCancel() }} aria-labelledby="delete-topic-title" centered>
      <Modal.Header closeButton={!deleting}><Modal.Title id="delete-topic-title">{detach ? 'Remove Windows association' : 'Delete topic'}</Modal.Title></Modal.Header>
      <Modal.Body>
        {!summary && !error && <Spinner animation="border" role="status"><span className="visually-hidden">Checking topic contents...</span></Spinner>}
        {summary && (
          <>
            {detach ? (
              <>
                <p className="text-break">Remove the Windows association for <strong>{summary.name}</strong>?</p>
                <p>The website topic and its workspace will be kept. Windows notes, saved tabs and study history in the cloud will be deleted. Other updated Windows apps will ask to remove their local copies when loading cloud data.</p>
                <p>Only continue if this topic should no longer exist in the Windows app.</p>
              </>
            ) : (
              <>
                <p className="text-break">Permanently delete <strong>{summary.name}</strong> and its saved contents?</p>
                {source === 'windows' && <p>This also deletes its Windows notes, saved tabs, and study history. Update the Windows app on every computer, then load cloud data before saving.</p>}
              </>
            )}
            <ul>
              <li>Subtopics to learn: {summary.subtopics}</li>
              <li>Learn: {summary.sections.learn ?? 0}</li>
              <li>Resources: {summary.sections.sources ?? 0}</li>
              <li>Less important resources: {summary.sections.less_relevant_sources ?? 0}</li>
              <li>Resource sources: {summary.sections.resource_origins ?? 0}</li>
              <li>Things to check out: {summary.sections.check_out ?? 0}</li>
              {otherSections?.map(([section, count]) => <li key={section}>{section}: {count}</li>)}
              <li>General notepad: {summary.notepad ? 'Contains text' : 'Empty'}</li>
              <li>Category: {summary.category ? 'Assigned' : 'None'}</li>
              <li>Tags: {summary.tags}</li>
              <li>Relevance or hold details: {summary.status ? 'Set' : 'None'}</li>
            </ul>
            <p className="mb-0">{detach ? 'The website contents listed above will be kept.' : 'This cannot be undone.'} {summary.buffer} associated {summary.buffer === 1 ? 'note' : 'notes'} in the shared buffer will be kept.</p>
          </>
        )}
        {error && <Alert variant="danger" className="mt-3 mb-0" role="alert">{error} Close and try again.</Alert>}
      </Modal.Body>
      <Modal.Footer>
        <Button variant="outline-secondary" disabled={deleting} onClick={onCancel} autoFocus>Cancel</Button>
        <Button variant="danger" disabled={!summary || deleting} onClick={() => void remove()}>
          {deleting ? (detach ? 'Removing...' : 'Deleting...') : (detach ? 'Remove Windows association' : 'Delete topic')}
        </Button>
      </Modal.Footer>
    </Modal>
  )
}
