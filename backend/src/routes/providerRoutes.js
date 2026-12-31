import { Router } from 'express';
import * as ctrl from '../controllers/providerController.js';
import * as settlement from '../controllers/providerSettlementController.js';
import { protect, restrictTo } from '../middleware/auth.js';

const router = Router();

router.get('/nearby', ctrl.getNearbyProviders);
router.get('/:id/public', ctrl.getPublicProviderProfile);
router.post('/register', protect, ctrl.registerProvider);
router.get('/me', protect, restrictTo('provider'), ctrl.getMyProviderProfile);
router.get('/me/settlements', protect, restrictTo('provider'), settlement.getMyProviderSettlements);
router.patch('/me', protect, restrictTo('provider'), ctrl.updateProvider);
router.patch('/online', protect, restrictTo('provider'), ctrl.toggleOnline);
router.patch('/location', protect, restrictTo('provider'), ctrl.updateLocation);
router.patch('/shop-location-change-request', protect, restrictTo('provider'), ctrl.requestShopLocationChange);
router.get('/settings', protect, restrictTo('provider'), ctrl.getProviderSettings);
router.patch('/settings', protect, restrictTo('provider'), ctrl.updateProviderSettings);
router.get('/availability', protect, restrictTo('provider'), ctrl.getProviderAvailability);
router.patch('/availability', protect, restrictTo('provider'), ctrl.updateProviderAvailability);

export default router;
