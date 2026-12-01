import { Response } from 'express';
import mongoose from 'mongoose';
import BrainDump from '../models/BrainDump';
import { AuthRequest } from '../middleware/auth';
import { isDatabaseConnected } from '../utils/db';

const sanitizeExtractedTasks = (tasks: unknown) => {
  if (!Array.isArray(tasks)) return undefined;
  return tasks
    .filter((t): t is Record<string, unknown> => Boolean(t && typeof t === 'object'))
    .map(t => {
      const priority =
        t.priority === 'low' || t.priority === 'medium' || t.priority === 'high' ? t.priority : 'medium';
      const rawMinutes = typeof t.plannedMinutes === 'number' ? t.plannedMinutes : Number(t.plannedMinutes);
      const plannedMinutes =
        Number.isFinite(rawMinutes) && rawMinutes > 0 ? Math.min(180, Math.max(5, Math.round(rawMinutes))) : 20;

      const rawSteps = Array.isArray(t.steps) ? t.steps : [];
      const steps = rawSteps
        .filter((s): s is Record<string, unknown> => Boolean(s && typeof s === 'object'))
        .map((s, idx) => ({
          title: typeof s.title === 'string' && s.title.trim() ? s.title.trim() : `Step ${idx + 1}`,
          estimatedMinutes:
            typeof s.estimatedMinutes === 'number' && s.estimatedMinutes > 0
              ? Math.min(60, Math.max(1, Math.round(s.estimatedMinutes)))
              : 5,
          isCurrent: Boolean(s.isCurrent),
        }));

      const cleaned: Record<string, unknown> = {
        title: typeof t.title === 'string' && t.title.trim() ? t.title.trim() : 'Task',
        notes: typeof t.notes === 'string' ? t.notes.trim() : '',
        priority,
        plannedMinutes,
        isToday: typeof t.isToday === 'boolean' ? t.isToday : true,
        steps,
      };

      if (typeof t.suggestedProjectId === 'string' && t.suggestedProjectId.trim()) {
        cleaned.suggestedProjectId = t.suggestedProjectId.trim();
      }
      if (typeof t.addedTaskId === 'string' && t.addedTaskId.trim()) {
        cleaned.addedTaskId = t.addedTaskId.trim();
      }
      const candidateId = typeof t._id === 'string' ? t._id : typeof t.id === 'string' ? t.id : undefined;
      if (candidateId && mongoose.Types.ObjectId.isValid(candidateId)) {
        cleaned._id = candidateId;
      }

      return cleaned;
    });
};

// GET /api/v1/brain-dumps
export const getBrainDumps = async (req: AuthRequest, res: Response): Promise<void> => {
  try {
    if (!isDatabaseConnected()) {
      res.status(503).json({ error: 'Database unavailable. Please ensure MongoDB is connected.' });
      return;
    }
    const notes = await BrainDump.find({ userId: req.user?.id }).sort({ createdAt: -1 });
    res.json(notes);
  } catch (error) {
    console.error('GetBrainDumps error:', error);
    res.status(500).json({ error: 'Server error' });
  }
};

// POST /api/v1/brain-dumps
export const createBrainDump = async (req: AuthRequest, res: Response): Promise<void> => {
  try {
    const { title, rawText, inputMode, summary, keyThemes, extractedTasks, aiStatus, aiError } = req.body;
    if (!rawText || typeof rawText !== 'string' || !rawText.trim()) {
      res.status(400).json({ error: 'Brain dump text is required' });
      return;
    }
    if (!isDatabaseConnected()) {
      res.status(503).json({ error: 'Database unavailable. Please ensure MongoDB is connected.' });
      return;
    }

    const fallbackTitle = rawText.trim().split(/[\n.!?]/)[0].trim().slice(0, 60) || 'Brain Dump Note';
    const note = await BrainDump.create({
      userId: req.user?.id,
      title: typeof title === 'string' && title.trim() ? title.trim() : fallbackTitle,
      rawText: rawText.trim(),
      inputMode: inputMode === 'voice' || inputMode === 'mixed' ? inputMode : 'typed',
      summary: typeof summary === 'string' ? summary.trim() : undefined,
      keyThemes: Array.isArray(keyThemes) ? keyThemes.map(String).slice(0, 6) : [],
      extractedTasks: sanitizeExtractedTasks(extractedTasks) || [],
      aiStatus: aiStatus === 'completed' || aiStatus === 'failed' ? aiStatus : 'pending',
      aiError: typeof aiError === 'string' ? aiError : undefined,
    });

    res.status(201).json(note);
  } catch (error) {
    console.error('CreateBrainDump error:', error);
    res.status(500).json({ error: 'Server error' });
  }
};

// PUT /api/v1/brain-dumps/:id
export const updateBrainDump = async (req: AuthRequest, res: Response): Promise<void> => {
  try {
    if (!isDatabaseConnected()) {
      res.status(503).json({ error: 'Database unavailable. Please ensure MongoDB is connected.' });
      return;
    }

    const body = { ...(req.body as Record<string, unknown>) };
    delete body._id;
    delete body.id;
    delete body.userId;
    delete body.createdAt;
    delete body.updatedAt;

    if (body.extractedTasks !== undefined) {
      body.extractedTasks = sanitizeExtractedTasks(body.extractedTasks);
    }

    const note = await BrainDump.findOneAndUpdate(
      { _id: req.params.id, userId: req.user?.id },
      { $set: body },
      { returnDocument: 'after', runValidators: true }
    );

    if (!note) {
      res.status(404).json({ error: 'Brain dump note not found' });
      return;
    }

    res.json(note);
  } catch (error) {
    console.error('UpdateBrainDump error:', error);
    res.status(500).json({ error: 'Server error' });
  }
};

// DELETE /api/v1/brain-dumps/:id
export const deleteBrainDump = async (req: AuthRequest, res: Response): Promise<void> => {
  try {
    if (!isDatabaseConnected()) {
      res.status(503).json({ error: 'Database unavailable. Please ensure MongoDB is connected.' });
      return;
    }

    const note = await BrainDump.findOneAndDelete({ _id: req.params.id, userId: req.user?.id });
    if (!note) {
      res.status(404).json({ error: 'Brain dump note not found' });
      return;
    }

    res.json({ message: 'Brain dump note deleted' });
  } catch (error) {
    console.error('DeleteBrainDump error:', error);
    res.status(500).json({ error: 'Server error' });
  }
};
