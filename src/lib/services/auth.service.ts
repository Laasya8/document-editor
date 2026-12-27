import { cookies } from "next/headers";
import { SESSION_COOKIE_NAME } from "@/lib/constants";
import { prisma } from "@/lib/db";
import { NotFoundError, UnauthorizedError } from "@/lib/errors";
import type { UserSummary } from "@/lib/types";
import type { AppDb, UserRecord } from "./repository";

const USER_CACHE_TTL_MS = 60_000; // 1 minute

interface CacheEntry<T> {
  value: T;
  expiresAt: number;
}

const userByIdCache = new Map<string, CacheEntry<UserSummary>>();
let userListCache: CacheEntry<UserSummary[]> | null = null;

function isDefaultDb(db: AppDb): boolean {
  return db === (prisma as unknown as AppDb);
}

function toUserSummary(user: UserRecord): UserSummary {
  return {
    id: user.id,
    email: user.email,
    name: user.name,
    avatarColor: user.avatarColor,
  };
}

export async function listUsers(db: AppDb = prisma as unknown as AppDb): Promise<UserSummary[]> {
  if (isDefaultDb(db) && userListCache && userListCache.expiresAt > Date.now()) {
    return userListCache.value;
  }

  const users = await db.user.findMany({ orderBy: { name: "asc" } });
  const summaries = users.map(toUserSummary);

  if (isDefaultDb(db)) {
    const expiresAt = Date.now() + USER_CACHE_TTL_MS;
    userListCache = { value: summaries, expiresAt };
    for (const summary of summaries) {
      userByIdCache.set(summary.id, { value: summary, expiresAt });
    }
  }

  return summaries;
}

export async function getUserById(
  userId: string,
  db: AppDb = prisma as unknown as AppDb
): Promise<UserSummary | null> {
  if (!userId) return null;

  if (isDefaultDb(db)) {
    const cached = userByIdCache.get(userId);
    if (cached && cached.expiresAt > Date.now()) {
      return cached.value;
    }
  }

  const user = await db.user.findUnique({ where: { id: userId } });
  if (!user) return null;

  const summary = toUserSummary(user);
  if (isDefaultDb(db)) {
    userByIdCache.set(userId, {
      value: summary,
      expiresAt: Date.now() + USER_CACHE_TTL_MS,
    });
  }

  return summary;
}

export async function loginByEmail(
  email: string,
  db: AppDb = prisma as unknown as AppDb
): Promise<UserSummary> {
  const normalized = email.trim().toLowerCase();

  if (isDefaultDb(db) && userListCache && userListCache.expiresAt > Date.now()) {
    const cached = userListCache.value.find((u) => u.email === normalized);
    if (cached) return cached;
  }

  const user = await db.user.findUnique({ where: { email: normalized } });
  if (!user) {
    throw new NotFoundError(
      `No demo account found for ${normalized}. Try alice@ajaia.dev, bob@ajaia.dev, or carol@ajaia.dev.`
    );
  }
  const summary = toUserSummary(user);
  if (isDefaultDb(db)) {
    userByIdCache.set(summary.id, {
      value: summary,
      expiresAt: Date.now() + USER_CACHE_TTL_MS,
    });
  }
  return summary;
}

export async function switchDemoUser(
  userId: string,
  db: AppDb = prisma as unknown as AppDb
): Promise<UserSummary> {
  const user = await getUserById(userId, db);
  if (!user) {
    throw new NotFoundError("Selected user does not exist");
  }
  return user;
}

export async function getSessionUser(
  db: AppDb = prisma as unknown as AppDb
): Promise<UserSummary | null> {
  const cookieStore = await cookies();
  const userId = cookieStore.get(SESSION_COOKIE_NAME)?.value;
  if (!userId) return null;
  return getUserById(userId, db);
}

export async function requireSessionUser(
  db: AppDb = prisma as unknown as AppDb
): Promise<UserSummary> {
  const user = await getSessionUser(db);
  if (!user) {
    throw new UnauthorizedError("Please sign in to continue");
  }
  return user;
}

export function getSessionCookieOptions(isHttpsRequest = false) {
  return {
    httpOnly: true,
    sameSite: "lax" as const,
    path: "/",
    secure: isHttpsRequest || process.env.VERCEL === "1",
    maxAge: 60 * 60 * 24 * 7, // 7 days
  };
}
