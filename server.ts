import express from "express";
import { createServer as createViteServer } from "vite";
import path from "path";
import { fileURLToPath } from "url";
import nodemailer from "nodemailer";
import dotenv from "dotenv";

dotenv.config();

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

async function startServer() {
  const app = express();
  const PORT = 3000;

  app.use(express.json());

  // API Route for checking SMTP status
  app.get("/api/smtp-status", (req, res) => {
    const { SMTP_HOST, SMTP_USER, SMTP_PASS } = process.env;
    const isConfigured = !!(SMTP_HOST && SMTP_USER && SMTP_PASS);
    res.json({ 
      configured: isConfigured,
      host: SMTP_HOST || "none",
      user: SMTP_USER ? `${SMTP_USER.slice(0, 3)}...` : "none"
    });
  });

  // API Route for sending emails
  app.post("/api/send-alerts", async (req, res) => {
    const { alerts, cc } = req.body;

    if (!alerts || !Array.isArray(alerts)) {
      return res.status(400).json({ error: "Invalid alerts data" });
    }

    // Check for SMTP credentials
    const { SMTP_HOST, SMTP_PORT, SMTP_USER, SMTP_PASS, SMTP_FROM } = process.env;

    if (!SMTP_HOST || !SMTP_USER || !SMTP_PASS) {
      console.warn("SMTP credentials missing. Logging alerts to console instead.");
      console.log("Alerts to send:", alerts, "CC:", cc);
      return res.json({ 
        success: true, 
        message: "SMTP credentials missing. Alerts logged to server console for demo purposes.",
        logged: true 
      });
    }

    try {
      const transporter = nodemailer.createTransport({
        host: SMTP_HOST,
        port: parseInt(SMTP_PORT || "587"),
        secure: SMTP_PORT === "465",
        auth: {
          user: SMTP_USER,
          pass: SMTP_PASS,
        },
      });

      const results = await Promise.all(
        alerts.map(async (alert) => {
          try {
            await transporter.sendMail({
              from: SMTP_FROM || SMTP_USER,
              to: alert.email,
              cc: cc,
              subject: "Attendance Discrepancy Alert - JK Assistant",
              text: `Hi ${alert.name},\n\nThere is discrepancy found in your attendance\n- ${alert.externalHours} Hours in Extranet\n- ${alert.internalHours} Hours in Tempus\n\nPlease verify if all leaves are correctly marked and all entries are submitted in Tempus.`,
            });
            return { email: alert.email, status: "sent" };
          } catch (err) {
            console.error(`Failed to send email to ${alert.email}:`, err);
            return { email: alert.email, status: "failed", error: (err as Error).message };
          }
        })
      );

      res.json({ success: true, results });
    } catch (error) {
      console.error("Email transport error:", error);
      res.status(500).json({ error: "Failed to initialize email transport" });
    }
  });

  app.post("/api/send-summary", async (req, res) => {
    const { email, summary } = req.body;

    if (!email || !summary) {
      return res.status(400).json({ error: "Invalid summary data" });
    }

    const { SMTP_HOST, SMTP_PORT, SMTP_USER, SMTP_PASS, SMTP_FROM } = process.env;

    if (!SMTP_HOST || !SMTP_USER || !SMTP_PASS) {
      console.log("Summary Report (Demo Mode):", { to: email, summary });
      return res.json({ 
        success: true, 
        message: "SMTP credentials missing. Summary logged to server console.",
        logged: true 
      });
    }

    try {
      const transporter = nodemailer.createTransport({
        host: SMTP_HOST,
        port: parseInt(SMTP_PORT || "587"),
        secure: SMTP_PORT === "465",
        auth: {
          user: SMTP_USER,
          pass: SMTP_PASS,
        },
      });

      const discrepancyList = summary.discrepancies.map((d: any) => 
        `- ${d.name} [Type: ${d.type}]\n  Hours: Internal ${d.internalHrs} vs External ${d.externalHrs} (Delta: ${d.deltaHrs})\n  Rate: Internal ${d.internalRate} vs External ${d.externalRate} (Delta: ${d.deltaRate})\n  Reason: ${d.reason}`
      ).join("\n\n");

      await transporter.sendMail({
        from: SMTP_FROM || SMTP_USER,
        to: email,
        subject: "Billing Reconciliation Summary Report - JK Assistant",
        text: `Hi,\n\nHere is the discrepancy summary report:\n\nTotal Employees Scanned: ${summary.totalScanned}\nTotal Discrepancies Found: ${summary.totalDiscrepancies}\n\nList of Discrepancies:\n\n${discrepancyList || "No discrepancies found."}\n\nBest regards,\nJK Assistant`,
      });

      res.json({ success: true });
    } catch (error) {
      console.error("Summary email error:", error);
      res.status(500).json({ error: "Failed to send summary email" });
    }
  });

  // Vite middleware for development
  if (process.env.NODE_ENV !== "production") {
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: "spa",
    });
    app.use(vite.middlewares);
  } else {
    const distPath = path.join(process.cwd(), "dist");
    app.use(express.static(distPath));
    app.get("*", (req, res) => {
      res.sendFile(path.join(distPath, "index.html"));
    });
  }

  app.listen(PORT, "0.0.0.0", () => {
    console.log(`Server running on http://localhost:${PORT}`);
  });
}

startServer();
