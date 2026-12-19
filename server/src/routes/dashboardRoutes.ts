import { Router } from 'express';
import {
  handleGetAgentLogs,
  handleGetDashboardSummary,
  handleExportSalesReport,
} from '../controllers/dashboardController.js';

const router = Router();

router.get('/dashboard/summary', handleGetDashboardSummary);
router.get('/agent-logs', handleGetAgentLogs);
router.get('/export/sales-report.csv', handleExportSalesReport);

export default router;
