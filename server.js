const express = require("express");
const { checkHost, parseHost } = require("./host-check");
const path = require("path");

const hosted = process.env.VERCEL === "1";
const app = express();
app.disable("x-powered-by");
app.use(express.urlencoded({ extended: false, limit: "2kb", parameterLimit: 4 }));
app.use(express.static(path.join(__dirname, "public")));

const recent = [
  { host: "shop-printer.club", status: "up", detail: "1 packet, 12 ms" },
  { host: "booth-cam.club", status: "down", detail: "no reply" }
];

function escapeHtml(value) {
  return String(value)
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;");
}

function page(error, result) {
  const rows = recent
    .map(
      (row) => `<tr><td>${escapeHtml(row.host)}</td><td>${escapeHtml(row.status)}</td><td>${escapeHtml(row.detail)}</td></tr>`
    )
    .join("");
  const card = result
    ? `<article class="card"><p class="status">${escapeHtml(result.status)}</p><h2>${escapeHtml(result.host)}</h2><pre>${escapeHtml(result.detail)}</pre></article>`
    : "";
  return `<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="utf-8">
  <meta name="viewport" content="width=device-width, initial-scale=1">
  <title>Reach</title>
  <link rel="stylesheet" href="/styles.css">
</head>
<body>
  <div class="shell">
    <header class="top">
      <a class="brand" href="/"><span class="mark">Rh</span><span><strong>Reach</strong><em>Is the host up?</em></span></a>
    </header>
    <main>
      <section class="hero">
        <h1>One host. One reply.</h1>
        <p class="lede">${hosted
          ? "Reach checks whether a public host accepts a TCP connection on port 443."
          : "Reach sends one ICMP ping to a hostname or IP address."}</p>
      </section>
      <form method="post" action="/" class="stack">
        <label><span>Host</span><input name="host" placeholder="example.com" maxlength="254" required></label>
        <button type="submit">Check</button>
      </form>
      ${error ? `<p class="flash">${escapeHtml(error)}</p>` : ""}
      ${card}
      <h2 class="section">Example checks</h2>
      <table>
        <thead><tr><th>Host</th><th>Status</th><th>Reply</th></tr></thead>
        <tbody>${rows}</tbody>
      </table>
    </main>
    <footer>Reach is unofficial. New checks are not saved.</footer>
  </div>
</body>
</html>`;
}

app.get("/health", (_req, res) => {
  res.json({ ok: true });
});

app.get("/", (_req, res) => {
  res.type("html").send(page(null, null));
});

app.post("/", async (req, res) => {
  const host = parseHost(req.body?.host);
  res.set("Cache-Control", "no-store");
  if (!host) {
    return res.status(400).type("html").send(page("Enter one hostname or IP address.", null));
  }

  const result = await checkHost(host, hosted);
  if (result.status === "blocked") {
    return res.status(400).type("html").send(page(result.detail, null));
  }
  if (result.status === "error") res.status(503);
  return res.type("html").send(page(null, { host, ...result }));
});

if (require.main === module) {
  const port = Number(process.env.PORT || 3000);
  app.listen(port, process.env.BIND_HOST || "127.0.0.1", () => {
    console.log("Reach listening on " + port);
  });
}

module.exports = app;
