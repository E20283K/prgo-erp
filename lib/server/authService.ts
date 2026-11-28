import { db } from "@/db";
import { users, userSessions, type DbUser } from "@/db/schema/users";
import { eq, and, gt } from "drizzle-orm";
import crypto from "crypto";
import { getUserInitials } from "@/lib/utils";
import { ROLE_TEMPLATES, FULL_PERMISSIONS } from "@/components/documents/user/data";
import type { SystemUserRecord } from "@/components/documents/user/types";

export type SanitizedUser = Omit<SystemUserRecord, "password">;

// ─── 1. Password Security (scrypt with Salt) ──────────────────────────────────

export function hashPassword(password: string, customSalt?: string): { hash: string; salt: string } {
  const salt = customSalt || crypto.randomBytes(16).toString("hex");
  const hash = crypto.scryptSync(password, salt, 64).toString("hex");
  return { hash, salt };
}

export function verifyPassword(password: string, hash: string, salt: string): boolean {
  try {
    const computedHash = crypto.scryptSync(password, salt, 64).toString("hex");
    return crypto.timingSafeEqual(Buffer.from(hash, "hex"), Buffer.from(computedHash, "hex"));
  } catch {
    return false;
  }
}

// ─── 2. User Sanitizer (Removes passwordHash/salt) ───────────────────────────

export function sanitizeUser(dbUser: DbUser): SanitizedUser {
  return {
    id: dbUser.id,
    code: dbUser.code,
    username: dbUser.username,
    fullName: dbUser.fullName,
    email: dbUser.email,
    phone: dbUser.phone || "",
    role: dbUser.role,
    department: dbUser.department || "",
    plant: dbUser.plant || "",
    status: dbUser.status,
    avatar: dbUser.avatar || undefined,
    initials: getUserInitials(dbUser.fullName || dbUser.username, "U"),
    language: dbUser.language,
    defaultModule: dbUser.defaultModule,
    linkedEmployeeId: dbUser.linkedEmployeeId || undefined,
    permissions: dbUser.permissions,
    scope: dbUser.scope,
    security: dbUser.security,
    createdAt: dbUser.createdAt?.toISOString(),
    updatedAt: dbUser.updatedAt?.toISOString(),
  };
}

// ─── 3. Seed Default Users (Admin, Manager, Operator) ─────────────────────────

export async function seedDefaultUsersIfEmpty(): Promise<void> {
  const existingUsers = await db.select().from(users).limit(1);
  if (existingUsers.length > 0) {
    return;
  }

  // 1. Asosiy Administrator
  const initialAdminPassword =
    process.env.INITIAL_ADMIN_PASSWORD ||
    (process.env.NODE_ENV === "production" ? "" : "admin");
  if (!initialAdminPassword || (process.env.NODE_ENV === "production" && initialAdminPassword === "admin")) {
    throw new Error("INITIAL_ADMIN_PASSWORD production uchun kuchli qiymat bilan o'rnatilishi shart");
  }
  const adminHash = hashPassword(initialAdminPassword);
  const adminRole = ROLE_TEMPLATES.admin;
  await db.insert(users).values({
    code: "USR-001",
    username: "admin",
    email: "admin@printgoo.uz",
    passwordHash: adminHash.hash,
    passwordSalt: adminHash.salt,
    fullName: "Administrator",
    phone: "+998 71 200-00-00",
    role: "admin",
    department: adminRole.department,
    plant: "Bosh Bino (HQ & Plant 1)",
    status: "Active",
    avatar: null,
    initials: "AD",
    language: "uz",
    defaultModule: "settings",
    permissions: adminRole.permissions,
    scope: adminRole.scope,
    security: {
      twoFactorEnabled: false,
      sessionTimeoutMinutes: 480,
      allowedIpOnly: false,
      allowedIps: "",
      workHoursOnly: false,
      requirePasswordChange: false,
      auditLog: [],
    },
  });
}

// ─── 4. Session Management ───────────────────────────────────────────────────

export const SESSION_DURATION_HOURS = 24;

export async function createSession(
  userId: string,
  ipAddress?: string,
  userAgent?: string
): Promise<{ token: string; expiresAt: Date }> {
  const token = crypto.randomBytes(32).toString("hex");
  const expiresAt = new Date(Date.now() + SESSION_DURATION_HOURS * 60 * 60 * 1000);

  await db.insert(userSessions).values({
    userId,
    token,
    ipAddress: ipAddress || null,
    userAgent: userAgent || null,
    expiresAt,
  });

  return { token, expiresAt };
}

// Har bir API so'rovda sessiya ikki marta tekshiriladi (proxy + route ichidagi requireApiUser).
// Qisqa muddatli kesh ikkinchi va keyingi DB so'rovlarini olib tashlaydi. globalThis — proxy va
// route bundle'lari bitta jarayonda bitta keshni ko'rishi uchun.
const SESSION_CACHE_TTL_MS = 10_000;
const SESSION_CACHE_MAX = 2000;
const sessionCacheHolder = globalThis as unknown as {
  __pgSessionCache?: Map<string, { user: SanitizedUser; until: number }>;
};
const sessionCache = (sessionCacheHolder.__pgSessionCache ??= new Map());

export async function validateSession(token: string): Promise<SanitizedUser | null> {
  if (!token) return null;

  const cached = sessionCache.get(token);
  if (cached) {
    if (cached.until > Date.now()) return cached.user;
    sessionCache.delete(token);
  }

  const user = await validateSessionFromDb(token);
  if (user) {
    if (sessionCache.size >= SESSION_CACHE_MAX) {
      const oldest = sessionCache.keys().next().value;
      if (oldest !== undefined) sessionCache.delete(oldest);
    }
    sessionCache.set(token, { user, until: Date.now() + SESSION_CACHE_TTL_MS });
  }
  return user;
}

async function validateSessionFromDb(token: string): Promise<SanitizedUser | null> {
  const now = new Date();
  const found = await db
    .select({
      session: userSessions,
      user: users,
    })
    .from(userSessions)
    .innerJoin(users, eq(userSessions.userId, users.id))
    .where(and(eq(userSessions.token, token), gt(userSessions.expiresAt, now)))
    .limit(1);

  if (!found || found.length === 0) {
    return null;
  }

  const user = found[0].user;
  if (user.status !== "Active") {
    return null;
  }

  return sanitizeUser(user);
}

export async function destroySession(token: string): Promise<boolean> {
  if (!token) return false;
  sessionCache.delete(token);
  await db.delete(userSessions).where(eq(userSessions.token, token));
  return true;
}

// ─── 5. Admin Password Reset ─────────────────────────────────────────────────

const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

/** Foydalanuvchini UUID yoki kod (USR-002) bo'yicha qidirish sharti. UUID bo'lmagan qiymat users.id ga berilmaydi. */
export function userIdOrCodeWhere(idOrCode: string) {
  return UUID_RE.test(idOrCode) ? eq(users.id, idOrCode) : eq(users.code, idOrCode);
}

export async function resetUserPassword(userId: string, newPassword: string): Promise<boolean> {
  const { hash, salt } = hashPassword(newPassword);

  const existing = await db.select().from(users).where(userIdOrCodeWhere(userId)).limit(1);
  if (existing.length === 0) return false;

  const updatedSecurity = {
    ...existing[0].security,
    requirePasswordChange: true,
  };

  await db
    .update(users)
    .set({
      passwordHash: hash,
      passwordSalt: salt,
      security: updatedSecurity,
      updatedAt: new Date(),
    })
    .where(eq(users.id, existing[0].id));

  return true;
}
