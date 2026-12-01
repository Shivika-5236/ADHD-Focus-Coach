import { Response } from 'express';
import mongoose from 'mongoose';
import Task from '../models/Task';
import { AuthRequest } from '../middleware/auth';
import { isDatabaseConnected } from '../utils/db';

const sanitizeSteps = (steps: unknown) => {
  if (!Array.isArray(steps)) return undefined;
  return steps.map((step: Record<string, unknown>, idx: number) => {
    const cleaned: Record<string, unknown> = {
      title: typeof step.title === 'string' ? step.title.trim() : 'Step',
      isCompleted: Boolean(step.isCompleted),
      isCurrent: Boolean(step.isCurrent),
      estimatedMinutes: typeof step.estimatedMinutes === 'number' ? step.estimatedMinutes : 5,
      position: typeof step.position === 'number' ? step.position : idx,
    };
    const candidateId = typeof step._id === 'string' ? step._id : typeof step.id === 'string' ? step.id : undefined;
    if (candidateId && mongoose.Types.ObjectId.isValid(candidateId)) {
      cleaned._id = candidateId;
    }
    return cleaned;
  });
};

// GET /api/v1/tasks
export const getTasks = async (req: AuthRequest, res: Response): Promise<void> => {
  try {
    if (!isDatabaseConnected()) {
      res.status(503).json({ error: 'Database unavailable. Please ensure MongoDB is connected.' });
      return;
    }
    const tasks = await Task.find({ userId: req.user?.id }).sort({ createdAt: -1 });
    res.json(tasks);
  } catch (error) {
    console.error('GetTasks error:', error);
    res.status(500).json({ error: 'Server error' });
  }
};

// POST /api/v1/tasks
export const createTask = async (req: AuthRequest, res: Response): Promise<void> => {
  try {
    const { title, notes, isToday, projectId, plannedMinutes, priority, steps } = req.body;
    if (!title) {
      res.status(400).json({ error: 'Task title is required' });
      return;
    }
    if (!isDatabaseConnected()) {
      res.status(503).json({ error: 'Database unavailable. Please ensure MongoDB is connected.' });
      return;
    }
    const task = await Task.create({
      userId: req.user?.id,
      title: title.trim(),
      notes: notes || '',
      isToday: isToday !== undefined ? isToday : true,
      projectId: projectId || undefined,
      plannedMinutes: plannedMinutes || 20,
      priority: priority || 'medium',
      steps: sanitizeSteps(steps) || [],
      state: 'CAPTURED',
      actualMinutes: 0,
    });
    res.status(201).json(task);
  } catch (error) {
    console.error('CreateTask error:', error);
    res.status(500).json({ error: 'Server error' });
  }
};

// PUT /api/v1/tasks/:id
export const updateTask = async (req: AuthRequest, res: Response): Promise<void> => {
  try {
    const body = { ...(req.body as Record<string, unknown>) };
    delete body._id;
    delete body.id;
    delete body.userId;
    delete body.createdAt;
    delete body.updatedAt;
    delete body.isProcessing;
    delete body.processingError;

    if (!isDatabaseConnected()) {
      res.status(503).json({ error: 'Database unavailable. Please ensure MongoDB is connected.' });
      return;
    }

    if (body.steps !== undefined) {
      body.steps = sanitizeSteps(body.steps);
    }

    const task = await Task.findOneAndUpdate(
      { _id: req.params.id, userId: req.user?.id },
      { $set: body },
      { returnDocument: 'after', runValidators: true }
    );
    if (!task) {
      res.status(404).json({ error: 'Task not found' });
      return;
    }
    res.json(task);
  } catch (error) {
    console.error('UpdateTask error:', error);
    res.status(500).json({ error: 'Server error' });
  }
};

// DELETE /api/v1/tasks/:id
export const deleteTask = async (req: AuthRequest, res: Response): Promise<void> => {
  try {
    if (!isDatabaseConnected()) {
      res.status(503).json({ error: 'Database unavailable. Please ensure MongoDB is connected.' });
      return;
    }
    const task = await Task.findOneAndDelete({ _id: req.params.id, userId: req.user?.id });
    if (!task) {
      res.status(404).json({ error: 'Task not found' });
      return;
    }
    res.json({ message: 'Task deleted successfully' });
  } catch (error) {
    console.error('DeleteTask error:', error);
    res.status(500).json({ error: 'Server error' });
  }
};
