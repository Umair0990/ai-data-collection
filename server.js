import express from "express";
import dotenv from "dotenv";
import path from "path";
import { fileURLToPath } from "url";

dotenv.config();
const app = express();
const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

app.use(express.json({ limit: "100kb" }));
app.use(express.static(path.join(__dirname, "public")));

const requiredEnv = ["WHATSAPP_TOKEN", "PHONE_NUMBER_ID", "ADMIN_WHATSAPP"];
const missing = requiredEnv.filter((key) => !process.env[key]);

app.post("/api/applications", async (req, res) => {
  if (missing.length) {
    return res.status(503).json({
      error: "WhatsApp Cloud API is not configured yet.",
      missing
    });
  }

  const data = req.body || {};
  const required = ["fullName", "whatsapp", "city", "mobileModel", "dailyHours"];
  const absent = required.filter((key) => !String(data[key] || "").trim());
  if (absent.length) return res.status(400).json({ error: "Please complete all required fields.", absent });
  if (!data.consent) return res.status(400).json({ error: "Applicant consent is required." });

  const categories = Array.isArray(data.categories) ? data.categories.join(", ") : "Not specified";
  const message = [
    "NEW AI DATA COLLECTION APPLICATION",
    "",
    `Name: ${data.fullName}`,
    `Applicant WhatsApp: ${data.whatsapp}`,
    `Email: ${data.email || "Not provided"}`,
    `City/Country: ${data.city}`,
    `Age: ${data.age || "Not provided"}`,
    `Mobile: ${data.mobileModel}`,
    `Video quality: ${data.videoQuality || "Not specified"}`,
    `Available storage: ${data.storage || "Not specified"}`,
    `Video categories: ${categories}`,
    `Daily availability: ${data.dailyHours} hours`,
    `Days per week: ${data.daysPerWeek || "Not specified"}`,
    `Videos per day: ${data.videosPerDay || "Not specified"}`,
    `Recording experience: ${data.experience || "Not specified"}`,
    `Agrees to $2/hour and 5 hours/day: ${data.rateAgreement ? "Yes" : "No"}`,
    `WhatsApp contact consent: ${data.consent ? "Yes" : "No"}`
  ].join("\n");

  const version = process.env.GRAPH_API_VERSION || "v22.0";
  const url = `https://graph.facebook.com/${version}/${process.env.PHONE_NUMBER_ID}/messages`;

  // For business-initiated messages outside the 24-hour customer-service window,
  // Meta requires an approved message template. Configure a template below.
  let payload;
  if (process.env.ADMIN_TEMPLATE_NAME) {
    payload = {
      messaging_product: "whatsapp",
      to: process.env.ADMIN_WHATSAPP,
      type: "template",
      template: {
        name: process.env.ADMIN_TEMPLATE_NAME,
        language: { code: process.env.ADMIN_TEMPLATE_LANGUAGE || "en_US" },
        components: [{
          type: "body",
          parameters: [{ type: "text", text: message.slice(0, 1024) }]
        }]
      }
    };
  } else {
    payload = {
      messaging_product: "whatsapp",
      to: process.env.ADMIN_WHATSAPP,
      type: "text",
      text: { body: message }
    };
  }

  try {
    const response = await fetch(url, {
      method: "POST",
      headers: {
        Authorization: `Bearer ${process.env.WHATSAPP_TOKEN}`,
        "Content-Type": "application/json"
      },
      body: JSON.stringify(payload)
    });
    const result = await response.json();
    if (!response.ok) {
      console.error("WhatsApp API error:", result);
      return res.status(502).json({
        error: "WhatsApp could not deliver the application. Check Cloud API setup and approved template settings."
      });
    }
    return res.json({ success: true, message: "Application submitted successfully." });
  } catch (error) {
    console.error(error);
    return res.status(500).json({ error: "Server error while sending application." });
  }
});

const port = process.env.PORT || 3000;
app.listen(port, () => console.log(`AI Data Collection website running on port ${port}`));
