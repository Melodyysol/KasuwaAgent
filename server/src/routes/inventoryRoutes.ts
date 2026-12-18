import { Router } from 'express';
import {
  handleCreateProduct,
  handleGetLowStock,
  handleGetProduct,
  handleListProducts,
  handleListStockMovements,
  handleRestockProduct,
  handleSearchProducts,
  handleUpdateProduct,
  handleUpdateProductPrice,
} from '../controllers/inventoryController.js';
import { validateIdParam } from '../middleware/validate.js';

const router = Router();

router.get('/', handleListProducts);
router.get('/search', handleSearchProducts);
router.get('/low-stock', handleGetLowStock);
router.get('/movements', handleListStockMovements);
router.get('/:id', validateIdParam('id'), handleGetProduct);
router.get('/:id/movements', validateIdParam('id'), handleListStockMovements);
router.post('/', handleCreateProduct);
router.patch('/:id', validateIdParam('id'), handleUpdateProduct);
router.patch('/:id/price', validateIdParam('id'), handleUpdateProductPrice);
router.post('/:id/restock', validateIdParam('id'), handleRestockProduct);

export default router;
