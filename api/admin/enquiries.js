import { getSql } from "../../lib/db.js";
import { isSameOrigin, requireAdmin } from "../../lib/auth.js";
import { asText, isJsonRequest, readJsonBody, setNoStore } from "../../lib/http.js";

const STATUSES = ["new", "contacted", "closed"];
const LESSON_TYPES = ["manual", "automatic"];

function positiveInteger(value, fallback, maximum) {
  const parsed = Number.parseInt(value, 10);
  if (!Number.isInteger(parsed) || parsed < 1) {
    return fallback;
  }
  return maximum ? Math.min(parsed, maximum) : parsed;
}

async function listEnquiries(req, res) {
  const sql = getSql();
  const url = new URL(req.url, "http://localhost");
  const q = asText(url.searchParams.get("q")).slice(0, 100);
  const statusParam = asText(url.searchParams.get("status"));
  const typeParam = asText(url.searchParams.get("lessonType"));
  const status = STATUSES.indexOf(statusParam) !== -1 ? statusParam : "all";
  const lessonType = LESSON_TYPES.indexOf(typeParam) !== -1 ? typeParam : "all";
  const requestedPage = positiveInteger(url.searchParams.get("page"), 1);
  const limit = positiveInteger(url.searchParams.get("limit"), 20, 50);
  const conditions = [];
  const params = [];

  if (q) {
    const pattern = "%" + q.replace(/[\\%_]/g, "\\$&") + "%";
    params.push(pattern);
    const position = "$" + params.length;
    conditions.push("(full_name ILIKE " + position + " OR email ILIKE " + position + " OR phone ILIKE " + position + ")");
  }

  if (status !== "all") {
    params.push(status);
    conditions.push("status = $" + params.length);
  }

  if (lessonType !== "all") {
    params.push(lessonType);
    conditions.push("lesson_type = $" + params.length);
  }

  const where = conditions.length ? "where " + conditions.join(" and ") : "";
  const countRows = await sql.query(
    "select count(*)::int as total from enquiries " + where,
    params
  );
  const total = countRows[0].total;
  const pages = Math.max(1, Math.ceil(total / limit));
  const page = Math.min(requestedPage, pages);
  const offset = (page - 1) * limit;
  const dataParams = params.concat([limit, offset]);
  const limitPosition = "$" + (params.length + 1);
  const offsetPosition = "$" + (params.length + 2);

  const rows = await sql.query(
    "select id, full_name, phone, email, lesson_type, experience, schedule, message, status, created_at, updated_at " +
      "from enquiries " +
      where +
      " order by created_at desc, id desc limit " + limitPosition + " offset " + offsetPosition,
    dataParams
  );

  res.status(200).json({
    ok: true,
    enquiries: rows,
    total: total,
    page: page,
    pages: pages,
    limit: limit
  });
}

async function updateEnquiry(req, res) {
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

  const id = Number(body.id);
  const status = asText(body.status);

  if (!Number.isInteger(id) || id < 1 || STATUSES.indexOf(status) === -1) {
    res.status(400).json({ ok: false, error: "Invalid enquiry update." });
    return;
  }

  const sql = getSql();
  const rows = await sql`
    update enquiries
    set status = ${status}, updated_at = now()
    where id = ${id}
    returning id, status, updated_at
  `;

  if (!rows.length) {
    res.status(404).json({ ok: false, error: "Enquiry not found." });
    return;
  }

  res.status(200).json({ ok: true, enquiry: rows[0] });
}

export default async function handler(req, res) {
  setNoStore(res);

  try {
    const admin = await requireAdmin(req, res);
    if (!admin) {
      return;
    }

    if (req.method === "GET") {
      await listEnquiries(req, res);
      return;
    }

    if (req.method === "PATCH") {
      await updateEnquiry(req, res);
      return;
    }

    res.status(405).json({ ok: false, error: "Method not allowed." });
  } catch (error) {
    console.error("Admin enquiries request failed:", error.message);
    res.status(500).json({ ok: false, error: "Unable to process enquiries right now." });
  }
}
