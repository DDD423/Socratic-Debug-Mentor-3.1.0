import http from "node:http";
import { readFile } from "node:fs/promises";
import { extname, join, normalize } from "node:path";
import { fileURLToPath } from "node:url";
import { diagnose as runMentorDiagnose } from "./electron/mentor.js";

const __dirname = fileURLToPath(new URL(".", import.meta.url));
const PORT = Number(process.env.PORT || 5173);

const MIME = {
  ".html": "text/html; charset=utf-8",
  ".css": "text/css; charset=utf-8",
  ".js": "application/javascript; charset=utf-8",
  ".json": "application/json; charset=utf-8",
  ".svg": "image/svg+xml; charset=utf-8",
  ".png": "image/png",
  ".jpg": "image/jpeg",
  ".jpeg": "image/jpeg",
  ".ico": "image/x-icon"
};

const server = http.createServer(async (req, res) => {
  try {
    if (req.method === "POST" && req.url === "/api/diagnose") {
      const payload = await readJson(req);
      const startedAt = Date.now();
      const turnNumber = Number(payload.turnNumber) || 1;
      const result = await runMentorDiagnose(payload, {
        turnId: createTurnId(turnNumber),
        turnNumber,
        profile: {},
        issues: [],
        conversationSummaries: [],
        lastPhaseOfThisFile: payload.currentDebugPhase || "observation"
      });
      return sendJson(res, 200, {
        ok: true,
        text: result.text,
        turnContext: {
          ...result.turnContext,
          provider: payload.provider,
          model: payload.model,
          at: new Date().toISOString(),
          latencyMs: Date.now() - startedAt
        },
        memoryUpdateSummary: result.memoryUpdate?.summary || "Browser serve mode does not update memory.",
        recordFile: null
      });
    }

    if (req.method === "GET") {
      return serveStatic(req, res);
    }

    sendJson(res, 405, { ok: false, error: "Method not allowed" });
  } catch (error) {
    sendJson(res, error.status || 500, { ok: false, error: error.message || "Server error" });
  }
});

server.listen(PORT, () => {
  console.log(`Socrates Debug Lab running at http://localhost:${PORT}`);
});

async function serveStatic(req, res) {
  const url = new URL(req.url, `http://${req.headers.host}`);
  const requested = url.pathname === "/" ? "/index.html" : decodeURIComponent(url.pathname);
  const filePath = normalize(join(__dirname, requested));
  if (!filePath.startsWith(normalize(__dirname))) {
    return sendJson(res, 403, { ok: false, error: "Forbidden" });
  }
  try {
    const content = await readFile(filePath);
    res.writeHead(200, { "Content-Type": MIME[extname(filePath)] || "application/octet-stream" });
    res.end(content);
  } catch {
    sendJson(res, 404, { ok: false, error: "Not found" });
  }
}

async function readJson(req) {
  const chunks = [];
  for await (const chunk of req) chunks.push(chunk);
  if (!chunks.length) return {};
  try {
    return JSON.parse(Buffer.concat(chunks).toString("utf-8"));
  } catch {
    throw httpError(400, "Invalid JSON payload.");
  }
}

function sendJson(res, status, data) {
  res.writeHead(status, { "Content-Type": "application/json; charset=utf-8" });
  res.end(JSON.stringify(data));
}

function httpError(status, message) {
  const error = new Error(message);
  error.status = status;
  return error;
}

function createTurnId(turnNumber) {
  const stamp = new Date().toISOString().replace(/[-:TZ.]/g, "").slice(0, 14);
  const suffix = Math.random().toString(36).slice(2, 6);
  return `${stamp}-${String(turnNumber).padStart(3, "0")}-${suffix}`;
}
