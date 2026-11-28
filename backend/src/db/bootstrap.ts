import fs from 'fs';
import path from 'path';
import { pool, withTransaction } from './index.js';
import { ensurePermissionsSeeded } from './seed.js';

async function waitForDatabase(maxRetries = 20, delayMs = 2000): Promise<void> {
  for (let attempt = 1; attempt <= maxRetries; attempt++) {
    try {
      await pool.query('SELECT 1');
      return;
    } catch (err) {
      if (attempt === maxRetries) {
        throw new Error(`Could not connect to PostgreSQL after ${maxRetries} attempts: ${(err as Error).message}`);
      }
      console.log(`Waiting for PostgreSQL (attempt ${attempt}/${maxRetries})...`);
      await new Promise((resolve) => setTimeout(resolve, delayMs));
    }
  }
}

function findSchemaPath(): string {
  const candidates = [
    path.join(__dirname, 'schema.sql'),
    path.resolve(process.cwd(), 'src/db/schema.sql'),
    path.resolve(process.cwd(), 'dist/db/schema.sql'),
  ];
  for (const p of candidates) {
    if (fs.existsSync(p)) return p;
  }
  throw new Error(`schema.sql not found in any of: ${candidates.join(', ')}`);
}

/**
 * Automatically initializes schema, upgrades existing DBs with practice_settings,
 * and ensures permissions exist.
 * Leaves `users` empty on fresh installs so the First-Run Setup Wizard launches cleanly.
 */
export async function ensureDatabaseReady(): Promise<void> {
  await waitForDatabase();

  const tableCheck = await pool.query<{ exists: string | null }>(
    `SELECT to_regclass('public.users') AS exists`
  );

  if (!tableCheck.rows[0]?.exists) {
    console.log('First run detected: applying database schema (schema.sql)...');
    const schemaPath = findSchemaPath();
    const schemaSql = fs.readFileSync(schemaPath, 'utf-8');
    await pool.query(schemaSql);
    console.log('Database schema applied successfully.');
  }

  // Idempotently ensure practice_settings table exists for v1.0 -> v1.1 upgrades
  await pool.query(`
    CREATE TABLE IF NOT EXISTS practice_settings (
      id INTEGER PRIMARY KEY DEFAULT 1 CHECK (id = 1),
      clinic_name_en VARCHAR(255) NOT NULL DEFAULT 'Clinic Scheduler',
      clinic_name_fa VARCHAR(255) NOT NULL DEFAULT 'سامانه مدیریت مطب و جراحی',
      doctor_name_en VARCHAR(255) NOT NULL DEFAULT '',
      doctor_name_fa VARCHAR(255) NOT NULL DEFAULT '',
      specialty_en VARCHAR(255) NOT NULL DEFAULT 'Orthopedic Surgery',
      specialty_fa VARCHAR(255) NOT NULL DEFAULT 'جراحی و تخصص ارتوپدی',
      logo_data_url TEXT,
      accent_color VARCHAR(32) NOT NULL DEFAULT 'blue',
      demo_mode BOOLEAN NOT NULL DEFAULT FALSE,
      updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
    );
  `);

  await withTransaction(async (client) => {
    await ensurePermissionsSeeded(client);

    // If an existing database already has a doctor account but no practice_settings row,
    // backfill practice_settings cleanly without overwriting existing clinical data.
    const settingsRes = await client.query(`SELECT id FROM practice_settings WHERE id = 1`);
    if (settingsRes.rowCount === 0) {
      const doctorRes = await client.query<{ full_name: string; email: string }>(
        `SELECT full_name, email FROM users WHERE role = 'doctor' ORDER BY created_at ASC LIMIT 1`
      );

      if ((doctorRes.rowCount ?? 0) > 0) {
        const doc = doctorRes.rows[0];
        const isDemo = doc.email === 'doctor@ortho.local';
        await client.query(
          `INSERT INTO practice_settings (
             id, clinic_name_en, clinic_name_fa, doctor_name_en, doctor_name_fa,
             specialty_en, specialty_fa, accent_color, demo_mode
           ) VALUES (
             1, $1, $2, $3, $4,
             'Orthopedic Surgery', 'جراحی و تخصص ارتوپدی', 'blue', $5
           ) ON CONFLICT (id) DO NOTHING`,
          [
            doc.full_name || 'Clinic Scheduler',
            'سامانه مدیریت مطب و جراحی',
            doc.full_name || '',
            '',
            isDemo,
          ]
        );
      }
    }
  });
}
