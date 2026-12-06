import { getAdmin } from "../../lib/auth.js";
import { setNoStore } from "../../lib/http.js";

export default async function handler(req, res) {
  setNoStore(res);

  if (req.method !== "GET") {
    res.status(405).json({ ok: false, error: "Method not allowed." });
    return;
  }

  try {
    const admin = await getAdmin(req);
    if (!admin) {
      res.status(401).json({ ok: false, error: "Not authenticated." });
      return;
    }
    res.status(200).json({ ok: true, admin: admin });
  } catch (error) {
    console.error("Admin session check failed:", error.message);
    res.status(500).json({ ok: false, error: "Unable to check your session right now." });
  }
}
