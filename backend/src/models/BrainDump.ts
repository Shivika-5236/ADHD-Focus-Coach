import mongoose, { Document, Schema } from 'mongoose';

export interface IBrainDumpStep {
  title: string;
  estimatedMinutes: number;
  isCurrent: boolean;
}

export interface IBrainDumpExtractedTask {
  _id?: mongoose.Types.ObjectId;
  title: string;
  notes: string;
  priority: 'low' | 'medium' | 'high';
  plannedMinutes: number;
  isToday: boolean;
  suggestedProjectId?: string;
  steps: IBrainDumpStep[];
  addedTaskId?: string;
}

export interface IBrainDump extends Document {
  userId: mongoose.Types.ObjectId;
  title: string;
  rawText: string;
  inputMode: 'typed' | 'voice' | 'mixed';
  summary?: string;
  keyThemes: string[];
  extractedTasks: IBrainDumpExtractedTask[];
  aiStatus: 'pending' | 'completed' | 'failed';
  aiError?: string;
  createdAt: Date;
  updatedAt: Date;
}

const BrainDumpStepSchema = new Schema<IBrainDumpStep>(
  {
    title: { type: String, required: true, trim: true },
    estimatedMinutes: { type: Number, default: 5 },
    isCurrent: { type: Boolean, default: false },
  },
  { _id: false }
);

const BrainDumpExtractedTaskSchema = new Schema<IBrainDumpExtractedTask>({
  title: { type: String, required: true, trim: true },
  notes: { type: String, default: '' },
  priority: { type: String, enum: ['low', 'medium', 'high'], default: 'medium' },
  plannedMinutes: { type: Number, default: 20 },
  isToday: { type: Boolean, default: true },
  suggestedProjectId: { type: String, default: undefined },
  steps: { type: [BrainDumpStepSchema], default: [] },
  addedTaskId: { type: String, default: undefined },
});

const BrainDumpSchema = new Schema<IBrainDump>(
  {
    userId: { type: Schema.Types.ObjectId, ref: 'User', required: true, index: true },
    title: { type: String, required: true, trim: true },
    rawText: { type: String, required: true },
    inputMode: { type: String, enum: ['typed', 'voice', 'mixed'], default: 'typed' },
    summary: { type: String, default: undefined },
    keyThemes: { type: [String], default: [] },
    extractedTasks: { type: [BrainDumpExtractedTaskSchema], default: [] },
    aiStatus: { type: String, enum: ['pending', 'completed', 'failed'], default: 'pending' },
    aiError: { type: String, default: undefined },
  },
  { timestamps: true }
);

export default mongoose.model<IBrainDump>('BrainDump', BrainDumpSchema);
