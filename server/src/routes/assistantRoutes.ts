import { Router } from 'express';
import {
  handleAssistantMessage,
  handleAssistantStatus,
} from '../controllers/assistantController.js';

const router = Router();

router.get('/status', handleAssistantStatus);
router.post('/message', handleAssistantMessage);

export default router;
