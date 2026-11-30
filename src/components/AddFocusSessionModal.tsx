import React, { useState, useEffect, useRef } from 'react';
import { X, Play, Target, Plus, Trash2, Paperclip, FileText, Image as ImageIcon } from 'lucide-react';
import { useTaskContext } from '../context/TaskContext';

interface TaskAttachment {
  id: string;
  name: string;
  mimeType: string;
  previewUrl: string;
}

interface AddFocusSessionModalProps {
  isOpen: boolean;
  onClose: () => void;
}

export const AddFocusSessionModal: React.FC<AddFocusSessionModalProps> = ({ isOpen, onClose }) => {
  const { createFocusSession } = useTaskContext();
  
  const [sessionName, setSessionName] = useState('');
  const [taskNotes, setTaskNotes] = useState('');
  const [steps, setSteps] = useState<string[]>([]);
  const [currentStepInput, setCurrentStepInput] = useState('');
  const [durationPreset, setDurationPreset] = useState<number>(25);
  const [customDuration, setCustomDuration] = useState<number>(30);
  const [sessionMode, setSessionMode] = useState<'focus' | 'focus_break'>('focus');
  const [breakDuration, setBreakDuration] = useState<number>(5);
  const [attachments, setAttachments] = useState<TaskAttachment[]>([]);
  const [nameError, setNameError] = useState<string | null>(null);

  const inputRef = useRef<HTMLInputElement>(null);
  const fileInputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    if (isOpen) {
      setSessionName('');
      setTaskNotes('');
      setSteps([]);
      setCurrentStepInput('');
      setDurationPreset(25);
      setSessionMode('focus');
      setBreakDuration(5);
      setAttachments([]);
      setNameError(null);
      setTimeout(() => inputRef.current?.focus(), 50);
    }
  }, [isOpen]);

  if (!isOpen) return null;

  const handleAddStep = () => {
    if (!currentStepInput.trim()) return;
    setSteps(prev => [...prev, currentStepInput.trim()]);
    setCurrentStepInput('');
  };

  const handleRemoveStep = (index: number) => {
    setSteps(prev => prev.filter((_, i) => i !== index));
  };

  const handleFileSelect = (e: React.ChangeEvent<HTMLInputElement>) => {
    const files = e.target.files;
    if (!files || files.length === 0) return;
    const next: TaskAttachment[] = [];
    for (const file of Array.from(files)) {
      if (file.type === 'application/pdf' || file.type.startsWith('image/')) {
        next.push({
          id: `${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
          name: file.name,
          mimeType: file.type,
          previewUrl: URL.createObjectURL(file),
        });
      }
    }
    if (next.length > 0) {
      setAttachments(prev => [...prev, ...next]);
    }
    e.target.value = '';
  };

  const handleRemoveAttachment = (id: string) => {
    setAttachments(prev => {
      const target = prev.find(a => a.id === id);
      if (target) URL.revokeObjectURL(target.previewUrl);
      return prev.filter(a => a.id !== id);
    });
  };

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();

    if (!sessionName.trim()) {
      setNameError('Please enter what you are working on.');
      inputRef.current?.focus();
      return;
    }

    const finalDuration = durationPreset === 0 ? customDuration : durationPreset;
    if (finalDuration <= 0) return;

    // Combine notes
    const parts: string[] = [];
    if (taskNotes.trim()) parts.push(taskNotes.trim());
    if (attachments.length > 0) {
      parts.push(`Attachments: ${attachments.map(a => a.name).join(', ')}`);
    }
    if (sessionMode === 'focus_break') parts.push(`Break configured: ${breakDuration} min`);
    const combinedNotes = parts.join('\n\n');

    // Include any pending step in currentStepInput
    const finalSteps = [...steps];
    if (currentStepInput.trim()) {
      finalSteps.push(currentStepInput.trim());
    }

    createFocusSession(
      sessionName.trim(),
      finalDuration,
      combinedNotes,
      finalSteps
    );

    onClose();
  };

  const presetOptions = [15, 25, 45, 60, 0];

  return (
    <div className="modal-overlay" onClick={onClose}>
      <div
        className="modal-content"
        onClick={e => e.stopPropagation()}
        style={{ padding: '24px', maxWidth: '500px', width: '100%' }}
      >
        <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: '24px' }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
            <div style={{ width: '32px', height: '32px', borderRadius: '8px', background: 'var(--primary-tint)', border: '1px solid var(--primary-border)', color: 'var(--accent-primary)', display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
              <Target size={18} />
            </div>
            <h3 style={{ fontSize: '1.15rem', fontWeight: 600, color: 'var(--text-primary)' }}>Schedule Shared Focus</h3>
          </div>
          <button className="btn btn-ghost" onClick={onClose} style={{ padding: '6px' }}>
            <X size={18} />
          </button>
        </div>

        <form onSubmit={handleSubmit} style={{ display: 'flex', flexDirection: 'column', gap: '20px' }}>
          
          {/* 1. Session Name / Task Title */}
          <div>
            <label htmlFor="session-name" style={{ display: 'block', fontSize: '0.85rem', fontWeight: 600, color: 'var(--text-secondary)', marginBottom: '6px' }}>
              What are you working on? <span style={{ color: 'var(--accent-primary)' }}>*</span>
            </label>
            <input
              id="session-name"
              ref={inputRef}
              type="text"
              className="input-text"
              placeholder="e.g. Complete DBMS assignment"
              value={sessionName}
              onChange={e => {
                setSessionName(e.target.value);
                if (nameError && e.target.value.trim()) setNameError(null);
              }}
              required
            />
            {nameError && (
              <div style={{ fontSize: '0.78rem', color: 'var(--status-warning)', marginTop: '5px', fontWeight: 500 }}>
                {nameError}
              </div>
            )}
          </div>

          {/* 2. Sub-steps / Checklist */}
          <div>
              <label style={{ display: 'block', fontSize: '0.85rem', fontWeight: 600, color: 'var(--text-secondary)', marginBottom: '6px' }}>
                Task Steps & Breakdown (Optional)
              </label>
              
              {/* Existing steps list */}
              {steps.length > 0 && (
                <div style={{ display: 'flex', flexDirection: 'column', gap: '6px', marginBottom: '10px' }}>
                  {steps.map((step, idx) => (
                    <div 
                      key={idx} 
                      style={{ 
                        display: 'flex', 
                        alignItems: 'center', 
                        justifyContent: 'space-between',
                        padding: '8px 12px',
                        background: 'var(--bg-surface-elevated)',
                        border: '1px solid var(--border-subtle)',
                        borderRadius: '8px',
                        fontSize: '0.9rem',
                        color: 'var(--text-primary)'
                      }}
                    >
                      <div style={{ display: 'flex', alignItems: 'center', gap: '8px', overflow: 'hidden' }}>
                        <span style={{ fontSize: '0.75rem', fontWeight: 600, color: 'var(--text-secondary)' }}>{idx + 1}.</span>
                        <span style={{ textOverflow: 'ellipsis', overflow: 'hidden', whiteSpace: 'nowrap' }}>{step}</span>
                      </div>
                      <button
                        type="button"
                        onClick={() => handleRemoveStep(idx)}
                        style={{ background: 'none', border: 'none', color: 'var(--text-muted)', cursor: 'pointer', padding: '2px' }}
                        onMouseOver={(e) => (e.currentTarget.style.color = 'var(--status-danger)')}
                        onMouseOut={(e) => (e.currentTarget.style.color = 'var(--text-muted)')}
                      >
                        <Trash2 size={14} />
                      </button>
                    </div>
                  ))}
                </div>
              )}

              {/* Add Step input */}
              <div style={{ display: 'flex', gap: '8px' }}>
                <input
                  type="text"
                  className="input-text"
                  placeholder="Add a step (e.g. Draft chapter outline)..."
                  value={currentStepInput}
                  onChange={e => setCurrentStepInput(e.target.value)}
                  onKeyDown={e => {
                    if (e.key === 'Enter') {
                      e.preventDefault();
                      handleAddStep();
                    }
                  }}
                  style={{ flex: 1, fontSize: '0.9rem' }}
                />
                <button
                  type="button"
                  onClick={handleAddStep}
                  className="btn btn-secondary"
                  style={{ padding: '8px 14px', display: 'flex', alignItems: 'center', gap: '4px' }}
                >
                  <Plus size={16} /> Add
                </button>
              </div>
            </div>

          {/* 3. Optional Task Notes & PDF / Image Attachments */}
          <div>
              <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: '6px', gap: '8px' }}>
                <label htmlFor="task-notes" style={{ fontSize: '0.85rem', fontWeight: 600, color: 'var(--text-secondary)' }}>
                  Task Notes / Details (Optional)
                </label>
                <input
                  ref={fileInputRef}
                  type="file"
                  accept="application/pdf,image/*"
                  multiple
                  onChange={handleFileSelect}
                  style={{ display: 'none' }}
                />
                <button
                  type="button"
                  onClick={() => fileInputRef.current?.click()}
                  className="btn btn-secondary btn-sm"
                  style={{
                    padding: '4px 10px',
                    fontSize: '0.76rem',
                    borderRadius: '8px',
                    display: 'inline-flex',
                    alignItems: 'center',
                    gap: '5px',
                  }}
                >
                  <Paperclip size={13} /> Add PDF / Image
                </button>
              </div>
              <textarea
                id="task-notes"
                className="input-text"
                rows={2}
                placeholder="Key points, links, or context..."
                value={taskNotes}
                onChange={e => setTaskNotes(e.target.value)}
                style={{ resize: 'vertical', fontSize: '0.9rem' }}
              />

              {attachments.length > 0 && (
                <div style={{ display: 'flex', flexWrap: 'wrap', gap: '8px', marginTop: '8px' }}>
                  {attachments.map(att => {
                    const isPdf = att.mimeType === 'application/pdf';
                    return (
                      <div
                        key={att.id}
                        style={{
                          display: 'inline-flex',
                          alignItems: 'center',
                          gap: '6px',
                          padding: '5px 9px',
                          borderRadius: '8px',
                          background: 'var(--bg-surface-elevated)',
                          border: '1px solid var(--border-subtle)',
                          fontSize: '0.76rem',
                          color: 'var(--text-primary)',
                          maxWidth: '220px',
                        }}
                      >
                        {isPdf ? (
                          <FileText size={13} color="var(--accent-primary)" />
                        ) : (
                          <ImageIcon size={13} color="var(--accent-primary)" />
                        )}
                        <a
                          href={att.previewUrl}
                          target="_blank"
                          rel="noreferrer"
                          style={{
                            color: 'var(--text-primary)',
                            overflow: 'hidden',
                            textOverflow: 'ellipsis',
                            whiteSpace: 'nowrap',
                          }}
                          title={`Open ${att.name}`}
                        >
                          {att.name}
                        </a>
                        <button
                          type="button"
                          onClick={() => handleRemoveAttachment(att.id)}
                          aria-label={`Remove ${att.name}`}
                          style={{
                            background: 'transparent',
                            border: 'none',
                            color: 'var(--text-muted)',
                            cursor: 'pointer',
                            display: 'inline-flex',
                            padding: '1px',
                          }}
                        >
                          <X size={12} />
                        </button>
                      </div>
                    );
                  })}
                </div>
              )}
            </div>

          {/* 4. Focus Duration — uses low-saturation tinted selection so only submit button uses solid primary fill */}
          <div>
            <label style={{ display: 'block', fontSize: '0.85rem', fontWeight: 600, color: 'var(--text-secondary)', marginBottom: '8px' }}>
              Focus Duration
            </label>
            <div style={{ display: 'flex', gap: '8px', flexWrap: 'wrap' }}>
              {presetOptions.map(preset => {
                const isSelected = durationPreset === preset;
                return (
                  <button
                    key={preset}
                    type="button"
                    onClick={() => setDurationPreset(preset)}
                    style={{
                      padding: '8px 14px',
                      borderRadius: '8px',
                      border: `1px solid ${isSelected ? 'var(--accent-primary)' : 'var(--border-subtle)'}`,
                      background: isSelected ? 'var(--primary-tint)' : 'var(--bg-surface-elevated)',
                      color: isSelected ? 'var(--accent-primary)' : 'var(--text-secondary)',
                      fontSize: '0.9rem',
                      fontWeight: isSelected ? 600 : 500,
                      transition: 'all 0.15s ease'
                    }}
                  >
                    {preset === 0 ? 'Custom' : `${preset} min`}
                  </button>
                );
              })}
            </div>
            
            {durationPreset === 0 && (
              <div style={{ marginTop: '12px', display: 'flex', alignItems: 'center', gap: '8px' }}>
                <input
                  type="number"
                  min="1"
                  max="480"
                  className="input-text"
                  value={customDuration}
                  onChange={e => setCustomDuration(Number(e.target.value))}
                  style={{ width: '100px' }}
                />
                <span style={{ fontSize: '0.9rem', color: 'var(--text-secondary)' }}>minutes</span>
              </div>
            )}
          </div>

          {/* 6. Session Mode */}
          <div>
            <label style={{ display: 'block', fontSize: '0.85rem', fontWeight: 600, color: 'var(--text-secondary)', marginBottom: '8px' }}>
              Session Mode
            </label>
            <div style={{ display: 'flex', gap: '12px' }}>
              <label style={{ display: 'flex', alignItems: 'center', gap: '6px', fontSize: '0.9rem', color: 'var(--text-primary)', cursor: 'pointer' }}>
                <input 
                  type="radio" 
                  name="sessionMode" 
                  checked={sessionMode === 'focus'} 
                  onChange={() => setSessionMode('focus')} 
                  style={{ accentColor: 'var(--accent-primary)', width: '16px', height: '16px' }}
                />
                Focus only
              </label>
              <label style={{ display: 'flex', alignItems: 'center', gap: '6px', fontSize: '0.9rem', color: 'var(--text-primary)', cursor: 'pointer' }}>
                <input 
                  type="radio" 
                  name="sessionMode" 
                  checked={sessionMode === 'focus_break'} 
                  onChange={() => setSessionMode('focus_break')} 
                  style={{ accentColor: 'var(--accent-primary)', width: '16px', height: '16px' }}
                />
                Focus + break
              </label>
            </div>

            {sessionMode === 'focus_break' && (
              <div style={{ marginTop: '12px', display: 'flex', alignItems: 'center', gap: '8px' }}>
                <span style={{ fontSize: '0.85rem', color: 'var(--text-secondary)', fontWeight: 500 }}>Break duration:</span>
                <input
                  type="number"
                  min="1"
                  max="60"
                  className="input-text"
                  value={breakDuration}
                  onChange={e => setBreakDuration(Number(e.target.value))}
                  style={{ width: '80px', padding: '6px 10px' }}
                />
                <span style={{ fontSize: '0.85rem', color: 'var(--text-secondary)' }}>min</span>
              </div>
            )}
          </div>

          {/* Submit / Actions */}
          <div style={{ display: 'flex', justifyContent: 'flex-end', gap: '12px', marginTop: '12px' }}>
            <button type="button" className="btn btn-ghost" onClick={onClose} style={{ padding: '10px 16px' }}>
              Cancel
            </button>
            <button 
              type="submit" 
              className="btn btn-primary" 
              style={{ 
                padding: '10px 20px', 
              }}
            >
              Schedule Shared Focus <Play size={16} />
            </button>
          </div>
        </form>
      </div>
    </div>
  );
};
