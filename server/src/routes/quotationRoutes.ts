import { Router } from 'express';
import {
  handleCreateQuotation,
  handleGetQuotation,
  handleListQuotations,
  handleRejectQuotation,
} from '../controllers/quotationController.js';

const router = Router();

router.get('/', handleListQuotations);
router.post('/', handleCreateQuotation);
router.get('/:id', handleGetQuotation);
router.patch('/:id/reject', handleRejectQuotation);

export default router;
