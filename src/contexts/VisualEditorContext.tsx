import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
  type ReactNode,
} from 'react';
import {
  createCustomSectionTemplate,
  DEFAULT_VISUAL_BUILDER_CONFIG,
  getAliasInfo,
  normalizeVisualBuilderConfig,
  sanitizeAlias,
} from '../lib/visualBuilder';
import { buildApiHeaders, saveVisualBuilder } from '../services/portalService';
import type {
  CustomSectionType,
  PageSectionItem,
  PortalPage,
  VisualBuilderConfig,
} from '../types/portal';

export interface ImagePickerRequest {
  alias: string;
  label: string;
  currentUrl: string;
  defaultUrl?: string;
  onSelect: (newUrl: string) => void;
  onReset?: () => void;
}

export type EditorConfirmAction = 'exit' | 'discard' | 'reset';

export interface RecoverableLocalDraft {
  config: VisualBuilderConfig;
  savedAt: string;
}

interface VisualEditorContextValue {
  isEditMode: boolean;
  canEdit: boolean;
  localToken: string | null;
  showAliases: boolean;
  setShowAliases: (v: boolean) => void;
  activePage: PortalPage;
  config: VisualBuilderConfig;
  hasUnsavedChanges: boolean;
  hasDraft: boolean;
  canUndo: boolean;
  undoCount: number;
  saving: boolean;
  savingDraft: boolean;
  toastMessage: string;
  copiedAlias: string | null;
  imagePickerRequest: ImagePickerRequest | null;
  addSectionModal: { page: PortalPage; insertAfterIndex?: number } | null;
  aliasDrawerOpen: boolean;
  setAliasDrawerOpen: (open: boolean) => void;
  pendingConfirmation: EditorConfirmAction | null;
  confirmPendingAction: () => void;
  cancelPendingAction: () => void;
  recoverableLocalDraft: RecoverableLocalDraft | null;
  restoreLocalDraft: () => void;
  dismissLocalDraft: () => void;
  openAddSectionModal: (page: PortalPage, insertAfterIndex?: number) => void;
  closeAddSectionModal: () => void;
  enterEditMode: () => void;
  exitEditMode: () => void;
  toggleEditMode: () => void;
  undoLastChange: () => void;
  openVersionHistory: () => void;
  moveSection: (page: PortalPage, sectionId: string, direction: 'up' | 'down') => void;
  toggleSectionHidden: (page: PortalPage, sectionId: string) => void;
  deleteSection: (page: PortalPage, sectionId: string) => void;
  updateSectionAlias: (page: PortalPage, sectionId: string, newAlias: string) => void;
  addSection: (
    page: PortalPage,
    type: CustomSectionType,
    customAlias?: string,
    insertAfterIndex?: number
  ) => void;
  updateCustomSection: (
    page: PortalPage,
    sectionId: string,
    updater: (section: PageSectionItem) => PageSectionItem
  ) => void;
  isComponentHidden: (alias: string) => boolean;
  toggleComponentHidden: (alias: string) => void;
  getImageUrl: (alias: string, defaultUrl: string) => string;
  setImageOverride: (alias: string, url: string) => void;
  resetImageOverride: (alias: string) => void;
  getText: (alias: string, defaultText: string) => string;
  setTextOverride: (alias: string, text: string) => void;
  resetTextOverride: (alias: string) => void;
  openImagePicker: (req: ImagePickerRequest) => void;
  closeImagePicker: () => void;
  saveChanges: () => Promise<void>;
  saveDraft: () => Promise<boolean>;
  openDraftPreview: () => void;
  discardChanges: () => void;
  resetToDefault: () => void;
  copyAlias: (alias: string) => void;
  notify: (msg: string) => void;
}

const VisualEditorContext = createContext<VisualEditorContextValue | null>(null);

interface VisualEditorProviderProps {
  children: ReactNode;
  savedConfig: VisualBuilderConfig;
  hasDraft?: boolean;
  draftVersion?: number;
  siteId?: number;
  userEmail?: string;
  canEdit: boolean;
  localToken: string | null;
  activePage: PortalPage;
  autoEnterNonce?: number;
  onRequestAuth: () => void;
  onSavedConfig?: (config: VisualBuilderConfig) => void;
  onSavedDraft?: (config: VisualBuilderConfig, version?: number) => void;
  onOpenDraftPreview?: () => void;
  onOpenVersionHistory?: () => void;
}

function getLocalDraftKey(siteId: number, userEmail: string): string {
  const safeUser = (userEmail || 'editor').toLowerCase().replace(/[^a-z0-9@._-]/g, '');
  return `portal_visual_local_draft_v1_site${siteId}_${safeUser}`;
}

export function VisualEditorProvider({
  children,
  savedConfig,
  hasDraft = false,
  draftVersion = 0,
  siteId = 1,
  userEmail = '',
  canEdit,
  localToken,
  activePage,
  autoEnterNonce = 0,
  onRequestAuth,
  onSavedConfig,
  onSavedDraft,
  onOpenDraftPreview,
  onOpenVersionHistory,
}: VisualEditorProviderProps) {
  const [isEditMode, setIsEditMode] = useState(false);
  const [showAliases, setShowAliases] = useState(true);
  const [draftConfig, setDraftConfig] = useState<VisualBuilderConfig>(savedConfig);
  const [undoStack, setUndoStack] = useState<VisualBuilderConfig[]>([]);
  const [hasUnsavedChanges, setHasUnsavedChanges] = useState(false);
  const [saving, setSaving] = useState(false);
  const [savingDraft, setSavingDraft] = useState(false);
  const [toastMessage, setToastMessage] = useState('');
  const [copiedAlias, setCopiedAlias] = useState<string | null>(null);
  const [imagePickerRequest, setImagePickerRequest] = useState<ImagePickerRequest | null>(null);
  const [addSectionModal, setAddSectionModal] = useState<{
    page: PortalPage;
    insertAfterIndex?: number;
  } | null>(null);
  const [aliasDrawerOpen, setAliasDrawerOpen] = useState(false);
  const [pendingConfirmation, setPendingConfirmation] = useState<EditorConfirmAction | null>(null);
  const [recoverableLocalDraft, setRecoverableLocalDraft] = useState<RecoverableLocalDraft | null>(
    null
  );
  const [localDraftVersion, setLocalDraftVersion] = useState<number>(draftVersion);
  const lastHandledNonceRef = useRef(0);

  const storageKey = useMemo(() => getLocalDraftKey(siteId, userEmail), [siteId, userEmail]);

  useEffect(() => {
    setLocalDraftVersion(draftVersion);
  }, [draftVersion]);

  const readStoredLocalDraft = useCallback((): RecoverableLocalDraft | null => {
    if (typeof window === 'undefined') return null;
    try {
      const raw = window.localStorage.getItem(storageKey);
      if (!raw) return null;
      const parsed = JSON.parse(raw) as { config?: VisualBuilderConfig; savedAt?: string };
      if (!parsed?.config?.pages || !parsed.savedAt) return null;
      return {
        config: normalizeVisualBuilderConfig(parsed.config),
        savedAt: parsed.savedAt,
      };
    } catch {
      return null;
    }
  }, [storageKey]);

  const clearStoredLocalDraft = useCallback(() => {
    if (typeof window === 'undefined') return;
    try {
      window.localStorage.removeItem(storageKey);
    } catch {
      // Ignore storage errors
    }
    setRecoverableLocalDraft(null);
  }, [storageKey]);

  // Warn before closing or refreshing the tab when unsaved visual edits exist
  useEffect(() => {
    if (!isEditMode || !hasUnsavedChanges) return;
    const handleBeforeUnload = (e: BeforeUnloadEvent) => {
      e.preventDefault();
      e.returnValue = '';
    };
    window.addEventListener('beforeunload', handleBeforeUnload);
    return () => window.removeEventListener('beforeunload', handleBeforeUnload);
  }, [isEditMode, hasUnsavedChanges]);

  // Sync remote PostgreSQL changes into draft when no local edits are pending
  useEffect(() => {
    if (!hasUnsavedChanges) {
      setDraftConfig(savedConfig);
    }
  }, [savedConfig, hasUnsavedChanges]);

  // If user signs out while editing, exit edit mode cleanly
  useEffect(() => {
    if (!canEdit && isEditMode) {
      setIsEditMode(false);
      setHasUnsavedChanges(false);
      setPendingConfirmation(null);
    }
  }, [canEdit, isEditMode]);

  const notify = useCallback((msg: string) => {
    setToastMessage(msg);
  }, []);

  const openEditorClean = useCallback(() => {
    setDraftConfig(savedConfig);
    setUndoStack([]);
    setHasUnsavedChanges(false);
    setPendingConfirmation(null);
    setIsEditMode(true);
    const localSaved = readStoredLocalDraft();
    setRecoverableLocalDraft(localSaved);
    notify(
      localSaved
        ? 'Encontramos um rascunho não publicado salvo neste navegador.'
        : 'Editor visual ativo! Clique em qualquer foto ou texto para alterar.'
    );
  }, [savedConfig, readStoredLocalDraft, notify]);

  // Auto-enter Visual Edit Mode when triggered from Painel
  useEffect(() => {
    if (autoEnterNonce > 0 && autoEnterNonce !== lastHandledNonceRef.current && canEdit) {
      lastHandledNonceRef.current = autoEnterNonce;
      openEditorClean();
    }
  }, [autoEnterNonce, canEdit, openEditorClean]);

  useEffect(() => {
    if (!toastMessage) return;
    const t = setTimeout(() => setToastMessage(''), 3800);
    return () => clearTimeout(t);
  }, [toastMessage]);

  useEffect(() => {
    if (!copiedAlias) return;
    const t = setTimeout(() => setCopiedAlias(null), 1800);
    return () => clearTimeout(t);
  }, [copiedAlias]);

  const persistLocalDraft = useCallback(
    (nextConfig: VisualBuilderConfig) => {
      if (typeof window === 'undefined') return;
      try {
        window.localStorage.setItem(
          storageKey,
          JSON.stringify({
            config: nextConfig,
            savedAt: new Date().toISOString(),
          })
        );
      } catch {
        // Ignore quota errors
      }
    },
    [storageKey]
  );

  const mutateDraft = useCallback(
    (updater: (prev: VisualBuilderConfig) => VisualBuilderConfig) => {
      setDraftConfig((prev) => {
        const next = updater(prev);
        setUndoStack((stack) => [...stack.slice(-19), prev]);
        persistLocalDraft(next);
        return next;
      });
      setHasUnsavedChanges(true);
      setRecoverableLocalDraft(null);
    },
    [persistLocalDraft]
  );

  const restoreLocalDraft = useCallback(() => {
    if (!recoverableLocalDraft) return;
    setUndoStack((stack) => [...stack.slice(-19), draftConfig]);
    setDraftConfig(recoverableLocalDraft.config);
    setHasUnsavedChanges(true);
    setRecoverableLocalDraft(null);
    notify('Rascunho recuperado! Revise e clique em "Publicar" ou "Salvar rascunho".');
  }, [recoverableLocalDraft, draftConfig, notify]);

  const dismissLocalDraft = useCallback(() => {
    clearStoredLocalDraft();
    notify('Rascunho antigo do navegador descartado.');
  }, [clearStoredLocalDraft, notify]);

  const undoLastChange = useCallback(() => {
    setUndoStack((stack) => {
      if (stack.length === 0) return stack;
      const previous = stack[stack.length - 1];
      const nextStack = stack.slice(0, -1);
      setDraftConfig(previous);
      if (nextStack.length === 0) {
        setHasUnsavedChanges(false);
        clearStoredLocalDraft();
      } else {
        persistLocalDraft(previous);
      }
      notify('Última alteração desfeita.');
      return nextStack;
    });
  }, [clearStoredLocalDraft, persistLocalDraft, notify]);

  const enterEditMode = useCallback(() => {
    if (!canEdit) {
      onRequestAuth();
      return;
    }
    openEditorClean();
  }, [canEdit, onRequestAuth, openEditorClean]);

  const performExitEditMode = useCallback(() => {
    setIsEditMode(false);
    setImagePickerRequest(null);
    setAddSectionModal(null);
    setAliasDrawerOpen(false);
    setPendingConfirmation(null);
    setUndoStack([]);
    if (hasUnsavedChanges) {
      setDraftConfig(savedConfig);
      setHasUnsavedChanges(false);
      clearStoredLocalDraft();
    }
  }, [hasUnsavedChanges, savedConfig, clearStoredLocalDraft]);

  const exitEditMode = useCallback(() => {
    if (hasUnsavedChanges) {
      setPendingConfirmation('exit');
      return;
    }
    performExitEditMode();
  }, [hasUnsavedChanges, performExitEditMode]);

  const toggleEditMode = useCallback(() => {
    if (isEditMode) {
      exitEditMode();
    } else {
      enterEditMode();
    }
  }, [isEditMode, exitEditMode, enterEditMode]);

  const moveSection = useCallback(
    (page: PortalPage, sectionId: string, direction: 'up' | 'down') => {
      mutateDraft((prev) => {
        const list = [...(prev.pages[page] || [])];
        const idx = list.findIndex((s) => s.id === sectionId);
        if (idx < 0) return prev;
        const targetIdx = direction === 'up' ? idx - 1 : idx + 1;
        if (targetIdx < 0 || targetIdx >= list.length) return prev;
        const [moved] = list.splice(idx, 1);
        list.splice(targetIdx, 0, moved);
        return {
          ...prev,
          pages: { ...prev.pages, [page]: list },
        };
      });
    },
    [mutateDraft]
  );

  const toggleSectionHidden = useCallback(
    (page: PortalPage, sectionId: string) => {
      mutateDraft((prev) => {
        const list = (prev.pages[page] || []).map((s) =>
          s.id === sectionId ? { ...s, hidden: !s.hidden } : s
        );
        return {
          ...prev,
          pages: { ...prev.pages, [page]: list },
        };
      });
    },
    [mutateDraft]
  );

  const deleteSection = useCallback(
    (page: PortalPage, sectionId: string) => {
      mutateDraft((prev) => {
        const list = (prev.pages[page] || []).filter((s) => s.id !== sectionId);
        return {
          ...prev,
          pages: { ...prev.pages, [page]: list },
        };
      });
      notify('Seção removida. Use "Desfazer" se mudou de ideia ou clique em "Publicar".');
    },
    [mutateDraft, notify]
  );

  const updateSectionAlias = useCallback(
    (page: PortalPage, sectionId: string, newAlias: string) => {
      const safe = sanitizeAlias(newAlias, 'secao_personalizada');
      mutateDraft((prev) => {
        const list = (prev.pages[page] || []).map((s) =>
          s.id === sectionId ? { ...s, alias: safe } : s
        );
        return {
          ...prev,
          pages: { ...prev.pages, [page]: list },
        };
      });
      notify(`Identificador atualizado para #${safe}`);
    },
    [mutateDraft, notify]
  );

  const addSection = useCallback(
    (
      page: PortalPage,
      type: CustomSectionType,
      customAlias?: string,
      insertAfterIndex?: number
    ) => {
      mutateDraft((prev) => {
        const currentList = [...(prev.pages[page] || [])];
        const newSection = createCustomSectionTemplate(type, customAlias, currentList.length + 1);
        if (typeof insertAfterIndex === 'number' && insertAfterIndex >= -1) {
          currentList.splice(insertAfterIndex + 1, 0, newSection);
        } else {
          currentList.push(newSection);
        }
        return {
          ...prev,
          pages: { ...prev.pages, [page]: currentList },
        };
      });
      setAddSectionModal(null);
      notify('Nova seção adicionada! Use as setas ↑ ↓ para escolher a posição.');
    },
    [mutateDraft, notify]
  );

  const updateCustomSection = useCallback(
    (
      page: PortalPage,
      sectionId: string,
      updater: (section: PageSectionItem) => PageSectionItem
    ) => {
      mutateDraft((prev) => {
        const list = (prev.pages[page] || []).map((s) => (s.id === sectionId ? updater(s) : s));
        return {
          ...prev,
          pages: { ...prev.pages, [page]: list },
        };
      });
    },
    [mutateDraft]
  );

  const activeConfig = isEditMode ? draftConfig : savedConfig;

  const isComponentHidden = useCallback(
    (alias: string) => Boolean(activeConfig.hiddenComponents[alias]),
    [activeConfig.hiddenComponents]
  );

  const toggleComponentHidden = useCallback(
    (alias: string) => {
      mutateDraft((prev) => ({
        ...prev,
        hiddenComponents: {
          ...prev.hiddenComponents,
          [alias]: !prev.hiddenComponents[alias],
        },
      }));
    },
    [mutateDraft]
  );

  const getImageUrl = useCallback(
    (alias: string, defaultUrl: string) => activeConfig.imageOverrides[alias] || defaultUrl,
    [activeConfig.imageOverrides]
  );

  const setImageOverride = useCallback(
    (alias: string, url: string) => {
      mutateDraft((prev) => ({
        ...prev,
        imageOverrides: { ...prev.imageOverrides, [alias]: url },
      }));
      notify('Foto atualizada! Clique em "Publicar" quando terminar.');
    },
    [mutateDraft, notify]
  );

  const resetImageOverride = useCallback(
    (alias: string) => {
      mutateDraft((prev) => {
        const next = { ...prev.imageOverrides };
        delete next[alias];
        return { ...prev, imageOverrides: next };
      });
      notify('Foto restaurada para a imagem original.');
    },
    [mutateDraft, notify]
  );

  const getText = useCallback(
    (alias: string, defaultText: string) => {
      const override = activeConfig.textOverrides[alias];
      return typeof override === 'string' && override.length > 0 ? override : defaultText;
    },
    [activeConfig.textOverrides]
  );

  const setTextOverride = useCallback(
    (alias: string, text: string) => {
      mutateDraft((prev) => ({
        ...prev,
        textOverrides: { ...prev.textOverrides, [alias]: text },
      }));
      notify('Texto atualizado! Clique em "Publicar" quando terminar.');
    },
    [mutateDraft, notify]
  );

  const resetTextOverride = useCallback(
    (alias: string) => {
      mutateDraft((prev) => {
        const next = { ...prev.textOverrides };
        delete next[alias];
        return { ...prev, textOverrides: next };
      });
    },
    [mutateDraft]
  );

  const saveChanges = useCallback(async () => {
    setSaving(true);
    try {
      const normalized = normalizeVisualBuilderConfig(draftConfig);
      await saveVisualBuilder(normalized, 'Alterações visuais publicadas pelo editor');
      onSavedConfig?.(normalized);
      setDraftConfig(normalized);
      setUndoStack([]);
      setHasUnsavedChanges(false);
      clearStoredLocalDraft();
      notify('Alterações publicadas no site para todos os visitantes!');
    } catch (err) {
      notify(err instanceof Error ? err.message : 'Não foi possível publicar as alterações.');
    } finally {
      setSaving(false);
    }
  }, [draftConfig, notify, onSavedConfig, clearStoredLocalDraft]);

  const saveDraft = useCallback(async (): Promise<boolean> => {
    setSavingDraft(true);
    try {
      const normalized = normalizeVisualBuilderConfig(draftConfig);
      const res = await fetch('/api/site-settings/visual-builder/draft', {
        method: 'PUT',
        credentials: 'include',
        headers: buildApiHeaders({ 'Content-Type': 'application/json' }),
        body: JSON.stringify({
          config: normalized,
          ...(localDraftVersion > 0 ? { expectedVersion: localDraftVersion } : {}),
        }),
      });
      const data = (await res.json().catch(() => ({}))) as {
        error?: string;
        version?: number;
        currentVersion?: number;
      };
      if (!res.ok) {
        if (res.status === 409 && typeof data.currentVersion === 'number') {
          setLocalDraftVersion(data.currentVersion);
        }
        throw new Error(data.error || 'Não foi possível salvar o rascunho.');
      }

      if (typeof data.version === 'number') {
        setLocalDraftVersion(data.version);
      }
      setHasUnsavedChanges(false);
      clearStoredLocalDraft();
      onSavedDraft?.(normalized, data.version);
      notify('Rascunho salvo no servidor! Você pode revisar na Prévia antes de publicar.');
      return true;
    } catch (err) {
      notify(err instanceof Error ? err.message : 'Erro ao salvar rascunho.');
      return false;
    } finally {
      setSavingDraft(false);
    }
  }, [draftConfig, localDraftVersion, clearStoredLocalDraft, notify, onSavedDraft]);

  const openDraftPreview = useCallback(() => {
    setIsEditMode(false);
    setImagePickerRequest(null);
    setAddSectionModal(null);
    setAliasDrawerOpen(false);
    setPendingConfirmation(null);
    onOpenDraftPreview?.();
  }, [onOpenDraftPreview]);

  const openVersionHistory = useCallback(() => {
    if (hasUnsavedChanges) {
      notify('Salve ou descarte suas edições atuais antes de restaurar uma versão anterior.');
      return;
    }
    setIsEditMode(false);
    onOpenVersionHistory?.();
  }, [hasUnsavedChanges, notify, onOpenVersionHistory]);

  const discardChanges = useCallback(() => {
    if (!hasUnsavedChanges) return;
    setPendingConfirmation('discard');
  }, [hasUnsavedChanges]);

  const resetToDefault = useCallback(() => {
    setPendingConfirmation('reset');
  }, []);

  const confirmPendingAction = useCallback(() => {
    if (pendingConfirmation === 'exit') {
      performExitEditMode();
      return;
    }
    if (pendingConfirmation === 'discard') {
      setDraftConfig(savedConfig);
      setUndoStack([]);
      setHasUnsavedChanges(false);
      clearStoredLocalDraft();
      setPendingConfirmation(null);
      notify('Alterações não salvas descartadas.');
      return;
    }
    if (pendingConfirmation === 'reset') {
      mutateDraft(() => structuredClone(DEFAULT_VISUAL_BUILDER_CONFIG));
      setPendingConfirmation(null);
      notify('Layout padrão restaurado no editor. Clique em "Publicar" para aplicar ou "Desfazer".');
    }
  }, [pendingConfirmation, performExitEditMode, savedConfig, clearStoredLocalDraft, notify, mutateDraft]);

  const cancelPendingAction = useCallback(() => {
    setPendingConfirmation(null);
  }, []);

  const copyAlias = useCallback(
    (alias: string) => {
      const info = getAliasInfo(alias);
      const copyPayload = info ? `${info.code} (#${alias})` : alias;
      if (typeof navigator !== 'undefined' && navigator.clipboard) {
        void navigator.clipboard.writeText(copyPayload);
      }
      setCopiedAlias(alias);
      if (info) {
        notify(`Área ${info.code} (${info.friendlyName}) copiada! Peça: "trocar o ${info.code}"`);
      } else {
        notify(`Identificador "${alias}" copiado!`);
      }
    },
    [notify]
  );

  const value = useMemo<VisualEditorContextValue>(
    () => ({
      isEditMode,
      canEdit,
      localToken,
      showAliases,
      setShowAliases,
      activePage,
      config: activeConfig,
      hasUnsavedChanges,
      hasDraft,
      canUndo: undoStack.length > 0,
      undoCount: undoStack.length,
      saving,
      savingDraft,
      toastMessage,
      copiedAlias,
      imagePickerRequest,
      addSectionModal,
      aliasDrawerOpen,
      setAliasDrawerOpen,
      pendingConfirmation,
      confirmPendingAction,
      cancelPendingAction,
      recoverableLocalDraft,
      restoreLocalDraft,
      dismissLocalDraft,
      openAddSectionModal: (page, insertAfterIndex) =>
        setAddSectionModal({ page, insertAfterIndex }),
      closeAddSectionModal: () => setAddSectionModal(null),
      enterEditMode,
      exitEditMode,
      toggleEditMode,
      undoLastChange,
      openVersionHistory,
      moveSection,
      toggleSectionHidden,
      deleteSection,
      updateSectionAlias,
      addSection,
      updateCustomSection,
      isComponentHidden,
      toggleComponentHidden,
      getImageUrl,
      setImageOverride,
      resetImageOverride,
      getText,
      setTextOverride,
      resetTextOverride,
      openImagePicker: (req) => setImagePickerRequest(req),
      closeImagePicker: () => setImagePickerRequest(null),
      saveChanges,
      saveDraft,
      openDraftPreview,
      discardChanges,
      resetToDefault,
      copyAlias,
      notify,
    }),
    [
      isEditMode,
      canEdit,
      localToken,
      showAliases,
      activePage,
      activeConfig,
      hasUnsavedChanges,
      hasDraft,
      undoStack.length,
      saving,
      savingDraft,
      toastMessage,
      copiedAlias,
      imagePickerRequest,
      addSectionModal,
      aliasDrawerOpen,
      pendingConfirmation,
      confirmPendingAction,
      cancelPendingAction,
      recoverableLocalDraft,
      restoreLocalDraft,
      dismissLocalDraft,
      enterEditMode,
      exitEditMode,
      toggleEditMode,
      undoLastChange,
      openVersionHistory,
      moveSection,
      toggleSectionHidden,
      deleteSection,
      updateSectionAlias,
      addSection,
      updateCustomSection,
      isComponentHidden,
      toggleComponentHidden,
      getImageUrl,
      setImageOverride,
      resetImageOverride,
      getText,
      setTextOverride,
      resetTextOverride,
      saveChanges,
      saveDraft,
      openDraftPreview,
      discardChanges,
      resetToDefault,
      copyAlias,
      notify,
    ]
  );

  return <VisualEditorContext.Provider value={value}>{children}</VisualEditorContext.Provider>;
}

export function useVisualEditor(): VisualEditorContextValue {
  const ctx = useContext(VisualEditorContext);
  if (!ctx) {
    throw new Error('useVisualEditor must be used inside VisualEditorProvider');
  }
  return ctx;
}
