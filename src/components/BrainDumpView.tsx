import React, { useState, useEffect, useRef, useCallback } from 'react';
import {
  Brain,
  Mic,
  MicOff,
  Sparkles,
  Loader2,
  Plus,
  CheckCircle2,
  Trash2,
  Clock,
  RefreshCw,
  ChevronDown,
  ChevronUp,
  ArrowRight,
  Keyboard,
  AlertCircle,
  Calendar,
} from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import { useTaskContext } from '../context/TaskContext';
import { api } from '../services/api';
import type { BrainDumpNote, BrainDumpExtractedTask, TaskStep } from '../types/task';

const STORAGE_KEY = 'adhd_focus_brain_dumps_v1';

interface SpeechRecognitionEventLike {
  resultIndex: number;
  results: {
    length: number;
    [index: number]: {
      isFinal: boolean;
      [altIndex: number]: { transcript: string };
    };
  };
}

interface SpeechRecognitionErrorEventLike {
  error: string;
}

interface SpeechRecognitionLike {
  continuous: boolean;
  interimResults: boolean;
  lang: string;
  onresult: ((event: SpeechRecognitionEventLike) => void) | null;
  onerror: ((event: SpeechRecognitionErrorEventLike) => void) | null;
  onend: (() => void) | null;
  start: () => void;
  stop: () => void;
}

type SpeechRecognitionConstructor = new () => SpeechRecognitionLike;

function getSpeechRecognitionConstructor(): SpeechRecognitionConstructor | null {
  if (typeof window === 'undefined') return null;
  const w = window as unknown as {
    SpeechRecognition?: SpeechRecognitionConstructor;
    webkitSpeechRecognition?: SpeechRecognitionConstructor;
  };
  return w.SpeechRecognition || w.webkitSpeechRecognition || null;
}

function normalizeServerNote(raw: any): BrainDumpNote {
  return {
    id: String(raw._id || raw.id),
    title: raw.title || 'Brain Dump Note',
    rawText: raw.rawText || '',
    inputMode: raw.inputMode === 'voice' || raw.inputMode === 'mixed' ? raw.inputMode : 'typed',
    summary: raw.summary,
    keyThemes: Array.isArray(raw.keyThemes) ? raw.keyThemes : [],
    extractedTasks: Array.isArray(raw.extractedTasks)
      ? raw.extractedTasks.map((t: any, idx: number) => ({
          id: String(t._id || t.id || `bd-task-${idx}`),
          title: t.title || 'Task',
          notes: t.notes || '',
          priority: t.priority === 'low' || t.priority === 'high' ? t.priority : 'medium',
          plannedMinutes: typeof t.plannedMinutes === 'number' ? t.plannedMinutes : 20,
          isToday: typeof t.isToday === 'boolean' ? t.isToday : true,
          suggestedProjectId: t.suggestedProjectId,
          steps: Array.isArray(t.steps) ? t.steps : [],
          addedTaskId: t.addedTaskId,
        }))
      : [],
    aiStatus: raw.aiStatus === 'completed' || raw.aiStatus === 'failed' ? raw.aiStatus : 'pending',
    aiError: raw.aiError,
    createdAt: raw.createdAt || new Date().toISOString(),
    updatedAt: raw.updatedAt || new Date().toISOString(),
  };
}

function formatRelativeTime(iso: string): string {
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return '';
  const diffMs = Date.now() - date.getTime();
  const diffMin = Math.floor(diffMs / 60000);
  if (diffMin < 1) return 'Just now';
  if (diffMin < 60) return `${diffMin}m ago`;
  const diffHr = Math.floor(diffMin / 60);
  if (diffHr < 24) return `${diffHr}h ago`;
  return date.toLocaleDateString(undefined, { month: 'short', day: 'numeric' });
}

interface BrainDumpViewProps {
  onOpenTaskDetail: (taskId: string) => void;
}

export const BrainDumpView: React.FC<BrainDumpViewProps> = ({ onOpenTaskDetail }) => {
  const { isAuthenticated } = useAuth();
  const { projects, createTask } = useTaskContext();

  const [notes, setNotes] = useState<BrainDumpNote[]>(() => {
    try {
      const saved = localStorage.getItem(STORAGE_KEY);
      return saved ? (JSON.parse(saved) as BrainDumpNote[]) : [];
    } catch {
      return [];
    }
  });
  const [isLoadingNotes, setIsLoadingNotes] = useState(false);

  // Composer state
  const [draftText, setDraftText] = useState('');
  const [interimText, setInterimText] = useState('');
  const [usedTyping, setUsedTyping] = useState(false);
  const [usedVoice, setUsedVoice] = useState(false);
  const [isListening, setIsListening] = useState(false);
  const [voiceError, setVoiceError] = useState<string | null>(null);
  const [isSaving, setIsSaving] = useState(false);

  // Per-note UI state
  const [expandedRawIds, setExpandedRawIds] = useState<Record<string, boolean>>({});
  const [expandedTaskSteps, setExpandedTaskSteps] = useState<Record<string, boolean>>({});
  const [addingTaskKey, setAddingTaskKey] = useState<string | null>(null);

  const recognitionRef = useRef<SpeechRecognitionLike | null>(null);
  const isListeningRef = useRef(false);
  const speechSupported = Boolean(getSpeechRecognitionConstructor());

  // Persist local cache
  useEffect(() => {
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(notes));
    } catch {
      // Ignore storage quota errors
    }
  }, [notes]);

  // Load from backend when authenticated
  useEffect(() => {
    if (!isAuthenticated) return;
    let active = true;
    setIsLoadingNotes(true);
    api.brainDumps
      .getAll()
      .then(serverNotes => {
        if (!active) return;
        setNotes(serverNotes.map(normalizeServerNote));
      })
      .catch(() => {
        // Keep local cache if backend/DB is offline
      })
      .finally(() => {
        if (active) setIsLoadingNotes(false);
      });
    return () => {
      active = false;
    };
  }, [isAuthenticated]);

  // Cleanup speech recognition on unmount
  useEffect(() => {
    return () => {
      isListeningRef.current = false;
      try {
        recognitionRef.current?.stop();
      } catch {
        // ignore
      }
    };
  }, []);

  const stopListening = useCallback(() => {
    isListeningRef.current = false;
    setIsListening(false);
    setInterimText('');
    try {
      recognitionRef.current?.stop();
    } catch {
      // ignore
    }
    recognitionRef.current = null;
  }, []);

  const startListening = useCallback(() => {
    const SpeechRec = getSpeechRecognitionConstructor();
    if (!SpeechRec) {
      setVoiceError('Voice dictation is not supported in this browser. Try Chrome, Edge, or Safari.');
      return;
    }

    setVoiceError(null);
    const recognition = new SpeechRec();
    recognition.continuous = true;
    recognition.interimResults = true;
    recognition.lang = navigator.language || 'en-US';

    recognition.onresult = (event: SpeechRecognitionEventLike) => {
      let finalChunk = '';
      let interimChunk = '';
      for (let i = event.resultIndex; i < event.results.length; i++) {
        const res = event.results[i];
        const transcript = res[0]?.transcript || '';
        if (res.isFinal) {
          finalChunk += transcript;
        } else {
          interimChunk += transcript;
        }
      }

      if (finalChunk.trim()) {
        setUsedVoice(true);
        setDraftText(prev => {
          const trimmedPrev = prev.trimEnd();
          const separator = trimmedPrev.length > 0 ? ' ' : '';
          return `${trimmedPrev}${separator}${finalChunk.trim()}`;
        });
      }
      setInterimText(interimChunk.trim());
    };

    recognition.onerror = (event: SpeechRecognitionErrorEventLike) => {
      if (event.error === 'not-allowed' || event.error === 'service-not-allowed') {
        setVoiceError('Microphone access was denied. Please allow mic permissions to dictate.');
        stopListening();
      } else if (event.error === 'no-speech') {
        // Ignore brief silence in continuous mode
      } else if (event.error !== 'aborted') {
        setVoiceError(`Voice input paused (${event.error}). You can keep typing or tap Speak again.`);
        stopListening();
      }
    };

    recognition.onend = () => {
      // Restart automatically if user hasn't clicked Stop
      if (isListeningRef.current) {
        try {
          recognition.start();
        } catch {
          stopListening();
        }
      } else {
        setIsListening(false);
        setInterimText('');
      }
    };

    recognitionRef.current = recognition;
    isListeningRef.current = true;
    setIsListening(true);
    try {
      recognition.start();
    } catch {
      setVoiceError('Could not start microphone. Please try again.');
      stopListening();
    }
  }, [stopListening]);

  const toggleListening = () => {
    if (isListening) {
      stopListening();
    } else {
      startListening();
    }
  };

  const runAiSummaryForNote = async (noteId: string, rawText: string) => {
    // Mark pending
    setNotes(prev =>
      prev.map(n => (n.id === noteId ? { ...n, aiStatus: 'pending', aiError: undefined } : n))
    );

    try {
      const aiResult = await api.ai.summarizeBrainDump({
        rawText,
        projects: projects.map(p => ({ id: p.id, name: p.name })),
      });

      const now = Date.now();
      const extractedTasks: BrainDumpExtractedTask[] = (aiResult.tasks || []).map((t, idx) => ({
        id: `bd-task-${now}-${idx}`,
        title: t.title,
        notes: t.notes,
        priority: t.priority,
        plannedMinutes: t.plannedMinutes,
        isToday: t.isToday,
        suggestedProjectId: t.suggestedProjectId,
        steps: t.steps || [],
      }));

      const updates = {
        title: aiResult.title,
        summary: aiResult.summary,
        keyThemes: aiResult.keyThemes || [],
        extractedTasks,
        aiStatus: 'completed' as const,
        aiError: undefined,
        updatedAt: new Date().toISOString(),
      };

      setNotes(prev => prev.map(n => (n.id === noteId ? { ...n, ...updates } : n)));

      if (isAuthenticated && !noteId.startsWith('local-bd-')) {
        const saved = await api.brainDumps.update(noteId, updates).catch(() => null);
        if (saved) {
          setNotes(prev => prev.map(n => (n.id === noteId ? normalizeServerNote(saved) : n)));
        }
      }
    } catch (err) {
      const message = err instanceof Error ? err.message : 'AI summary failed. You can retry anytime.';
      setNotes(prev =>
        prev.map(n => (n.id === noteId ? { ...n, aiStatus: 'failed', aiError: message } : n))
      );
      if (isAuthenticated && !noteId.startsWith('local-bd-')) {
        api.brainDumps.update(noteId, { aiStatus: 'failed', aiError: message }).catch(() => {});
      }
    }
  };

  const handleSaveBrainDump = async () => {
    const combinedText = [draftText.trim(), interimText.trim()].filter(Boolean).join(' ').trim();
    if (!combinedText || isSaving) return;

    if (isListening) {
      stopListening();
    }

    setIsSaving(true);
    const inputMode: 'typed' | 'voice' | 'mixed' =
      usedVoice && usedTyping ? 'mixed' : usedVoice ? 'voice' : 'typed';

    const fallbackTitle = combinedText.split(/[\n.!?]/)[0].trim().slice(0, 60) || 'Brain Dump Note';
    const tempId = `local-bd-${Date.now()}`;
    const nowIso = new Date().toISOString();

    const optimisticNote: BrainDumpNote = {
      id: tempId,
      title: fallbackTitle,
      rawText: combinedText,
      inputMode,
      keyThemes: [],
      extractedTasks: [],
      aiStatus: 'pending',
      createdAt: nowIso,
      updatedAt: nowIso,
    };

    setNotes(prev => [optimisticNote, ...prev]);
    setDraftText('');
    setInterimText('');
    setUsedTyping(false);
    setUsedVoice(false);
    setVoiceError(null);

    let persistedId = tempId;
    if (isAuthenticated) {
      try {
        const created = await api.brainDumps.create({
          title: fallbackTitle,
          rawText: combinedText,
          inputMode,
          aiStatus: 'pending',
        });
        const normalized = normalizeServerNote(created);
        persistedId = normalized.id;
        setNotes(prev => prev.map(n => (n.id === tempId ? normalized : n)));
      } catch {
        // Keep local note if server/DB is offline
      }
    }

    setIsSaving(false);
    await runAiSummaryForNote(persistedId, combinedText);
  };

  const handleDeleteNote = async (noteId: string) => {
    setNotes(prev => prev.filter(n => n.id !== noteId));
    if (isAuthenticated && !noteId.startsWith('local-bd-')) {
      api.brainDumps.delete(noteId).catch(() => {});
    }
  };

  const handleAddExtractedTask = async (
    noteId: string,
    extracted: BrainDumpExtractedTask,
    addToToday: boolean
  ) => {
    const key = `${noteId}:${extracted.id}`;
    if (extracted.addedTaskId || addingTaskKey === key) return;

    setAddingTaskKey(key);
    try {
      const steps: TaskStep[] = (extracted.steps || []).map((s, idx) => ({
        id: `step-${Date.now()}-${idx}`,
        title: s.title,
        estimatedMinutes: s.estimatedMinutes,
        isCompleted: false,
        isCurrent: idx === 0,
      }));

      const createdTask = await createTask(
        extracted.title,
        extracted.notes,
        addToToday,
        extracted.suggestedProjectId,
        {
          priority: extracted.priority,
          plannedMinutes: extracted.plannedMinutes,
          steps,
        }
      );

      let updatedExtractedTasks: BrainDumpExtractedTask[] = [];
      setNotes(prev =>
        prev.map(n => {
          if (n.id !== noteId) return n;
          updatedExtractedTasks = n.extractedTasks.map(t =>
            t.id === extracted.id ? { ...t, addedTaskId: createdTask.id, isToday: addToToday } : t
          );
          return { ...n, extractedTasks: updatedExtractedTasks };
        })
      );

      if (isAuthenticated && !noteId.startsWith('local-bd-')) {
        api.brainDumps
          .update(noteId, { extractedTasks: updatedExtractedTasks })
          .catch(() => {});
      }
    } finally {
      setAddingTaskKey(null);
    }
  };

  const handleAddAllTasks = async (note: BrainDumpNote) => {
    const pending = note.extractedTasks.filter(t => !t.addedTaskId);
    for (const item of pending) {
      await handleAddExtractedTask(note.id, item, item.isToday);
    }
  };

  const handleComposerKeyDown = (e: React.KeyboardEvent<HTMLTextAreaElement>) => {
    if ((e.metaKey || e.ctrlKey) && e.key === 'Enter') {
      e.preventDefault();
      handleSaveBrainDump();
    }
  };

  const priorityBadgeStyle = (priority: 'low' | 'medium' | 'high'): React.CSSProperties => {
    if (priority === 'high') {
      return {
        background: 'var(--warning-tint)',
        color: 'var(--status-warning)',
        border: '1px solid var(--warning-border)',
      };
    }
    if (priority === 'medium') {
      return {
        background: 'var(--priority-tint)',
        color: 'var(--accent-priority)',
        border: '1px solid var(--priority-border)',
      };
    }
    return {
      background: 'var(--bg-surface-elevated)',
      color: 'var(--text-secondary)',
      border: '1px solid var(--border-subtle)',
    };
  };

  return (
    <div style={{ maxWidth: 'var(--container-lg)', margin: '0 auto', display: 'flex', flexDirection: 'column', gap: 'var(--space-6)' }}>
      {/* Header */}
      <header style={{ display: 'flex', flexDirection: 'column', gap: 'var(--space-2)' }}>
        <div style={{ display: 'flex', alignItems: 'center', gap: 'var(--space-3)' }}>
          <div
            style={{
              width: '40px',
              height: '40px',
              borderRadius: 'var(--radius-lg)',
              background: 'var(--primary-tint)',
              border: '1px solid var(--primary-border)',
              color: 'var(--accent-primary)',
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'center',
              flexShrink: 0,
            }}
          >
            <Brain size={22} />
          </div>
          <div>
            <h1
              style={{
                fontFamily: 'var(--font-display)',
                fontSize: 'var(--text-2xl)',
                fontWeight: 700,
                color: 'var(--text-primary)',
                margin: 0,
                letterSpacing: '-0.02em',
              }}
            >
              Brain Dump
            </h1>
            <p style={{ margin: '2px 0 0', fontSize: 'var(--text-sm)', color: 'var(--text-secondary)' }}>
              Type or speak freely to clear your mind. When you save, AI summarizes your note and extracts tasks for later.
            </p>
          </div>
        </div>
      </header>

      {/* Capture Box */}
      <section
        aria-label="New Brain Dump"
        style={{
          background: 'var(--bg-surface)',
          border: '1px solid var(--border-subtle)',
          borderRadius: 'var(--radius-xl)',
          padding: 'var(--space-5)',
          boxShadow: 'var(--shadow-subtle)',
          display: 'flex',
          flexDirection: 'column',
          gap: 'var(--space-4)',
        }}
      >
        <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', flexWrap: 'wrap', gap: 'var(--space-2)' }}>
          <span style={{ fontSize: 'var(--text-sm)', fontWeight: 600, color: 'var(--text-primary)' }}>
            What&apos;s on your mind?
          </span>

          <div style={{ display: 'flex', alignItems: 'center', gap: 'var(--space-2)' }}>
            <button
              type="button"
              onClick={toggleListening}
              disabled={!speechSupported && !isListening}
              title={
                speechSupported
                  ? isListening
                    ? 'Stop voice dictation'
                    : 'Start voice dictation'
                  : 'Voice dictation not supported in this browser'
              }
              style={{
                display: 'inline-flex',
                alignItems: 'center',
                gap: '8px',
                padding: '7px 14px',
                borderRadius: 'var(--radius-full)',
                fontSize: 'var(--text-xs)',
                fontWeight: 600,
                cursor: speechSupported ? 'pointer' : 'not-allowed',
                border: isListening ? '1px solid var(--status-danger)' : '1px solid var(--primary-border)',
                background: isListening ? 'rgba(184, 74, 74, 0.12)' : 'var(--primary-tint)',
                color: isListening ? 'var(--status-danger)' : 'var(--accent-primary)',
                transition: 'all 0.15s ease',
              }}
            >
              {isListening ? <MicOff size={14} /> : <Mic size={14} />}
              {isListening ? 'Stop Speaking' : 'Speak'}
            </button>
          </div>
        </div>

        <textarea
          value={draftText}
          onChange={e => {
            setDraftText(e.target.value);
            if (e.target.value.trim()) setUsedTyping(true);
          }}
          onKeyDown={handleComposerKeyDown}
          placeholder="Dump everything here — half-formed ideas, worries, reminders, tasks you've been putting off... Or tap Speak and talk it out."
          rows={5}
          style={{
            width: '100%',
            resize: 'vertical',
            minHeight: '130px',
            padding: 'var(--space-4)',
            borderRadius: 'var(--radius-lg)',
            border: '1px solid var(--border-subtle)',
            background: 'var(--bg-canvas)',
            color: 'var(--text-primary)',
            fontSize: 'var(--text-base)',
            lineHeight: 'var(--leading-relaxed)',
            fontFamily: 'var(--font-sans)',
            outline: 'none',
            boxSizing: 'border-box',
          }}
        />

        {/* Live Voice Interim Transcript */}
        {isListening && (
          <div
            style={{
              display: 'flex',
              alignItems: 'center',
              gap: '10px',
              padding: '10px 14px',
              borderRadius: 'var(--radius-md)',
              background: 'var(--primary-tint)',
              border: '1px solid var(--primary-border)',
              fontSize: 'var(--text-sm)',
              color: 'var(--text-primary)',
            }}
          >
            <span
              style={{
                width: '8px',
                height: '8px',
                borderRadius: '50%',
                background: 'var(--status-danger)',
                flexShrink: 0,
              }}
            />
            <span style={{ color: 'var(--accent-primary)', fontWeight: 600 }}>Listening:</span>
            <span style={{ color: 'var(--text-secondary)', fontStyle: interimText ? 'normal' : 'italic' }}>
              {interimText || 'Speak naturally — your words will appear above...'}
            </span>
          </div>
        )}

        {/* Voice Error */}
        {voiceError && (
          <div
            style={{
              display: 'flex',
              alignItems: 'center',
              gap: '8px',
              padding: '10px 12px',
              borderRadius: 'var(--radius-md)',
              background: 'var(--warning-tint)',
              border: '1px solid var(--warning-border)',
              color: 'var(--status-warning)',
              fontSize: 'var(--text-xs)',
              fontWeight: 500,
            }}
          >
            <AlertCircle size={14} />
            <span>{voiceError}</span>
          </div>
        )}

        {/* Footer Actions */}
        <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', flexWrap: 'wrap', gap: 'var(--space-3)' }}>
          <span style={{ fontSize: 'var(--text-xs)', color: 'var(--text-muted)', display: 'inline-flex', alignItems: 'center', gap: '6px' }}>
            <Keyboard size={13} />
            Tip: Press ⌘/Ctrl + Enter to save &amp; summarize
          </span>

          <div style={{ display: 'flex', alignItems: 'center', gap: 'var(--space-2)' }}>
            {(draftText.trim() || interimText.trim()) && (
              <button
                type="button"
                onClick={() => {
                  setDraftText('');
                  setInterimText('');
                  setUsedTyping(false);
                  setUsedVoice(false);
                }}
                style={{
                  padding: '9px 14px',
                  borderRadius: 'var(--radius-md)',
                  border: '1px solid var(--border-subtle)',
                  background: 'transparent',
                  color: 'var(--text-secondary)',
                  fontSize: 'var(--text-sm)',
                  fontWeight: 500,
                  cursor: 'pointer',
                }}
              >
                Clear
              </button>
            )}

            <button
              type="button"
              onClick={handleSaveBrainDump}
              disabled={(!draftText.trim() && !interimText.trim()) || isSaving}
              style={{
                display: 'inline-flex',
                alignItems: 'center',
                gap: '8px',
                padding: '10px 18px',
                borderRadius: 'var(--radius-md)',
                border: 'none',
                background:
                  !draftText.trim() && !interimText.trim()
                    ? 'var(--bg-surface-elevated)'
                    : 'var(--accent-primary)',
                color:
                  !draftText.trim() && !interimText.trim()
                    ? 'var(--text-muted)'
                    : 'var(--text-on-primary)',
                fontSize: 'var(--text-sm)',
                fontWeight: 600,
                cursor: !draftText.trim() && !interimText.trim() ? 'not-allowed' : 'pointer',
              }}
            >
              {isSaving ? <Loader2 size={16} className="animate-spin" /> : <Sparkles size={16} />}
              Save &amp; Summarize
            </button>
          </div>
        </div>
      </section>

      {/* Saved Brain Dumps */}
      <section aria-label="Saved Brain Dumps" style={{ display: 'flex', flexDirection: 'column', gap: 'var(--space-4)' }}>
        <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between' }}>
          <h2
            style={{
              fontFamily: 'var(--font-display)',
              fontSize: 'var(--text-lg)',
              fontWeight: 600,
              color: 'var(--text-primary)',
              margin: 0,
            }}
          >
            Saved Notes ({notes.length})
          </h2>
          {isLoadingNotes && (
            <span style={{ fontSize: 'var(--text-xs)', color: 'var(--text-muted)', display: 'inline-flex', alignItems: 'center', gap: '6px' }}>
              <Loader2 size={13} className="animate-spin" /> Syncing notes...
            </span>
          )}
        </div>

        {notes.length === 0 ? (
          <div
            style={{
              background: 'var(--bg-surface)',
              border: '1px dashed var(--border-subtle)',
              borderRadius: 'var(--radius-xl)',
              padding: 'var(--space-10) var(--space-6)',
              textAlign: 'center',
              color: 'var(--text-secondary)',
            }}
          >
            <Brain size={32} style={{ color: 'var(--text-muted)', marginBottom: 'var(--space-3)' }} />
            <p style={{ margin: 0, fontWeight: 600, color: 'var(--text-primary)', fontSize: 'var(--text-base)' }}>
              Your mind-clearing space is ready
            </p>
            <p style={{ margin: '6px auto 0', maxWidth: '46ch', fontSize: 'var(--text-sm)', color: 'var(--text-secondary)' }}>
              Write or speak whatever is swirling in your head above. Each saved note is summarized by AI and broken into actionable tasks you can schedule whenever you&apos;re ready.
            </p>
          </div>
        ) : (
          notes.map(note => {
            const isRawExpanded = Boolean(expandedRawIds[note.id]);
            const pendingTasksCount = note.extractedTasks.filter(t => !t.addedTaskId).length;

            return (
              <article
                key={note.id}
                style={{
                  background: 'var(--bg-surface)',
                  border: '1px solid var(--border-subtle)',
                  borderRadius: 'var(--radius-xl)',
                  padding: 'var(--space-5)',
                  boxShadow: 'var(--shadow-subtle)',
                  display: 'flex',
                  flexDirection: 'column',
                  gap: 'var(--space-4)',
                }}
              >
                {/* Note Header */}
                <div style={{ display: 'flex', alignItems: 'flex-start', justifyContent: 'space-between', gap: 'var(--space-3)' }}>
                  <div style={{ display: 'flex', flexDirection: 'column', gap: '6px', minWidth: 0 }}>
                    <div style={{ display: 'flex', alignItems: 'center', gap: '8px', flexWrap: 'wrap' }}>
                      <h3
                        style={{
                          margin: 0,
                          fontFamily: 'var(--font-display)',
                          fontSize: 'var(--text-lg)',
                          fontWeight: 600,
                          color: 'var(--text-primary)',
                        }}
                      >
                        {note.title}
                      </h3>
                      <span
                        style={{
                          fontSize: '0.7rem',
                          fontWeight: 600,
                          padding: '2px 8px',
                          borderRadius: 'var(--radius-full)',
                          background: 'var(--bg-surface-elevated)',
                          color: 'var(--text-secondary)',
                          display: 'inline-flex',
                          alignItems: 'center',
                          gap: '4px',
                        }}
                      >
                        {note.inputMode === 'voice' ? <Mic size={11} /> : <Keyboard size={11} />}
                        {note.inputMode === 'voice' ? 'Voice' : note.inputMode === 'mixed' ? 'Voice + Typed' : 'Typed'}
                      </span>
                      <span style={{ fontSize: 'var(--text-xs)', color: 'var(--text-muted)' }}>
                        {formatRelativeTime(note.createdAt)}
                      </span>
                    </div>

                    {note.keyThemes.length > 0 && (
                      <div style={{ display: 'flex', alignItems: 'center', gap: '6px', flexWrap: 'wrap' }}>
                        {note.keyThemes.map((theme, idx) => (
                          <span
                            key={`${note.id}-theme-${idx}`}
                            style={{
                              fontSize: '0.7rem',
                              fontWeight: 600,
                              padding: '2px 8px',
                              borderRadius: 'var(--radius-full)',
                              background: 'var(--primary-tint)',
                              color: 'var(--accent-primary)',
                              border: '1px solid var(--primary-border)',
                            }}
                          >
                            {theme}
                          </span>
                        ))}
                      </div>
                    )}
                  </div>

                  <div style={{ display: 'flex', alignItems: 'center', gap: '6px', flexShrink: 0 }}>
                    <button
                      type="button"
                      onClick={() => runAiSummaryForNote(note.id, note.rawText)}
                      disabled={note.aiStatus === 'pending'}
                      title="Re-summarize with AI"
                      style={{
                        display: 'inline-flex',
                        alignItems: 'center',
                        gap: '5px',
                        padding: '6px 10px',
                        borderRadius: 'var(--radius-md)',
                        border: '1px solid var(--border-subtle)',
                        background: 'var(--bg-canvas)',
                        color: 'var(--text-secondary)',
                        fontSize: 'var(--text-xs)',
                        fontWeight: 500,
                        cursor: note.aiStatus === 'pending' ? 'not-allowed' : 'pointer',
                      }}
                    >
                      <RefreshCw size={12} className={note.aiStatus === 'pending' ? 'animate-spin' : ''} />
                      Re-analyze
                    </button>

                    <button
                      type="button"
                      onClick={() => handleDeleteNote(note.id)}
                      aria-label="Delete brain dump note"
                      title="Delete note"
                      style={{
                        display: 'inline-flex',
                        alignItems: 'center',
                        justifyContent: 'center',
                        padding: '6px',
                        borderRadius: 'var(--radius-md)',
                        border: '1px solid transparent',
                        background: 'transparent',
                        color: 'var(--text-muted)',
                        cursor: 'pointer',
                      }}
                    >
                      <Trash2 size={15} />
                    </button>
                  </div>
                </div>

                {/* AI Summary Block */}
                {note.aiStatus === 'pending' && (
                  <div
                    style={{
                      display: 'flex',
                      alignItems: 'center',
                      gap: '10px',
                      padding: 'var(--space-3) var(--space-4)',
                      borderRadius: 'var(--radius-lg)',
                      background: 'var(--primary-tint)',
                      border: '1px solid var(--primary-border)',
                      color: 'var(--accent-primary)',
                      fontSize: 'var(--text-sm)',
                      fontWeight: 500,
                    }}
                  >
                    <Loader2 size={16} className="animate-spin" />
                    AI is summarizing your thoughts and breaking out tasks...
                  </div>
                )}

                {note.aiStatus === 'failed' && (
                  <div
                    style={{
                      display: 'flex',
                      alignItems: 'center',
                      justifyContent: 'space-between',
                      gap: '12px',
                      padding: 'var(--space-3) var(--space-4)',
                      borderRadius: 'var(--radius-lg)',
                      background: 'var(--warning-tint)',
                      border: '1px solid var(--warning-border)',
                      color: 'var(--status-warning)',
                      fontSize: 'var(--text-sm)',
                    }}
                  >
                    <span style={{ display: 'inline-flex', alignItems: 'center', gap: '8px' }}>
                      <AlertCircle size={15} />
                      {note.aiError || 'Could not reach AI right now. Your note is safely saved.'}
                    </span>
                    <button
                      type="button"
                      onClick={() => runAiSummaryForNote(note.id, note.rawText)}
                      style={{
                        padding: '5px 12px',
                        borderRadius: 'var(--radius-md)',
                        border: '1px solid var(--warning-border)',
                        background: 'var(--bg-surface)',
                        color: 'var(--status-warning)',
                        fontSize: 'var(--text-xs)',
                        fontWeight: 600,
                        cursor: 'pointer',
                        flexShrink: 0,
                      }}
                    >
                      Retry AI
                    </button>
                  </div>
                )}

                {note.aiStatus === 'completed' && note.summary && (
                  <div
                    style={{
                      padding: 'var(--space-3) var(--space-4)',
                      borderRadius: 'var(--radius-lg)',
                      background: 'var(--primary-tint)',
                      border: '1px solid var(--primary-border)',
                      display: 'flex',
                      flexDirection: 'column',
                      gap: '4px',
                    }}
                  >
                    <span
                      style={{
                        fontSize: 'var(--text-xs)',
                        fontWeight: 700,
                        textTransform: 'uppercase',
                        letterSpacing: '0.04em',
                        color: 'var(--accent-primary)',
                        display: 'inline-flex',
                        alignItems: 'center',
                        gap: '5px',
                      }}
                    >
                      <Sparkles size={12} /> AI Summary
                    </span>
                    <p style={{ margin: 0, fontSize: 'var(--text-sm)', color: 'var(--text-primary)', lineHeight: 'var(--leading-relaxed)' }}>
                      {note.summary}
                    </p>
                  </div>
                )}

                {/* Raw Note Toggle */}
                <div>
                  <button
                    type="button"
                    onClick={() => setExpandedRawIds(prev => ({ ...prev, [note.id]: !prev[note.id] }))}
                    style={{
                      background: 'transparent',
                      border: 'none',
                      padding: 0,
                      color: 'var(--text-secondary)',
                      fontSize: 'var(--text-xs)',
                      fontWeight: 600,
                      cursor: 'pointer',
                      display: 'inline-flex',
                      alignItems: 'center',
                      gap: '4px',
                    }}
                  >
                    {isRawExpanded ? <ChevronUp size={14} /> : <ChevronDown size={14} />}
                    {isRawExpanded ? 'Hide original note' : 'View original note'}
                  </button>

                  {isRawExpanded && (
                    <div
                      style={{
                        marginTop: 'var(--space-2)',
                        padding: 'var(--space-3) var(--space-4)',
                        borderRadius: 'var(--radius-md)',
                        background: 'var(--bg-canvas)',
                        border: '1px solid var(--border-subtle)',
                        fontSize: 'var(--text-sm)',
                        color: 'var(--text-secondary)',
                        whiteSpace: 'pre-wrap',
                        lineHeight: 'var(--leading-relaxed)',
                      }}
                    >
                      {note.rawText}
                    </div>
                  )}
                </div>

                {/* Extracted Tasks */}
                {note.extractedTasks.length > 0 && (
                  <div style={{ display: 'flex', flexDirection: 'column', gap: 'var(--space-3)', borderTop: '1px solid var(--border-subtle)', paddingTop: 'var(--space-4)' }}>
                    <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', flexWrap: 'wrap', gap: 'var(--space-2)' }}>
                      <span style={{ fontSize: 'var(--text-sm)', fontWeight: 600, color: 'var(--text-primary)' }}>
                        Broken into Tasks ({note.extractedTasks.length})
                      </span>
                      {pendingTasksCount > 1 && (
                        <button
                          type="button"
                          onClick={() => handleAddAllTasks(note)}
                          style={{
                            display: 'inline-flex',
                            alignItems: 'center',
                            gap: '6px',
                            padding: '6px 12px',
                            borderRadius: 'var(--radius-md)',
                            border: 'none',
                            background: 'var(--accent-primary)',
                            color: 'var(--text-on-primary)',
                            fontSize: 'var(--text-xs)',
                            fontWeight: 600,
                            cursor: 'pointer',
                          }}
                        >
                          <Plus size={13} />
                          Add All ({pendingTasksCount})
                        </button>
                      )}
                    </div>

                    <div style={{ display: 'flex', flexDirection: 'column', gap: 'var(--space-2)' }}>
                      {note.extractedTasks.map(task => {
                        const taskKey = `${note.id}:${task.id}`;
                        const stepsOpen = Boolean(expandedTaskSteps[taskKey]);
                        const isAdding = addingTaskKey === taskKey;

                        return (
                          <div
                            key={task.id}
                            style={{
                              padding: 'var(--space-3) var(--space-4)',
                              borderRadius: 'var(--radius-lg)',
                              background: 'var(--bg-canvas)',
                              border: '1px solid var(--border-subtle)',
                              display: 'flex',
                              flexDirection: 'column',
                              gap: 'var(--space-2)',
                            }}
                          >
                            <div style={{ display: 'flex', alignItems: 'flex-start', justifyContent: 'space-between', gap: 'var(--space-3)', flexWrap: 'wrap' }}>
                              <div style={{ display: 'flex', flexDirection: 'column', gap: '4px', flex: 1, minWidth: '220px' }}>
                                <div style={{ display: 'flex', alignItems: 'center', gap: '8px', flexWrap: 'wrap' }}>
                                  <span style={{ fontWeight: 600, fontSize: 'var(--text-sm)', color: 'var(--text-primary)' }}>
                                    {task.title}
                                  </span>
                                  <span
                                    style={{
                                      fontSize: '0.68rem',
                                      fontWeight: 600,
                                      padding: '1px 7px',
                                      borderRadius: 'var(--radius-full)',
                                      textTransform: 'capitalize',
                                      ...priorityBadgeStyle(task.priority),
                                    }}
                                  >
                                    {task.priority}
                                  </span>
                                  <span
                                    style={{
                                      fontSize: '0.7rem',
                                      color: 'var(--text-secondary)',
                                      display: 'inline-flex',
                                      alignItems: 'center',
                                      gap: '3px',
                                    }}
                                  >
                                    <Clock size={11} /> {task.plannedMinutes}m
                                  </span>
                                </div>

                                {task.notes && (
                                  <p style={{ margin: 0, fontSize: 'var(--text-xs)', color: 'var(--text-secondary)', lineHeight: 1.45 }}>
                                    {task.notes}
                                  </p>
                                )}

                                {task.steps.length > 0 && (
                                  <div>
                                    <button
                                      type="button"
                                      onClick={() =>
                                        setExpandedTaskSteps(prev => ({ ...prev, [taskKey]: !prev[taskKey] }))
                                      }
                                      style={{
                                        background: 'transparent',
                                        border: 'none',
                                        padding: 0,
                                        color: 'var(--accent-primary)',
                                        fontSize: '0.72rem',
                                        fontWeight: 600,
                                        cursor: 'pointer',
                                        display: 'inline-flex',
                                        alignItems: 'center',
                                        gap: '3px',
                                      }}
                                    >
                                      {stepsOpen ? <ChevronUp size={12} /> : <ChevronDown size={12} />}
                                      {task.steps.length} starter micro-steps
                                    </button>
                                    {stepsOpen && (
                                      <ul style={{ margin: '6px 0 0', paddingLeft: '18px', fontSize: 'var(--text-xs)', color: 'var(--text-secondary)' }}>
                                        {task.steps.map((step, idx) => (
                                          <li key={`${taskKey}-step-${idx}`} style={{ marginBottom: '3px' }}>
                                            {step.title} <span style={{ color: 'var(--text-muted)' }}>({step.estimatedMinutes}m)</span>
                                          </li>
                                        ))}
                                      </ul>
                                    )}
                                  </div>
                                )}
                              </div>

                              {/* Task Action Buttons */}
                              <div style={{ display: 'flex', alignItems: 'center', gap: '6px', flexShrink: 0 }}>
                                {task.addedTaskId ? (
                                  <button
                                    type="button"
                                    onClick={() => onOpenTaskDetail(task.addedTaskId!)}
                                    style={{
                                      display: 'inline-flex',
                                      alignItems: 'center',
                                      gap: '5px',
                                      padding: '6px 10px',
                                      borderRadius: 'var(--radius-md)',
                                      border: '1px solid var(--border-subtle)',
                                      background: 'var(--bg-surface)',
                                      color: 'var(--status-success)',
                                      fontSize: 'var(--text-xs)',
                                      fontWeight: 600,
                                      cursor: 'pointer',
                                    }}
                                  >
                                    <CheckCircle2 size={13} />
                                    Added ({task.isToday ? 'Today' : 'Later'})
                                    <ArrowRight size={12} />
                                  </button>
                                ) : (
                                  <>
                                    <button
                                      type="button"
                                      disabled={isAdding}
                                      onClick={() => handleAddExtractedTask(note.id, task, true)}
                                      style={{
                                        display: 'inline-flex',
                                        alignItems: 'center',
                                        gap: '4px',
                                        padding: '6px 10px',
                                        borderRadius: 'var(--radius-md)',
                                        border: 'none',
                                        background: 'var(--accent-primary)',
                                        color: 'var(--text-on-primary)',
                                        fontSize: 'var(--text-xs)',
                                        fontWeight: 600,
                                        cursor: isAdding ? 'not-allowed' : 'pointer',
                                      }}
                                    >
                                      {isAdding ? <Loader2 size={12} className="animate-spin" /> : <Calendar size={12} />}
                                      Add to Today
                                    </button>
                                    <button
                                      type="button"
                                      disabled={isAdding}
                                      onClick={() => handleAddExtractedTask(note.id, task, false)}
                                      style={{
                                        display: 'inline-flex',
                                        alignItems: 'center',
                                        gap: '4px',
                                        padding: '6px 10px',
                                        borderRadius: 'var(--radius-md)',
                                        border: '1px solid var(--border-subtle)',
                                        background: 'var(--bg-surface)',
                                        color: 'var(--text-primary)',
                                        fontSize: 'var(--text-xs)',
                                        fontWeight: 600,
                                        cursor: isAdding ? 'not-allowed' : 'pointer',
                                      }}
                                    >
                                      <Plus size={12} />
                                      For Later
                                    </button>
                                  </>
                                )}
                              </div>
                            </div>
                          </div>
                        );
                      })}
                    </div>
                  </div>
                )}
              </article>
            );
          })
        )}
      </section>
    </div>
  );
};
