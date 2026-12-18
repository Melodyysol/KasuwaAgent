import { Router } from 'express';
import {
  handleGetAgentLogs,
  handleGetDashboardSummary,
} from '../controllers/dashboardController.js';

const router = Router();

router.get('/dashboard/summary', handleGetDashboardSummary);
router.get('/agent-logs', handleGetAgentLogs);

export default router;
