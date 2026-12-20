import pg from 'pg';
import {
  extractKoordinatFromAlamat,
  sanitizeKoordinatValue,
} from '../utils/koordinatUtils.ts';

const { Pool } = pg;

export class DbNotConfiguredError extends Error {
  constructor() {
    super(
      'Database PostgreSQL belum terhubung. Silakan tambahkan connection string Neon pada Settings -> Secrets dengan nama NEON_DATABASE_URL (atau DATABASE_URL), lalu muat ulang aplikasi.'
    );
    this.name = 'DbNotConfiguredError';
  }
}

let poolInstance: pg.Pool | null = null;
let cachedConnectionUrl = '';
let schemaReadyPromise: Promise<void> | null = null;

function isNeonConnectionUrl(connectionString: string): boolean {
  try {
    const host = new URL(connectionString).hostname.toLowerCase();
    return host.endsWith('.neon.tech') || host.includes('.neon.');
  } catch {
    return false;
  }
}

function resolveSslOption(connectionString: string): pg.PoolConfig['ssl'] {
  try {
    const parsed = new URL(connectionString);
    const sslMode = (parsed.searchParams.get('sslmode') || '').toLowerCase();
    if (sslMode === 'disable') return false;
    const host = parsed.hostname.toLowerCase();
    if (host === 'localhost' || host === '127.0.0.1' || host === '::1') {
      return false;
    }
    if (sslMode === 'verify-full' || sslMode === 'verify-ca') {
      return { rejectUnauthorized: true };
    }
    return { rejectUnauthorized: false };
  } catch {
    return { rejectUnauthorized: false };
  }
}

function cleanConnectionString(raw: string): string {
  let cleaned = raw.trim();
  cleaned = cleaned.replace(/^[A-Z0-9_]+\s*=\s*/i, '').trim();
  cleaned = cleaned.replace(/^psql\s+/i, '').trim();
  cleaned = cleaned.replace(/^["']+|["']+$/g, '').trim();
  return cleaned;
}

export function resolveDatabaseUrl(): string {
  // Prioritaskan variabel Neon terlebih dahulu agar instance Neon terisolasi penuh
  // dan tidak pernah menyentuh database Supabase milik web hasil kloningan.
  const orderedKeys = [
    'NEON_DATABASE_URL',
    'NEON_POSTGRES_URL',
    'NEON_URL',
    'DATABASE_URL',
    'POSTGRES_URL',
    'DATABASE_URL_UNPOOLED',
    'POSTGRES_URL_NON_POOLING',
    'DATABASE_URI',
    'POSTGRESQL_URL',
    'SUPABASE_DB_URL',
    'SUPABASE_DATABASE_URL',
  ];
  const targetKeys = new Set(orderedKeys);
  const envByUpper = new Map<string, string>();
  for (const [key, val] of Object.entries(process.env)) {
    const upper = key.trim().toUpperCase();
    if (targetKeys.has(upper) && val) {
      envByUpper.set(upper, val);
    }
  }

  for (const key of orderedKeys) {
    const raw = envByUpper.get(key);
    if (!raw) continue;
    const cleaned = cleanConnectionString(raw);
    if (/^postgres(ql)?:\/\//i.test(cleaned)) {
      return cleaned;
    }
  }
  return '';
}

export function isDatabaseConfigured(): boolean {
  return resolveDatabaseUrl().length > 0;
}

function resolveEffectivePoolUrl(
  connectionString: string,
  sslOption: pg.PoolConfig['ssl']
): string {
  try {
    const parsed = new URL(connectionString);
    const host = parsed.hostname.toLowerCase();
    const port = parsed.port || '5432';
    // Supabase Supavisor port 5432 (Session Mode) hanya menampung maks 15 koneksi global (EMAXCONNSESSION).
    // Port 6543 (Transaction Mode) pada host *.pooler.supabase.com yang sama mendukung ratusan klien paralel secara aman.
    if (host.endsWith('.pooler.supabase.com') && port === '5432') {
      parsed.port = '6543';
    }
    // Neon sering menyertakan channel_binding=require & sslmode=require di connection string.
    // Hapus kedua parameter tersebut dari URL saat TLS sudah dikonfigurasi eksplisit via opsi `ssl` pg.Pool
    // agar kompatibel penuh dengan driver node-postgres (pg) tanpa peringatan SSL/channel_binding.
    if (sslOption !== false) {
      parsed.searchParams.delete('channel_binding');
      parsed.searchParams.delete('sslmode');
    }
    return parsed.toString();
  } catch {
    // Biarkan URL asli bila gagal diparsing
  }
  return connectionString;
}

export function isTransientConnectionError(err: unknown): boolean {
  const msg = String((err as { message?: unknown })?.message || err || '').toLowerCase();
  const code = String((err as { code?: unknown })?.code || '').toUpperCase();
  return (
    code === '53300' ||
    code === '57P01' ||
    code === '57P03' ||
    code === '08006' ||
    code === '08001' ||
    code === '08P01' ||
    code === 'ECONNRESET' ||
    code === 'ECONNREFUSED' ||
    code === 'ETIMEDOUT' ||
    code === 'EPIPE' ||
    msg.includes('emaxconnsession') ||
    msg.includes('max clients reached') ||
    msg.includes('too many clients') ||
    msg.includes('remaining connection slots') ||
    msg.includes('connection terminated') ||
    msg.includes('terminating connection') ||
    msg.includes('endpoint is starting') ||
    msg.includes('endpoint is disabled') ||
    msg.includes('timeout exceeded when trying to connect')
  );
}

export async function waitMs(ms: number): Promise<void> {
  await new Promise((resolve) => setTimeout(resolve, ms));
}

export function getPool(): pg.Pool {
  const rawConnectionString = resolveDatabaseUrl();
  if (!rawConnectionString) {
    throw new DbNotConfiguredError();
  }
  const isNeon = isNeonConnectionUrl(rawConnectionString);
  const sslOption = resolveSslOption(rawConnectionString);
  const connectionString = resolveEffectivePoolUrl(rawConnectionString, sslOption);

  if (poolInstance && cachedConnectionUrl === connectionString) {
    return poolInstance;
  }

  if (poolInstance) {
    void poolInstance.end().catch(() => undefined);
    poolInstance = null;
    schemaReadyPromise = null;
  }

  cachedConnectionUrl = connectionString;
  poolInstance = new Pool({
    connectionString,
    ssl: sslOption,
    max: isNeon ? 5 : 4,
    idleTimeoutMillis: isNeon ? 10_000 : 5_000,
    connectionTimeoutMillis: isNeon ? 25_000 : 15_000,
    allowExitOnIdle: true,
  });

  poolInstance.on('error', (err) => {
    console.error('[PostgreSQL] Idle client error:', err.message);
  });

  return poolInstance;
}

let shutdownHooksRegistered = false;
function registerPoolShutdownHooks(): void {
  if (shutdownHooksRegistered) return;
  shutdownHooksRegistered = true;
  const closePool = () => {
    if (poolInstance) {
      void poolInstance.end().catch(() => undefined);
      poolInstance = null;
    }
  };
  process.once('SIGTERM', closePool);
  process.once('SIGINT', closePool);
}
registerPoolShutdownHooks();

const SCHEMA_STATEMENTS: string[] = [
  `CREATE TABLE IF NOT EXISTS portal_schools (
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
  )`,
  `CREATE TABLE IF NOT EXISTS portal_students (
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
  )`,
  `CREATE INDEX IF NOT EXISTS idx_portal_students_npsn_order ON portal_students (npsn, row_index)`,
  `CREATE INDEX IF NOT EXISTS idx_portal_students_km_bantuan ON portal_students (npsn, status_keluarga, status_bantuan) WHERE status_keluarga = 'Kurang Mampu' OR status_bantuan IN ('PIP', 'KIP')`,
  `CREATE INDEX IF NOT EXISTS idx_portal_students_status ON portal_students (status_keluarga, status_bantuan)`,
  `CREATE TABLE IF NOT EXISTS portal_operator_auth (
    npsn VARCHAR(8) PRIMARY KEY,
    owner_id VARCHAR(128) NOT NULL DEFAULT '',
    password_hash TEXT NOT NULL,
    is_custom_password BOOLEAN NOT NULL DEFAULT FALSE,
    reset_by_admin BOOLEAN NOT NULL DEFAULT FALSE,
    updated_by_role VARCHAR(20) NOT NULL DEFAULT 'operator',
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
  )`,
  `CREATE TABLE IF NOT EXISTS portal_master_schools (
    npsn VARCHAR(12) PRIMARY KEY,
    nama_sekolah VARCHAR(200) NOT NULL,
    jenjang VARCHAR(10) NOT NULL,
    status_sekolah VARCHAR(20) NOT NULL,
    kabupaten_kota VARCHAR(80) NOT NULL,
    updated_by VARCHAR(128) NOT NULL DEFAULT '',
    updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
  )`,
  `CREATE TABLE IF NOT EXISTS portal_settings (
    key VARCHAR(64) PRIMARY KEY,
    value JSONB NOT NULL,
    updated_by VARCHAR(128) NOT NULL DEFAULT '',
    updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
  )`,
  `CREATE TABLE IF NOT EXISTS portal_presence (
    npsn VARCHAR(8) PRIMARY KEY,
    nama_sekolah VARCHAR(200) NOT NULL DEFAULT '',
    jenjang VARCHAR(10) NOT NULL DEFAULT 'SMA',
    kabupaten_kota VARCHAR(80) NOT NULL DEFAULT '',
    activity VARCHAR(20) NOT NULL DEFAULT 'online',
    current_section VARCHAR(60) NOT NULL DEFAULT '',
    session_id VARCHAR(64) NOT NULL DEFAULT '',
    last_active_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
  )`,
  `CREATE INDEX IF NOT EXISTS idx_portal_presence_active ON portal_presence (activity, last_active_at DESC)`,
  `CREATE TABLE IF NOT EXISTS portal_chat_threads (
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
  )`,
  `CREATE INDEX IF NOT EXISTS idx_portal_chat_threads_updated ON portal_chat_threads (updated_at DESC)`,
  `CREATE TABLE IF NOT EXISTS portal_chat_messages (
    id BIGSERIAL PRIMARY KEY,
    thread_id VARCHAR(128) NOT NULL REFERENCES portal_chat_threads(thread_id) ON DELETE CASCADE,
    owner_id VARCHAR(128) NOT NULL,
    sender_uid VARCHAR(128) NOT NULL,
    sender_name VARCHAR(120) NOT NULL,
    sender_role VARCHAR(20) NOT NULL,
    text VARCHAR(1000) NOT NULL,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
  )`,
  `CREATE INDEX IF NOT EXISTS idx_portal_chat_messages_thread ON portal_chat_messages (thread_id, created_at DESC)`,
  `CREATE TABLE IF NOT EXISTS portal_chat_broadcasts (
    id BIGSERIAL PRIMARY KEY,
    sender_uid VARCHAR(128) NOT NULL,
    sender_name VARCHAR(120) NOT NULL,
    target_scope VARCHAR(32) NOT NULL DEFAULT 'all',
    target_kabupaten VARCHAR(80) NOT NULL DEFAULT '',
    target_jenjang VARCHAR(16) NOT NULL DEFAULT '',
    title VARCHAR(160) NOT NULL DEFAULT 'Pesan Broadcast Admin Dinas',
    text VARCHAR(1000) NOT NULL,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
  )`,
  `CREATE INDEX IF NOT EXISTS idx_portal_chat_broadcasts_created ON portal_chat_broadcasts (created_at DESC)`,
  `UPDATE portal_schools
   SET wa_operator = ''
   WHERE wa_operator ~ '^[0-9]{1,6}$'
     AND wa_operator = COALESCE(identitas->>'dayaListrikWatt', '')
     AND wa_operator NOT LIKE '08%'`,
  `UPDATE portal_schools
   SET identitas = jsonb_set(identitas, '{koordinat}', '""'::jsonb, true)
   WHERE COALESCE(identitas->>'koordinat', '') ~ '^[0-9]{1,6}$'`,
];

async function connectWithRetry(pool: pg.Pool, maxAttempts = 3): Promise<pg.PoolClient> {
  let lastErr: unknown;
  for (let attempt = 1; attempt <= maxAttempts; attempt += 1) {
    try {
      return await pool.connect();
    } catch (err) {
      lastErr = err;
      if (!isTransientConnectionError(err) || attempt === maxAttempts) {
        throw err;
      }
      await waitMs(attempt * 300);
    }
  }
  throw lastErr;
}

export async function ensureDatabaseSchema(): Promise<pg.Pool> {
  const pool = getPool();
  if (!schemaReadyPromise) {
    schemaReadyPromise = (async () => {
      const client = await connectWithRetry(pool, 3);
      try {
        for (const sql of SCHEMA_STATEMENTS) {
          await client.query(sql);
        }
        // Pindahkan koordinat yang masih menempel di kolom alamatLengkap ke kolom koordinat secara idempoten
        const coordRows = await client.query<{
          npsn: string;
          alamat: string | null;
          koordinat: string | null;
        }>(
          `SELECT npsn,
                  COALESCE(identitas->>'alamatLengkap', '') AS alamat,
                  COALESCE(identitas->>'koordinat', '') AS koordinat
           FROM portal_schools
           WHERE COALESCE(identitas->>'alamatLengkap', '') ~* '(koordinat|kordinat|lintang|bujur|linta\\y|\\ylat\\y|\\ylong\\y|\\ylng\\y|°|google\\.com/maps|-[[:space:]]*[2-6][.,][0-9]{2,}|12[0-5][.,][0-9]{2,})'`
        );
        for (const row of coordRows.rows) {
          const alamatRaw = String(row.alamat || '').trim();
          const extracted = extractKoordinatFromAlamat(alamatRaw);
          if (!extracted) continue;
          const existingKoord = sanitizeKoordinatValue(row.koordinat);
          const nextKoord = existingKoord || extracted.koordinat;
          const nextAlamat = extracted.alamatLengkap;
          if (nextAlamat === alamatRaw && nextKoord === existingKoord) continue;
          await client.query(
            `UPDATE portal_schools
             SET identitas = jsonb_set(
               jsonb_set(identitas, '{alamatLengkap}', to_jsonb($1::text), true),
               '{koordinat}',
               to_jsonb($2::text),
               true
             )
             WHERE npsn = $3`,
            [nextAlamat, nextKoord, row.npsn]
          );
        }
      } finally {
        client.release();
      }
    })().catch((err) => {
      schemaReadyPromise = null;
      throw err;
    });
  }
  await schemaReadyPromise;
  return pool;
}

export async function withTransaction<T>(
  fn: (client: pg.PoolClient) => Promise<T>
): Promise<T> {
  const pool = await ensureDatabaseSchema();
  const client = await connectWithRetry(pool, 3);
  try {
    await client.query('BEGIN');
    const result = await fn(client);
    await client.query('COMMIT');
    return result;
  } catch (err) {
    try {
      await client.query('ROLLBACK');
    } catch {
      // Ignore rollback errors
    }
    throw err;
  } finally {
    client.release();
  }
}
