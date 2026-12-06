import { neon } from "@neondatabase/serverless";

let client;

export function getSql() {
  const connectionString = process.env.DATABASE_URL;

  if (!connectionString) {
    throw new Error("DATABASE_URL is not set.");
  }

  if (!client) {
    client = neon(connectionString);
  }

  return client;
}
