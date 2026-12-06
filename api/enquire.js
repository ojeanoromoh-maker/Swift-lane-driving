import { getSql } from "../lib/db.js";
import { asText, isJsonRequest, readJsonBody, setNoStore } from "../lib/http.js";

const EXPERIENCE_LABELS = {
  "none": "No experience",
  "a-little": "A little experience",
  "some": "Some experience",
  "licensed": "I already have a licence"
};

const SCHEDULE_LABELS = {
  "weekday-morning": "Weekday mornings",
  "weekday-afternoon": "Weekday afternoons",
  "weekday-evening": "Weekday evenings",
  "weekend": "Weekends",
  "flexible": "Flexible / not sure"
};

function escapeHtml(value) {
  return String(value)
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#39;");
}

function validate(data) {
  const errors = {};

  if (data.fullName.length < 2 || data.fullName.length > 100) {
    errors.fullName = "Please enter your full name.";
  }

  const digits = data.phone.replace(/\D/g, "");
  if (!/^[+()\-\s\d]+$/.test(data.phone) || digits.length < 7 || digits.length > 15) {
    errors.phone = "Please enter a valid phone number.";
  }

  if (data.email.length > 254 || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(data.email)) {
    errors.email = "Please enter a valid email address.";
  }

  if (data.lessonType !== "manual" && data.lessonType !== "automatic") {
    errors.lessonType = "Please choose manual or automatic.";
  }

  if (!Object.prototype.hasOwnProperty.call(EXPERIENCE_LABELS, data.experience)) {
    errors.experience = "Please tell us your driving experience.";
  }

  if (!Object.prototype.hasOwnProperty.call(SCHEDULE_LABELS, data.schedule)) {
    errors.schedule = "Please choose a preferred schedule.";
  }

  if (data.message.length > 1000) {
    errors.message = "Please keep your message under 1000 characters.";
  }

  return Object.keys(errors).length ? errors : null;
}

function enquiryHtml(data) {
  const rows = [
    ["Full name", data.fullName],
    ["Phone number", data.phone],
    ["Email address", data.email],
    ["Lesson type", data.lessonType === "manual" ? "Manual" : "Automatic"],
    ["Driving experience", EXPERIENCE_LABELS[data.experience]],
    ["Preferred schedule", SCHEDULE_LABELS[data.schedule]],
    ["Message", data.message || "None"]
  ];

  const body = rows.map(function (row) {
    return "<p><strong>" + escapeHtml(row[0]) + ":</strong><br>" + escapeHtml(row[1]).replace(/\n/g, "<br>") + "</p>";
  }).join("");

  return "<h2>New enquiry from " + escapeHtml(data.fullName) + "</h2>" +
    body +
    "<p>This is an enquiry only. The lesson slot is not confirmed until an admin replies.</p>";
}

async function sendNotification(data) {
  const apiKey = process.env.RESEND_API_KEY;
  const to = process.env.ENQUIRY_TO_EMAIL;
  const from = process.env.ENQUIRY_FROM_EMAIL;

  if (!apiKey || !to || !from) {
    return;
  }

  const response = await fetch("https://api.resend.com/emails", {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      "Authorization": "Bearer " + apiKey
    },
    body: JSON.stringify({
      from: from,
      to: [to],
      reply_to: data.email,
      subject: "New Swift Lane enquiry from " + data.fullName.replace(/[\r\n]+/g, " "),
      html: enquiryHtml(data)
    })
  });

  if (!response.ok) {
    const detail = await response.text();
    throw new Error("Resend error " + response.status + ": " + detail.slice(0, 300));
  }
}

async function storeEnquiry(data) {
  const sql = getSql();
  const rows = await sql`
    insert into enquiries (
      full_name,
      phone,
      email,
      lesson_type,
      experience,
      schedule,
      message
    )
    values (
      ${data.fullName},
      ${data.phone},
      ${data.email},
      ${data.lessonType},
      ${data.experience},
      ${data.schedule},
      ${data.message || null}
    )
    returning id
  `;

  return rows[0].id;
}

export default async function handler(req, res) {
  setNoStore(res);

  if (req.method !== "POST") {
    res.status(405).json({ ok: false, error: "Method not allowed." });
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

  if (asText(body._gotcha)) {
    res.status(200).json({ ok: true });
    return;
  }

  const data = {
    fullName: asText(body.fullName),
    phone: asText(body.phone),
    email: asText(body.email),
    lessonType: asText(body.lessonType),
    experience: asText(body.experience),
    schedule: asText(body.schedule),
    message: asText(body.message)
  };

  const errors = validate(data);
  if (errors) {
    res.status(400).json({ ok: false, error: "Please check the highlighted details.", fields: errors });
    return;
  }

  try {
    await storeEnquiry(data);
  } catch (error) {
    console.error("Failed to store enquiry:", error.message);
    res.status(502).json({ ok: false, error: "We could not save your enquiry right now. Please try again shortly." });
    return;
  }

  try {
    await sendNotification(data);
  } catch (error) {
    console.error("Enquiry saved but notification failed:", error.message);
  }

  res.status(200).json({ ok: true });
}
