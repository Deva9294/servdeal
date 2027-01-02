import { Router } from 'express';
import * as ctrl from '../controllers/skillController.js';
import { protect, restrictTo } from '../middleware/auth.js';
import { workPhotoUpload } from '../middleware/workPhotoUpload.js';

const router = Router();

router.get('/admin/worker-catalogue', protect, restrictTo('admin', 'superadmin'), ctrl.getAdminWorkerSkills);
router.get('/', ctrl.listSkills);
router.post('/', protect, restrictTo('admin', 'superadmin'), ctrl.createSkill);
router.post('/:id/image', protect, restrictTo('admin', 'superadmin'), workPhotoUpload.single('image'), ctrl.uploadWorkerSkillImage);

export default router;


