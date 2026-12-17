import { createExecutionContext, env, waitOnExecutionContext } from 'cloudflare:test'
import { exportJWK, generateKeyPair, SignJWT } from 'jose'
import { vi } from 'vitest'
import { eq, inArray, notInArray } from 'drizzle-orm'
import { connectDb, schema } from '@starter/db'
import { app } from '../src/app.ts'
import type { Bindings } from '../src/lib/env.ts'
import { PERMISSION_CATALOG } from '../src/lib/permissions.ts'
import { TEST_AUTH_ORIGIN, TEST_AUTH_URL } from './constants.ts'

/** `true` if there's a test database: tests that use it go in `describe.runIf(hasTestDb)`. */
export const hasTestDb = env.HAS_TEST_DB === 'true'

// ── Test JWTs: signed with our own Ed25519 key, published by the mocked JWKS ──

const { publicKey, privateKey } = await generateKeyPair('EdDSA', { crv: 'Ed25519' })
const jwks = { keys: [{ ...(await exportJWK(publicKey)), kid: 'test-key', alg: 'EdDSA' }] }

/** Access JWT like Neon Auth's. `overrides` allows building invalid tokens. */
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

// ── Outgoing fetch: the JWKS and Neon Auth are mocked (the edges; the database is real) ──

type AuthResponder = (request: Request) => Response | Promise<Response>

/**
 * Mocks `fetch`: the JWKS responds with the test key and each Neon Auth endpoint with `responder`.
 * Returns the spy to check what was forwarded.
 */
export function mockNeonAuth(responder: AuthResponder = () => Response.json({ ok: true })) {
  return vi.spyOn(globalThis, 'fetch').mockImplementation(async (input, init) => {
    const request = new Request(input, init)
    if (request.url === `${TEST_AUTH_URL}/.well-known/jwks.json`) return Response.json(jwks)
    if (request.url.startsWith(TEST_AUTH_URL)) return responder(request)
    throw new Error(`unexpected fetch in a test: ${request.url}`)
  })
}

// ── Requests to the app ──

type CallOptions = {
  method?: string
  token?: string
  body?: unknown
  headers?: Record<string, string>
  env?: Partial<Bindings>
}

/** Calls the app in the Workers runtime, with the test's `env` (plus `options.env`). */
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

/** Calls and returns status and JSON. */
// `any` by default on purpose: tests read response fields without typing each one.
export async function callJson<T = any>(path: string, options: CallOptions = {}) {
  const response = await call(path, options)
  const text = await response.text()
  return { status: response.status, body: (text ? JSON.parse(text) : null) as T, headers: response.headers }
}

// ── Test database ──

/** Leaves the database as it is after the migrations: only the `admin` role, the catalog permissions and no profiles. */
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

/** Creates a role with the given permissions and gives it to the user, directly in the database (to set up tests). */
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

/** Gives the user the `admin` system role (permission `*`), directly in the database: as the default admin migration does (5.7). */
export async function grantAdmin(userId: string) {
  const { db, close } = await connectDb(env.HYPERDRIVE.connectionString)
  try {
    const [admin] = await db.select().from(schema.roles).where(eq(schema.roles.key, 'admin'))
    await db.insert(schema.userRoles).values({ userId, roleId: admin!.id }).onConflictDoNothing()
  } finally {
    await close()
  }
}

/** Creates or updates the user's profile with the password change flag (guidelines, section 5.7). */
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

/** The user's password change flag, read from the database (`null` if they have no profile). */
export async function mustChangePasswordOf(userId: string) {
  const { db, close } = await connectDb(env.HYPERDRIVE.connectionString)
  try {
    const [row] = await db.select().from(schema.userProfiles).where(eq(schema.userProfiles.userId, userId))
    return row?.mustChangePassword ?? null
  } finally {
    await close()
  }
}
