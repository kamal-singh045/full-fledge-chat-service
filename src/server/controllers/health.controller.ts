import { RequestHandler } from "express";

class HealthController {
  checkHealth: RequestHandler = (_req, res) => {
    res.json({ ok: true, message: 'ok' });
  }
}

export const healthController = new HealthController();
