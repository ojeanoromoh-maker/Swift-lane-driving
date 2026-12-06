import { getSql } from "../lib/db.js";
import { hashPassword } from "../lib/auth.js";

const email = (process.env.ADMIN_EMAIL || "").trim().toLowerCase();
const password = process.env.ADMIN_PASSWORD || "";
const name = (process.env.ADMIN_NAME || "Administrator").trim() || "Administrator";

if (!process.env.DATABASE_URL) {
  console.error("DATABASE_URL is not set.");
  process.exit(1);
}

if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email) || email.length > 254) {
  console.error("Set ADMIN_EMAIL to a valid email address.");
  process.exit(1);
}

if (password.length < 12 || password.length > 200) {
  console.error("Set ADMIN_PASSWORD to a password between 12 and 200 characters.");
  process.exit(1);
}

const sql = getSql();
const passwordHash = hashPassword(password);

const rows = await sql`
  insert into admin_users (email, name, password_hash)
  values (${email}, ${name}, ${passwordHash})
  on conflict (email) do update
    set name = excluded.name,
        password_hash = excluded.password_hash,
        updated_at = now()
  returning id, email
`;

await sql`delete from admin_sessions where admin_id = ${rows[0].id}`;

console.log("Admin account ready: " + rows[0].email + " (id " + rows[0].id + ").");
console.log("Existing sessions for this account were signed out.");
