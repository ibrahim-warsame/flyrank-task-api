const express = require("express");

const app = express();
const PORT = process.env.PORT || 3000;

// Describes the API: the "front door"
app.get("/", (req, res) => {
  res.json({ name: "Task API", version: "1.0", endpoints: ["/tasks"] });
});

// Liveness check used by monitoring tools
app.get("/health", (req, res) => {
  res.json({ status: "ok" });
});

app.listen(PORT, () => {
  console.log(`Task API listening on http://localhost:${PORT}`);
});
