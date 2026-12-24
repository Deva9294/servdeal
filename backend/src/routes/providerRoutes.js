import { Router } from 'express';
import * as ctrl from '../controllers/providerController.js';
import * as payout from '../controllers/providerPayoutController.js';
import { protect, restrictTo } from '../middleware/auth.js';

const router = Router();

router.get('/nearby', ctrl.getNearbyProviders);
router.get('/:id/public', ctrl.getPublicProviderProfile);
router.post('/register', protect, ctrl.registerProvider);
router.get('/me', protect, restrictTo('provider'), ctrl.getMyProviderProfile);
router.get('/me/payouts', protect, restrictTo('provider'), payout.getMyPayouts);
router.post('/me/payouts', protect, restrictTo('provider'), payout.requestProviderPayout);
router.patch('/me', protect, restrictTo('provider'), ctrl.updateProvider);
router.patch('/online', protect, restrictTo('provider'), ctrl.toggleOnline);
router.patch('/shop-location', protect, restrictTo('provider'), ctrl.updateShopLocation);
router.patch('/location', protect, restrictTo('provider'), ctrl.updateLocation);
router.get('/settings', protect, restrictTo('provider'), ctrl.getProviderSettings);
router.patch('/settings', protect, restrictTo('provider'), ctrl.updateProviderSettings);
router.get('/availability', protect, restrictTo('provider'), ctrl.getProviderAvailability);
router.patch('/availability', protect, restrictTo('provider'), ctrl.updateProviderAvailability);

export default router;
