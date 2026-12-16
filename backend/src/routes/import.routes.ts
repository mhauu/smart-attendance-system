import { Router } from 'express';
import { ImportController } from '../controllers/import.controller';
import { authenticate } from '../middleware/authenticate';
import { authorize } from '../middleware/authorize';
import { uploadExcelFile } from '../middleware/upload';

const router = Router();
const controller = new ImportController();

router.use(authenticate, authorize('ADMIN'));

router.get('/template', (req, res, next) => controller.downloadTemplate(req, res, next));
router.post('/preview', uploadExcelFile.single('file'), controller.preview);
router.post('/execute', controller.execute);
router.get('/current', controller.current);
router.post('/:id/cancel', controller.cancel);

export default router;
