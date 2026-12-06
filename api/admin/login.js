import { getSql } from "../../lib/db.js";
import {
  clearLoginAttempts,
  createAdminSession,
  createSessionCookie,
  isLoginBlocked,
  isSameOrigin,
  recordFailedLogin,
  verifyPassword
} from "../../lib/auth.js";
import { delay, isJsonRequest, normalizeEmail, readJsonBody, setNoStore } from "../../lib/http.js";

const EMAIL_PATTERN = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

export default async function handler(req, res) {
  setNoStore(res);

  if (req.method !== "POST") {
    res.status(405).json({ ok: false, error: "Method not allowed." });
    return;
  }

  if (!isSameOrigin(req)) {
    res.status(403).json({ ok: false, error: "Forbidden." });
    return;
  }

  if (!isJsonRequest(req)) {
    res.status(415).json({ ok: false, error: "Unsupported content type." });
    return;
  }

  const body = await readJsonBody(req);
  if (!body) {
    res.status(400).json({ ok: false, error: "Invalid request body." });
    return;
  }

  const email = normalizeEmail(body.email);
  const password = typeof body.password === "string" ? body.password : "";

  if (!EMAIL_PATTERN.test(email) || email.length > 254 || password.length < 1 || password.length > 200) {
    res.status(400).json({ ok: false, error: "Invalid email or password." });
    return;
  }

  try {
    const sql = getSql();
    const throttle = await isLoginBlocked(email, req);

    if (throttle.blocked) {
      res.status(429).json({ ok: false, error: "Too many sign-in attempts. Please try again later." });
      return;
    }

    const rows = await sql`
      select id, email, name, password_hash
      from admin_users
      where email = ${email}
      limit 1
    `;
    const admin = rows[0];
    const valid = admin ? verifyPassword(password, admin.password_hash) : false;

    if (!valid) {
      await recordFailedLogin(throttle.key);
      await delay(400);
      res.status(401).json({ ok: false, error: "Invalid email or password." });
      return;
    }

    await clearLoginAttempts(throttle.key);
    const token = await createAdminSession(admin.id, req);

    res.setHeader("Set-Cookie", createSessionCookie(req, token));
    res.status(200).json({ ok: true, admin: { email: admin.email, name: admin.name } });
  } catch (error) {
    console.error("Admin login failed:", error.message);
    res.status(500).json({ ok: false, error: "Sign-in is unavailable right now. Please try again later." });
  }
}
