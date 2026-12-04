import { NextRequest, NextResponse } from 'next/server';
import { createClient } from '@supabase/supabase-js';

export const dynamic = 'force-dynamic';

const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL || '';
const supabaseKey = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY || '';
const supabase = createClient(supabaseUrl, supabaseKey);

interface SessionPayload {
  userId: string;
  username: string;
  rol: string;
  exp: number;
  sig: string;
}

function createSessionSignature(userId: string, username: string, rol: string, exp: number): string {
  const str = `${userId}:${username}:${rol}:${exp}:riv_salt_margarita_2026`;
  let hash = 0;
  for (let i = 0; i < str.length; i++) {
    const char = str.charCodeAt(i);
    hash = ((hash << 5) - hash) + char;
    hash |= 0;
  }
  return Math.abs(hash).toString(36);
}

function verifySuperAdminSession(sessionToken: string): SessionPayload | null {
  try {
    const json = Buffer.from(sessionToken, 'base64').toString('utf-8');
    const payload = JSON.parse(json) as SessionPayload;
    if (!payload.userId || !payload.username || !payload.rol || !payload.exp || !payload.sig) {
      return null;
    }
    if (Date.now() > payload.exp) return null;
    const expectedSig = createSessionSignature(payload.userId, payload.username, payload.rol, payload.exp);
    if (payload.sig !== expectedSig) return null;
    if (payload.rol !== 'SUPER_ADMIN') return null;
    return payload;
  } catch {
    return null;
  }
}

/** Escapa valores de JS a literales seguros de PostgreSQL */
function sqlVal(value: any, colName?: string): string {
  if (value === null || value === undefined) return 'NULL';

  // Columna vector(1536) de pgvector
  if (colName === 'embedding') {
    if (Array.isArray(value)) {
      return `'[${value.join(',')}]'::vector`;
    }
    if (typeof value === 'string' && value.trim().startsWith('[')) {
      const escapedVec = value.trim().replace(/'/g, "''");
      return `'${escapedVec}'::vector`;
    }
    return 'NULL';
  }

  // Arreglos TEXT[] en PostgreSQL
  if (Array.isArray(value)) {
    if (value.length === 0) return `'{}'::TEXT[]`;
    const items = value.map(item => `'${String(item).replace(/'/g, "''")}'`).join(', ');
    return `ARRAY[${items}]::TEXT[]`;
  }

  if (typeof value === 'boolean') return value ? 'TRUE' : 'FALSE';
  if (typeof value === 'number') return Number.isFinite(value) ? String(value) : 'NULL';

  if (typeof value === 'object') {
    const jsonStr = JSON.stringify(value).replace(/'/g, "''");
    return `'${jsonStr}'::jsonb`;
  }

  const escaped = String(value).replace(/'/g, "''");
  return `'${escaped}'`;
}

function quoteCol(col: string): string {
  return /^[a-z_][a-z0-9_]*$/.test(col) ? col : `"${col.replace(/"/g, '""')}"`;
}

function buildInserts(tableName: string, rows: Record<string, any>[] | null, conflictCol = 'id'): string {
  if (!rows || rows.length === 0) {
    return `-- Tabla ${tableName}: sin registros actuales.\n`;
  }

  const lines: string[] = [];
  lines.push(`-- Registros de tabla "${tableName}" (${rows.length} fila(s))`);

  for (const row of rows) {
    const cols = Object.keys(row);
    const colList = cols.map(quoteCol).join(', ');
    const valList = cols.map(c => sqlVal(row[c], c)).join(', ');
    lines.push(
      `INSERT INTO ${tableName} (${colList}) VALUES (${valList}) ON CONFLICT (${quoteCol(conflictCol)}) DO NOTHING;`
    );
  }

  return lines.join('\n') + '\n';
}

const SCHEMA_DDL = `-- =============================================================================
-- 1. EXTENSIONES Y ESTRUCTURA DE TABLAS (DDL)
-- =============================================================================
CREATE EXTENSION IF NOT EXISTS "pgcrypto";
CREATE EXTENSION IF NOT EXISTS "vector";

CREATE TABLE IF NOT EXISTS users (
  id TEXT PRIMARY KEY,
  username TEXT NOT NULL UNIQUE,
  password TEXT NOT NULL,
  nombre TEXT NOT NULL,
  email TEXT NOT NULL,
  rol TEXT NOT NULL CHECK (rol IN ('SUPER_ADMIN', 'ADMIN', 'ASESOR')),
  telefono TEXT,
  is_active BOOLEAN NOT NULL DEFAULT true,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

ALTER TABLE users DROP CONSTRAINT IF EXISTS users_rol_check;
ALTER TABLE users ADD CONSTRAINT users_rol_check CHECK (rol IN ('SUPER_ADMIN', 'ADMIN', 'ASESOR'));

CREATE TABLE IF NOT EXISTS properties (
  id UUID DEFAULT gen_random_uuid() PRIMARY KEY,
  codigo TEXT UNIQUE,
  title TEXT NOT NULL,
  price NUMERIC NOT NULL CHECK (price >= 0),
  location TEXT NOT NULL,
  beds INTEGER NOT NULL DEFAULT 0,
  baths INTEGER NOT NULL DEFAULT 0,
  sqm NUMERIC NOT NULL DEFAULT 0,
  description TEXT,
  image TEXT,
  images TEXT[] DEFAULT '{}',
  status TEXT NOT NULL DEFAULT 'Activa',
  captador TEXT NOT NULL,
  amenities TEXT[] DEFAULT '{}',
  "propertyType" TEXT,
  "propietarioNombre" TEXT,
  "propietarioTelefono" TEXT,
  "formasNegociacion" TEXT,
  "metodosPago" TEXT,
  "mapsUrl" TEXT,
  "vendidoPor" TEXT,
  "reservadoPor" TEXT,
  "alquiladoPor" TEXT,
  "operacion" TEXT DEFAULT 'Venta',
  "plazoAlquiler" TEXT,
  "fechaVenta" TIMESTAMPTZ,
  embedding VECTOR(1536),
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS appointments (
  id UUID DEFAULT gen_random_uuid() PRIMARY KEY,
  tipo TEXT NOT NULL,
  titulo TEXT NOT NULL,
  cliente TEXT,
  fecha DATE NOT NULL,
  hora TIME NOT NULL,
  asesores TEXT[] NOT NULL DEFAULT '{}',
  estado TEXT NOT NULL DEFAULT 'Pendiente',
  reminder_sent BOOLEAN DEFAULT false,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS crm_logs (
  id UUID DEFAULT gen_random_uuid() PRIMARY KEY,
  cliente TEXT NOT NULL,
  asesor TEXT NOT NULL,
  tipo_interaccion TEXT NOT NULL,
  notas TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
`;

export async function POST(req: NextRequest) {
  try {
    const authHeader = req.headers.get('authorization') || '';
    let token = authHeader.startsWith('Bearer ') ? authHeader.slice(7).trim() : '';

    if (!token) {
      try {
        const body = await req.json();
        token = body?.sessionToken || '';
      } catch {
        // ignore empty body
      }
    }

    const session = verifySuperAdminSession(token);
    if (!session) {
      return NextResponse.json(
        { error: 'Acceso denegado. Solo un usuario con rol SUPER_ADMIN puede exportar el respaldo SQL.' },
        { status: 403 }
      );
    }

    // Verificación adicional en base de datos si no es el usuario semilla de contingencia
    if (session.userId !== 'usr-000') {
      const { data: dbUser } = await supabase
        .from('users')
        .select('id, rol, is_active')
        .eq('id', session.userId)
        .maybeSingle();

      if (dbUser && (dbUser.rol !== 'SUPER_ADMIN' || dbUser.is_active === false)) {
        return NextResponse.json(
          { error: 'Tu cuenta no tiene permisos activos de SUPER_ADMIN.' },
          { status: 403 }
        );
      }
    }

    // Consultar todas las tablas en paralelo desde Supabase
    const [usersRes, propertiesRes, appointmentsRes, crmRes] = await Promise.all([
      supabase.from('users').select('*').order('created_at', { ascending: true }),
      supabase.from('properties').select('*').order('created_at', { ascending: true }),
      supabase.from('appointments').select('*').order('created_at', { ascending: true }),
      supabase.from('crm_logs').select('*').order('created_at', { ascending: true }),
    ]);

    const now = new Date();
    const isoDate = now.toISOString();
    const fileStamp = `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}-${String(now.getDate()).padStart(2, '0')}_${String(now.getHours()).padStart(2, '0')}${String(now.getMinutes()).padStart(2, '0')}`;

    const usersCount = usersRes.data?.length ?? 0;
    const propsCount = propertiesRes.data?.length ?? 0;
    const citasCount = appointmentsRes.data?.length ?? 0;
    const crmCount = crmRes.data?.length ?? 0;

    const sqlSections = [
      `-- =============================================================================`,
      `-- RESPALDO COMPLETO DE BASE DE DATOS (.SQL) — RIV MARGARITA PREMIER`,
      `-- RIF: J-11055496-2 | Isla de Margarita, Venezuela`,
      `-- Fecha de exportación (UTC): ${isoDate}`,
      `-- Exportado por (SUPER_ADMIN): ${session.username} (${session.userId})`,
      `-- Resumen: ${usersCount} usuarios | ${propsCount} inmuebles | ${citasCount} citas | ${crmCount} registros CRM`,
      `-- =============================================================================\n`,
      `BEGIN;\n`,
      SCHEMA_DDL,
      `\n-- =============================================================================`,
      `-- 2. VOLCADO DE DATOS ACTUALES (INSERT STATEMENTS)`,
      `-- =============================================================================\n`,
      buildInserts('users', usersRes.data, 'id'),
      buildInserts('properties', propertiesRes.data, 'id'),
      buildInserts('appointments', appointmentsRes.data, 'id'),
      buildInserts('crm_logs', crmRes.data, 'id'),
      `\nCOMMIT;`,
      `-- Fin del respaldo SQL de RIV Margarita Premier.`,
    ];

    const sqlContent = sqlSections.join('\n');
    const filename = `riv_margarita_backup_${fileStamp}.sql`;

    return new NextResponse(sqlContent, {
      status: 200,
      headers: {
        'Content-Type': 'application/sql; charset=utf-8',
        'Content-Disposition': `attachment; filename="${filename}"`,
        'X-Backup-Filename': filename,
        'X-Backup-Summary': `${usersCount}u-${propsCount}p-${citasCount}c-${crmCount}l`,
      },
    });
  } catch (err: any) {
    console.error('[export-sql API] Error:', err);
    return NextResponse.json(
      { error: err?.message || 'Error inesperado al generar el respaldo SQL.' },
      { status: 500 }
    );
  }
}
