export function setNoStore(res) {
  res.setHeader("Cache-Control", "no-store");
  res.setHeader("X-Content-Type-Options", "nosniff");
}

export function isJsonRequest(req) {
  return String(req.headers["content-type"] || "").indexOf("application/json") !== -1;
}

export async function readJsonBody(req) {
  let body = req.body;

  if (typeof body === "string") {
    try {
      body = JSON.parse(body);
    } catch (error) {
      return null;
    }
  }

  if (!body || typeof body !== "object" || Array.isArray(body)) {
    return null;
  }

  return body;
}

export function delay(milliseconds) {
  return new Promise(function (resolve) {
    setTimeout(resolve, milliseconds);
  });
}

export function normalizeEmail(value) {
  return typeof value === "string" ? value.trim().toLowerCase() : "";
}

export function asText(value) {
  return typeof value === "string" ? value.trim() : "";
}
