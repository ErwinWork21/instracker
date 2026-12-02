-- =============================================
-- Migration: Add Coder Program, 12-Lesson Subscriptions & Coder Levels
-- Safe & idempotent to run in Supabase SQL Editor on existing data
-- =============================================

-- 1. Students: allow 'Coder' program and add coder_level column
ALTER TABLE students DROP CONSTRAINT IF EXISTS students_program_check;
ALTER TABLE students ADD CONSTRAINT students_program_check
  CHECK (program IN ('Kinder', 'Junior', 'Coder'));

ALTER TABLE students ADD COLUMN IF NOT EXISTS coder_level TEXT;
ALTER TABLE students DROP CONSTRAINT IF EXISTS students_coder_level_check;
ALTER TABLE students ADD CONSTRAINT students_coder_level_check
  CHECK (
    coder_level IS NULL OR coder_level IN (
      'Basic 1', 'Basic 2',
      'Intermediate 1', 'Intermediate 2',
      'Advance 1', 'Advance 2', 'Advance 3'
    )
  );

-- 2. Terms: support Subscription 1..N, total_lessons (10 or 12), and coder_level snapshot
ALTER TABLE terms DROP CONSTRAINT IF EXISTS terms_term_number_check;
ALTER TABLE terms ADD CONSTRAINT terms_term_number_check
  CHECK (
    term_number IN ('Foundation', 'Foundation 1', 'Foundation 2', 'Term 1', 'Term 2', 'Term 3', 'Term 4')
    OR term_number ~ '^Subscription [1-9][0-9]*$'
  );

ALTER TABLE terms ADD COLUMN IF NOT EXISTS total_lessons INT NOT NULL DEFAULT 10;
ALTER TABLE terms DROP CONSTRAINT IF EXISTS terms_total_lessons_check;
ALTER TABLE terms ADD CONSTRAINT terms_total_lessons_check
  CHECK (total_lessons IN (10, 12));

ALTER TABLE terms ADD COLUMN IF NOT EXISTS coder_level TEXT;
ALTER TABLE terms DROP CONSTRAINT IF EXISTS terms_coder_level_check;
ALTER TABLE terms ADD CONSTRAINT terms_coder_level_check
  CHECK (
    coder_level IS NULL OR coder_level IN (
      'Basic 1', 'Basic 2',
      'Intermediate 1', 'Intermediate 2',
      'Advance 1', 'Advance 2', 'Advance 3'
    )
  );

-- 3. Lessons: expand lesson_number from 1..10 to 1..12
ALTER TABLE lessons DROP CONSTRAINT IF EXISTS lessons_lesson_number_check;
ALTER TABLE lessons ADD CONSTRAINT lessons_lesson_number_check
  CHECK (lesson_number BETWEEN 1 AND 12);

-- 4. Indexes for performance
CREATE INDEX IF NOT EXISTS idx_students_program ON students(program);
CREATE INDEX IF NOT EXISTS idx_students_coder_level ON students(coder_level) WHERE coder_level IS NOT NULL;
CREATE INDEX IF NOT EXISTS idx_terms_student_id ON terms(student_id);
CREATE INDEX IF NOT EXISTS idx_lessons_term_id ON lessons(term_id);
