import { Router } from 'express';
import { healthController } from '../controllers';

const healthRouter = Router();
healthRouter.get('/health', healthController.checkHealth);

export default healthRouter;
