/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import React, { useState, useEffect, useMemo, useRef } from 'react';
import { motion, AnimatePresence } from 'motion/react';
import { 
  Plus, 
  Settings, 
  UserCircle, 
  Search, 
  Copy, 
  History, 
  Rocket, 
  X, 
  Upload,
  Download,
  Image as ImageIcon,
  Check,
  Trash2,
  ChevronUp,
  ChevronDown
} from 'lucide-react';
import { useDropzone } from 'react-dropzone';
import { cn } from './lib/utils';
import { Category, Tag } from './types';

const INITIAL_CATEGORIES: Category[] = [
  { id: '1', name: 'Style', color: 'text-p1-text', tags: [] },
  { id: '2', name: 'Composition', color: 'text-p2-text', tags: [] },
  { id: '3', name: 'Lighting', color: 'text-p3-text', tags: [] },
  { id: '4', name: 'Action', color: 'text-p4-text', tags: [] },
  { id: '5', name: 'Scene', color: 'text-p5-text', tags: [] },
  { id: '6', name: 'Details', color: 'text-p6-text', tags: [] },
  { id: '7', name: 'Atmosphere', color: 'text-p7-text', tags: [] },
  { id: '8', name: 'Camera', color: 'text-p8-text', tags: [] },
  { id: '9', name: 'Artist', color: 'text-p9-text', tags: [] },
  { id: '10', name: 'Material', color: 'text-p10-text', tags: [] },
];

const buildPromptFromSections = (
  sections: Record<string, string> = {},
  order: string[] = [],
) => {
  const orderedIds = order.length > 0 ? order : Object.keys(sections);
  return orderedIds
    .map(id => sections[id])
    .filter((value): value is string => typeof value === 'string' && value.trim() !== '')
    .join('\n\n');
};

const readFileAsDataURL = (file: File): Promise<string> =>
  new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(reader.result as string);
    reader.onerror = () => reject(reader.error);
    reader.readAsDataURL(file);
  });

const loadImage = (src: string): Promise<HTMLImageElement> =>
  new Promise((resolve, reject) => {
    const img = new Image();
    img.onload = () => resolve(img);
    img.onerror = () => reject(new Error('Failed to load image'));
    img.src = src;
  });

const blobToDataURL = (blob: Blob): Promise<string> =>
  new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(reader.result as string);
    reader.onerror = () => reject(reader.error);
    reader.readAsDataURL(blob);
  });

const compressImageForPreview = async (
  file: File,
  maxWidth = 480,
  maxHeight = 480,
  quality = 0.72
): Promise<string> => {
  const originalDataUrl = await readFileAsDataURL(file);
  const img = await loadImage(originalDataUrl);

  const scale = Math.min(maxWidth / img.width, maxHeight / img.height, 1);
  const targetWidth = Math.max(1, Math.round(img.width * scale));
  const targetHeight = Math.max(1, Math.round(img.height * scale));

  const canvas = document.createElement('canvas');
  canvas.width = targetWidth;
  canvas.height = targetHeight;

  const ctx = canvas.getContext('2d');
  if (!ctx) throw new Error('Canvas context unavailable');

  ctx.imageSmoothingEnabled = true;
  ctx.drawImage(img, 0, 0, targetWidth, targetHeight);

  const blob = await new Promise<Blob>((resolve, reject) => {
    canvas.toBlob(
      result => {
        if (result) resolve(result);
        else reject(new Error('Image compression failed'));
      },
      'image/webp',
      quality
    );
  });

  return blobToDataURL(blob);
};

export default function App() {
  const [categories, setCategories] = useState<Category[]>(() => {
    try {
      const saved = localStorage.getItem('precision-lab-categories');
      return saved ? JSON.parse(saved) : INITIAL_CATEGORIES;
    } catch { return INITIAL_CATEGORIES; }
  });
  
  const [selectedTagIds, setSelectedTagIds] = useState<string[]>(() => {
    try {
      const saved = localStorage.getItem('precision-lab-selected-tag-ids');
      return saved ? JSON.parse(saved) : [];
    } catch { return []; }
  });

  const [lastClickedTagId, setLastClickedTagId] = useState<string | null>(() => {
    return localStorage.getItem('precision-lab-last-clicked-tag-id');
  });
  
  const [isModalOpen, setIsModalOpen] = useState(false);
  const [activeCategoryId, setActiveCategoryId] = useState<string | null>(null);
  const [editingTagId, setEditingTagId] = useState<string | null>(null);
  
  const [newTagName, setNewTagName] = useState('');
  const [newTagRemark, setNewTagRemark] = useState('');
  const [newTagPrompt, setNewTagPrompt] = useState('');
  const [newTagImage, setNewTagImage] = useState<string | null>(null);

  const [isCategoryModalOpen, setIsCategoryModalOpen] = useState(false);
  const [newCategoryName, setNewCategoryName] = useState('');

  const [history, setHistory] = useState<any[]>(() => {
    try {
      const saved = localStorage.getItem('precision-lab-history');
      return saved ? JSON.parse(saved) : [];
    } catch { return []; }
  });

  const [promptText, setPromptText] = useState<string>(() => {
    const savedPrompt = localStorage.getItem('precision-lab-prompt-text');
    if (savedPrompt !== null) return savedPrompt;
    return '';
  });

  const promptEditorRef = useRef<HTMLTextAreaElement | null>(null);
  const lastSelectionRef = useRef<{ start: number; end: number }>({ start: 0, end: 0 });
  const [editorVersion, setEditorVersion] = useState(0);

  const safeSave = (key: string, value: string) => {
    try {
      localStorage.setItem(key, value);
    } catch (e) {
      if (e instanceof DOMException && e.name === 'QuotaExceededError') {
        console.error('Storage quota exceeded. Some data might not be saved.');
      }
    }
  };

  useEffect(() => {
    safeSave('precision-lab-categories', JSON.stringify(categories));
  }, [categories]);

  useEffect(() => {
    safeSave('precision-lab-history', JSON.stringify(history));
  }, [history]);

  useEffect(() => {
    safeSave('precision-lab-selected-tag-ids', JSON.stringify(selectedTagIds));
  }, [selectedTagIds]);

  useEffect(() => {
    safeSave('precision-lab-prompt-text', promptText);
  }, [promptText]);

  useEffect(() => {
    if (lastClickedTagId) {
      safeSave('precision-lab-last-clicked-tag-id', lastClickedTagId);
    } else {
      localStorage.removeItem('precision-lab-last-clicked-tag-id');
    }
  }, [lastClickedTagId]);

  const handleAddCategory = () => {
    if (!newCategoryName) return;
    
    const colorPresets = [
      'text-p1-text',
      'text-p2-text',
      'text-p3-text',
      'text-p4-text',
      'text-p5-text',
      'text-p6-text',
      'text-p7-text',
      'text-p8-text',
      'text-p9-text',
      'text-p10-text'
    ];
    
    const newCat: Category = {
      id: crypto.randomUUID(),
      name: newCategoryName,
      color: colorPresets[categories.length % colorPresets.length],
      tags: []
    };

    setCategories(prev => [...prev, newCat]);
    setNewCategoryName('');
    setIsCategoryModalOpen(false);
  };

  const allTags = useMemo(() => categories.flatMap(c => c.tags), [categories]);
  
  const selectedTags = useMemo(() => 
    allTags.filter(t => selectedTagIds.includes(t.id)),
    [allTags, selectedTagIds]
  );

  const previewTag = useMemo(() => 
    allTags.find(t => t.id === lastClickedTagId),
    [allTags, lastClickedTagId]
  );

  const handleAddTag = () => {
    if (!activeCategoryId || !newTagName) return;
    
    const newTag: Tag = {
      id: crypto.randomUUID(),
      categoryId: activeCategoryId,
      name: newTagName,
      remark: newTagRemark,
      promptPart: newTagPrompt || newTagName,
      image: newTagImage
    };

    setCategories(prev => prev.map(cat => 
      cat.id === activeCategoryId 
        ? { ...cat, tags: [...cat.tags, newTag] }
        : cat
    ));

    resetTagForm();
  };

  const handleUpdateTag = () => {
    if (!activeCategoryId || !editingTagId || !newTagName) return;

    setCategories(prev => prev.map(cat => 
      cat.id === activeCategoryId 
        ? { 
            ...cat, 
            tags: cat.tags.map(t => t.id === editingTagId ? {
              ...t,
              name: newTagName,
              remark: newTagRemark,
              promptPart: newTagPrompt || newTagName,
              image: newTagImage
            } : t)
          }
        : cat
    ));

    resetTagForm();
  };

  const resetTagForm = () => {
    setNewTagName('');
    setNewTagRemark('');
    setNewTagPrompt('');
    setNewTagImage(null);
    setEditingTagId(null);
    setIsModalOpen(false);
  };

  const handleTagDoubleClick = (tag: Tag) => {
    setActiveCategoryId(tag.categoryId);
    setEditingTagId(tag.id);
    setNewTagName(tag.name);
    setNewTagRemark(tag.remark);
    setNewTagPrompt(tag.promptPart);
    setNewTagImage(tag.image);
    setIsModalOpen(true);
  };

  const updatePromptSelection = () => {
    const editor = promptEditorRef.current;
    if (!editor) return;
    lastSelectionRef.current = {
      start: editor.selectionStart ?? 0,
      end: editor.selectionEnd ?? 0,
    };
  };

  const formatInsertedPrompt = (current: string, start: number, end: number, inserted: string) => {
    const before = current.slice(0, start);
    const after = current.slice(end);

    const needsLeadingSeparator =
      before.length > 0 &&
      !/[\s,(\[]$/.test(before);

    const needsTrailingSeparator =
      after.length > 0 &&
      !/^[\s,.!?:;)\]]/.test(after);

    return `${needsLeadingSeparator ? ', ' : ''}${inserted}${needsTrailingSeparator ? ', ' : ''}`;
  };

  const insertPromptAtCursor = (textToInsert: string) => {
    const editor = promptEditorRef.current;
    const hasLiveSelection = editor && document.activeElement === editor;

    const start = hasLiveSelection ? (editor.selectionStart ?? 0) : lastSelectionRef.current.start;
    const end = hasLiveSelection ? (editor.selectionEnd ?? start) : lastSelectionRef.current.end;

    setPromptText(prev => {
      const safeStart = Math.min(start, prev.length);
      const safeEnd = Math.min(end, prev.length);
      const insertion = formatInsertedPrompt(prev, safeStart, safeEnd, textToInsert);
      const nextValue = prev.slice(0, safeStart) + insertion + prev.slice(safeEnd);
      const nextCursor = safeStart + insertion.length;

      setTimeout(() => {
        const target = promptEditorRef.current;
        if (!target) return;
        target.focus();
        target.setSelectionRange(nextCursor, nextCursor);
        lastSelectionRef.current = { start: nextCursor, end: nextCursor };
      }, 0);

      return nextValue;
    });
  };

  const handleTagInsert = (tagId: string) => {
    const tag = allTags.find(t => t.id === tagId);
    if (!tag) return;

    setLastClickedTagId(tagId);
    setSelectedTagIds(prev => (prev.includes(tagId) ? prev : [...prev, tagId]));
    insertPromptAtCursor(tag.promptPart);
  };

  const removeUsedTag = (tagId: string) => {
    setSelectedTagIds(prev => prev.filter(id => id !== tagId));
  };

  const deleteTag = (categoryId: string, tagId: string) => {
    setCategories(prev => prev.map(cat => 
      cat.id === categoryId 
        ? { ...cat, tags: cat.tags.filter(t => t.id !== tagId) }
        : cat
    ));
    setSelectedTagIds(prev => prev.filter(id => id !== tagId));
    if (lastClickedTagId === tagId) setLastClickedTagId(null);
  };

  const deleteCategory = (categoryId: string) => {
    const category = categories.find(c => c.id === categoryId);
    if (!category) return;
    
    const tagIdsToRemove = category.tags.map(t => t.id);
    setSelectedTagIds(prev => prev.filter(id => !tagIdsToRemove.includes(id)));
    
    setCategories(prev => prev.filter(cat => cat.id !== categoryId));
    if (lastClickedTagId && tagIdsToRemove.includes(lastClickedTagId)) {
      setLastClickedTagId(null);
    }
  };

  const moveCategory = (index: number, direction: 'up' | 'down') => {
    const newCategories = [...categories];
    const targetIndex = direction === 'up' ? index - 1 : index + 1;
    
    if (targetIndex < 0 || targetIndex >= newCategories.length) return;
    
    [newCategories[index], newCategories[targetIndex]] = [newCategories[targetIndex], newCategories[index]];
    setCategories(newCategories);
  };

  const getFullPrompt = () => promptText;

  const copyToClipboard = async (text: string) => {
    try {
      if (navigator.clipboard && window.isSecureContext) {
        await navigator.clipboard.writeText(text);
      } else {
        const textArea = document.createElement("textarea");
        textArea.value = text;
        textArea.style.position = "fixed";
        textArea.style.left = "-9999px";
        textArea.style.top = "0";
        document.body.appendChild(textArea);
        textArea.focus();
        textArea.select();
        try {
          document.execCommand('copy');
        } catch (err) {
          console.error('Fallback copy failed', err);
          alert('Failed to copy to clipboard. Please try manually.');
        }
        document.body.removeChild(textArea);
      }
    } catch (err) {
      console.error('Failed to copy: ', err);
      alert('Failed to copy to clipboard.');
    }
  };

  const handleCopy = () => {
    const fullPrompt = getFullPrompt();
    copyToClipboard(fullPrompt);
    
    if (fullPrompt.trim()) {
      const historyDisplay = selectedTags.length > 0 
        ? selectedTags.map(t => t.name).join('_')
        : fullPrompt.trim().slice(0, 80);
      
      if (historyDisplay) {
        const historyItem = {
          id: crypto.randomUUID(),
          display: historyDisplay,
          prompt: fullPrompt,
          promptText: fullPrompt,
          selectedTagIds: [...selectedTagIds],
          timestamp: new Date().toLocaleString()
        };
        setHistory(prev => {
          const next = [...prev, historyItem];
          if (next.length > 50) return next.slice(next.length - 50);
          return next;
        });
      }
    }
  };

  const handleExportData = () => {
    const data = {
      categories,
      selectedTagIds,
      promptText,
      history,
      lastClickedTagId
    };
    const blob = new Blob([JSON.stringify(data, null, 2)], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `prompt-workbench-data-${new Date().toISOString().split('T')[0]}.json`;
    a.click();
    URL.revokeObjectURL(url);
  };

  const handleImportData = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;

    const reader = new FileReader();
    reader.onload = (event) => {
      try {
        const data = JSON.parse(event.target?.result as string);
        
        if (!Array.isArray(data.categories)) throw new Error("Invalid categories structure");
        if (data.history && !Array.isArray(data.history)) throw new Error("Invalid history structure");
        if (data.selectedTagIds && !Array.isArray(data.selectedTagIds)) throw new Error("Invalid selectedTagIds structure");
        if (data.sectionTexts && typeof data.sectionTexts !== 'object') throw new Error("Invalid sectionTexts structure");
        if (data.dirtySections && !Array.isArray(data.dirtySections)) throw new Error("Invalid dirtySections structure");
        if (data.activeCategoryOrder && !Array.isArray(data.activeCategoryOrder)) throw new Error("Invalid activeCategoryOrder structure");

        if (data.categories) setCategories(data.categories);
        if (data.selectedTagIds) setSelectedTagIds(data.selectedTagIds);
        if (typeof data.promptText === 'string') {
          setPromptText(data.promptText);
        } else if (data.sectionTexts) {
          setPromptText(buildPromptFromSections(data.sectionTexts, data.activeCategoryOrder || []));
        }
        if (data.history) setHistory(data.history);
        if (data.lastClickedTagId) setLastClickedTagId(data.lastClickedTagId);
        
        alert("Data imported successfully!");
      } catch (err) {
        console.error("Failed to import data:", err);
        alert(`Failed to import data: ${err instanceof Error ? err.message : 'Unknown error'}`);
      }
    };
    reader.readAsText(file);
  };

  const onDrop = async (acceptedFiles: File[]) => {
    const file = acceptedFiles[0];
    if (!file) return;

    try {
      const compressedDataUrl = await compressImageForPreview(file, 480, 480, 0.72);
      setNewTagImage(compressedDataUrl);
    } catch (error) {
      console.error('Failed to compress image:', error);
      alert('图片压缩失败，请换一张图再试。');
    }
  };

  const { getRootProps, getInputProps, isDragActive } = useDropzone({ 
    onDrop, 
    accept: { 'image/*': [] },
    multiple: false 
  } as any);

  const handleHistoryClick = (item: any) => {
    if (typeof item === 'string') {
      copyToClipboard(item.replace(/_/g, ', '));
      return;
    }
    
    if (typeof item.prompt === 'string') {
      setPromptText(item.prompt);
    } else if (typeof item.promptText === 'string') {
      setPromptText(item.promptText);
    } else if (item.sectionTexts) {
      setPromptText(buildPromptFromSections(item.sectionTexts, item.activeCategoryOrder || []));
    }

    if (item.selectedTagIds) setSelectedTagIds(item.selectedTagIds);
    
    copyToClipboard(item.prompt || item.promptText || '');
  };

  return (
    <div className="flex flex-col h-screen bg-bg text-text font-sans overflow-hidden">
      <header className="bg-surface border-b border-border flex justify-between items-center px-5 h-12 shrink-0 z-10">
        <div className="flex items-center gap-4">
          <span className="text-sm font-semibold tracking-tight text-accent">
            PROMPT WORKBENCH <span className="font-normal opacity-60 ml-1">v1.3</span>
          </span>
        </div>
        <div className="flex items-center gap-4 text-xs text-text-dim">
          <span>Local Session: Project_Alpha</span>
          <div className="flex items-center gap-2">
            <Settings className="w-4 h-4 cursor-pointer hover:text-accent transition-colors" />
            <UserCircle className="w-4 h-4 cursor-pointer hover:text-accent transition-colors" />
          </div>
        </div>
      </header>

      <main className="flex flex-1 overflow-hidden min-h-0">
        <aside className="bg-surface border-r border-border flex flex-col w-[240px] h-full shrink-0 overflow-y-auto custom-scrollbar p-4">
          <div className="mb-4">
            <h2 className="uppercase tracking-wider text-[11px] font-semibold text-text-dim flex justify-between items-center">
              CATEGORIES
            </h2>
          </div>
          
          <div className="flex flex-col gap-5">
            {categories.map((category, index) => (
              <div key={category.id} className="category-item">
                <div className="flex items-center justify-between mb-3">
                  <span className={cn("uppercase tracking-wider text-[11px] font-bold", category.color.split(' ')[0])}>
                    {category.name}
                  </span>
                  <div className="flex items-center gap-1.5">
                    <button 
                      onClick={() => { setActiveCategoryId(category.id); setIsModalOpen(true); }}
                      className="w-[18px] h-[18px] border border-border rounded flex items-center justify-center text-xs hover:border-accent hover:text-accent transition-colors"
                      title="Add Tag"
                    >
                      <Plus className="w-3 h-3" />
                    </button>
                    <button 
                      onClick={() => deleteCategory(category.id)}
                      className="w-[18px] h-[18px] border border-border rounded flex items-center justify-center text-xs hover:border-red-500 hover:text-red-500 transition-colors"
                      title="Delete Category"
                    >
                      <X className="w-3 h-3" />
                    </button>
                    <div className="flex flex-col gap-0.5 ml-1">
                      <button 
                        onClick={() => moveCategory(index, 'up')}
                        disabled={index === 0}
                        className="text-text-dim hover:text-accent disabled:opacity-20 transition-colors"
                        title="Move Up"
                      >
                        <ChevronUp className="w-3 h-3" />
                      </button>
                      <button 
                        onClick={() => moveCategory(index, 'down')}
                        disabled={index === categories.length - 1}
                        className="text-text-dim hover:text-accent disabled:opacity-20 transition-colors"
                        title="Move Down"
                      >
                        <ChevronDown className="w-3 h-3" />
                      </button>
                    </div>
                  </div>
                </div>
                <div className="flex flex-wrap gap-x-2 gap-y-2">
                  {category.tags.map(tag => (
                    <div key={tag.id} className="group relative">
                      <button 
                        onClick={() => handleTagInsert(tag.id)}
                        onMouseDown={(e) => e.preventDefault()}
                        onDoubleClick={() => handleTagDoubleClick(tag)}
                        className={cn(
                          "text-[11px] px-2 py-0.5 border border-dashed border-neutral-300 rounded-md transition-all duration-200 hover:border-accent/50 select-none",
                          selectedTagIds.includes(tag.id) 
                            ? cn("font-bold border-accent/70", category.color)
                            : "text-text-dim"
                        )}
                      >
                        {tag.name}
                      </button>
                      <button 
                        onClick={(e) => { e.stopPropagation(); deleteTag(category.id, tag.id); }}
                        className="absolute -top-1 -right-2 text-red-500 opacity-0 group-hover:opacity-100 transition-opacity"
                      >
                        <X className="w-2 h-2" />
                      </button>
                    </div>
                  ))}
                </div>
              </div>
            ))}
          </div>
          
          <div className="mt-auto pt-4">
            <button 
              onClick={() => setIsCategoryModalOpen(true)}
              className="w-full py-2 border border-border rounded-lg text-xs font-semibold hover:bg-bg transition-colors uppercase tracking-wider"
            >
              New Category
            </button>
          </div>
        </aside>

        <section className="flex flex-col w-[380px] bg-surface border-r border-border shrink-0 p-5 gap-4 overflow-y-auto custom-scrollbar">
          <div className="section-title text-[11px] uppercase tracking-wider font-bold text-text-dim">
            PREVIEW
          </div>
          
          <div className="w-full aspect-video bg-white rounded-xl relative overflow-hidden border border-border flex items-center justify-center">
            {previewTag?.image ? (
              <img 
                src={previewTag.image} 
                alt="Reference" 
                className="w-full h-full object-contain"
                referrerPolicy="no-referrer"
              />
            ) : (
              <div className="flex flex-col items-center justify-center text-neutral-300">
                <ImageIcon className="w-12 h-12 stroke-[1px]" />
                <p className="text-[10px] mt-2 uppercase tracking-widest font-bold">No Reference Image</p>
              </div>
            )}
          </div>
          
          <div className="tag-info">
            <h2 className="text-lg font-bold mb-2 tracking-tight">{previewTag?.name || '---'}</h2>
            <p className="text-[13px] text-text-dim leading-relaxed">
              <strong className="text-text uppercase text-[11px] tracking-wider">Remark:</strong> {previewTag?.remark || 'Select a tag to view details...'}
            </p>
          </div>

          <div className="mt-4">
            <div className="section-title text-[11px] uppercase tracking-wider font-bold text-text-dim mb-3">
              USED TAGS ({selectedTags.length})
            </div>
            <div className="flex flex-wrap gap-x-4 gap-y-2">
              {selectedTags.length > 0 ? selectedTags.map(tag => {
                const cat = categories.find(c => c.id === tag.categoryId);
                return (
                  <div 
                    key={tag.id} 
                    className={cn(
                      "flex items-center gap-1.5 text-xs transition-all",
                      cat?.color || 'text-text'
                    )}
                  >
                    <span className="font-bold">{tag.name}</span>
                    <button 
                      onClick={() => removeUsedTag(tag.id)}
                      onMouseDown={(e) => e.preventDefault()}
                      className="hover:text-red-500 transition-colors"
                    >
                      <X className="w-3 h-3" />
                    </button>
                  </div>
                );
              }) : (
                <div className="text-xs text-text-dim italic">No tags selected</div>
              )}
            </div>
          </div>

          <div className="mt-6 flex-1 flex flex-col min-h-0">
            <div className="flex justify-between items-center mb-3">
              <div className="section-title text-[11px] uppercase tracking-wider font-bold text-text-dim">
                HISTORY
              </div>
              <button 
                onClick={() => setHistory([])}
                className="text-[10px] font-bold text-p1-text uppercase tracking-widest hover:opacity-80"
              >
                Clear History
              </button>
            </div>
            <div className="flex-1 overflow-y-auto custom-scrollbar space-y-3 pr-2">
              {history.length > 0 ? history.map((item) => (
                <div 
                  key={item.id || item.timestamp || Math.random()} 
                  className="text-xs text-p1-text leading-relaxed break-all cursor-pointer hover:underline"
                  onClick={() => handleHistoryClick(item)}
                >
                  {typeof item === 'string' ? item : item.display}
                </div>
              )) : (
                <div className="text-xs text-text-dim italic">No history yet</div>
              )}
            </div>
          </div>

          <div className="mt-auto pt-4 border-t border-border flex flex-col gap-2">
            <div className="flex gap-2">
              <button 
                onClick={handleExportData}
                className="flex-1 px-3 py-2 border border-border rounded-lg text-[10px] font-bold uppercase tracking-wider hover:bg-bg transition-all flex items-center justify-center gap-2"
              >
                <Download className="w-3 h-3" />
                Backup
              </button>
              <label className="flex-1 px-3 py-2 border border-border rounded-lg text-[10px] font-bold uppercase tracking-wider hover:bg-bg transition-all flex items-center justify-center gap-2 cursor-pointer">
                <Upload className="w-3 h-3" />
                Restore
                <input type="file" className="hidden" onChange={handleImportData} accept=".json" />
              </label>
            </div>
          </div>
        </section>

        <section className="flex-1 flex flex-col bg-surface p-5 relative overflow-hidden min-h-0">
          <div className="section-title text-[11px] uppercase tracking-wider font-bold text-text-dim mb-3">
            PROMPT EDITOR
          </div>

          <div className="flex-1 bg-surface border border-border rounded-xl overflow-hidden shadow-sm flex flex-col min-h-0">
            <textarea
              key={editorVersion}
              ref={promptEditorRef}
              value={promptText}
              onChange={(e) => setPromptText(e.target.value)}
              onClick={updatePromptSelection}
              onKeyUp={updatePromptSelection}
              onSelect={updatePromptSelection}
              onFocus={updatePromptSelection}
              placeholder="Click a tag on the left to insert prompt text here. You can edit freely."
              className="flex-1 resize-none bg-transparent p-6 outline-none border-0 font-mono text-[12px] leading-relaxed text-text-dim placeholder:text-text-dim/70"
            />
          </div>

          <div className="mt-3 text-[11px] text-text-dim leading-relaxed">
            左侧 tag 会按当前光标位置插入 prompt，再次点击同一个 tag 也不会清空现有内容。
          </div>

          <div className="mt-5 flex justify-end gap-3">
            <button 
              onClick={() => { 
                setSelectedTagIds([]); 
                setPromptText('');
                lastSelectionRef.current = { start: 0, end: 0 };
                setEditorVersion(v => v + 1);
              }}
              className="px-5 py-2.5 border border-border rounded-lg bg-surface text-[13px] font-bold uppercase tracking-wider text-text-dim hover:bg-bg transition-colors"
            >
              Clear All
            </button>
            <button 
              onClick={handleCopy}
              className="px-6 py-2.5 bg-[#FCE4EC] text-[#880E4F] border border-[#F8B7C5] rounded-lg text-[13px] font-bold uppercase tracking-widest hover:opacity-90 transition-all shadow-md flex items-center gap-2"
            >
              Copy All
            </button>
          </div>
        </section>
      </main>

      <AnimatePresence>
        {isModalOpen && (
          <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/40 backdrop-blur-[2px]">
            <motion.div 
              initial={{ opacity: 0, scale: 0.98 }}
              animate={{ opacity: 1, scale: 1 }}
              exit={{ opacity: 0, scale: 0.98 }}
              className="bg-surface w-full max-w-lg rounded-lg shadow-xl overflow-hidden border border-border"
            >
              <div className="p-5 border-b border-border flex justify-between items-center">
                <h3 className="text-sm font-semibold uppercase tracking-tight">
                  {editingTagId ? 'Edit Tag' : 'Add New Tag'} - <span className="text-accent">{categories.find(c => c.id === activeCategoryId)?.name}</span>
                </h3>
                <button onClick={resetTagForm} className="text-text-dim hover:text-text">
                  <X className="w-5 h-5" />
                </button>
              </div>
              
              <div className="p-5 space-y-4 max-h-[60vh] overflow-y-auto custom-scrollbar">
                <div>
                  <label className="text-[10px] uppercase font-bold text-text-dim block mb-1 tracking-widest">Tag Name</label>
                  <input 
                    type="text" 
                    value={newTagName}
                    onChange={(e) => setNewTagName(e.target.value)}
                    placeholder="e.g. Cinematic"
                    className="w-full border-border rounded-lg focus:ring-accent focus:border-accent text-sm"
                  />
                </div>
                
                <div>
                  <label className="text-[10px] uppercase font-bold text-text-dim block mb-1 tracking-widest">Prompt Segment</label>
                  <textarea 
                    value={newTagPrompt}
                    onChange={(e) => setNewTagPrompt(e.target.value)}
                    placeholder="e.g. cinematic lighting, 8k, highly detailed, masterpiece..."
                    className="w-full border-border rounded-lg focus:ring-accent focus:border-accent text-sm h-40 custom-scrollbar resize-none"
                  />
                </div>

                <div>
                  <label className="text-[10px] uppercase font-bold text-text-dim block mb-1 tracking-widest">Remark (Short)</label>
                  <input 
                    type="text"
                    value={newTagRemark}
                    onChange={(e) => setNewTagRemark(e.target.value)}
                    placeholder="Brief description..."
                    className="w-full border-border rounded-lg focus:ring-accent focus:border-accent text-sm"
                  />
                </div>

                <div>
                  <label className="text-[10px] uppercase font-bold text-text-dim block mb-1 tracking-widest">Reference Image</label>
                  <div 
                    {...getRootProps()} 
                    className={cn(
                      "border border-dashed rounded-xl p-6 flex flex-col items-center justify-center cursor-pointer transition-colors bg-white",
                      isDragActive ? "border-accent" : "border-border hover:border-accent"
                    )}
                  >
                    <input {...getInputProps()} />
                    {newTagImage ? (
                      <div className="relative w-full max-h-80 flex items-center justify-center bg-white rounded-lg overflow-hidden">
                        <img src={newTagImage} alt="Preview" className="max-w-full max-h-80 object-contain" />
                        <button 
                          onClick={(e) => { e.stopPropagation(); setNewTagImage(null); }}
                          className="absolute top-2 right-2 bg-red-500 text-white p-1 rounded-full shadow-lg"
                        >
                          <X className="w-4 h-4" />
                        </button>
                      </div>
                    ) : (
                      <>
                        <Upload className="w-6 h-6 text-text-dim mb-2" />
                        <p className="text-[10px] text-text-dim uppercase font-bold tracking-widest">Drag & drop or click to upload</p>
                      </>
                    )}
                  </div>
                </div>
              </div>

              <div className="p-5 bg-bg border-t border-border flex justify-end gap-3">
                <button 
                  onClick={resetTagForm}
                  className="px-4 py-2 text-xs font-bold text-text-dim hover:text-text uppercase tracking-widest"
                >
                  Cancel
                </button>
                <button 
                  onClick={editingTagId ? handleUpdateTag : handleAddTag}
                  disabled={!newTagName}
                  className="px-6 py-2 bg-accent text-white text-xs font-bold rounded-lg hover:opacity-90 disabled:opacity-50 transition-all shadow-md uppercase tracking-widest"
                >
                  {editingTagId ? 'Update Tag' : 'Create Tag'}
                </button>
              </div>
            </motion.div>
          </div>
        )}
      </AnimatePresence>

      <AnimatePresence>
        {isCategoryModalOpen && (
          <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/40 backdrop-blur-[2px]">
            <motion.div 
              initial={{ opacity: 0, scale: 0.98 }}
              animate={{ opacity: 1, scale: 1 }}
              exit={{ opacity: 0, scale: 0.98 }}
              className="bg-surface w-full max-w-sm rounded-lg shadow-xl overflow-hidden border border-border"
            >
              <div className="p-5 border-b border-border flex justify-between items-center">
                <h3 className="text-sm font-semibold uppercase tracking-tight">New Category</h3>
                <button onClick={() => setIsCategoryModalOpen(false)} className="text-text-dim hover:text-text">
                  <X className="w-5 h-5" />
                </button>
              </div>
              <div className="p-5">
                <label className="text-[10px] uppercase font-bold text-text-dim block mb-1 tracking-widest">Category Name</label>
                <input 
                  type="text" 
                  value={newCategoryName}
                  onChange={(e) => setNewCategoryName(e.target.value)}
                  placeholder="e.g. Lighting Effects"
                  className="w-full border-border rounded-lg focus:ring-accent focus:border-accent text-sm"
                  autoFocus
                />
              </div>
              <div className="p-5 bg-bg border-t border-border flex justify-end gap-3">
                <button 
                  onClick={() => setIsCategoryModalOpen(false)}
                  className="px-4 py-2 text-xs font-bold text-text-dim hover:text-text uppercase tracking-widest"
                >
                  Cancel
                </button>
                <button 
                  onClick={handleAddCategory}
                  disabled={!newCategoryName}
                  className="px-6 py-2 bg-accent text-white text-xs font-bold rounded-lg hover:opacity-90 disabled:opacity-50 transition-all shadow-md uppercase tracking-widest"
                >
                  Create
                </button>
              </div>
            </motion.div>
          </div>
        )}
      </AnimatePresence>

      <style>{`
        .custom-scrollbar::-webkit-scrollbar {
          width: 6px;
        }
        .custom-scrollbar::-webkit-scrollbar-track {
          background: transparent;
        }
        .custom-scrollbar::-webkit-scrollbar-thumb {
          background: #D1D5DB;
          border-radius: 10px;
        }
        .custom-scrollbar::-webkit-scrollbar-thumb:hover {
          background: #9CA3AF;
        }
      `}</style>
    </div>
  );
}