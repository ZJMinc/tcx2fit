import express from "express";
import { readFileSync } from "node:fs";
import { join, dirname } from "node:path";
import { fileURLToPath } from "node:url";
import { exec } from "node:child_process";
import { convertTcxToFit } from "./index.js";

const __dirname = dirname(fileURLToPath(import.meta.url));

function contentDisposition(fileName: string): string {
  // RFC 5987: encode non-ASCII filenames
  const encoded = encodeURIComponent(fileName).replace(/'/g, "%27");
  const asciiFallback = fileName.replace(/[^\x20-\x7e]/g, "_");
  return `attachment; filename="${asciiFallback}"; filename*=UTF-8''${encoded}`;
}
const PORT = process.env.PORT ? Number(process.env.PORT) : 3000;

const app = express();

// Parse raw body for file uploads (up to 50MB)
app.use(express.raw({ type: "*/*", limit: "50mb" }));

// Serve the frontend
app.get("/", (_req, res) => {
  const html = readFileSync(join(__dirname, "..", "public", "index.html"), "utf-8");
  res.setHeader("Content-Type", "text/html; charset=utf-8");
  res.send(html);
});

// Convert endpoint: receives raw TCX content, returns FIT file
app.post("/convert", (req, res) => {
  try {
    const tcxContent = req.body.toString("utf-8");
    const fitFiles = convertTcxToFit(tcxContent);

    if (fitFiles.length === 0) {
      res.status(400).json({ error: "No activities found in TCX file" });
      return;
    }

    // Return the first activity's FIT file
    // For multiple activities, we could return a zip, but for simplicity return the first
    const fitData = fitFiles[0];
    const fileName = req.query.filename
      ? String(req.query.filename).replace(/\.tcx$/i, "") + ".fit"
      : "activity.fit";

    res.setHeader("Content-Type", "application/octet-stream");
    res.setHeader("Content-Disposition", contentDisposition(fileName));
    res.setHeader("X-Activity-Count", String(fitFiles.length));
    res.send(Buffer.from(fitData));
  } catch (err: any) {
    console.error("Conversion error:", err.message);
    res.status(400).json({ error: err.message });
  }
});

app.listen(PORT, () => {
  const url = `http://localhost:${PORT}`;
  console.log(`tcx2fit Web GUI running at ${url}`);

  // Try to open browser
  const cmd = process.platform === "darwin" ? "open" : process.platform === "win32" ? "start" : "xdg-open";
  exec(`${cmd} ${url}`);
});
