import express from "express";

const app = express();
app.get("/health", (_request, response) => response.json({ ok: true }));

const port = Number(process.env.PORT ?? 4000);
app.listen(port, () => {
  console.log(`API listening on ${port}`);
});
