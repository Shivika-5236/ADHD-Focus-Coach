import React, { useState, useEffect, useRef } from 'react';
import confetti from 'canvas-confetti';
import {
  ArrowLeft,
  ArrowRight,
  Edit2,
  Folder,
  Clock,
  Calendar,
  CheckCircle2,
  Circle,
  Play,
  Pause,
  Square,
  Plus,
  Check,
  X,
  Trash2,
  HelpCircle,
  Send,
  Bot,
  FileText,
  Link2,
  Upload,
  ExternalLink,
  Flag,
  Sparkles,
} from 'lucide-react';
import { useTaskContext } from '../context/TaskContext';
import { STATE_METADATA } from '../utils/stateMachine';
import { api } from '../services/api';

interface TaskResource {
  id: string;
  type: 'pdf' | 'link';
  name: string;
  url: string;
}

interface StuckChatMessage {
  id: string;
  role: 'user' | 'assistant';
  content: string;
}

interface TaskDetailDrawerProps {
  taskId: string | null;
  onClose: () => void;
  onStartFocus?: () => void;
}

const getResourceStorageKey = (taskId: string) => `adhd_task_resources_${taskId}`;
const getScheduleDateStorageKey = (taskId: string) => `adhd_task_schedule_date_${taskId}`;

const PRIORITY_COLORS: Record<'low' | 'medium' | 'high', { color: string; bg: string; border: string }> = {
  high: {
    color: '#f87171',
    bg: 'rgba(239, 68, 68, 0.14)',
    border: 'rgba(239, 68, 68, 0.35)',
  },
  medium: {
    color: '#fbbf24',
    bg: 'rgba(245, 158, 11, 0.14)',
    border: 'rgba(245, 158, 11, 0.35)',
  },
  low: {
    color: '#34d399',
    bg: 'rgba(16, 185, 129, 0.14)',
    border: 'rgba(16, 185, 129, 0.35)',
  },
};

const APPRECIATION_MESSAGES = [
  {
    title: 'Awesome Work!',
    message: 'Every focused step builds real momentum—take a moment to appreciate your effort!',
  },
  {
    title: 'You Did It!',
    message: 'Showing up and finishing this task is a huge win. Be proud of your follow-through!',
  },
  {
    title: 'Momentum Unlocked!',
    message: 'One more milestone behind you. Your consistency is paying off!',
  },
  {
    title: 'Brilliant Focus!',
    message: 'You stayed with it and saw it through to the finish line. Well done!',
  },
  {
    title: 'Great Progress!',
    message: 'Small, steady wins like this add up to big results. Celebrate this moment!',
  },
  {
    title: 'Task Crushed!',
    message: 'You turned intention into action. Take a breath and enjoy that feeling of completion!',
  },
  {
    title: 'Strong Finish!',
    message: 'Crossing the finish line takes real energy—kudos to you for sticking with it!',
  },
  {
    title: 'Way to Go!',
    message: 'Another piece of the puzzle locked in. You are making steady, meaningful headway!',
  },
];

export const TaskDetailDrawer: React.FC<TaskDetailDrawerProps> = ({ taskId, onClose }) => {
  const {
    tasks,
    projects,
    activeSession,
    updateTask,
    transitionTask,
    openTaskDrawer,
    startFocusSession,
    pauseFocusSession,
    resumeFocusSession,
    completeActiveTask,
    endFocusSessionWithoutCompleting,
    addCustomStep,
    deleteCustomStep,
  } = useTaskContext();

  const [activeTab, setActiveTab] = useState<'Steps' | 'Details'>('Steps');

  // Edit Modal State
  const [isEditModalOpen, setIsEditModalOpen] = useState(false);
  const [editTitle, setEditTitle] = useState('');
  const [editNotes, setEditNotes] = useState('');
  const [editPlannedMinutes, setEditPlannedMinutes] = useState(15);
  const [editIsToday, setEditIsToday] = useState(true);
  const [editCustomDate, setEditCustomDate] = useState('');
  const [savedCustomDate, setSavedCustomDate] = useState('');
  const [editPriority, setEditPriority] = useState<'low' | 'medium' | 'high'>('medium');
  const [resources, setResources] = useState<TaskResource[]>([]);
  const [draftResources, setDraftResources] = useState<TaskResource[]>([]);
  const [newLinkUrl, setNewLinkUrl] = useState('');

  // Add Step State
  const [isAddingStep, setIsAddingStep] = useState(false);
  const [newStepTitle, setNewStepTitle] = useState('');

  // I'm Stuck Inline Chatbot State
  const [isStuckChatOpen, setIsStuckChatOpen] = useState(false);
  const [chatMessages, setChatMessages] = useState<StuckChatMessage[]>([]);
  const [chatInput, setChatInput] = useState('');
  const [isChatLoading, setIsChatLoading] = useState(false);
  const chatPanelRef = useRef<HTMLDivElement>(null);
  const chatEndRef = useRef<HTMLDivElement>(null);

  // Completion Celebration State
  const [showCompletionBanner, setShowCompletionBanner] = useState(false);
  const [appreciationIndex, setAppreciationIndex] = useState(0);
  const lastAppreciationIndexRef = useRef<number>(-1);
  const prevStateRef = useRef<string | null>(null);

  const triggerCompletionCelebration = (withConfetti = true) => {
    let nextIdx = Math.floor(Math.random() * APPRECIATION_MESSAGES.length);
    if (APPRECIATION_MESSAGES.length > 1 && nextIdx === lastAppreciationIndexRef.current) {
      nextIdx = (nextIdx + 1) % APPRECIATION_MESSAGES.length;
    }
    lastAppreciationIndexRef.current = nextIdx;
    setAppreciationIndex(nextIdx);
    setShowCompletionBanner(true);
    if (withConfetti) {
      try {
        confetti({
          particleCount: 70,
          spread: 65,
          origin: { y: 0.6 },
        });
      } catch {
        // Ignore confetti errors in non-DOM environments
      }
    }
  };

  const task = taskId ? tasks.find(t => t.id === taskId) : null;

  useEffect(() => {
    if (task && taskId) {
      setEditTitle(task.title);
      setEditNotes(task.notes || '');
      setEditPlannedMinutes(task.plannedMinutes || 15);
      setEditIsToday(task.isToday);
      setEditPriority(task.priority || 'medium');
      setIsEditModalOpen(false);
      setIsAddingStep(false);
      setNewStepTitle('');
      setIsStuckChatOpen(false);
      setChatMessages([]);
      setChatInput('');
      setShowCompletionBanner(false);
      prevStateRef.current = task.state;

      try {
        const savedRes = localStorage.getItem(getResourceStorageKey(taskId));
        setResources(savedRes ? JSON.parse(savedRes) : []);
      } catch {
        setResources([]);
      }

      try {
        const savedDate = localStorage.getItem(getScheduleDateStorageKey(taskId)) || '';
        setSavedCustomDate(savedDate);
        setEditCustomDate(savedDate);
      } catch {
        setSavedCustomDate('');
        setEditCustomDate('');
      }
    }
  }, [taskId]);

  useEffect(() => {
    if (!task) return;
    if (prevStateRef.current && prevStateRef.current !== 'COMPLETED' && task.state === 'COMPLETED') {
      triggerCompletionCelebration(true);
    }
    prevStateRef.current = task.state;
  }, [task?.state]);

  useEffect(() => {
    if (isStuckChatOpen) {
      chatEndRef.current?.scrollIntoView({ behavior: 'smooth' });
    }
  }, [chatMessages, isStuckChatOpen, isChatLoading]);

  if (!taskId || !task) return null;

  const meta = STATE_METADATA[task.state];
  const project = projects.find(p => p.id === task.projectId);
  const currentStep = task.steps.find(s => !s.isCompleted);
  const priorityStyle = PRIORITY_COLORS[task.priority || 'medium'];

  const isFocusingOrPaused = task.state === 'FOCUSING' || task.state === 'PAUSED';
  const isThisTaskSessionActive =
    activeSession?.taskId === task.id && isFocusingOrPaused;
  const isPaused = task.state === 'PAUSED';

  const plannedSecs =
    isThisTaskSessionActive && activeSession?.plannedSeconds
      ? activeSession.plannedSeconds
      : (task.plannedMinutes || 15) * 60;
  const elapsedSecs = isThisTaskSessionActive && activeSession ? activeSession.elapsedSeconds : 0;
  const remainingSecs = Math.max(0, plannedSecs - elapsedSecs);
  const progressPercent = plannedSecs > 0 ? Math.min(100, Math.round((elapsedSecs / plannedSecs) * 100)) : 0;
  const ringRadius = 68;
  const ringCircumference = 2 * Math.PI * ringRadius;
  const strokeDashoffset = ((100 - progressPercent) / 100) * ringCircumference;

  const formatTime = (totalSeconds: number) => {
    const mins = Math.floor(totalSeconds / 60);
    const secs = totalSeconds % 60;
    return `${mins.toString().padStart(2, '0')}:${secs.toString().padStart(2, '0')}`;
  };

  const formatScheduleLabel = () => {
    if (task.isToday) return 'Today';
    if (savedCustomDate) {
      try {
        const [y, m, d] = savedCustomDate.split('-').map(Number);
        const dt = new Date(y, m - 1, d);
        return `Upcoming (${dt.toLocaleDateString([], { month: 'short', day: 'numeric', year: 'numeric' })})`;
      } catch {
        return `Upcoming (${savedCustomDate})`;
      }
    }
    return 'Upcoming';
  };

  const handleOpenResource = (e: React.MouseEvent, res: TaskResource) => {
    if (res.url.startsWith('data:')) {
      e.preventDefault();
      try {
        const [header, base64] = res.url.split(',');
        const mimeMatch = header.match(/data:(.*?);/);
        const mime = mimeMatch ? mimeMatch[1] : 'application/pdf';
        const binary = atob(base64);
        const bytes = new Uint8Array(binary.length);
        for (let i = 0; i < binary.length; i++) {
          bytes[i] = binary.charCodeAt(i);
        }
        const blob = new Blob([bytes], { type: mime });
        const blobUrl = URL.createObjectURL(blob);
        window.open(blobUrl, '_blank', 'noopener,noreferrer');
      } catch {
        window.open(res.url, '_blank', 'noopener,noreferrer');
      }
    }
  };

  const handleOpenEditModal = () => {
    setEditTitle(task.title);
    setEditNotes(task.notes || '');
    setEditPlannedMinutes(task.plannedMinutes || 15);
    setEditIsToday(task.isToday);
    setEditCustomDate(savedCustomDate);
    setEditPriority(task.priority || 'medium');
    setDraftResources([...resources]);
    setNewLinkUrl('');
    setIsEditModalOpen(true);
  };

  const handleAddPdfFile = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;

    const addResource = (url: string) => {
      setDraftResources(prev => [
        ...prev,
        {
          id: `res-${Date.now()}`,
          type: 'pdf',
          name: file.name,
          url,
        },
      ]);
    };

    if (file.size <= 2 * 1024 * 1024) {
      const reader = new FileReader();
      reader.onload = () => {
        if (typeof reader.result === 'string') {
          addResource(reader.result);
        }
      };
      reader.readAsDataURL(file);
    } else {
      addResource(URL.createObjectURL(file));
    }
    e.target.value = '';
  };

  const handleAddLink = () => {
    const trimmed = newLinkUrl.trim();
    if (!trimmed) return;
    const normalizedUrl = /^https?:\/\//i.test(trimmed) ? trimmed : `https://${trimmed}`;
    setDraftResources(prev => [
      ...prev,
      {
        id: `res-${Date.now()}`,
        type: 'link',
        name: normalizedUrl,
        url: normalizedUrl,
      },
    ]);
    setNewLinkUrl('');
  };

  const handleSaveEdit = (e: React.FormEvent) => {
    e.preventDefault();
    const trimmedTitle = editTitle.trim();
    if (!trimmedTitle) return;

    updateTask({
      id: task.id,
      title: trimmedTitle,
      notes: editNotes.trim(),
      plannedMinutes: Math.max(1, Number(editPlannedMinutes) || 15),
      isToday: editIsToday,
      priority: editPriority,
    });

    const dateToSave = editIsToday ? '' : editCustomDate;
    setSavedCustomDate(dateToSave);
    try {
      if (dateToSave) {
        localStorage.setItem(getScheduleDateStorageKey(task.id), dateToSave);
      } else {
        localStorage.removeItem(getScheduleDateStorageKey(task.id));
      }
    } catch {
      // Ignore storage quota errors
    }

    setResources(draftResources);
    try {
      localStorage.setItem(getResourceStorageKey(task.id), JSON.stringify(draftResources));
    } catch {
      // Ignore storage quota errors
    }

    setIsEditModalOpen(false);
  };

  const handleAddStep = (e: React.FormEvent) => {
    e.preventDefault();
    if (!newStepTitle.trim()) return;
    addCustomStep(task.id, newStepTitle.trim());
    setNewStepTitle('');
    setIsAddingStep(false);
  };

  const handleToggleStuckChat = () => {
    if (!isStuckChatOpen && chatMessages.length === 0) {
      const stepPart = currentStep
        ? ` You're currently on step: "${currentStep.title}".`
        : '';
      setChatMessages([
        {
          id: `msg-${Date.now()}`,
          role: 'assistant',
          content: `I'm here to help with "${task.title}".${stepPart} What are you stuck on, or what question do you have?`,
        },
      ]);
    }
    const nextOpen = !isStuckChatOpen;
    setIsStuckChatOpen(nextOpen);
    if (nextOpen) {
      setTimeout(() => {
        chatPanelRef.current?.scrollIntoView({ behavior: 'smooth', block: 'nearest' });
      }, 60);
    }
  };

  const buildTailoredLocalHelp = (userQuery: string, stepTitle?: string) => {
    const q = userQuery.toLowerCase();
    const target = stepTitle || task.title;
    const targetLower = target.toLowerCase();

    // Extract a few meaningful action hints from the step/task text
    const isSearchStep = /search|google|scholar|pubmed|database|find|locate|research|paper|source|article/.test(targetLower);
    const isWriteStep = /write|draft|list|brainstorm|note|summarize|outline|document|bullet/.test(targetLower);
    const isReviewStep = /review|read|check|compare|select|choose|filter|save|bookmark/.test(targetLower);
    const isOpenStep = /open|create|set up|launch|start/.test(targetLower);

    if (q.includes('break down')) {
      if (isSearchStep) {
        return `Here's a quick breakdown for "${target}":\n1. Pick just 2 keywords from "${task.title}".\n2. Run one search and scan only the top 3 titles.\n3. Copy-paste 1 promising link or title before searching again.`;
      }
      if (isWriteStep) {
        return `Let's split "${target}" into tiny pieces:\n1. Open your doc or note and type a rough heading.\n2. Jot down 2 messy bullet points (no editing yet).\n3. Add 1 more point or sentence, then check this step off.`;
      }
      if (isReviewStep) {
        return `Here's how to break down "${target}":\n1. Skim only the headings or first 2 lines.\n2. Pick just 1 item that stands out right away.\n3. Mark why it's useful in 5 words or less.`;
      }
      return `Let's break "${target}" into 3 small moves:\n1. Gather just the single tab, file, or tool needed for this step.\n2. Do the first 20% roughly without worrying about quality.\n3. Pause, check what's left, and finish one small piece.`;
    }

    if (q.includes('start') || q.includes('begin')) {
      if (isSearchStep) {
        return `To start "${target}" right now: open one search tab, type 2 keywords related to "${task.title}", and hit Enter. Don't read full articles yet—just look at the first 3 results.`;
      }
      if (isWriteStep) {
        return `To start "${target}" with zero pressure: write the ugliest first line you can think of—just 5–10 words to break the blank page. You can polish it later.`;
      }
      if (isOpenStep) {
        return `Your only starting move for "${target}" is to open the app, tab, or notebook and leave it visible on screen. Once it's open, the hardest part is done.`;
      }
      return `To start "${target}": set your sights on just the next 60 seconds—open what you need and complete only the very first tiny action.`;
    }

    if (q.includes('2-min') || q.includes('micro')) {
      if (isSearchStep) {
        return `2-minute micro-step for "${target}": run 1 search with two words and bookmark or paste just 1 link—even if you're not sure it's the best one yet.`;
      }
      if (isWriteStep) {
        return `2-minute micro-step for "${target}": set a 2-minute mental timer and type 3 quick keywords or half-sentences—no full sentences required.`;
      }
      return `2-minute micro-step for "${target}": do just one tiny visible action (open the right tab, write one line, or pick one item) and stop if you want after 2 minutes.`;
    }

    // Custom user question
    return `For "${target}" (in "${task.title}"): regarding "${userQuery}", focus on the smallest concrete piece you can test or answer in 2 minutes. ${isSearchStep
      ? 'Try running one narrow search with 2–3 specific words and checking just the top result.'
      : isWriteStep
        ? 'Try writing a rough 1-sentence answer first without judging it.'
        : 'Pick the single clearest part of this step and tackle only that part first.'
      }`;
  };

  const handleSendStuckMessage = async (overrideText?: string) => {
    const text = (overrideText ?? chatInput).trim();
    if (!text || isChatLoading) return;

    const userMsg: StuckChatMessage = {
      id: `user-${Date.now()}`,
      role: 'user',
      content: text,
    };

    const nextMessages = [...chatMessages, userMsg];
    setChatMessages(nextMessages);
    if (!overrideText) setChatInput('');
    setIsChatLoading(true);

    try {
      const contextPayload = {
        activeTask: {
          id: task.id,
          title: task.title,
          notes: task.notes,
          state: task.state,
          plannedMinutes: task.plannedMinutes,
          currentStep: currentStep ? currentStep.title : null,
          steps: task.steps.map(s => ({ title: s.title, isCompleted: s.isCompleted })),
        },
      };

      const payload = nextMessages.map(m => ({
        role: m.role,
        content: m.content,
      }));

      const data = await api.chat.sendMessage(payload, contextPayload);
      setChatMessages(prev => [
        ...prev,
        {
          id: `assistant-${Date.now()}`,
          role: 'assistant',
          content: data.message || buildTailoredLocalHelp(text, currentStep?.title),
        },
      ]);
    } catch {
      // Fallback 1: try unauthenticated AI unstick / breakdown endpoints
      try {
        if (text.toLowerCase().includes('break down') && currentStep) {
          const breakdown = await api.ai.breakdown({
            title: currentStep.title,
            notes: `Part of task: ${task.title}`,
            plannedMinutes: currentStep.estimatedMinutes || 10,
            priority: task.priority || 'medium',
          });
          if (breakdown?.steps?.length) {
            const formatted = breakdown.steps
              .map((s, idx) => `${idx + 1}. ${s.title}`)
              .join('\n');
            setChatMessages(prev => [
              ...prev,
              {
                id: `assistant-${Date.now()}`,
                role: 'assistant',
                content: `Here's a step-by-step breakdown for "${currentStep.title}":\n${formatted}`,
              },
            ]);
            return;
          }
        } else {
          const unstickRes = await api.ai.unstick({
            taskTitle: task.title,
            currentStepTitle: currentStep?.title,
            elapsedMinutes: Math.round(elapsedSecs / 60),
            stuckReason: text,
          });
          if (unstickRes?.micromove) {
            setChatMessages(prev => [
              ...prev,
              {
                id: `assistant-${Date.now()}`,
                role: 'assistant',
                content: unstickRes.micromove,
              },
            ]);
            return;
          }
        }
      } catch {
        // Fallback 2: tailored local guidance based on step + question
      }

      setChatMessages(prev => [
        ...prev,
        {
          id: `assistant-${Date.now()}`,
          role: 'assistant',
          content: buildTailoredLocalHelp(text, currentStep?.title),
        },
      ]);
    } finally {
      setIsChatLoading(false);
    }
  };

  const handleCompleteTask = async () => {
    await completeActiveTask();
    triggerCompletionCelebration(true);
  };

  const getNextTask = () => {
    if (project) {
      const milestones = project.milestones;
      const currentMilestoneIdx = milestones.findIndex(m => m.taskIds.includes(task.id));

      if (currentMilestoneIdx !== -1) {
        const currentMilestone = milestones[currentMilestoneIdx];
        const currentStageTasks = tasks.filter(t => currentMilestone.taskIds.includes(t.id));
        const currentTaskIdx = currentStageTasks.findIndex(t => t.id === task.id);

        // 1. Check tasks visually below the current task in the SAME stage
        for (let i = currentTaskIdx + 1; i < currentStageTasks.length; i++) {
          if (currentStageTasks[i].state !== 'COMPLETED') {
            return currentStageTasks[i];
          }
        }

        // 2. Check any remaining incomplete tasks above in the SAME stage before leaving the stage
        for (let i = 0; i < currentTaskIdx; i++) {
          if (currentStageTasks[i].state !== 'COMPLETED') {
            return currentStageTasks[i];
          }
        }

        // 3. Only when this entire stage is completed, move to the next stage in the same project
        for (let mIdx = currentMilestoneIdx + 1; mIdx < milestones.length; mIdx++) {
          const nextStageTasks = tasks.filter(t => milestones[mIdx].taskIds.includes(t.id));
          const nextCandidate = nextStageTasks.find(t => t.state !== 'COMPLETED');
          if (nextCandidate) return nextCandidate;
        }
      }

      return null;
    }

    return tasks.find(t => !t.projectId && t.id !== task.id && t.state !== 'COMPLETED') || null;
  };

  const nextTask = getNextTask();
  const currentAppreciation = APPRECIATION_MESSAGES[appreciationIndex] || APPRECIATION_MESSAGES[0];

  const states = ['CAPTURED', 'PLANNED', 'READY_TO_START', 'FOCUSING', 'COMPLETED'];

  const handleToggleStep = (stepId: string) => {
    const updatedSteps = task.steps.map(s =>
      s.id === stepId ? { ...s, isCompleted: !s.isCompleted } : s
    );
    updateTask({ id: task.id, steps: updatedSteps });
  };

  const renderStatePrimaryButton = () => {
    if (isThisTaskSessionActive) {
      return (
        <div style={{ display: 'flex', flexDirection: 'column', gap: 'var(--space-2)' }}>
          {isPaused ? (
            <button
              className="btn btn-primary btn-lg"
              onClick={resumeFocusSession}
              style={{ width: '100%' }}
            >
              <Play size={16} /> Resume Focus
            </button>
          ) : (
            <button
              className="btn btn-primary btn-lg"
              onClick={pauseFocusSession}
              style={{ width: '100%' }}
            >
              <Pause size={16} /> Pause Focus
            </button>
          )}
          <div style={{ display: 'flex', gap: 'var(--space-2)' }}>
            <button
              className="btn btn-secondary btn-sm"
              onClick={handleCompleteTask}
              style={{ flex: 1 }}
            >
              <CheckCircle2 size={14} /> Complete
            </button>
            <button
              className="btn btn-ghost btn-sm"
              onClick={() => endFocusSessionWithoutCompleting()}
              style={{ flex: 1 }}
            >
              <Square size={14} /> Stop
            </button>
          </div>
        </div>
      );
    }

    if (task.state === 'CAPTURED') {
      return (
        <button
          className="btn btn-primary btn-lg"
          onClick={() => transitionTask(task.id, 'PLANNED')}
          style={{ width: '100%' }}
        >
          Planned
        </button>
      );
    }

    if (task.state === 'COMPLETED') {
      return (
        <button
          className="btn btn-primary btn-lg"
          onClick={() => triggerCompletionCelebration(true)}
          style={{ width: '100%' }}
        >
          <CheckCircle2 size={16} /> Completed
        </button>
      );
    }

    if (task.state === 'PLANNED') {
      return (
        <button
          className="btn btn-primary btn-lg"
          onClick={() => transitionTask(task.id, 'READY_TO_START')}
          style={{ width: '100%' }}
        >
          Ready to Start
        </button>
      );
    }

    return (
      <button
        className="btn btn-primary btn-lg"
        onClick={() => startFocusSession(task.id)}
        style={{ width: '100%' }}
      >
        <Play size={16} /> Start Focusing
      </button>
    );
  };

  const unifiedFieldStyle: React.CSSProperties = {
    width: '100%',
    height: '42px',
    boxSizing: 'border-box',
    padding: '0 12px',
    borderRadius: 'var(--radius-md)',
    border: '1px solid var(--border-subtle)',
    background: 'var(--bg-surface-elevated)',
    color: 'var(--text-primary)',
    fontSize: 'var(--text-sm)',
  };

  return (
    <div className="task-drawer-backdrop">
      <div className="task-drawer-inner">
        {/* Back Button */}
        <button
          onClick={onClose}
          className="btn btn-ghost btn-sm"
          style={{ alignSelf: 'flex-start' }}
        >
          <ArrowLeft size={16} /> Back
        </button>

        {/* Completion Appreciation Pop-Up Modal */}
        {showCompletionBanner && (
          <div
            style={{
              position: 'fixed',
              inset: 0,
              zIndex: 1300,
              background: 'rgba(10, 14, 23, 0.72)',
              backdropFilter: 'blur(4px)',
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'center',
              padding: 'var(--space-4)',
            }}
            onClick={() => setShowCompletionBanner(false)}
          >
            <div
              className="card animate-fade-in"
              onClick={e => e.stopPropagation()}
              style={{
                width: '100%',
                maxWidth: '420px',
                padding: 'var(--space-8) var(--space-6)',
                display: 'flex',
                flexDirection: 'column',
                alignItems: 'center',
                textAlign: 'center',
                gap: 'var(--space-4)',
                border: '1px solid rgba(16, 185, 129, 0.45)',
                boxShadow: '0 20px 50px rgba(0, 0, 0, 0.45)',
                position: 'relative',
                animation: 'fadeIn 220ms ease-out',
              }}
            >
              <button
                type="button"
                className="btn btn-ghost btn-sm"
                onClick={() => setShowCompletionBanner(false)}
                aria-label="Close completion pop-up"
                style={{ position: 'absolute', top: '12px', right: '12px' }}
              >
                <X size={16} />
              </button>

              <div
                style={{
                  width: '68px',
                  height: '68px',
                  borderRadius: 'var(--radius-full)',
                  background: 'rgba(16, 185, 129, 0.16)',
                  border: '2px solid rgba(16, 185, 129, 0.45)',
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'center',
                  boxShadow: '0 0 0 8px rgba(16, 185, 129, 0.08)',
                }}
              >
                <Sparkles size={32} color="#34d399" />
              </div>

              <div>
                <h2 style={{ fontSize: 'var(--text-xl)', fontWeight: 700, color: 'var(--text-primary)', margin: '0 0 8px 0' }}>
                  {currentAppreciation.title}
                </h2>
                <p style={{ fontSize: 'var(--text-sm)', color: 'var(--text-secondary)', margin: 0, lineHeight: 1.5 }}>
                  You completed <strong style={{ color: 'var(--text-primary)' }}>&quot;{task.title}&quot;</strong>. {currentAppreciation.message}
                </p>
              </div>

              <div style={{ display: 'flex', gap: 'var(--space-3)', width: '100%', marginTop: 'var(--space-2)' }}>
                <button
                  type="button"
                  className="btn btn-secondary"
                  onClick={() => {
                    setShowCompletionBanner(false);
                    onClose();
                  }}
                  style={{ flex: 1 }}
                >
                  <ArrowLeft size={15} /> Go Back
                </button>
                {nextTask && (
                  <button
                    type="button"
                    className="btn btn-primary"
                    onClick={() => {
                      setShowCompletionBanner(false);
                      openTaskDrawer(nextTask.id);
                    }}
                    style={{ flex: 1 }}
                  >
                    Move to Next Task <ArrowRight size={15} />
                  </button>
                )}
              </div>
            </div>
          </div>
        )}

        {/* Header Area */}
        <div className="page-header">
          <div style={{ flex: 1 }}>
            <h1 className="page-title" style={{ marginBottom: 'var(--space-2)' }}>
              {task.title}
            </h1>
            {task.notes && (
              <p style={{ color: 'var(--text-secondary)', fontSize: 'var(--text-base)', marginBottom: 'var(--space-3)' }}>
                {task.notes}
              </p>
            )}

            {/* Attached PDFs & Links below description */}
            {resources.length > 0 && (
              <div style={{ display: 'flex', flexWrap: 'wrap', gap: '8px', marginBottom: 'var(--space-4)' }}>
                {resources.map(res => (
                  <a
                    key={res.id}
                    href={res.url}
                    target="_blank"
                    rel="noopener noreferrer"
                    onClick={e => handleOpenResource(e, res)}
                    style={{
                      display: 'inline-flex',
                      alignItems: 'center',
                      gap: '6px',
                      padding: '5px 10px',
                      borderRadius: 'var(--radius-md)',
                      background: 'var(--bg-surface-elevated)',
                      border: '1px solid var(--border-subtle)',
                      color: 'var(--accent-primary)',
                      fontSize: 'var(--text-xs)',
                      fontWeight: 500,
                      textDecoration: 'none',
                      maxWidth: '280px',
                    }}
                  >
                    {res.type === 'pdf' ? <FileText size={13} /> : <Link2 size={13} />}
                    <span style={{ overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
                      {res.name}
                    </span>
                    <ExternalLink size={12} />
                  </a>
                ))}
              </div>
            )}

            {/* Metadata Row */}
            <div style={{ display: 'flex', gap: 'var(--space-5)', color: 'var(--text-secondary)', fontSize: 'var(--text-sm)', fontWeight: 500, flexWrap: 'wrap', alignItems: 'center' }}>
              <span style={{ display: 'inline-flex', alignItems: 'center', gap: '6px' }}>
                <Folder size={15} /> Project: {project ? project.name : 'None'}
              </span>
              <span style={{ display: 'inline-flex', alignItems: 'center', gap: '6px' }}>
                <Clock size={15} /> {task.plannedMinutes} min
              </span>
              <span style={{ display: 'inline-flex', alignItems: 'center', gap: '6px' }}>
                <Calendar size={15} /> {formatScheduleLabel()}
              </span>
              <span
                style={{
                  display: 'inline-flex',
                  alignItems: 'center',
                  gap: '6px',
                  padding: '2px 10px',
                  borderRadius: 'var(--radius-full)',
                  background: priorityStyle.bg,
                  border: `1px solid ${priorityStyle.border}`,
                  color: priorityStyle.color,
                  fontSize: 'var(--text-xs)',
                  fontWeight: 600,
                  textTransform: 'capitalize',
                }}
              >
                <Flag size={13} /> {task.priority} priority
              </span>
            </div>
          </div>

          <div style={{ display: 'flex', alignItems: 'center', gap: 'var(--space-3)' }}>
            <button className="btn btn-secondary btn-sm" onClick={handleOpenEditModal}>
              <Edit2 size={14} /> Edit
            </button>
            <span className={`badge ${meta.badgeClass}`}>
              {meta.label}
            </span>
          </div>
        </div>

        {/* Main Content Layout */}
        <div className="task-drawer-grid">
          {/* Left Column: Tabs & Steps */}
          <div className="card" style={{ padding: 'var(--space-6)' }}>
            {/* Tabs */}
            <div
              className="tabs-bar"
              style={{
                marginBottom: 'var(--space-5)',
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'space-between',
              }}
            >
              <div style={{ display: 'flex', gap: 'var(--space-2)' }}>
                {(['Steps', 'Details'] as const).map(tab => (
                  <button
                    key={tab}
                    onClick={() => setActiveTab(tab)}
                    className={`tab-btn ${activeTab === tab ? 'active' : ''}`}
                  >
                    {tab}
                  </button>
                ))}
              </div>

              {activeTab === 'Steps' && !isAddingStep && (
                <button
                  type="button"
                  className="btn btn-secondary btn-sm"
                  onClick={() => setIsAddingStep(true)}
                >
                  <Plus size={14} /> Add Step
                </button>
              )}
            </div>

            {/* Steps List */}
            {activeTab === 'Steps' && (
              <div style={{ display: 'flex', flexDirection: 'column', gap: 'var(--space-2)' }}>
                {isAddingStep && (
                  <form
                    onSubmit={handleAddStep}
                    style={{
                      display: 'flex',
                      alignItems: 'center',
                      gap: 'var(--space-2)',
                      marginBottom: 'var(--space-3)',
                    }}
                  >
                    <input
                      type="text"
                      value={newStepTitle}
                      onChange={e => setNewStepTitle(e.target.value)}
                      placeholder="Enter a step or sub-task..."
                      autoFocus
                      style={{
                        flex: 1,
                        padding: '8px 12px',
                        borderRadius: 'var(--radius-md)',
                        border: '1px solid var(--border-strong)',
                        background: 'var(--bg-surface-elevated)',
                        color: 'var(--text-primary)',
                        fontSize: 'var(--text-sm)',
                      }}
                    />
                    <button type="submit" className="btn btn-primary btn-sm">
                      Add
                    </button>
                    <button
                      type="button"
                      className="btn btn-ghost btn-sm"
                      onClick={() => {
                        setIsAddingStep(false);
                        setNewStepTitle('');
                      }}
                    >
                      Cancel
                    </button>
                  </form>
                )}

                {task.steps.length === 0 ? (
                  <div style={{ color: 'var(--text-muted)', padding: 'var(--space-5) 0', fontSize: 'var(--text-sm)' }}>
                    No steps defined. Click &quot;Add Step&quot; to add one.
                  </div>
                ) : (
                  task.steps.map((step, index) => (
                    <div
                      key={step.id}
                      onClick={() => handleToggleStep(step.id)}
                      style={{
                        display: 'flex',
                        alignItems: 'center',
                        justifyContent: 'space-between',
                        gap: 'var(--space-3)',
                        padding: 'var(--space-3) var(--space-4)',
                        background: index === 0 && !step.isCompleted ? 'var(--bg-surface-elevated)' : 'transparent',
                        borderRadius: 'var(--radius-md)',
                        cursor: 'pointer',
                        borderBottom: index < task.steps.length - 1 ? '1px solid var(--border-subtle)' : 'none',
                      }}
                    >
                      <div style={{ display: 'flex', alignItems: 'center', gap: 'var(--space-3)', flex: 1 }}>
                        {step.isCompleted ? (
                          <CheckCircle2 size={18} color="var(--color-success)" />
                        ) : (
                          <Circle size={18} color="var(--border-strong)" />
                        )}
                        <span
                          style={{
                            fontSize: 'var(--text-sm)',
                            color: step.isCompleted ? 'var(--text-muted)' : 'var(--text-primary)',
                            textDecoration: step.isCompleted ? 'line-through' : 'none',
                          }}
                        >
                          {step.title}
                        </span>
                      </div>
                      <button
                        type="button"
                        onClick={e => {
                          e.stopPropagation();
                          deleteCustomStep(task.id, step.id);
                        }}
                        title="Remove step"
                        style={{
                          background: 'none',
                          border: 'none',
                          color: 'var(--text-muted)',
                          cursor: 'pointer',
                          padding: '4px',
                          display: 'inline-flex',
                          alignItems: 'center',
                        }}
                      >
                        <Trash2 size={14} />
                      </button>
                    </div>
                  ))
                )}
              </div>
            )}

            {/* Details Tab */}
            {activeTab === 'Details' && (
              <div style={{ display: 'flex', flexDirection: 'column', gap: 'var(--space-4)', fontSize: 'var(--text-sm)' }}>
                <div>
                  <div style={{ color: 'var(--text-muted)', marginBottom: '4px' }}>Description</div>
                  <div style={{ color: 'var(--text-primary)' }}>
                    {task.notes || 'No description provided.'}
                  </div>
                </div>
                <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(140px, 1fr))', gap: 'var(--space-4)' }}>
                  <div>
                    <div style={{ color: 'var(--text-muted)', marginBottom: '4px' }}>Project</div>
                    <div style={{ color: 'var(--text-primary)', fontWeight: 500 }}>
                      {project ? project.name : 'None'}
                    </div>
                  </div>
                  <div>
                    <div style={{ color: 'var(--text-muted)', marginBottom: '4px' }}>Planned Time</div>
                    <div style={{ color: 'var(--text-primary)', fontWeight: 500 }}>
                      {task.plannedMinutes} min
                    </div>
                  </div>
                  <div>
                    <div style={{ color: 'var(--text-muted)', marginBottom: '4px' }}>Schedule</div>
                    <div style={{ color: 'var(--text-primary)', fontWeight: 500 }}>
                      {formatScheduleLabel()}
                    </div>
                  </div>
                  <div>
                    <div style={{ color: 'var(--text-muted)', marginBottom: '4px' }}>Priority</div>
                    <div style={{ color: priorityStyle.color, fontWeight: 600, textTransform: 'capitalize' }}>
                      {task.priority}
                    </div>
                  </div>
                </div>

                {resources.length > 0 && (
                  <div>
                    <div style={{ color: 'var(--text-muted)', marginBottom: '8px' }}>PDFs & Links</div>
                    <div style={{ display: 'flex', flexDirection: 'column', gap: '8px' }}>
                      {resources.map(res => (
                        <a
                          key={res.id}
                          href={res.url}
                          target="_blank"
                          rel="noopener noreferrer"
                          onClick={e => handleOpenResource(e, res)}
                          style={{
                            display: 'flex',
                            alignItems: 'center',
                            justifyContent: 'space-between',
                            padding: '8px 12px',
                            borderRadius: 'var(--radius-md)',
                            background: 'var(--bg-surface-elevated)',
                            border: '1px solid var(--border-subtle)',
                            color: 'var(--text-primary)',
                            textDecoration: 'none',
                          }}
                        >
                          <span style={{ display: 'inline-flex', alignItems: 'center', gap: '8px', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
                            {res.type === 'pdf' ? <FileText size={15} color="var(--accent-primary)" /> : <Link2 size={15} color="var(--accent-primary)" />}
                            {res.name}
                          </span>
                          <ExternalLink size={14} color="var(--text-muted)" />
                        </a>
                      ))}
                    </div>
                  </div>
                )}
              </div>
            )}
          </div>

          {/* Right Column: Focus Clock (when Focusing/Paused) + State & Actions */}
          <div className="card" style={{ padding: 'var(--space-6)', display: 'flex', flexDirection: 'column', gap: 'var(--space-5)' }}>
            {/* Focus Clock */}
            {isFocusingOrPaused && (
              <div
                style={{
                  display: 'flex',
                  flexDirection: 'column',
                  alignItems: 'center',
                  gap: 'var(--space-3)',
                  paddingBottom: 'var(--space-5)',
                  borderBottom: '1px solid var(--border-subtle)',
                }}
              >
                <div style={{ position: 'relative', width: '156px', height: '156px' }}>
                  <svg width="156" height="156" viewBox="0 0 160 160" style={{ transform: 'rotate(-90deg)' }}>
                    <circle
                      cx="80"
                      cy="80"
                      r={ringRadius}
                      fill="none"
                      stroke="var(--border-subtle)"
                      strokeWidth="10"
                    />
                    <circle
                      cx="80"
                      cy="80"
                      r={ringRadius}
                      fill="none"
                      stroke="var(--accent-primary)"
                      strokeWidth="10"
                      strokeLinecap="round"
                      strokeDasharray={ringCircumference}
                      strokeDashoffset={strokeDashoffset}
                      style={{ transition: 'stroke-dashoffset 0.5s ease' }}
                    />
                  </svg>
                  <div
                    style={{
                      position: 'absolute',
                      inset: 0,
                      display: 'flex',
                      flexDirection: 'column',
                      alignItems: 'center',
                      justifyContent: 'center',
                    }}
                  >
                    <span
                      style={{
                        fontFamily: 'var(--font-display)',
                        fontSize: '2rem',
                        fontWeight: 700,
                        fontVariantNumeric: 'tabular-nums',
                        color: 'var(--text-primary)',
                        lineHeight: 1.1,
                      }}
                    >
                      {formatTime(remainingSecs)}
                    </span>
                    <span style={{ fontSize: 'var(--text-xs)', color: 'var(--text-secondary)', marginTop: '4px' }}>
                      {isPaused ? 'Paused' : isThisTaskSessionActive ? `${progressPercent}% done` : 'Ready'}
                    </span>
                  </div>
                </div>
                <div style={{ fontSize: 'var(--text-xs)', color: 'var(--text-secondary)' }}>
                  Elapsed: {formatTime(elapsedSecs)} · Planned: {task.plannedMinutes}m
                </div>
              </div>
            )}

            <div>
              <h3 style={{ fontSize: 'var(--text-base)', fontWeight: 600, color: 'var(--text-primary)', marginBottom: 'var(--space-6)' }}>
                State
              </h3>

              {/* Timeline */}
              <div style={{ display: 'flex', flexDirection: 'column', position: 'relative', paddingLeft: '10px' }}>
                <div style={{ position: 'absolute', left: '16px', top: '12px', bottom: '24px', width: '2px', background: 'var(--border-subtle)', zIndex: 0 }} />

                {states.map((st, index) => {
                  const isActive = task.state === st || (st === 'FOCUSING' && task.state === 'PAUSED');
                  const isPast = states.indexOf(task.state === 'PAUSED' ? 'FOCUSING' : task.state) > index;
                  const stMeta = STATE_METADATA[st as keyof typeof STATE_METADATA];

                  return (
                    <div key={st} style={{ display: 'flex', alignItems: 'center', gap: 'var(--space-4)', position: 'relative', zIndex: 1, marginBottom: 'var(--space-5)' }}>
                      <div
                        style={{
                          width: '14px',
                          height: '14px',
                          borderRadius: 'var(--radius-full)',
                          background: isActive ? 'var(--color-primary)' : isPast ? 'var(--color-success)' : 'var(--bg-surface-elevated)',
                          border: `2px solid ${isActive ? 'var(--color-primary)' : isPast ? 'var(--color-success)' : 'var(--border-strong)'}`,
                          boxShadow: isActive ? '0 0 0 4px var(--primary-subtle)' : 'none',
                        }}
                      />
                      {isActive ? (
                        <div className="badge badge-ready">
                          {st === 'FOCUSING' && task.state === 'PAUSED' ? 'Paused' : stMeta.label}
                        </div>
                      ) : (
                        <span style={{ fontSize: 'var(--text-xs)', fontWeight: 500, color: isPast ? 'var(--text-secondary)' : 'var(--text-muted)' }}>
                          {stMeta.label}
                        </span>
                      )}
                    </div>
                  );
                })}
              </div>
            </div>

            {/* State Progression / Focus Controls + I'm Stuck Button */}
            <div style={{ display: 'flex', flexDirection: 'column', gap: 'var(--space-3)', marginTop: 'auto' }}>
              {renderStatePrimaryButton()}

              <button
                type="button"
                className="btn btn-secondary"
                onClick={handleToggleStuckChat}
                style={{ width: '100%' }}
              >
                <HelpCircle size={15} /> {isStuckChatOpen ? 'Hide Focus Coach' : "I'm Stuck"}
              </button>
            </div>
          </div>
        </div>

        {/* Inline I'm Stuck Chatbot Panel (Not a Pop-up) */}
        {isStuckChatOpen && (
          <div
            ref={chatPanelRef}
            className="card animate-fade-in"
            style={{
              display: 'flex',
              flexDirection: 'column',
              border: '1px solid var(--border-strong)',
              overflow: 'hidden',
            }}
          >
            {/* Chat Header */}
            <div
              style={{
                padding: 'var(--space-4) var(--space-5)',
                borderBottom: '1px solid var(--border-subtle)',
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'space-between',
              }}
            >
              <div style={{ display: 'flex', alignItems: 'center', gap: '10px' }}>
                <Bot size={20} color="var(--accent-primary)" />
                <div>
                  <div style={{ fontSize: 'var(--text-sm)', fontWeight: 600, color: 'var(--text-primary)' }}>
                    Focus Coach — Unstick Help
                  </div>
                  <div style={{ fontSize: 'var(--text-xs)', color: 'var(--text-muted)' }}>
                    {currentStep ? `Current step: ${currentStep.title}` : task.title}
                  </div>
                </div>
              </div>
              <button
                type="button"
                className="btn btn-ghost btn-sm"
                onClick={() => setIsStuckChatOpen(false)}
                aria-label="Close coach chat"
              >
                <X size={16} />
              </button>
            </div>

            {/* Messages */}
            <div
              style={{
                maxHeight: '280px',
                overflowY: 'auto',
                padding: 'var(--space-4) var(--space-5)',
                display: 'flex',
                flexDirection: 'column',
                gap: 'var(--space-3)',
              }}
            >
              {chatMessages.map(msg => (
                <div
                  key={msg.id}
                  style={{
                    alignSelf: msg.role === 'user' ? 'flex-end' : 'flex-start',
                    maxWidth: '85%',
                    padding: '10px 14px',
                    borderRadius: 'var(--radius-md)',
                    fontSize: 'var(--text-sm)',
                    lineHeight: 1.5,
                    background: msg.role === 'user' ? 'var(--color-primary)' : 'var(--bg-surface-elevated)',
                    color: msg.role === 'user' ? '#ffffff' : 'var(--text-primary)',
                    border: msg.role === 'user' ? 'none' : '1px solid var(--border-subtle)',
                    whiteSpace: 'pre-wrap',
                  }}
                >
                  {msg.content}
                </div>
              ))}
              {isChatLoading && (
                <div
                  style={{
                    alignSelf: 'flex-start',
                    padding: '10px 14px',
                    borderRadius: 'var(--radius-md)',
                    fontSize: 'var(--text-xs)',
                    color: 'var(--text-muted)',
                    background: 'var(--bg-surface-elevated)',
                    border: '1px solid var(--border-subtle)',
                  }}
                >
                  Thinking...
                </div>
              )}
              <div ref={chatEndRef} />
            </div>

            {/* Quick Prompt Chips */}
            <div
              style={{
                padding: '0 var(--space-5) var(--space-2)',
                display: 'flex',
                gap: '6px',
                flexWrap: 'wrap',
              }}
            >
              {[
                'Break down this step',
                'How do I start?',
                'Give me a 2-min micro-step',
              ].map(prompt => (
                <button
                  key={prompt}
                  type="button"
                  className="btn btn-secondary btn-sm"
                  style={{ fontSize: 'var(--text-xs)', padding: '4px 10px' }}
                  onClick={() => handleSendStuckMessage(prompt)}
                  disabled={isChatLoading}
                >
                  {prompt}
                </button>
              ))}
            </div>

            {/* Input */}
            <form
              onSubmit={e => {
                e.preventDefault();
                handleSendStuckMessage();
              }}
              style={{
                padding: 'var(--space-3) var(--space-5) var(--space-4)',
                borderTop: '1px solid var(--border-subtle)',
                display: 'flex',
                gap: 'var(--space-2)',
              }}
            >
              <input
                type="text"
                value={chatInput}
                onChange={e => setChatInput(e.target.value)}
                placeholder="Ask a question about this step..."
                style={{
                  flex: 1,
                  padding: '9px 12px',
                  borderRadius: 'var(--radius-md)',
                  border: '1px solid var(--border-strong)',
                  background: 'var(--bg-surface-elevated)',
                  color: 'var(--text-primary)',
                  fontSize: 'var(--text-sm)',
                }}
              />
              <button
                type="submit"
                className="btn btn-primary btn-sm"
                disabled={isChatLoading || !chatInput.trim()}
              >
                <Send size={14} />
              </button>
            </form>
          </div>
        )}
      </div>

      {/* Edit Task Pop-Up Modal */}
      {isEditModalOpen && (
        <div
          style={{
            position: 'fixed',
            inset: 0,
            zIndex: 1200,
            background: 'rgba(10, 14, 23, 0.72)',
            backdropFilter: 'blur(4px)',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'center',
            padding: 'var(--space-4)',
          }}
          onClick={() => setIsEditModalOpen(false)}
        >
          <div
            className="card"
            onClick={e => e.stopPropagation()}
            style={{
              width: '100%',
              maxWidth: '540px',
              maxHeight: '90vh',
              overflowY: 'auto',
              padding: 'var(--space-6)',
              display: 'flex',
              flexDirection: 'column',
              gap: 'var(--space-4)',
              border: '1px solid var(--border-strong)',
            }}
          >
            <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between' }}>
              <h2 style={{ fontSize: 'var(--text-lg)', fontWeight: 600, color: 'var(--text-primary)', margin: 0 }}>
                Edit Task
              </h2>
              <button
                type="button"
                className="btn btn-ghost btn-sm"
                onClick={() => setIsEditModalOpen(false)}
                aria-label="Close edit modal"
              >
                <X size={16} />
              </button>
            </div>

            <form onSubmit={handleSaveEdit} style={{ display: 'flex', flexDirection: 'column', gap: 'var(--space-4)' }}>
              {/* Name */}
              <div>
                <label style={{ display: 'block', fontSize: 'var(--text-xs)', fontWeight: 600, color: 'var(--text-secondary)', marginBottom: '6px' }}>
                  Name
                </label>
                <input
                  type="text"
                  value={editTitle}
                  onChange={e => setEditTitle(e.target.value)}
                  placeholder="Task name"
                  required
                  autoFocus
                  style={{
                    width: '100%',
                    padding: '10px 12px',
                    borderRadius: 'var(--radius-md)',
                    border: '1px solid var(--border-strong)',
                    background: 'var(--bg-surface-elevated)',
                    color: 'var(--text-primary)',
                    fontSize: 'var(--text-sm)',
                    boxSizing: 'border-box',
                  }}
                />
              </div>

              {/* Description */}
              <div>
                <label style={{ display: 'block', fontSize: 'var(--text-xs)', fontWeight: 600, color: 'var(--text-secondary)', marginBottom: '6px' }}>
                  Description
                </label>
                <textarea
                  value={editNotes}
                  onChange={e => setEditNotes(e.target.value)}
                  placeholder="Add description or notes..."
                  rows={3}
                  style={{
                    width: '100%',
                    padding: '10px 12px',
                    borderRadius: 'var(--radius-md)',
                    border: '1px solid var(--border-subtle)',
                    background: 'var(--bg-surface-elevated)',
                    color: 'var(--text-primary)',
                    fontSize: 'var(--text-sm)',
                    resize: 'vertical',
                    boxSizing: 'border-box',
                  }}
                />
              </div>

              {/* Time, Schedule & Priority (Equal Size Boxes) */}
              <div style={{ display: 'grid', gridTemplateColumns: 'repeat(3, 1fr)', gap: 'var(--space-3)' }}>
                <div>
                  <label style={{ display: 'block', fontSize: 'var(--text-xs)', fontWeight: 600, color: 'var(--text-secondary)', marginBottom: '6px' }}>
                    Time (min)
                  </label>
                  <input
                    type="number"
                    min={1}
                    max={480}
                    value={editPlannedMinutes}
                    onChange={e => setEditPlannedMinutes(Number(e.target.value))}
                    style={unifiedFieldStyle}
                  />
                </div>

                <div>
                  <label style={{ display: 'block', fontSize: 'var(--text-xs)', fontWeight: 600, color: 'var(--text-secondary)', marginBottom: '6px' }}>
                    Schedule
                  </label>
                  <select
                    value={editIsToday ? 'today' : 'upcoming'}
                    onChange={e => setEditIsToday(e.target.value === 'today')}
                    style={unifiedFieldStyle}
                  >
                    <option value="today">Today</option>
                    <option value="upcoming">Upcoming</option>
                  </select>
                </div>

                <div>
                  <label style={{ display: 'block', fontSize: 'var(--text-xs)', fontWeight: 600, color: 'var(--text-secondary)', marginBottom: '6px' }}>
                    Priority
                  </label>
                  <select
                    value={editPriority}
                    onChange={e => setEditPriority(e.target.value as 'low' | 'medium' | 'high')}
                    style={{
                      ...unifiedFieldStyle,
                      color: PRIORITY_COLORS[editPriority].color,
                      borderColor: PRIORITY_COLORS[editPriority].border,
                      fontWeight: 600,
                    }}
                  >
                    <option value="low">Low</option>
                    <option value="medium">Medium</option>
                    <option value="high">High</option>
                  </select>
                </div>
              </div>

              {/* Custom Date Picker when Upcoming is selected */}
              {!editIsToday && (
                <div>
                  <label style={{ display: 'block', fontSize: 'var(--text-xs)', fontWeight: 600, color: 'var(--text-secondary)', marginBottom: '6px' }}>
                    Custom Schedule Date
                  </label>
                  <input
                    type="date"
                    value={editCustomDate}
                    onChange={e => setEditCustomDate(e.target.value)}
                    style={unifiedFieldStyle}
                  />
                </div>
              )}

              {/* Add PDF / Link */}
              <div style={{ display: 'flex', flexDirection: 'column', gap: 'var(--space-2)' }}>
                <label style={{ fontSize: 'var(--text-xs)', fontWeight: 600, color: 'var(--text-secondary)' }}>
                  Add PDF / Link
                </label>

                <div style={{ display: 'flex', gap: 'var(--space-2)', alignItems: 'center' }}>
                  <input
                    type="text"
                    value={newLinkUrl}
                    onChange={e => setNewLinkUrl(e.target.value)}
                    placeholder="https://example.com"
                    style={{
                      flex: 1,
                      height: '38px',
                      boxSizing: 'border-box',
                      padding: '0 12px',
                      borderRadius: 'var(--radius-md)',
                      border: '1px solid var(--border-subtle)',
                      background: 'var(--bg-surface-elevated)',
                      color: 'var(--text-primary)',
                      fontSize: 'var(--text-xs)',
                    }}
                  />
                  <button
                    type="button"
                    className="btn btn-secondary btn-sm"
                    onClick={handleAddLink}
                    style={{ height: '38px' }}
                  >
                    <Link2 size={13} /> Add Link
                  </button>
                </div>

                <label
                  className="btn btn-secondary btn-sm"
                  style={{ alignSelf: 'flex-start', cursor: 'pointer', marginTop: '4px' }}
                >
                  <Upload size={13} /> Upload PDF
                  <input
                    type="file"
                    accept="application/pdf,.pdf"
                    onChange={handleAddPdfFile}
                    style={{ display: 'none' }}
                  />
                </label>

                {draftResources.length > 0 && (
                  <div style={{ display: 'flex', flexDirection: 'column', gap: '6px', marginTop: '6px' }}>
                    {draftResources.map(res => (
                      <div
                        key={res.id}
                        style={{
                          display: 'flex',
                          alignItems: 'center',
                          justifyContent: 'space-between',
                          padding: '6px 10px',
                          borderRadius: 'var(--radius-md)',
                          background: 'var(--bg-surface-elevated)',
                          border: '1px solid var(--border-subtle)',
                          fontSize: 'var(--text-xs)',
                          color: 'var(--text-primary)',
                        }}
                      >
                        <span style={{ display: 'inline-flex', alignItems: 'center', gap: '6px', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
                          {res.type === 'pdf' ? <FileText size={13} /> : <Link2 size={13} />}
                          {res.name}
                        </span>
                        <button
                          type="button"
                          onClick={() => setDraftResources(prev => prev.filter(r => r.id !== res.id))}
                          style={{ background: 'none', border: 'none', color: 'var(--text-muted)', cursor: 'pointer', padding: '2px' }}
                          title="Remove"
                        >
                          <Trash2 size={13} />
                        </button>
                      </div>
                    ))}
                  </div>
                )}
              </div>

              {/* Actions */}
              <div style={{ display: 'flex', justifyContent: 'flex-end', gap: 'var(--space-2)', marginTop: 'var(--space-2)' }}>
                <button
                  type="button"
                  className="btn btn-ghost btn-sm"
                  onClick={() => setIsEditModalOpen(false)}
                >
                  Cancel
                </button>
                <button type="submit" className="btn btn-primary btn-sm">
                  <Check size={14} /> Save Changes
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
};

