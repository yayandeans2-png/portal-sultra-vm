-- =============================================================================
-- Schema Database Portal Pendataan Pendidikan Provinsi Sulawesi Tenggara (Neon)
-- =============================================================================
-- Catatan:
-- 1. Aplikasi akan otomatis membuat seluruh tabel ini saat koneksi pertama ke Neon.
-- 2. File ini bersifat opsional jika ingin langsung menjalankan skema di Neon SQL Editor.
-- 3. Seluruh perintah bersifat idempoten (IF NOT EXISTS), aman dijalankan berulang.

CREATE TABLE IF NOT EXISTS portal_schools (
  npsn VARCHAR(8) PRIMARY KEY,
  owner_id VARCHAR(128) NOT NULL DEFAULT '',
  identitas JSONB NOT NULL,
  rekap_siswa JSONB NOT NULL,
  gedung JSONB NOT NULL DEFAULT '[]'::jsonb,
  peralatan JSONB NOT NULL DEFAULT '[]'::jsonb,
  usulan JSONB NOT NULL DEFAULT '[]'::jsonb,
  ekskul JSONB NOT NULL DEFAULT '[]'::jsonb,
  nama_operator VARCHAR(140) NOT NULL DEFAULT '',
  wa_operator VARCHAR(40) NOT NULL DEFAULT '',
  password_enabled BOOLEAN NOT NULL DEFAULT FALSE,
  operator_password_hash TEXT NOT NULL DEFAULT '',
  student_count INTEGER NOT NULL DEFAULT 0,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS portal_students (
  npsn VARCHAR(8) NOT NULL REFERENCES portal_schools(npsn) ON DELETE CASCADE,
  id VARCHAR(80) NOT NULL,
  row_index INTEGER NOT NULL DEFAULT 0,
  nisn VARCHAR(30) NOT NULL DEFAULT '',
  nama_siswa VARCHAR(140) NOT NULL DEFAULT '',
  tanggal_lahir VARCHAR(30) NOT NULL DEFAULT '',
  jenis_kelamin VARCHAR(2) NOT NULL DEFAULT 'L',
  kelas VARCHAR(40) NOT NULL DEFAULT 'X',
  status_keluarga VARCHAR(30) NOT NULL DEFAULT 'Mampu',
  status_bantuan VARCHAR(20) NOT NULL DEFAULT 'Tidak',
  PRIMARY KEY (npsn, id)
);

CREATE INDEX IF NOT EXISTS idx_portal_students_npsn_order
  ON portal_students (npsn, row_index);

CREATE INDEX IF NOT EXISTS idx_portal_students_km_bantuan
  ON portal_students (npsn, status_keluarga, status_bantuan)
  WHERE status_keluarga = 'Kurang Mampu' OR status_bantuan IN ('PIP', 'KIP');

CREATE INDEX IF NOT EXISTS idx_portal_students_status
  ON portal_students (status_keluarga, status_bantuan);

CREATE TABLE IF NOT EXISTS portal_operator_auth (
  npsn VARCHAR(8) PRIMARY KEY,
  owner_id VARCHAR(128) NOT NULL DEFAULT '',
  password_hash TEXT NOT NULL,
  is_custom_password BOOLEAN NOT NULL DEFAULT FALSE,
  reset_by_admin BOOLEAN NOT NULL DEFAULT FALSE,
  updated_by_role VARCHAR(20) NOT NULL DEFAULT 'operator',
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS portal_master_schools (
  npsn VARCHAR(12) PRIMARY KEY,
  nama_sekolah VARCHAR(200) NOT NULL,
  jenjang VARCHAR(10) NOT NULL,
  status_sekolah VARCHAR(20) NOT NULL,
  kabupaten_kota VARCHAR(80) NOT NULL,
  updated_by VARCHAR(128) NOT NULL DEFAULT '',
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS portal_settings (
  key VARCHAR(64) PRIMARY KEY,
  value JSONB NOT NULL,
  updated_by VARCHAR(128) NOT NULL DEFAULT '',
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS portal_presence (
  npsn VARCHAR(8) PRIMARY KEY,
  nama_sekolah VARCHAR(200) NOT NULL DEFAULT '',
  jenjang VARCHAR(10) NOT NULL DEFAULT 'SMA',
  kabupaten_kota VARCHAR(80) NOT NULL DEFAULT '',
  activity VARCHAR(20) NOT NULL DEFAULT 'online',
  current_section VARCHAR(60) NOT NULL DEFAULT '',
  session_id VARCHAR(64) NOT NULL DEFAULT '',
  last_active_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_portal_presence_active
  ON portal_presence (activity, last_active_at DESC);

CREATE TABLE IF NOT EXISTS portal_chat_threads (
  thread_id VARCHAR(128) PRIMARY KEY,
  owner_id VARCHAR(128) NOT NULL,
  sender_name VARCHAR(120) NOT NULL,
  npsn VARCHAR(12) NOT NULL DEFAULT '',
  nama_sekolah VARCHAR(200) NOT NULL DEFAULT '',
  last_message VARCHAR(500) NOT NULL DEFAULT '',
  last_sender_role VARCHAR(20) NOT NULL DEFAULT 'operator',
  status VARCHAR(20) NOT NULL DEFAULT 'open',
  unread_by_admin INTEGER NOT NULL DEFAULT 0,
  unread_by_operator INTEGER NOT NULL DEFAULT 0,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_portal_chat_threads_updated
  ON portal_chat_threads (updated_at DESC);

CREATE TABLE IF NOT EXISTS portal_chat_messages (
  id BIGSERIAL PRIMARY KEY,
  thread_id VARCHAR(128) NOT NULL REFERENCES portal_chat_threads(thread_id) ON DELETE CASCADE,
  owner_id VARCHAR(128) NOT NULL,
  sender_uid VARCHAR(128) NOT NULL,
  sender_name VARCHAR(120) NOT NULL,
  sender_role VARCHAR(20) NOT NULL,
  text VARCHAR(1000) NOT NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_portal_chat_messages_thread
  ON portal_chat_messages (thread_id, created_at DESC);

CREATE TABLE IF NOT EXISTS portal_chat_broadcasts (
  id BIGSERIAL PRIMARY KEY,
  sender_uid VARCHAR(128) NOT NULL,
  sender_name VARCHAR(120) NOT NULL,
  target_scope VARCHAR(32) NOT NULL DEFAULT 'all',
  target_kabupaten VARCHAR(80) NOT NULL DEFAULT '',
  target_jenjang VARCHAR(16) NOT NULL DEFAULT '',
  title VARCHAR(160) NOT NULL DEFAULT 'Pesan Broadcast Admin Dinas',
  text VARCHAR(1000) NOT NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_portal_chat_broadcasts_created
  ON portal_chat_broadcasts (created_at DESC);
