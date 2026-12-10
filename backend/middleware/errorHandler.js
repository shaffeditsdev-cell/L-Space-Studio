// JSON 404 for unknown API routes and one place that turns errors into JSON responses.
export function notFound(req, res) {
  res.status(404).json({ error: "Not found", code: "not_found" });
}

// eslint-disable-next-line no-unused-vars
export function errorHandler(err, req, res, next) {
  const status = err.status && err.status >= 400 && err.status < 600 ? err.status : 500;
  if (err.type === "entity.too.large") return res.status(413).json({ error: "File or request is too large", code: "too_large" });
  if (status >= 500 && !err.code) console.error(err);
  res.status(status).json({ error: status >= 500 && !err.code ? "Something went wrong on the server" : err.message, code: err.code || "server_error" });
}
