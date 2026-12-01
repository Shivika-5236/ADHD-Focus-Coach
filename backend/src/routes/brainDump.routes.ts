import { Router } from 'express';
import {
  getBrainDumps,
  createBrainDump,
  updateBrainDump,
  deleteBrainDump,
} from '../controllers/brainDump.controller';
import { authenticate } from '../middleware/auth';

const router = Router();
router.use(authenticate);

router.get('/', getBrainDumps);
router.post('/', createBrainDump);
router.put('/:id', updateBrainDump);
router.delete('/:id', deleteBrainDump);

export default router;
