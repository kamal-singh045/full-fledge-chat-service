import { Router } from 'express';
import healthRouter from './health.route';
import conversationRouter from './conversation.route';

const apiRouter = Router();

apiRouter.use('/', healthRouter, conversationRouter);

export default apiRouter;
