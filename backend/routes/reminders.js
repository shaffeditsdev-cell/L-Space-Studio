import { Router } from "express";
import { listReminders, findReminder, addReminder, editReminder, doneReminder, removeReminder } from "../lib/reminders.js";
import { waiting } from "../lib/meetings.js";
import { publicKey, addSub, dropSub } from "../lib/push.js";
import { requireRole } from "../middleware/auth.js";

// The To do List, for admins. The answer also says which minutes have new client comments, so one request keeps the menu up to date.
const r = Router();
r.use(requireRole("admin"));
const all = (res, status = 200) => res.status(status).set("Cache-Control", "no-store").json({ items: listReminders(), waiting: waiting() });
const one = (f) => (req, res) => { if (!findReminder(req.params.id)) return res.status(404).json({ error: "This was removed from the list", code: "not_found" }); f(req); all(res); };
r.get("/", (req, res) => all(res));
r.post("/", (req, res) => { addReminder(req.user, req.body); all(res, 201); });
r.get("/push", async (req, res) => res.json({ key: await publicKey() }));
r.post("/push", async (req, res) => { await addSub(req.user, req.body); res.status(201).json({ ok: true }); });
r.post("/push/off", async (req, res) => { await dropSub(String(req.body?.endpoint || "")); res.json({ ok: true }); });
r.put("/:id", one((req) => editReminder(req.params.id, req.body)));
r.post("/:id/done", one((req) => doneReminder(req.params.id, req.body?.on === true)));
r.delete("/:id", one((req) => removeReminder(req.params.id)));
export default r;
