import { createExecutionContext, env, waitOnExecutionContext } from 'cloudflare:test'
import { exportJWK, generateKeyPair, SignJWT } from 'jose'
import { vi } from 'vitest'
import { eq, inArray, notInArray } from 'drizzle-orm'
import { connectDb, schema } from '@starter/db'
import { app } from '../src/app.ts'
import type { Bindings } from '../src/lib/env.ts'
import { PERMISSION_CATALOG } from '../src/lib/permissions.ts'
import { TEST_AUTH_ORIGIN, TEST_AUTH_URL } from './constants.ts'

/** `true` si hay base de test: los tests que la usan van con `describe.runIf(hasTestDb)`. */
export const hasTestDb = env.HAS_TEST_DB === 'true'

// ── JWT de prueba: firmados con una clave Ed25519 propia, publicada por el JWKS mockeado ──

const { publicKey, privateKey } = await generateKeyPair('EdDSA', { crv: 'Ed25519' })
const jwks = { keys: [{ ...(await exportJWK(publicKey)), kid: 'test-key', alg: 'EdDSA' }] }

/** JWT de acceso como los de Neon Auth. `overrides` permite armar tokens inválidos. */
export async function signToken(
  sub: string,
  overrides: { issuer?: string; audience?: string; expiresIn?: string | number; claims?: Record<string, unknown> } = {},
) {
  return new SignJWT({ email: `${sub}@test.local`, name: sub, ...overrides.claims })
    .setProtectedHeader({ alg: 'EdDSA', kid: 'test-key' })
    .setSubject(sub)
    .setIssuer(overrides.issuer ?? TEST_AUTH_ORIGIN)
    .setAudience(overrides.audience ?? TEST_AUTH_ORIGIN)
    .setIssuedAt()
    .setExpirationTime(overrides.expiresIn ?? '15m')
    .sign(privateKey)
}

// ── fetch saliente: el JWKS y Neon Auth se mockean (los bordes; la base es real) ──

type AuthResponder = (request: Request) => Response | Promise<Response>

/**
 * Mockea `fetch`: el JWKS responde con la clave de prueba y cada endpoint de Neon Auth con `responder`.
 * Devuelve el spy para revisar qué se reenvió.
 */
export function mockNeonAuth(responder: AuthResponder = () => Response.json({ ok: true })) {
  return vi.spyOn(globalThis, 'fetch').mockImplementation(async (input, init) => {
    const request = new Request(input, init)
    if (request.url === `${TEST_AUTH_URL}/.well-known/jwks.json`) return Response.json(jwks)
    if (request.url.startsWith(TEST_AUTH_URL)) return responder(request)
    throw new Error(`fetch inesperado en un test: ${request.url}`)
  })
}

// ── Requests a la app ──

type CallOptions = {
  method?: string
  token?: string
  body?: unknown
  headers?: Record<string, string>
  env?: Partial<Bindings>
}

/** Llama a la app en el runtime de Workers, con el `env` del test (más `options.env`). */
export async function call(path: string, options: CallOptions = {}) {
  const headers = new Headers(options.headers)
  if (options.token) headers.set('Authorization', `Bearer ${options.token}`)
  if (options.body !== undefined) headers.set('content-type', 'application/json')
  const ctx = createExecutionContext()
  const response = await app.request(
    `http://api.test${path}`,
    { method: options.method ?? 'GET', headers, body: options.body === undefined ? undefined : JSON.stringify(options.body) },
    { ...env, ...options.env },
    ctx,
  )
  await waitOnExecutionContext(ctx)
  return response
}

/** Llama y devuelve status y JSON. */
// `any` por defecto a propósito: los tests leen campos de respuestas sin tiparlas una por una.
export async function callJson<T = any>(path: string, options: CallOptions = {}) {
  const response = await call(path, options)
  const text = await response.text()
  return { status: response.status, body: (text ? JSON.parse(text) : null) as T, headers: response.headers }
}

// ── Base de test ──

/** Deja la base como después de las migraciones: solo el rol `admin`, los permisos del catálogo y ningún perfil. */
export async function resetAccessControl() {
  const { db, close } = await connectDb(env.HYPERDRIVE.connectionString)
  try {
    await db.delete(schema.userProfiles)
    await db.delete(schema.userRoles)
    await db.delete(schema.roles).where(eq(schema.roles.isSystem, false))
    await db.delete(schema.permissions).where(
      notInArray(
        schema.permissions.key,
        PERMISSION_CATALOG.map((p) => p.key),
      ),
    )
  } finally {
    await close()
  }
}

/** Crea un rol con los permisos indicados y se lo da al usuario, directo en la base (para preparar tests). */
export async function grantPermissions(userId: string, permissionKeys: string[]) {
  const key = `test-${userId}`.toLowerCase().replace(/[^a-z0-9-]/g, '-')
  const { db, close } = await connectDb(env.HYPERDRIVE.connectionString)
  try {
    const [role] = await db
      .insert(schema.roles)
      .values({ key, name: key })
      .onConflictDoUpdate({ target: schema.roles.key, set: { name: key } })
      .returning()
    const perms = await db.select().from(schema.permissions).where(inArray(schema.permissions.key, permissionKeys))
    if (perms.length > 0) {
      await db
        .insert(schema.rolePermissions)
        .values(perms.map((p) => ({ roleId: role!.id, permissionId: p.id })))
        .onConflictDoNothing()
    }
    await db.insert(schema.userRoles).values({ userId, roleId: role!.id }).onConflictDoNothing()
  } finally {
    await close()
  }
}

/** Le da al usuario el rol de sistema `admin` (permiso `*`), directo en la base: como lo deja la migración del admin por defecto (5.7). */
export async function grantAdmin(userId: string) {
  const { db, close } = await connectDb(env.HYPERDRIVE.connectionString)
  try {
    const [admin] = await db.select().from(schema.roles).where(eq(schema.roles.key, 'admin'))
    await db.insert(schema.userRoles).values({ userId, roleId: admin!.id }).onConflictDoNothing()
  } finally {
    await close()
  }
}

/** Crea o actualiza el perfil del usuario con la marca de cambio de contraseña (guidelines, sección 5.7). */
export async function setMustChangePassword(userId: string, mustChangePassword: boolean) {
  const { db, close } = await connectDb(env.HYPERDRIVE.connectionString)
  try {
    await db
      .insert(schema.userProfiles)
      .values({ userId, mustChangePassword })
      .onConflictDoUpdate({ target: schema.userProfiles.userId, set: { mustChangePassword } })
  } finally {
    await close()
  }
}

/** La marca de cambio de contraseña del usuario, leída de la base (`null` si no tiene perfil). */
export async function mustChangePasswordOf(userId: string) {
  const { db, close } = await connectDb(env.HYPERDRIVE.connectionString)
  try {
    const [row] = await db.select().from(schema.userProfiles).where(eq(schema.userProfiles.userId, userId))
    return row?.mustChangePassword ?? null
  } finally {
    await close()
  }
}
