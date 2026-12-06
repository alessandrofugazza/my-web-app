import { useEffect, useState } from 'react'
import type { FormEvent } from 'react'
import Alert from 'react-bootstrap/Alert'
import Button from 'react-bootstrap/Button'
import Card from 'react-bootstrap/Card'
import Form from 'react-bootstrap/Form'
import ListGroup from 'react-bootstrap/ListGroup'
import Spinner from 'react-bootstrap/Spinner'
import CommentInput from '../components/CommentInput'
import CommentText from '../components/CommentText'
import ConfirmDeleteModal from '../components/ConfirmDeleteModal'
import { supabase } from '../supabase'

interface Protocol {
  id: string
  title: string
  comment: string | null
  created_at: string
}

interface ProtocolRule {
  id: string
  protocol_id: string
  rule: string
  created_at: string
}

const protocolColumns = 'id, title, comment, created_at'
const ruleColumns = 'id, protocol_id, rule, created_at'

async function loadRows<T>(table: 'note_protocols' | 'note_protocol_rules', columns: string, userId: string) {
  const rows: T[] = []
  while (true) {
    const { data, error, count } = await supabase.from(table)
      .select(columns, { count: 'exact' }).eq('user_id', userId)
      .order('created_at', { ascending: true }).order('id', { ascending: true })
      .range(rows.length, rows.length + 999).overrideTypes<T[], { merge: false }>()
    if (error || count === null || (data.length === 0 && rows.length < count)) {
      return { rows: null, error: error?.message ?? 'Could not retrieve all protocol data.' }
    }
    rows.push(...data)
    if (rows.length >= count) return { rows, error: null }
  }
}

export default function NoteProtocols({ userId, onDirtyChange, onBusyChange, onSuccess, onStatusChange }: {
  userId: string
  onDirtyChange: (dirty: boolean) => void
  onBusyChange: (busy: boolean) => void
  onSuccess: (message: string) => void
  onStatusChange: (count: number | null, hasError: boolean) => void
}) {
  const [protocols, setProtocols] = useState<Protocol[]>([])
  const [rules, setRules] = useState<ProtocolRule[]>([])
  const [loading, setLoading] = useState(true)
  const [loadError, setLoadError] = useState<string | null>(null)
  const [error, setError] = useState<string | null>(null)
  const [saving, setSaving] = useState(false)
  const [title, setTitle] = useState('')
  const [comment, setComment] = useState('')
  const [editingProtocol, setEditingProtocol] = useState<Protocol | null>(null)
  const [editTitle, setEditTitle] = useState('')
  const [editComment, setEditComment] = useState('')
  const [addingRuleTo, setAddingRuleTo] = useState<string | null>(null)
  const [ruleDraft, setRuleDraft] = useState('')
  const [editingRule, setEditingRule] = useState<ProtocolRule | null>(null)
  const [editRule, setEditRule] = useState('')
  const [pendingDelete, setPendingDelete] = useState<
    { type: 'protocol'; row: Protocol } | { type: 'rule'; row: ProtocolRule } | null
  >(null)

  const dirty = title.length > 0 || comment.length > 0
    || (!!editingProtocol && (editTitle !== editingProtocol.title || editComment !== (editingProtocol.comment ?? '')))
    || (addingRuleTo !== null && ruleDraft.length > 0)
    || (!!editingRule && editRule !== editingRule.rule)

  useEffect(() => { onDirtyChange(dirty) }, [dirty, onDirtyChange])
  useEffect(() => { onBusyChange(saving) }, [saving, onBusyChange])

  useEffect(() => {
    let active = true
    async function load() {
      const [protocolResult, ruleResult] = await Promise.all([
        loadRows<Protocol>('note_protocols', protocolColumns, userId),
        loadRows<ProtocolRule>('note_protocol_rules', ruleColumns, userId),
      ])
      if (!active) return
      if (protocolResult.rows === null || ruleResult.rows === null) {
        setLoadError(`Could not load protocols: ${protocolResult.error ?? ruleResult.error}`)
      } else if (ruleResult.rows.some((rule) => !protocolResult.rows.some((protocol) => protocol.id === rule.protocol_id))) {
        setLoadError('Protocols changed while loading. Reload the page to try again.')
      } else {
        setProtocols(protocolResult.rows)
        setRules(ruleResult.rows)
        setLoadError(null)
      }
      setLoading(false)
    }
    void load()
    return () => { active = false }
  }, [userId])

  useEffect(() => { onStatusChange(loading || loadError ? null : protocols.length, !!loadError) },
    [loading, loadError, protocols.length, onStatusChange])

  async function addProtocol(event: FormEvent) {
    event.preventDefault()
    const trimmedTitle = title.trim()
    if (!trimmedTitle) { setError('Enter a protocol title.'); return }
    setSaving(true)
    setError(null)
    const { data, error: saveError } = await supabase.from('note_protocols')
      .insert({ user_id: userId, title: trimmedTitle, comment: comment.trim() || null })
      .select(protocolColumns).single().overrideTypes<Protocol, { merge: false }>()
    if (saveError) setError(`Could not add protocol: ${saveError.message}`)
    else {
      setProtocols((current) => [...current, data])
      setTitle('')
      setComment('')
      onSuccess('Protocol added.')
    }
    setSaving(false)
  }

  async function saveProtocol(event: FormEvent) {
    event.preventDefault()
    if (!editingProtocol) return
    const trimmedTitle = editTitle.trim()
    if (!trimmedTitle) { setError('Enter a protocol title.'); return }
    setSaving(true)
    setError(null)
    const { data, error: saveError } = await supabase.from('note_protocols')
      .update({ title: trimmedTitle, comment: editComment.trim() || null })
      .eq('id', editingProtocol.id).eq('user_id', userId).select(protocolColumns)
      .maybeSingle().overrideTypes<Protocol | null, { merge: false }>()
    if (saveError) setError(`Could not save protocol: ${saveError.message}`)
    else if (!data) setError('This protocol changed or was removed elsewhere. Reload the page before trying again.')
    else {
      setProtocols((current) => current.map((protocol) => protocol.id === data.id ? data : protocol))
      setEditingProtocol(null)
      onSuccess('Protocol saved.')
    }
    setSaving(false)
  }

  async function addRule(event: FormEvent, protocolId: string) {
    event.preventDefault()
    const trimmedRule = ruleDraft.trim()
    if (!trimmedRule) { setError('Enter a rule.'); return }
    setSaving(true)
    setError(null)
    const { data, error: saveError } = await supabase.from('note_protocol_rules')
      .insert({ user_id: userId, protocol_id: protocolId, rule: trimmedRule })
      .select(ruleColumns).single().overrideTypes<ProtocolRule, { merge: false }>()
    if (saveError) setError(`Could not add rule: ${saveError.message}`)
    else {
      setRules((current) => [...current, data])
      setRuleDraft('')
      setAddingRuleTo(null)
      onSuccess('Rule added.')
    }
    setSaving(false)
  }

  async function saveRule(event: FormEvent) {
    event.preventDefault()
    if (!editingRule) return
    const trimmedRule = editRule.trim()
    if (!trimmedRule) { setError('Enter a rule.'); return }
    setSaving(true)
    setError(null)
    const { data, error: saveError } = await supabase.from('note_protocol_rules')
      .update({ rule: trimmedRule }).eq('id', editingRule.id).eq('user_id', userId)
      .select(ruleColumns).maybeSingle().overrideTypes<ProtocolRule | null, { merge: false }>()
    if (saveError) setError(`Could not save rule: ${saveError.message}`)
    else if (!data) setError('This rule changed or was removed elsewhere. Reload the page before trying again.')
    else {
      setRules((current) => current.map((rule) => rule.id === data.id ? data : rule))
      setEditingRule(null)
      onSuccess('Rule saved.')
    }
    setSaving(false)
  }

  async function deleteEntry() {
    if (!pendingDelete) return
    setSaving(true)
    setError(null)
    const table = pendingDelete.type === 'protocol' ? 'note_protocols' : 'note_protocol_rules'
    const id = pendingDelete.row.id
    const { data, error: deleteError } = await supabase.from(table).delete()
      .eq('id', id).eq('user_id', userId).select('id').maybeSingle()
    if (deleteError) setError(`Could not delete ${pendingDelete.type}: ${deleteError.message}`)
    else if (!data) setError(`This ${pendingDelete.type} changed or was removed elsewhere. Reload the page before trying again.`)
    else if (pendingDelete.type === 'protocol') {
      setProtocols((current) => current.filter((protocol) => protocol.id !== id))
      setRules((current) => current.filter((rule) => rule.protocol_id !== id))
      if (addingRuleTo === id) { setAddingRuleTo(null); setRuleDraft('') }
      setPendingDelete(null)
      onSuccess('Protocol deleted.')
    } else {
      setRules((current) => current.filter((rule) => rule.id !== id))
      setPendingDelete(null)
      onSuccess('Rule deleted.')
    }
    setSaving(false)
  }

  return (
    <Card className="shadow-sm border-secondary mb-4">
      <Card.Header><h2 className="h5 mb-0">Protocols</h2></Card.Header>
      {loading && <Card.Body><Spinner animation="border" size="sm" role="status"><span className="visually-hidden">Loading protocols...</span></Spinner></Card.Body>}
      {loadError && <Card.Body><Alert variant="danger" className="mb-0">{loadError} Reload the page to try again.</Alert></Card.Body>}
      {!loading && !loadError && (
        <Card.Body>
          {error && !pendingDelete && <Alert variant="danger" dismissible onClose={() => setError(null)}>{error}</Alert>}
          <Form onSubmit={(event) => void addProtocol(event)} className="mb-4">
            <Form.Group controlId="new-protocol-title" className="mb-2">
              <Form.Label>New protocol</Form.Label>
              <Form.Control value={title} maxLength={200} disabled={saving}
                onChange={(event) => setTitle(event.target.value)} placeholder="Protocol title" required />
            </Form.Group>
            <Form.Group controlId="new-protocol-comment" className="mb-2">
              <Form.Label>Comment <span className="text-secondary">(optional)</span></Form.Label>
              <CommentInput value={comment} maxLength={2000} disabled={saving}
                onChange={setComment} aria-label="Protocol comment" />
            </Form.Group>
            <Button type="submit" disabled={saving}>Add protocol</Button>
          </Form>
          {protocols.length === 0 ? <p className="text-secondary mb-0">No protocols yet.</p> : (
            <div className="d-flex flex-column gap-3">
              {protocols.map((protocol) => {
                const protocolRules = rules.filter((rule) => rule.protocol_id === protocol.id)
                return (
                  <Card key={protocol.id} className="border-secondary">
                    <Card.Header className="d-flex flex-wrap justify-content-between align-items-center gap-2">
                      <div>
                        <h3 className="h5 mb-0">{protocol.title}</h3>
                        <span className="small text-secondary">
                          {protocolRules.length} {protocolRules.length === 1 ? 'rule' : 'rules'}
                        </span>
                      </div>
                      <div className="d-flex gap-2">
                        <Button size="sm" variant="outline-primary" disabled={saving || editingProtocol !== null || editingRule !== null}
                          onClick={() => {
                            setError(null)
                            setEditingProtocol(protocol)
                            setEditTitle(protocol.title)
                            setEditComment(protocol.comment ?? '')
                          }}>Edit protocol</Button>
                        <Button size="sm" variant="outline-danger" disabled={saving || editingProtocol !== null || editingRule !== null}
                          onClick={() => { setError(null); setPendingDelete({ type: 'protocol', row: protocol }) }}>
                          Delete protocol
                        </Button>
                      </div>
                    </Card.Header>
                    <Card.Body>
                      {editingProtocol?.id === protocol.id ? (
                        <Form onSubmit={(event) => void saveProtocol(event)} className="mb-3">
                          <Form.Group controlId={`edit-protocol-title-${protocol.id}`} className="mb-2">
                            <Form.Label>Protocol title</Form.Label>
                            <Form.Control value={editTitle} maxLength={200} disabled={saving}
                              onChange={(event) => setEditTitle(event.target.value)} required />
                          </Form.Group>
                          <Form.Group controlId={`edit-protocol-comment-${protocol.id}`} className="mb-2">
                            <Form.Label>Comment <span className="text-secondary">(optional)</span></Form.Label>
                            <CommentInput value={editComment} maxLength={2000} disabled={saving}
                              onChange={setEditComment} aria-label="Protocol comment" />
                          </Form.Group>
                          <div className="d-flex gap-2">
                            <Button size="sm" type="submit" disabled={saving}>Save protocol</Button>
                            <Button size="sm" type="button" variant="outline-secondary" disabled={saving}
                              onClick={() => setEditingProtocol(null)}>Cancel</Button>
                          </div>
                        </Form>
                      ) : protocol.comment && (
                        <div className="mb-3 text-break" style={{ whiteSpace: 'pre-wrap' }}>
                          <CommentText text={protocol.comment} />
                        </div>
                      )}
                      {protocolRules.length === 0 ? <p className="text-secondary">No rules yet.</p> : (
                        <ListGroup as="ol" numbered className="mb-3">
                          {protocolRules.map((rule) => (
                            <ListGroup.Item as="li" key={rule.id}>
                              {editingRule?.id === rule.id ? (
                                <Form onSubmit={(event) => void saveRule(event)}>
                                  <Form.Group controlId={`edit-protocol-rule-${rule.id}`} className="mb-2">
                                    <Form.Label>Rule</Form.Label>
                                    <Form.Control as="textarea" rows={2} maxLength={1000} value={editRule} disabled={saving}
                                      onChange={(event) => setEditRule(event.target.value)} required />
                                  </Form.Group>
                                  <div className="d-flex gap-2">
                                    <Button size="sm" type="submit" disabled={saving}>Save rule</Button>
                                    <Button size="sm" type="button" variant="outline-secondary" disabled={saving}
                                      onClick={() => setEditingRule(null)}>Cancel</Button>
                                  </div>
                                </Form>
                              ) : (
                                <div className="d-flex flex-wrap justify-content-between align-items-start gap-2">
                                  <div className="text-break" style={{ whiteSpace: 'pre-wrap' }}><CommentText text={rule.rule} /></div>
                                  <div className="d-flex gap-2">
                                    <Button size="sm" variant="outline-primary" disabled={saving || editingProtocol !== null || editingRule !== null}
                                      onClick={() => { setError(null); setEditingRule(rule); setEditRule(rule.rule) }}>Edit</Button>
                                    <Button size="sm" variant="outline-danger" disabled={saving || editingProtocol !== null || editingRule !== null}
                                      onClick={() => { setError(null); setPendingDelete({ type: 'rule', row: rule }) }}>Delete</Button>
                                  </div>
                                </div>
                              )}
                            </ListGroup.Item>
                          ))}
                        </ListGroup>
                      )}
                      {addingRuleTo === protocol.id ? (
                        <Form onSubmit={(event) => void addRule(event, protocol.id)}>
                          <Form.Group controlId={`new-protocol-rule-${protocol.id}`} className="mb-2">
                            <Form.Label>New rule</Form.Label>
                            <Form.Control as="textarea" rows={2} maxLength={1000} value={ruleDraft} disabled={saving}
                              onChange={(event) => setRuleDraft(event.target.value)} required />
                          </Form.Group>
                          <div className="d-flex gap-2">
                            <Button size="sm" type="submit" disabled={saving}>Add rule</Button>
                            <Button size="sm" type="button" variant="outline-secondary" disabled={saving}
                              onClick={() => { setAddingRuleTo(null); setRuleDraft('') }}>Cancel</Button>
                          </div>
                        </Form>
                      ) : (
                        <Button size="sm" variant="outline-primary" disabled={saving || editingProtocol !== null || editingRule !== null || addingRuleTo !== null}
                          onClick={() => { setError(null); setAddingRuleTo(protocol.id); setRuleDraft('') }}>Add rule</Button>
                      )}
                    </Card.Body>
                  </Card>
                )
              })}
            </div>
          )}
        </Card.Body>
      )}
      <ConfirmDeleteModal show={pendingDelete !== null}
        message={pendingDelete?.type === 'protocol'
          ? `Delete "${pendingDelete.row.title}" and all its rules permanently?`
          : `Delete "${pendingDelete?.row.rule ?? 'this rule'}" permanently?`}
        error={error} busy={saving} onCancel={() => { setPendingDelete(null); setError(null) }} onConfirm={() => void deleteEntry()} />
    </Card>
  )
}
