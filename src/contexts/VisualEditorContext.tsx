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
import { auth } from '../lib/firebase';
import {
  createCustomSectionTemplate,
  DEFAULT_VISUAL_BUILDER_CONFIG,
  getAliasInfo,
  normalizeVisualBuilderConfig,
  sanitizeAlias,
} from '../lib/visualBuilder';
import { saveVisualBuilder } from '../services/portalService';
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
  saving: boolean;
  savingDraft: boolean;
  toastMessage: string;
  copiedAlias: string | null;
  imagePickerRequest: ImagePickerRequest | null;
  addSectionModal: { page: PortalPage; insertAfterIndex?: number } | null;
  aliasDrawerOpen: boolean;
  setAliasDrawerOpen: (open: boolean) => void;
  openAddSectionModal: (page: PortalPage, insertAfterIndex?: number) => void;
  closeAddSectionModal: () => void;
  enterEditMode: () => void;
  exitEditMode: () => void;
  toggleEditMode: () => void;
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
  canEdit: boolean;
  localToken: string | null;
  activePage: PortalPage;
  autoEnterNonce?: number;
  onRequestAuth: () => void;
  onSavedConfig?: (config: VisualBuilderConfig) => void;
  onSavedDraft?: (config: VisualBuilderConfig) => void;
  onOpenDraftPreview?: () => void;
}

export function VisualEditorProvider({
  children,
  savedConfig,
  hasDraft = false,
  canEdit,
  localToken,
  activePage,
  autoEnterNonce = 0,
  onRequestAuth,
  onSavedConfig,
  onSavedDraft,
  onOpenDraftPreview,
}: VisualEditorProviderProps) {
  const [isEditMode, setIsEditMode] = useState(false);
  const [showAliases, setShowAliases] = useState(true);
  const [draftConfig, setDraftConfig] = useState<VisualBuilderConfig>(savedConfig);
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
  const lastHandledNonceRef = useRef(0);

  // Sync remote Firestore / PostgreSQL changes into draft when no local edits are pending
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
    }
  }, [canEdit, isEditMode]);

  // Auto-enter Visual Edit Mode when triggered right after authentication or from Painel Gestor
  useEffect(() => {
    if (autoEnterNonce > 0 && autoEnterNonce !== lastHandledNonceRef.current && canEdit) {
      lastHandledNonceRef.current = autoEnterNonce;
      setDraftConfig(savedConfig);
      setHasUnsavedChanges(false);
      setIsEditMode(true);
      setToastMessage('Modo Gestor ativado! Clique sobre imagens, textos ou setas para editar.');
    }
  }, [autoEnterNonce, canEdit, savedConfig]);

  const notify = useCallback((msg: string) => {
    setToastMessage(msg);
  }, []);

  useEffect(() => {
    if (!toastMessage) return;
    const t = setTimeout(() => setToastMessage(''), 3200);
    return () => clearTimeout(t);
  }, [toastMessage]);

  useEffect(() => {
    if (!copiedAlias) return;
    const t = setTimeout(() => setCopiedAlias(null), 1800);
    return () => clearTimeout(t);
  }, [copiedAlias]);

  const mutateDraft = useCallback(
    (updater: (prev: VisualBuilderConfig) => VisualBuilderConfig) => {
      setDraftConfig((prev) => updater(prev));
      setHasUnsavedChanges(true);
    },
    []
  );

  const enterEditMode = useCallback(() => {
    if (!canEdit) {
      onRequestAuth();
      return;
    }
    setDraftConfig(savedConfig);
    setHasUnsavedChanges(false);
    setIsEditMode(true);
    notify('Modo Gestor ativado! Clique sobre imagens, textos ou setas para editar.');
  }, [canEdit, onRequestAuth, savedConfig, notify]);

  const exitEditMode = useCallback(() => {
    setIsEditMode(false);
    setImagePickerRequest(null);
    setAddSectionModal(null);
    setAliasDrawerOpen(false);
    if (hasUnsavedChanges) {
      setDraftConfig(savedConfig);
      setHasUnsavedChanges(false);
    }
  }, [hasUnsavedChanges, savedConfig]);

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
      notify('Seção removida da página. Clique em "Salvar no Portal" para confirmar.');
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
      notify(`Alias atualizado para #${safe}`);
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
      notify('Nova seção adicionada! Use as setas ↑ ↓ para mudar a posição.');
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
      notify(`Imagem #${alias} atualizada!`);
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
      notify(`Imagem #${alias} restaurada ao padrão.`);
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
      notify(`Texto #${alias} atualizado!`);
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
      const currentUser = auth.currentUser;
      let saved = false;

      if (currentUser) {
        await saveVisualBuilder(normalized);
        saved = true;
        try {
          const idToken = await currentUser.getIdToken();
          await fetch('/api/site-settings/visual-builder', {
            method: 'PUT',
            headers: {
              'Content-Type': 'application/json',
              Authorization: `Bearer ${idToken}`,
            },
            body: JSON.stringify({ config: normalized }),
          });
        } catch {
          // Firestore persistence already succeeded
        }
      } else if (localToken) {
        const res = await fetch('/api/site-settings/visual-builder', {
          method: 'PUT',
          headers: {
            'Content-Type': 'application/json',
            Authorization: `Bearer ${localToken}`,
          },
          body: JSON.stringify({ config: normalized }),
        });
        const data = (await res.json().catch(() => ({}))) as { error?: string };
        if (!res.ok) {
          throw new Error(data.error || 'Erro ao salvar alterações visuais no servidor.');
        }
        saved = true;
      }

      if (!saved) {
        throw new Error('Faça login como gestor ou administrador para salvar as alterações.');
      }

      onSavedConfig?.(normalized);
      setDraftConfig(normalized);
      setHasUnsavedChanges(false);
      notify('Alterações visuais salvas e publicadas para todos os visitantes!');
    } catch (err) {
      notify(err instanceof Error ? err.message : 'Erro ao salvar alterações visuais.');
    } finally {
      setSaving(false);
    }
  }, [draftConfig, localToken, notify, onSavedConfig]);

  const saveDraft = useCallback(async (): Promise<boolean> => {
    setSavingDraft(true);
    try {
      const normalized = normalizeVisualBuilderConfig(draftConfig);
      let bearerToken = localToken;
      if (!bearerToken && auth.currentUser) {
        bearerToken = await auth.currentUser.getIdToken();
      }
      if (!bearerToken) {
        throw new Error('Faça login como gestor ou administrador para salvar um rascunho.');
      }

      const res = await fetch('/api/site-settings/visual-builder/draft', {
        method: 'PUT',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${bearerToken}`,
        },
        body: JSON.stringify({ config: normalized }),
      });
      const data = (await res.json().catch(() => ({}))) as { error?: string };
      if (!res.ok) {
        throw new Error(data.error || 'Não foi possível salvar o rascunho.');
      }

      onSavedDraft?.(normalized);
      notify('Rascunho salvo! Abra a Prévia Antes/Depois para conferir antes de publicar.');
      return true;
    } catch (err) {
      notify(err instanceof Error ? err.message : 'Erro ao salvar rascunho.');
      return false;
    } finally {
      setSavingDraft(false);
    }
  }, [draftConfig, localToken, notify, onSavedDraft]);

  const openDraftPreview = useCallback(() => {
    setIsEditMode(false);
    setImagePickerRequest(null);
    setAddSectionModal(null);
    setAliasDrawerOpen(false);
    onOpenDraftPreview?.();
  }, [onOpenDraftPreview]);

  const discardChanges = useCallback(() => {
    setDraftConfig(savedConfig);
    setHasUnsavedChanges(false);
    notify('Alterações não salvas descartadas.');
  }, [savedConfig, notify]);

  const resetToDefault = useCallback(() => {
    setDraftConfig(structuredClone(DEFAULT_VISUAL_BUILDER_CONFIG));
    setHasUnsavedChanges(true);
    notify('Layout padrão restaurado no rascunho. Clique em "Salvar no Portal" para aplicar.');
  }, [notify]);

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
      saving,
      savingDraft,
      toastMessage,
      copiedAlias,
      imagePickerRequest,
      addSectionModal,
      aliasDrawerOpen,
      setAliasDrawerOpen,
      openAddSectionModal: (page, insertAfterIndex) =>
        setAddSectionModal({ page, insertAfterIndex }),
      closeAddSectionModal: () => setAddSectionModal(null),
      enterEditMode,
      exitEditMode,
      toggleEditMode,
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
      saving,
      savingDraft,
      toastMessage,
      copiedAlias,
      imagePickerRequest,
      addSectionModal,
      aliasDrawerOpen,
      enterEditMode,
      exitEditMode,
      toggleEditMode,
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
