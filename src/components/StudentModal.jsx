import { useState, useEffect, useCallback } from 'react'
import { supabase } from '../supabase'
import {
  shouldShowVideoEditingAlert,
  countAttendance,
  getCycleConfig,
  getCoderLevelTagClass,
  getNextSubscriptionName,
} from '../utils'
import { TERM_OPTIONS, CODER_LEVEL_GROUPS, CODER_LEVELS } from '../config'
import LessonsTab from './LessonsTab'
import ProgressTab from './ProgressTab'
import VideoTab from './VideoTab'
import NotesTab from './NotesTab'
import toast from 'react-hot-toast'

const TABS = ['Lessons', 'Progress Update', 'Video Editing', "Teacher's Notes"]

export default function StudentModal({ student: initialStudent, onClose, onRefresh, onRefreshKeepOpen, initialTab = 'Lessons' }) {
  const [tab, setTab] = useState(initialTab)
  const [student, setStudent] = useState(initialStudent)

  useEffect(() => {
    if (initialTab) setTab(initialTab)
  }, [initialTab])
  const [terms, setTerms] = useState([])
  const [selectedTermId, setSelectedTermId] = useState(initialStudent.active_term_id)
  const [termData, setTermData] = useState(null)
  const [loading, setLoading] = useState(true)
  const [addingTerm, setAddingTerm] = useState(false)
  const [updatingLevel, setUpdatingLevel] = useState(false)
  const [deleting, setDeleting] = useState(false)

  const loadStudentData = useCallback(async () => {
    setLoading(true)
    try {
      const { data: studentFresh } = await supabase
        .from('students')
        .select('*')
        .eq('id', initialStudent.id)
        .single()
      if (studentFresh) setStudent(studentFresh)

      const { data: termsData } = await supabase
        .from('terms')
        .select('*')
        .eq('student_id', initialStudent.id)
        .order('created_at')
      setTerms(termsData || [])

      const termId = selectedTermId || studentFresh?.active_term_id
      if (termId) {
        const { data: term } = await supabase
          .from('terms')
          .select(`
            *,
            lessons ( * ),
            progress_updates ( * ),
            video_editing ( * )
          `)
          .eq('id', termId)
          .single()
        setTermData(term)
      }
    } catch (err) {
      console.error(err)
    } finally {
      setLoading(false)
    }
  }, [initialStudent.id, selectedTermId])

  useEffect(() => { loadStudentData() }, [loadStudentData])

  const handleTermChange = (termId) => {
    setSelectedTermId(termId)
  }

  const cycleConfig = getCycleConfig(student.program, termData)
  const { isCoder, cycleLabel, totalLessons, progressThreshold, lockedLessons, finalLessonNumber } = cycleConfig
  const currentCoderLevel = student.coder_level || termData?.coder_level || CODER_LEVELS[0]

  const refreshAll = async () => {
    await loadStudentData()
    if (onRefreshKeepOpen) await onRefreshKeepOpen()
  }

  const handleAddTerm = async () => {
    let nextTerm = null
    let nextTotalLessons = 10
    let nextCoderLevel = null

    if (isCoder) {
      nextTerm = getNextSubscriptionName(terms)
      nextTotalLessons = 12
      nextCoderLevel = currentCoderLevel
    } else {
      // Find next term based on the last/current term
      const usedTerms = terms.map(t => t.term_number)

      // Check the latest term created (or current active/selected term)
      const lastTerm = terms[terms.length - 1]?.term_number || termData?.term_number

      if (lastTerm) {
        const currentIndex = TERM_OPTIONS.indexOf(lastTerm)
        if (currentIndex !== -1 && currentIndex + 1 < TERM_OPTIONS.length) {
          // Try the subsequent term in the sequence
          const candidate = TERM_OPTIONS[currentIndex + 1]
          if (!usedTerms.includes(candidate)) {
            nextTerm = candidate
          }
        }
      }

      // Fallback: next term in TERM_OPTIONS that is not used yet after the highest used index
      if (!nextTerm) {
        const highestUsedIndex = Math.max(...usedTerms.map(t => TERM_OPTIONS.indexOf(t)))
        if (highestUsedIndex >= 0 && highestUsedIndex + 1 < TERM_OPTIONS.length) {
          nextTerm = TERM_OPTIONS[highestUsedIndex + 1]
        }
      }

      // Final fallback: any unused term
      if (!nextTerm) {
        nextTerm = TERM_OPTIONS.find(t => !usedTerms.includes(t))
      }

      if (!nextTerm) { toast.error('All terms already created'); return }
    }

    setAddingTerm(true)
    try {
      const { data: newTerm, error: termErr } = await supabase
        .from('terms')
        .insert({
          student_id: student.id,
          term_number: nextTerm,
          total_lessons: nextTotalLessons,
          coder_level: nextCoderLevel,
          status: 'On Progress',
        })
        .select()
        .single()
      if (termErr) throw termErr

      const lessons = Array.from({ length: nextTotalLessons }, (_, i) => ({
        term_id: newTerm.id,
        lesson_number: i + 1,
        attendance: false,
      }))
      const { error: lessonsErr } = await supabase.from('lessons').insert(lessons)
      if (lessonsErr) throw lessonsErr

      await supabase.from('progress_updates').insert({ student_id: student.id, term_id: newTerm.id, status: 'On Progress' })
      await supabase.from('video_editing').insert({ student_id: student.id, term_id: newTerm.id, status: 'On Progress' })

      // Set new term/subscription as active
      await supabase.from('students').update({ active_term_id: newTerm.id }).eq('id', student.id)

      toast.success(`${nextTerm} created and set as active!`)
      setSelectedTermId(newTerm.id)
      await refreshAll()
    } catch (err) {
      toast.error(`Error creating ${cycleLabel.toLowerCase()}: ` + err.message)
    } finally {
      setAddingTerm(false)
    }
  }

  const handleSetActiveTerm = async (termId) => {
    try {
      await supabase.from('students').update({ active_term_id: termId }).eq('id', student.id)
      toast.success(`Active ${cycleLabel.toLowerCase()} updated`)
      await refreshAll()
    } catch (err) {
      toast.error('Error: ' + err.message)
    }
  }

  const handleCoderLevelChange = async (newLevel) => {
    if (!newLevel || newLevel === currentCoderLevel) return
    setUpdatingLevel(true)
    try {
      const { error: studentErr } = await supabase
        .from('students')
        .update({ coder_level: newLevel })
        .eq('id', student.id)
      if (studentErr) throw studentErr

      if (termData?.id) {
        const { error: termErr } = await supabase
          .from('terms')
          .update({ coder_level: newLevel })
          .eq('id', termData.id)
        if (termErr) throw termErr
      }

      toast.success(`Coder level updated to ${newLevel}`)
      await refreshAll()
    } catch (err) {
      toast.error('Error updating level: ' + err.message)
    } finally {
      setUpdatingLevel(false)
    }
  }

  const handleDeleteStudent = async () => {
    if (!window.confirm(`Are you sure you want to delete ${student.name}? This will permanently delete all their terms, lessons, and records.`)) return
    
    setDeleting(true)
    try {
      const { error } = await supabase.from('students').delete().eq('id', student.id)
      if (error) throw error
      toast.success(`${student.name} deleted successfully!`)
      onRefresh()
    } catch (err) {
      console.error(err)
      toast.error('Error deleting student: ' + err.message)
      setDeleting(false)
    }
  }

  const lessons = termData?.lessons?.sort((a, b) => a.lesson_number - b.lesson_number) || []
  const attendanceCount = countAttendance(lessons)
  const progressUpdate = termData?.progress_updates?.[0]
  const videoEditing = termData?.video_editing?.[0]
  const finalLesson = lessons.find(l => l.lesson_number === finalLessonNumber)
  const showVideoAlert = shouldShowVideoEditingAlert(finalLesson?.attendance_at)

  return (
    <div className="modal-overlay" onClick={e => e.target === e.currentTarget && onClose()}>
      <div className="modal modal-wide">
        {/* Header */}
        <div className="modal-header">
          <div style={{ display: 'flex', flexDirection: 'column', gap: 6 }}>
            <span className="modal-title">{student.name}</span>
            <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap', alignItems: 'center' }}>
              <span className={`tag ${isCoder ? 'tag-coder-program' : 'tag-accent'}`}>{student.program}</span>
              {isCoder && (
                <select
                  className={`tag-level-select ${getCoderLevelTagClass(currentCoderLevel)}`}
                  value={currentCoderLevel}
                  onChange={e => handleCoderLevelChange(e.target.value)}
                  disabled={updatingLevel}
                  title="Ubah Level Coder"
                >
                  {CODER_LEVEL_GROUPS.map(g => (
                    <optgroup key={g.group} label={g.group}>
                      {g.levels.map(lvl => (
                        <option key={lvl} value={lvl}>{lvl}</option>
                      ))}
                    </optgroup>
                  ))}
                </select>
              )}
              {termData && (
                <span className="tag" style={{ color: 'var(--text-secondary)' }}>
                  {termData.term_number}
                </span>
              )}
              {termData?.status === 'Graduate' && (
                <span className="tag tag-graduate">🎓 Graduate</span>
              )}
              {termData?.status === 'Completed' && (
                <span className="tag tag-completed">✓ Completed</span>
              )}
            </div>
          </div>
          <div style={{ display: 'flex', gap: 8, alignItems: 'center' }}>
            <button 
              className="btn btn-sm btn-ghost" 
              style={{ color: '#ef4444' }} 
              onClick={handleDeleteStudent} 
              disabled={deleting}
            >
              {deleting ? 'Deleting…' : 'Delete Student'}
            </button>
            <button className="btn btn-ghost btn-icon" onClick={onClose}>✕</button>
          </div>
        </div>

        {/* Term / Subscription selector */}
        <div style={{ padding: '12px 24px', borderBottom: '1px solid var(--border)', display: 'flex', gap: 8, flexWrap: 'wrap', alignItems: 'center' }}>
          <span className="form-label" style={{ marginRight: 4 }}>{cycleLabel}:</span>
          {terms.map(t => (
            <button
              key={t.id}
              className={`btn btn-sm ${selectedTermId === t.id ? 'btn-primary' : 'btn-secondary'}`}
              onClick={() => handleTermChange(t.id)}
            >
              {t.term_number}
              {student.active_term_id === t.id && <span style={{ fontSize: '0.7rem', opacity: 0.8 }}> (active)</span>}
            </button>
          ))}
          {selectedTermId !== student.active_term_id && (
            <button className="btn btn-sm btn-success" onClick={() => handleSetActiveTerm(selectedTermId)}>
              Set as Active
            </button>
          )}
          <button className="btn btn-sm btn-ghost" onClick={handleAddTerm} disabled={addingTerm}>
            {addingTerm ? '…' : `+ New ${cycleLabel}`}
          </button>
        </div>

        {/* Attendance summary */}
        {!loading && termData && (
          <div style={{ padding: '12px 24px', borderBottom: '1px solid var(--border)', display: 'flex', gap: 24, flexWrap: 'wrap', alignItems: 'center' }}>
            <div className="stat-item">
              <span className="stat-label">Attendance</span>
              <span className="stat-value" style={{ color: attendanceCount >= progressThreshold ? 'var(--success)' : 'var(--text-primary)' }}>
                {attendanceCount} / {totalLessons}
              </span>
            </div>
            <div className="stat-item">
              <span className="stat-label">{cycleLabel} Status</span>
              <span
                className="stat-value"
                style={{
                  color:
                    termData.status === 'Graduate'
                      ? '#c084fc'
                      : termData.status === 'Completed'
                      ? 'var(--success)'
                      : 'var(--warning)',
                  fontWeight: termData.status === 'Graduate' ? 700 : 600,
                }}
              >
                {termData.status === 'Graduate'
                  ? '🎓 Graduate'
                  : termData.status === 'Completed'
                  ? '✓ Completed'
                  : termData.status}
              </span>
            </div>
            {attendanceCount >= progressThreshold && progressUpdate?.status !== 'Completed' && (
              <div className="alert-badge alert-badge-warning">⚠ Progress Update Required</div>
            )}
            {showVideoAlert && videoEditing?.status !== 'Completed' && (
              <div className="alert-badge alert-badge-info">🎬 Video Editing Required</div>
            )}
          </div>
        )}

        {/* Tabs */}
        <div className="tabs" style={{ margin: '0 24px', paddingTop: 4 }}>
          {TABS.map(t => (
            <button key={t} className={`tab-btn ${tab === t ? 'active' : ''}`} onClick={() => setTab(t)}>
              {t}
            </button>
          ))}
        </div>

        {/* Tab content */}
        <div style={{ padding: '0 24px 24px' }}>
          {loading ? (
            <div className="loading"><div className="spinner" /><span>Loading…</span></div>
          ) : !termData ? (
            <div className="empty-state">
              <div className="empty-state-icon">📋</div>
              <p>No term data available</p>
            </div>
          ) : (
            <>
              {tab === 'Lessons' && (
                <LessonsTab
                  lessons={lessons}
                  attendanceCount={attendanceCount}
                  termId={termData.id}
                  cycleConfig={cycleConfig}
                  onRefresh={refreshAll}
                />
              )}
              {tab === 'Progress Update' && (
                <ProgressTab
                  progressUpdate={progressUpdate}
                  attendanceCount={attendanceCount}
                  studentId={student.id}
                  termId={termData.id}
                  termData={termData}
                  cycleConfig={cycleConfig}
                  onRefresh={refreshAll}
                />
              )}
              {tab === 'Video Editing' && (
                <VideoTab
                  videoEditing={videoEditing}
                  finalLesson={finalLesson}
                  showAlert={showVideoAlert}
                  studentId={student.id}
                  termId={termData.id}
                  termData={termData}
                  cycleConfig={cycleConfig}
                  onRefresh={refreshAll}
                />
              )}
              {tab === "Teacher's Notes" && (
                <NotesTab
                  studentId={student.id}
                  termId={termData.id}
                  activeTermId={student.active_term_id}
                  terms={terms}
                  lessons={lessons}
                  cycleLabel={cycleLabel}
                />
              )}
            </>
          )}
        </div>
      </div>
    </div>
  )
}
