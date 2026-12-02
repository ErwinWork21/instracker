# Coder Program Implementation Plan — Student Tracker

Dokumen ini berisi rencana implementasi fitur program **Coder** pada aplikasi **Student Tracker** (React + Supabase PostgreSQL), beserta rekomendasi arsitektur dan poin keputusan bisnis yang perlu dikonfirmasi sebelum eksekusi kode.

---

## 1. Ringkasan Kebutuhan (Requirements)

1. **Program Baru: `Coder`**
   - Menambahkan `Coder` ke daftar program selain `Kinder` dan `Junior`.
2. **Sistem Subscription (Bukan Term)**
   - Murid `Coder` tidak menggunakan `Term` (`Foundation 1–2`, `Term 1–4`), melainkan menggunakan **Subscription** (`Subscription 1`, `Subscription 2`, `Subscription 3`, dst.).
   - Setiap Subscription terdiri dari **12 pertemuan** (`Lesson 1` s/d `Lesson 12`), berbeda dengan Kinder/Junior yang menggunakan 10 pertemuan.
3. **Identifikasi Level Coder**
   - Setiap murid `Coder` memiliki identitas level yang jelas dalam 3 kelompok tier:
     - **Basic**: `Basic 1`, `Basic 2`
     - **Intermediate**: `Intermediate 1`, `Intermediate 2`
     - **Advance**: `Advance 1`, `Advance 2`, `Advance 3`
   - Level harus mudah diidentifikasi secara visual (badge berwarna di Card & Modal), dapat dipilih saat tambah murid, dapat di-update ketika murid naik level, dan dapat difilter di Dashboard.

---

## 2. Rekomendasi Arsitektur & Desain

### A. Skema Database: Extend Tabel `terms` vs Membuat Tabel `subscriptions` Baru
* **Rekomendasi: Extend tabel `terms` & `lessons` (Option A — Pragmatis & Aman untuk Data Eksisting)**
  * **Alasan:** Tabel `lessons`, `progress_updates`, `video_editing`, `teacher_notes`, dan kolom `students.active_term_id` seluruhnya sudah terhubung via Foreign Key ke `terms(id)`. Membuat tabel `subscriptions` terpisah akan memaksa duplikasi 4 tabel anak (atau polymorphic FK yang rumit) serta mengubah hampir seluruh query join di aplikasi.
  * **Cara Kerja:**
    * Tabel `terms` tetap menjadi tabel siklus belajar (`cycle`), dengan tambahan kolom:
      * `total_lessons INT NOT NULL DEFAULT 10` (`CHECK (total_lessons IN (10, 12))`)
      * `coder_level TEXT` (opsional snapshot level pada siklus subscription tersebut, lihat poin B).
    * `terms.term_number` diperluas CHECK constraint-nya untuk menerima format `'Subscription <angka>'` (misal: `Subscription 1`, `Subscription 2`, ... tanpa batas maksimal 4 seperti Term).
    * `lessons.lesson_number` diperluas dari `BETWEEN 1 AND 10` menjadi `BETWEEN 1 AND 12`.
    * Di sisi UI/Frontend, seluruh label `"Term"` otomatis ditampilkan sebagai **`"Subscription"`** apabila `student.program === 'Coder'`.

### B. Penyimpanan Level Coder (`Basic 1–2`, `Intermediate 1–2`, `Advance 1–3`)
* **Rekomendasi: Simpan `coder_level` di `students` DAN catat snapshot di `terms` (atau minimal di `students` dengan kontrol edit di Modal)**
  * **Mengapa di `students`?** Agar Dashboard, Filter Level, dan `StudentCard` bisa langsung membaca dan memfilter level terkini murid dengan query sederhana dan cepat.
  * **Mengapa juga di `terms` (opsional tapi disarankan)?** Agar riwayat progres murid tetap akurat, misalnya `Subscription 1` diambil saat murid berada di `Basic 1`, lalu `Subscription 2` naik ke `Basic 2`. Saat membuat Subscription baru, sistem otomatis membawa level terakhir (atau memberi pilihan untuk naik ke level berikutnya).
  * **Visual Coding (Color Tiering):**
    * `Basic 1–2` → Badge Biru / Sky (`Basic`)
    * `Intermediate 1–2` → Badge Amber / Teal (`Intermediate`)
    * `Advance 1–3` → Badge Ungu / Violet (`Advance`)

### C. Aturan 12 Pertemuan, Alert, & Status untuk Coder (Perlu Konfirmasi)
Saat ini banyak logika masih hardcoded untuk **10 pertemuan** (`attendanceCount >= 8`, `lesson_number === 10`, lock Lesson 9 & 10). Berikut rekomendasi penyesuaiannya untuk **12 pertemuan**:

| Fitur / Aturan | Kinder & Junior (10 Pertemuan) | Rekomendasi untuk Coder (12 Pertemuan) | Alternatif |
|---|---|---|---|
| **Jumlah Lesson** | 10 Lesson (`1..10`) | **12 Lesson (`1..12`)** | — |
| **Lock Lesson Terakhir** | Lesson 9 & 10 terkunci sebelum 8 hadir | **Lesson 11 & 12 terkunci sebelum 10 hadir** *(proporsional, sisa 2 pertemuan)* | Tidak ada lock (semua 12 lesson terbuka bebas) |
| **Alert Progress Update** | Muncul saat hadir `>= 8 / 10` | **Muncul saat hadir `>= 10 / 12`** *(sisa 2 pertemuan sebelum subscription habis)* | Muncul di pertemuan ke-8 / ke-9 / nonaktif |
| **Alert Video Editing** | H+1 setelah Lesson 10 selesai | **H+1 setelah Lesson 12 selesai** *(akhir siklus)* | Nonaktif jika Coder tidak wajib Video Editing |
| **Status Siklus** | `On Progress`, `Completed`, `Graduate` (Term 4) | `On Progress`, **`Completed`** *(atau `Graduate` jika selesai `Advance 3`)* | Selalu `Completed` (karena sistem subscription berlanjut) |
| **Penambahan Siklus Baru** | Maksimal 6 item (`Foundation 1` s/d `Term 4`) | **Unlimited** (`Subscription 1`, `Subscription 2`, `Subscription 3`, ...) | — |

---

## 3. Rencana Perubahan Database (Supabase PostgreSQL)

Semua perubahan SQL dibuat **idempoten** agar aman dijalankan pada database produksi yang sudah berisi data murid Kinder & Junior:

1. **Tabel `students`**
   - Update `CHECK` constraint `program`:
     ```sql
     ALTER TABLE students DROP CONSTRAINT IF EXISTS students_program_check;
     ALTER TABLE students ADD CONSTRAINT students_program_check
       CHECK (program IN ('Kinder', 'Junior', 'Coder'));
     ```
   - Tambah kolom `coder_level`:
     ```sql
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
     ```
   - Tambah index untuk performa filter Dashboard:
     ```sql
     CREATE INDEX IF NOT EXISTS idx_students_program ON students(program);
     CREATE INDEX IF NOT EXISTS idx_students_coder_level ON students(coder_level) WHERE coder_level IS NOT NULL;
     ```

2. **Tabel `terms` (Menampung Term & Subscription)**
   - Tambah kolom `total_lessons` & `coder_level`:
     ```sql
     ALTER TABLE terms ADD COLUMN IF NOT EXISTS total_lessons INT NOT NULL DEFAULT 10;
     ALTER TABLE terms DROP CONSTRAINT IF EXISTS terms_total_lessons_check;
     ALTER TABLE terms ADD CONSTRAINT terms_total_lessons_check CHECK (total_lessons IN (10, 12));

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
     ```
   - Perbarui `terms_term_number_check` agar mengizinkan `Subscription <N>`:
     ```sql
     ALTER TABLE terms DROP CONSTRAINT IF EXISTS terms_term_number_check;
     ALTER TABLE terms ADD CONSTRAINT terms_term_number_check
       CHECK (
         term_number IN ('Foundation', 'Foundation 1', 'Foundation 2', 'Term 1', 'Term 2', 'Term 3', 'Term 4')
         OR term_number ~ '^Subscription [1-9][0-9]*$'
       );
     ```
   - Tambah index foreign key `terms(student_id)` bila belum ada:
     ```sql
     CREATE INDEX IF NOT EXISTS idx_terms_student_id ON terms(student_id);
     ```

3. **Tabel `lessons`**
   - Perluas `lesson_number` hingga 12:
     ```sql
     ALTER TABLE lessons DROP CONSTRAINT IF EXISTS lessons_lesson_number_check;
     ALTER TABLE lessons ADD CONSTRAINT lessons_lesson_number_check
       CHECK (lesson_number BETWEEN 1 AND 12);
     ```
   - Tambah index foreign key `lessons(term_id)`:
     ```sql
     CREATE INDEX IF NOT EXISTS idx_lessons_term_id ON lessons(term_id);
     ```

4. **Trigger `sync_term_status()`**
   - Pastikan Subscription (`Subscription %`) tidak otomatis berubah menjadi `Graduate` kecuali disepakati aturan khusus (misal `Advance 3`), default-nya menjadi `Completed` ketika `progress_updates` dan `video_editing` berstatus `Completed`.
   - Update `supabase_schema.sql` sekaligus sediakan script migrasi incremental (`supabase_migration_coder.sql`) agar mudah dijalankan di Supabase SQL Editor.

---

## 4. Rencana Perubahan Frontend (React)

### Step 1 — Konfigurasi & Helper (`src/config.js`, `src/utils.js`)
- **`src/config.js`**:
  - `PROGRAMS = ['Kinder', 'Junior', 'Coder']`
  - `CODER_LEVEL_GROUPS` / `CODER_LEVELS = ['Basic 1', 'Basic 2', 'Intermediate 1', 'Intermediate 2', 'Advance 1', 'Advance 2', 'Advance 3']`
  - Helper/konstanta jumlah lesson & threshold:
    - Kinder/Junior: `totalLessons = 10`, `progressThreshold = 8`, `finalLesson = 10`
    - Coder: `totalLessons = 12`, `progressThreshold = 10`, `finalLesson = 12`
- **`src/utils.js`**:
  - Buat helper seperti:
    - `isCoderProgram(program)` → `program === 'Coder'`
    - `getCycleRules(program, term)` → mengembalikan `{ cycleLabel: 'Subscription' | 'Term', totalLessons: 12 | 10, progressThreshold: 10 | 8, lockThreshold: ..., finalLessonNumber: 12 | 10 }`
    - `getCoderLevelTier(level)` → mengembalikan `'basic' | 'intermediate' | 'advance'` untuk styling badge warna.
    - `getNextSubscriptionName(terms)` → mencari angka subscription tertinggi yang ada (mis. `Subscription 2` → menghasilkan `Subscription 3`).
    - Perbarui `computeTermStatus(termNumber, progressStatus, videoStatus, coderLevel)` agar konsisten dengan aturan status.

### Step 2 — Form Tambah Murid (`src/components/AddStudentModal.jsx`)
- Saat user memilih **Program = `Coder`**:
  - Tampilkan dropdown **Coder Level** dengan grouping `<optgroup>`:
    - Basic: `Basic 1`, `Basic 2`
    - Intermediate: `Intermediate 1`, `Intermediate 2`
    - Advance: `Advance 1`, `Advance 2`, `Advance 3`
  - Label `"Starting Term"` berubah menjadi `"Starting Subscription"`, opsi berisi `Subscription 1`, `Subscription 2`, dst. (atau input nomor subscription awal, default `Subscription 1`).
- Saat `handleSave()`:
  - Insert `students` dengan `program` dan `coder_level` (khusus Coder, `null` untuk Kinder/Junior).
  - Insert `terms` dengan `total_lessons: 12` (untuk Coder) atau `10` (untuk Kinder/Junior), serta `coder_level`.
  - Generate **12 baris `lessons`** untuk Coder (atau 10 untuk Kinder/Junior).
  - Tetap membuat record awal `progress_updates` dan `video_editing`.

### Step 3 — Perhitungan State & Filter Utama (`src/App.jsx`)
- Pada `enrichedStudents`:
  - Gunakan `totalLessons` dan `progressThreshold` dinamis berdasarkan program/term (`12` & `10` untuk Coder, `10` & `8` untuk Kinder/Junior).
  - Cari `finalLesson` (`lesson_number === totalLessons`, yaitu Lesson 12 untuk Coder dan Lesson 10 untuk Kinder/Junior) untuk menghitung `hasVideoAlert`.
- Tambah state filter `filterCoderLevel` (mendukung filter per level spesifik seperti `Basic 1`, maupun per kategori tier seperti `Basic (All)`, `Intermediate (All)`, `Advance (All)`).
- Sesuaikan `filterTerm` agar juga mendukung nilai `Subscription 1`, `Subscription 2`, dst. (atau dinamis dari data subscription yang ada).

### Step 4 — Dashboard, StudentCard, & AlertMonitor (`Dashboard.jsx`, `StudentCard.jsx`, `AlertMonitor.jsx`)
- **`Dashboard.jsx`**:
  - Tambah dropdown filter **Level Coder** (dengan opsi grup `Semua Basic`, `Semua Intermediate`, `Semua Advance`, serta masing-masing level `Basic 1` s/d `Advance 3`).
  - Dropdown filter Term/Siklus menyertakan opsi `Subscription 1, 2, ...` yang muncul di data atau selalu tersedia saat filter Program `Coder` / `Semua`.
  - Sertakan `filterCoderLevel` pada `isFiltered` dan `onResetFilters`.
- **`StudentCard.jsx`**:
  - Tampilkan badge Level Coder (misal `Basic 1`, `Intermediate 2`, `Advance 3`) dengan warna tier yang jelas.
  - Tampilkan `Attendance` sebagai `X / 12` (bukan hardcoded `/ 10`).
  - Tampilkan label `"Subscription Status"` (bukan `"Term Status"`) untuk murid Coder.
- **`AlertMonitor.jsx`**:
  - Tampilkan `Absensi: X / 12` pada item murid Coder.
  - Label teks kriteria diperjelas agar mencakup kedua aturan (`≥ 8/10 untuk Kinder/Junior, ≥ 10/12 untuk Coder`) dan (`Lesson 10 / Lesson 12`).

### Step 5 — Modal Detail Murid & Tabs (`StudentModal.jsx`, `LessonsTab.jsx`, `ProgressTab.jsx`, `VideoTab.jsx`, `NotesTab.jsx`)
- **`StudentModal.jsx`**:
  - Header menampilkan badge Program (`Coder`), **Level Coder** (dengan dropdown/tombol cepat untuk mengubah level murid, misal naik dari `Basic 1` ke `Basic 2`, langsung tersimpan ke Supabase), dan nama Subscription aktif (`Subscription 1`).
  - Label selector `Term:` berubah menjadi `Subscription:` untuk murid Coder.
  - Tombol `+ New Term` berubah menjadi `+ New Subscription`.
  - Fungsi `handleAddTerm` untuk Coder membuat `Subscription {N+1}` secara berurutan tanpa batas (`Subscription 1` → `Subscription 2` → `Subscription 3` ...), membawa `total_lessons: 12` dan `coder_level` saat ini (atau konfirmasi/pilihan level), serta meng-insert **12 lessons**.
  - Attendance summary menampilkan `X / 12` dan label `Subscription Status`.
- **`LessonsTab.jsx`**:
  - Render grid 12 lesson untuk Coder (atau 10 untuk Kinder/Junior).
  - Progress bar dan teks unlock menyesuaikan `totalLessons` (12) dan `lockThreshold` (10, atau tanpa lock sesuai keputusan final).
- **`ProgressTab.jsx`**:
  - Alert & teks batas kehadiran dinamis (`10 / 12` untuk Coder, `8 / 10` untuk Kinder/Junior).
  - Teks aturan status menyesuaikan label `Subscription` untuk Coder.
- **`VideoTab.jsx`**:
  - Mengacu pada `finalLesson` (`Lesson 12` untuk Coder, `Lesson 10` untuk Kinder/Junior) untuk status selesai dan perhitungan alert H+1.
- **`NotesTab.jsx`**:
  - Label dropdown `"Term"` berubah menjadi `"Subscription"` untuk murid Coder.
  - Dropdown Lesson otomatis menampilkan `Lesson 1` s/d `Lesson 12`.

### Step 6 — Styling (`src/style.css`)
- Tambah utility class badge untuk Level Coder:
  - `.tag-coder-basic`
  - `.tag-coder-intermediate`
  - `.tag-coder-advance`
- Pastikan `.lessons-grid` tetap rapi dengan **12 card** (misal 4 kolom × 3 baris di desktop, 3 kolom × 4 baris di tablet, 2 kolom di mobile).

---

## 5. Poin Keputusan yang Perlu Dikonfirmasi User Sebelum Implementasi

Sebelum mulai menulis kode, mohon konfirmasi 4 hal berikut:

1. **Aturan Lock & Alert untuk 12 Pertemuan Coder:**
   - Apakah Lesson 11 & 12 perlu dikunci sebelum 10 kali hadir (proporsional seperti 9 & 10 sebelum 8 kali hadir), atau seluruh 12 lesson terbuka bebas?
   - Apakah **Progress Update Alert** untuk Coder aktif di pertemuan ke-**10** (`>= 10 / 12`), dan **Video Editing Alert** aktif **H+1 setelah Lesson 12**? (Atau apakah Coder tidak memakai Video Editing?)
2. **Perubahan Level (`Basic 1–2`, `Intermediate 1–2`, `Advance 1–3`):**
   - Apakah level bisa diubah langsung di `StudentModal` kapan saja (misal murid naik level atau salah input), serta ikut dipilih saat klik `+ New Subscription`?
3. **Status `Graduate` untuk Coder:**
   - Apakah Subscription selalu berstatus `Completed` saat selesai, atau ada kondisi tertentu untuk status `Graduate` (misal setelah menyelesaikan `Advance 3`)?
4. **Eksekusi Migrasi Database:**
   - Apakah saya perlu menyediakan file SQL migrasi untuk Anda jalankan manual di Supabase SQL Editor, atau ada akses CLI/MCP Supabase yang ingin dipakai?

---

## 6. Checklist Verifikasi (Setelah Implementasi)

- [ ] Jalankan migrasi SQL di Supabase dan pastikan data murid `Kinder` & `Junior` eksisting tetap utuh tanpa error constraint.
- [ ] Tambah murid `Coder` baru (misal level `Basic 1`, `Subscription 1`) → pastikan terbuat 12 lesson (`1..12`), `coder_level` tersimpan, dan tampil di Dashboard dengan badge `Basic 1` & `0 / 12`.
- [ ] Uji filter di Dashboard berdasarkan Program (`Coder`) dan Level (`Basic 1–2`, `Intermediate 1–2`, `Advance 1–3`).
- [ ] Uji modal murid `Coder`: checklist attendance hingga trigger alert, update level murid, tambah catatan (`NotesTab` Lesson 1–12), dan klik `+ New Subscription` → memverifikasi `Subscription 2` terbuat dengan 12 pertemuan.
- [ ] Uji regresi murid `Kinder` & `Junior`: pastikan workflow Term (10 pertemuan, Foundation 1–2, Term 1–4, Graduate di Term 4) tetap berjalan normal.
- [ ] Jalankan `npm run build` dan pastikan tidak ada error build.
