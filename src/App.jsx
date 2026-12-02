import { useState, useEffect, useCallback } from 'react'
import { supabase } from './supabase'
import {
  countAttendance,
  shouldShowVideoEditingAlert,
  getCycleConfig,
  isCoderProgram,
  getCoderLevelTier,
} from './utils'
import { SUBSCRIPTION_OPTIONS } from './config'
import Dashboard from './components/Dashboard'
import StudentModal from './components/StudentModal'
import AddStudentModal from './components/AddStudentModal'
import { Toaster } from 'react-hot-toast'

export default function App() {
  const [students, setStudents] = useState([])
  const [loading, setLoading] = useState(true)
  const [selectedStudent, setSelectedStudent] = useState(null)
  const [showAddStudent, setShowAddStudent] = useState(false)

  // Filter state
  const [search, setSearch] = useState('')
  const [filterProgram, setFilterProgram] = useState('')
  const [filterCoderLevel, setFilterCoderLevel] = useState('')
  const [filterTerm, setFilterTerm] = useState('')
  const [filterStatus, setFilterStatus] = useState('')
  const [filterProgressUpdate, setFilterProgressUpdate] = useState('')
  const [filterVideo, setFilterVideo] = useState('')
  const [quickFilter, setQuickFilter] = useState('all')
  const [modalInitialTab, setModalInitialTab] = useState('Lessons')

  const handleResetFilters = () => {
    setSearch('')
    setFilterProgram('')
    setFilterCoderLevel('')
    setFilterTerm('')
    setFilterStatus('')
    setFilterProgressUpdate('')
    setFilterVideo('')
    setQuickFilter('all')
  }

  const handleOpenStudent = (student, tab = 'Lessons') => {
    setSelectedStudent(student)
    setModalInitialTab(tab)
  }

  const loadStudents = useCallback(async () => {
    setLoading(true)
    try {
      const { data, error } = await supabase
        .from('students')
        .select(`
          *,
          terms!terms_student_id_fkey (
            *,
            lessons ( * ),
            progress_updates ( * ),
            video_editing ( * )
          )
        `)
        .order('name')

      if (error) throw error
      setStudents(data || [])
    } catch (err) {
      console.error('Error loading students:', err)
    } finally {
      setLoading(false)
    }
  }, [])

  useEffect(() => { loadStudents() }, [loadStudents])

  // Compute derived info for each student
  const enrichedStudents = students.map(student => {
    const activeTerm = student.terms?.find(t => t.id === student.active_term_id)
    const lessons = activeTerm?.lessons || []
    const attendanceCount = countAttendance(lessons)
    const cycleConfig = getCycleConfig(student.program, activeTerm)
    const finalLesson = lessons.find(l => l.lesson_number === cycleConfig.finalLessonNumber)
    const progressUpdate = activeTerm?.progress_updates?.[0]
    const videoEditing = activeTerm?.video_editing?.[0]

    const hasProgressAlert = attendanceCount >= cycleConfig.progressThreshold && progressUpdate?.status !== 'Completed'
    const hasVideoAlert = shouldShowVideoEditingAlert(finalLesson?.attendance_at) && videoEditing?.status !== 'Completed'

    return {
      ...student,
      activeTerm,
      lessons,
      attendanceCount,
      cycleConfig,
      finalLesson,
      progressUpdate,
      videoEditing,
      hasProgressAlert,
      hasVideoAlert,
    }
  })

  // Collect all Subscription names dynamically (default + any existing higher subscriptions)
  const subscriptionSet = new Set(SUBSCRIPTION_OPTIONS)
  enrichedStudents.forEach(s => {
    if (s.activeTerm?.term_number?.startsWith('Subscription ')) {
      subscriptionSet.add(s.activeTerm.term_number)
    }
  })
  const subscriptionOptions = Array.from(subscriptionSet).sort((a, b) => {
    const numA = parseInt(a.replace('Subscription ', ''), 10) || 0
    const numB = parseInt(b.replace('Subscription ', ''), 10) || 0
    return numA - numB
  })

  // Apply filters
  const filtered = enrichedStudents.filter(s => {
    if (search && !s.name.toLowerCase().includes(search.toLowerCase())) return false
    if (filterProgram && s.program !== filterProgram) return false
    if (filterCoderLevel) {
      if (!isCoderProgram(s.program)) return false
      if (filterCoderLevel.startsWith('tier:')) {
        const tier = filterCoderLevel.replace('tier:', '')
        if (getCoderLevelTier(s.coder_level) !== tier) return false
      } else if (s.coder_level !== filterCoderLevel) {
        return false
      }
    }
    if (filterTerm && s.activeTerm?.term_number !== filterTerm) return false
    if (filterStatus && s.activeTerm?.status !== filterStatus) return false

    // Quick filters from monitor pills
    if (quickFilter === 'progress_alert' && !s.hasProgressAlert) return false
    if (quickFilter === 'video_alert' && !s.hasVideoAlert) return false
    if (quickFilter === 'any_alert' && !s.hasProgressAlert && !s.hasVideoAlert) return false
    if (quickFilter === 'no_alert' && (s.hasProgressAlert || s.hasVideoAlert)) return false

    // Separated filter: Update Progress
    if (filterProgressUpdate === 'alert' && !s.hasProgressAlert) return false
    if (filterProgressUpdate === 'completed' && s.progressUpdate?.status !== 'Completed') return false

    // Separated filter: Video Progress
    if (filterVideo === 'alert' && !s.hasVideoAlert) return false
    if (filterVideo === 'completed' && s.videoEditing?.status !== 'Completed') return false

    return true
  })

  return (
    <div className="app">
      <Toaster
        position="top-right"
        toastOptions={{
          style: {
            background: '#181c35',
            color: '#e8eaf6',
            border: '1px solid #2a2f52',
            fontFamily: 'Inter, sans-serif',
          },
        }}
      />

      <header className="header">
        <div className="header-logo">
          <div className="logo-icon">📚</div>
          <h1>Student Tracker</h1>
        </div>
        <div className="header-actions">
          <button className="btn btn-primary" onClick={() => setShowAddStudent(true)}>
            + Add Student
          </button>
        </div>
      </header>

      <main className="main">
        <Dashboard
          students={filtered}
          allStudents={enrichedStudents}
          loading={loading}
          search={search}
          setSearch={setSearch}
          filterProgram={filterProgram}
          setFilterProgram={setFilterProgram}
          filterCoderLevel={filterCoderLevel}
          setFilterCoderLevel={setFilterCoderLevel}
          filterTerm={filterTerm}
          setFilterTerm={setFilterTerm}
          subscriptionOptions={subscriptionOptions}
          filterStatus={filterStatus}
          setFilterStatus={setFilterStatus}
          filterProgressUpdate={filterProgressUpdate}
          setFilterProgressUpdate={setFilterProgressUpdate}
          filterVideo={filterVideo}
          setFilterVideo={setFilterVideo}
          quickFilter={quickFilter}
          setQuickFilter={setQuickFilter}
          onResetFilters={handleResetFilters}
          onSelectStudent={handleOpenStudent}
        />
      </main>

      {selectedStudent && (
        <StudentModal
          student={selectedStudent}
          initialTab={modalInitialTab}
          onClose={() => setSelectedStudent(null)}
          onRefresh={() => {
            loadStudents()
            setSelectedStudent(null)
          }}
          onRefreshKeepOpen={async () => {
            await loadStudents()
          }}
        />
      )}

      {showAddStudent && (
        <AddStudentModal
          onClose={() => setShowAddStudent(false)}
          onSaved={() => {
            setShowAddStudent(false)
            loadStudents()
          }}
        />
      )}
    </div>
  )
}
