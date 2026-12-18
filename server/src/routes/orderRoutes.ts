import { Router } from 'express';
import {
  handleCreateOrder,
  handleListOrders,
  handleMarkOrderPaid,
} from '../controllers/orderController.js';
import { validateIdParam } from '../middleware/validate.js';

const router = Router();

router.get('/', handleListOrders);
router.post('/', handleCreateOrder);
router.patch('/:id/mark-paid', validateIdParam('id'), handleMarkOrderPaid);

export default router;
