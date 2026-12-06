import crypto from "node:crypto";
import { getSql } from "./db.js";

const COOKIE_NAME = "swift_admin_session";
const SESSION_HOURS = 12;
const SCRYPT_KEYLENGTH = 64;
const SCRYPT_OPTIONS = { N: 16384, r: 8, p: 1, maxmem: 64 * 1024 * 1024 };
const MAX_LOGIN_ATTEMPTS = 8;
const ATTEMPT_WINDOW_MINUTES = 15;

function sha256(value) {
  return crypto.createHash("sha256").update(value).digest("hex");
}

export function hashPassword(password) {
  const salt = crypto.randomBytes(16);
  const hash = crypto.scryptSync(password, salt, SCRYPT_KEYLENGTH, SCRYPT_OPTIONS);
  return "scrypt$" + SCRYPT_OPTIONS.N + "$" + SCRYPT_OPTIONS.r + "$" + SCRYPT_OPTIONS.p + "$" + salt.toString("hex") + "$" + hash.toString("hex");
}

export function verifyPassword(password, storedHash) {
  try {
    const parts = String(storedHash).split("$");
    if (parts.length !== 6 || parts[0] !== "scrypt") {
      return false;
    }

    const N = Number(parts[1]);
    const r = Number(parts[2]);
    const p = Number(parts[3]);
    const salt = Buffer.from(parts[4], "hex");
    const expected = Buffer.from(parts[5], "hex");

    if (!Number.isInteger(N) || N < 1024 || N > 1048576 || N % 2 !== 0) {
      return false;
    }
    if (!Number.isInteger(r) || r < 1 || r > 16) {
      return false;
    }
    if (!Number.isInteger(p) || p < 1 || p > 4) {
      return false;
    }
    if (!salt.length || !expected.length) {
      return false;
    }

    const actual = crypto.scryptSync(password, salt, expected.length, {
      N: N,
      r: r,
      p: p,
      maxmem: 64 * 1024 * 1024
    });

    return actual.length === expected.length && crypto.timingSafeEqual(actual, expected);
  } catch (error) {
    return false;
  }
}

function parseCookies(header) {
  const cookies = {};
  String(header || "").split(";").forEach(function (part) {
    const separator = part.indexOf("=");
    if (separator < 0) {
      return;
    }
    const name = part.slice(0, separator).trim();
    const value = part.slice(separator + 1).trim();
    if (!name) {
      return;
    }
    try {
      cookies[name] = decodeURIComponent(value);
    } catch (error) {
      cookies[name] = value;
    }
  });
  return cookies;
}

function isSecureRequest(req) {
  const protocol = String(req.headers["x-forwarded-proto"] || "").split(",")[0].trim();
  if (protocol) {
    return protocol === "https";
  }
  return process.env.VERCEL_ENV === "production" || process.env.VERCEL_ENV === "preview";
}

function sessionCookie(req, token, maxAge) {
  const parts = [
    COOKIE_NAME + "=" + encodeURIComponent(token),
    "Path=/",
    "HttpOnly",
    "SameSite=Strict",
    "Max-Age=" + maxAge
  ];

  if (isSecureRequest(req)) {
    parts.push("Secure");
  }

  return parts.join("; ");
}

export function getSessionToken(req) {
  return parseCookies(req.headers.cookie)[COOKIE_NAME] || "";
}

export function createSessionCookie(req, token) {
  return sessionCookie(req, token, SESSION_HOURS * 60 * 60);
}

export function clearSessionCookie(req) {
  return sessionCookie(req, "", 0);
}

export async function createAdminSession(adminId, req) {
  const sql = getSql();
  const token = crypto.randomBytes(32).toString("hex");
  const tokenHash = sha256(token);
  const expiresAt = new Date(Date.now() + SESSION_HOURS * 60 * 60 * 1000);

  await sql`delete from admin_sessions where expires_at <= now()`;
  await sql`
    insert into admin_sessions (admin_id, token_hash, expires_at)
    values (${adminId}, ${tokenHash}, ${expiresAt.toISOString()})
  `;

  return token;
}

export async function destroyAdminSession(req) {
  const token = getSessionToken(req);
  if (!token) {
    return;
  }

  const sql = getSql();
  await sql`delete from admin_sessions where token_hash = ${sha256(token)}`;
}

export async function getAdmin(req) {
  const token = getSessionToken(req);
  if (!token) {
    return null;
  }

  const sql = getSql();
  const tokenHash = sha256(token);
  const rows = await sql`
    select a.id, a.email, a.name
    from admin_sessions s
    join admin_users a on a.id = s.admin_id
    where s.token_hash = ${tokenHash}
      and s.expires_at > now()
    limit 1
  `;

  return rows.length ? rows[0] : null;
}

export async function requireAdmin(req, res) {
  const admin = await getAdmin(req);
  if (!admin) {
    res.status(401).json({ ok: false, error: "Not authenticated." });
    return null;
  }
  return admin;
}

function loginAttemptKey(email, req) {
  const forwarded = String(req.headers["x-forwarded-for"] || "").split(",")[0].trim();
  const address = forwarded || String(req.socket && req.socket.remoteAddress ? req.socket.remoteAddress : "unknown");
  return sha256(email + "|" + address);
}

export async function isLoginBlocked(email, req) {
  const sql = getSql();
  const key = loginAttemptKey(email, req);
  const since = new Date(Date.now() - ATTEMPT_WINDOW_MINUTES * 60 * 1000).toISOString();
  const rows = await sql`
    select count(*)::int as total
    from admin_login_attempts
    where attempt_key = ${key}
      and created_at > ${since}
  `;
  return { key: key, blocked: rows[0].total >= MAX_LOGIN_ATTEMPTS };
}

export async function recordFailedLogin(key) {
  const sql = getSql();
  await sql`insert into admin_login_attempts (attempt_key) values (${key})`;
  await sql`delete from admin_login_attempts where created_at < now() - interval '1 day'`;
}

export async function clearLoginAttempts(key) {
  const sql = getSql();
  await sql`delete from admin_login_attempts where attempt_key = ${key}`;
}

export function isSameOrigin(req) {
  const origin = req.headers.origin;
  if (!origin) {
    return true;
  }

  const host = req.headers["x-forwarded-host"] || req.headers.host;
  if (!host) {
    return false;
  }

  try {
    return new URL(origin).host === String(host).split(",")[0].trim();
  } catch (error) {
    return false;
  }
}
