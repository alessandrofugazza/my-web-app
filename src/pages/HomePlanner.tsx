import { useEffect, useState } from 'react'
import Alert from 'react-bootstrap/Alert'
import Button from 'react-bootstrap/Button'
import Card from 'react-bootstrap/Card'
import Spinner from 'react-bootstrap/Spinner'
import { Link } from 'react-router-dom'
import { supabase } from '../supabase'
import DailyChecklist from './DailyChecklist'
import WeeklyChecklist from './WeeklyChecklist'
import { parsePlannerState } from './plannerPreferences'
import type { PlannerState } from './plannerPreferences'
import { addDays, localDate } from './weeklyPlan'

export default function HomePlanner({ userId }: { userId: string }) {
  const [today, setToday] = useState(() => localDate(new Date()))
  const [version, setVersion] = useState(0)
  const [loadedKey, setLoadedKey] = useState<string | null>(null)
  const [state, setState] = useState<PlannerState | null>(null)
  const [loadError, setLoadError] = useState<string | null>(null)
  const [saveError, setSaveError] = useState<string | null>(null)
  const [shifting, setShifting] = useState(false)
  const [weeklyBusy, setWeeklyBusy] = useState(false)
  const [dailyBusy, setDailyBusy] = useState(false)
  const loadKey = `${today}:${version}`
  const loading = loadedKey !== loadKey

  useEffect(() => {
    function refresh() {
      if (shifting || weeklyBusy || dailyBusy) return
      setToday(localDate(new Date()))
      setVersion((current) => current + 1)
    }
    const timer = window.setInterval(() => setToday(localDate(new Date())), 60_000)
    window.addEventListener('focus', refresh)
    return () => {
      window.clearInterval(timer)
      window.removeEventListener('focus', refresh)
    }
  }, [shifting, weeklyBusy, dailyBusy])

  useEffect(() => {
    let active = true
    async function load() {
      try {
        const { data, error } = await supabase.rpc('website_planner_state', { p_today: today })
        if (error) throw new Error(error.message)
        const next = parsePlannerState(data, today)
        if (active) { setState(next); setLoadError(null) }
      } catch (error) {
        if (active) setLoadError(error instanceof Error ? error.message : 'Could not load planner settings.')
      }
      if (active) setLoadedKey(loadKey)
    }
    void load()
    return () => { active = false }
  }, [loadKey, today])

  async function shiftDay() {
    if (!state) return
    if (localDate(new Date()) !== today) {
      setToday(localDate(new Date()))
      setSaveError('The date changed. Check the refreshed plan before skipping a day.')
      return
    }
    if (!window.confirm("Skip today's dailies and weekly work? Unfinished weekly work will move forward by one day, keeping priority order. Completed work stays done.")) return
    setShifting(true)
    setSaveError(null)
    try {
      const { data, error } = await supabase.rpc('website_shift_planner_day', {
        p_cycle_start: state.cycle.start, p_today: today,
      })
      if (error) throw new Error(error.message)
      setState(parsePlannerState(data, today))
      setVersion((current) => current + 1)
    } catch (error) {
      setSaveError(`Could not shift the day: ${error instanceof Error ? error.message : 'Unknown error.'}`)
    }
    setShifting(false)
  }

  return (
    <>
      <Card className="mx-auto mt-4 border-secondary" style={{ maxWidth: '40rem' }}>
        <Card.Body>
          <div className="d-flex flex-wrap justify-content-between align-items-center gap-2 mb-2">
            <h2 className="h5 mb-0">Your plan</h2>
            <Link to="/settings" className="btn btn-sm btn-outline-secondary">Planner settings</Link>
          </div>
          <p className="small text-secondary">
            Skipping today pauses dailies without doubling tomorrow and extends the weekly cycle by one day.
            Weekly actions take precedence over reviews; higher-ranked unfinished groups get earlier workdays.
          </p>
          {state && !loading && !loadError && <p className="small">
            Current cycle: {state.cycle.start} to {state.cycle.end}. Next cycle starts {addDays(state.cycle.end, 1)}.
          </p>}
          <div className="d-flex flex-wrap gap-2">
            <Button size="sm" variant="outline-primary"
              disabled={loading || shifting || weeklyBusy || dailyBusy || !state || !!loadError || state.skippedToday}
              onClick={() => void shiftDay()}>
              {shifting ? 'Shifting...' : state?.skippedToday ? 'Today is skipped' : 'Skip today and shift one day'}
            </Button>
            <Button size="sm" variant="outline-secondary" disabled={loading || shifting || weeklyBusy || dailyBusy}
              onClick={() => setVersion((current) => current + 1)}>Refresh planner</Button>
          </div>
          {saveError && <Alert variant="danger" className="mt-3 mb-0">{saveError}</Alert>}
          {loadError && <Alert variant="danger" className="mt-3 mb-0">
            Could not load the planner: {loadError} Apply the planner settings and cycles migration if needed, then refresh.
          </Alert>}
          {loading && <Spinner className="mt-3" animation="border" size="sm" role="status">
            <span className="visually-hidden">Loading planner...</span>
          </Spinner>}
        </Card.Body>
      </Card>
      {!loading && !loadError && state && <>
        <DailyChecklist key={`daily:${loadKey}`} userId={userId} today={today} cycleStart={state.cycle.start}
          order={state.settings.daily} skipped={state.skippedToday} blocked={shifting} onBusyChange={setDailyBusy} />
        <WeeklyChecklist key={`weekly:${loadKey}`} userId={userId} today={today}
          cycleStart={state.cycle.start} cycleEnd={state.cycle.end} skipped={state.skippedToday}
          settings={state.settings} blocked={shifting} onBusyChange={setWeeklyBusy} />
      </>}
    </>
  )
}
