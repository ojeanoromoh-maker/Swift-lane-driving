import { clearSessionCookie, destroyAdminSession, isSameOrigin } from "../../lib/auth.js";
import { setNoStore } from "../../lib/http.js";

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

  try {
    await destroyAdminSession(req);
  } catch (error) {
    console.error("Admin logout failed:", error.message);
  }

  res.setHeader("Set-Cookie", clearSessionCookie(req));
  res.status(200).json({ ok: true });
}
