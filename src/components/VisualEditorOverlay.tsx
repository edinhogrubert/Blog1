import {
  AlertTriangle,
  Check,
  ChevronDown,
  Columns2,
  Copy,
  Eye,
  EyeOff,
  FileClock,
  History,
  Images,
  LayoutTemplate,
  Link2,
  Megaphone,
  MessageSquarePlus,
  MoreHorizontal,
  Plus,
  RotateCcw,
  Save,
  Sparkles,
  Tag,
  Undo2,
  Upload,
  X,
} from 'lucide-react';
import { useEffect, useState, type ChangeEvent } from 'react';
import { useVisualEditor } from '../contexts/VisualEditorContext';
import { prepareImageForUpload } from '../lib/imageCompressor';
import {
  COMPONENT_ALIAS_REGISTRY,
  PORTAL_IMAGE_LIBRARY,
  sanitizeAlias,
} from '../lib/visualBuilder';
import { listMediaFilesApi, uploadMediaFileApi } from '../services/portalService';
import type { CustomSectionType, MediaFileRecord, PortalPage } from '../types/portal';

const PAGE_LABELS: Record<PortalPage, string> = {
  inicio: 'Início',
  jornal: 'Jornal & Mídia',
  palestras: 'Palestras & Coop',
  obras: 'Mapa de Obras',
  sobre: 'Sobre & Docs',
  participar: 'Participar',
};

export function VisualEditorOverlay() {
  const {
    isEditMode,
    showAliases,
    setShowAliases,
    activePage,
    config,
    hasUnsavedChanges,
    hasDraft,
    canUndo,
    undoCount,
    saving,
    savingDraft,
    toastMessage,
    copiedAlias,
    imagePickerRequest,
    closeImagePicker,
    addSectionModal,
    openAddSectionModal,
    closeAddSectionModal,
    addSection,
    aliasDrawerOpen,
    setAliasDrawerOpen,
    pendingConfirmation,
    confirmPendingAction,
    cancelPendingAction,
    recoverableLocalDraft,
    restoreLocalDraft,
    dismissLocalDraft,
    undoLastChange,
    openVersionHistory,
    saveChanges,
    saveDraft,
    openDraftPreview,
    discardChanges,
    resetToDefault,
    exitEditMode,
    copyAlias,
    notify,
  } = useVisualEditor();

  const [copiedPromptAlias, setCopiedPromptAlias] = useState<string | null>(null);
  const [moreMenuOpen, setMoreMenuOpen] = useState(false);

  // Image picker state
  const [urlInput, setUrlInput] = useState('');
  const [uploading, setUploading] = useState(false);
  const [uploadStatus, setUploadStatus] = useState('');
  const [uploadError, setUploadError] = useState('');
  const [siteUploadedPhotos, setSiteUploadedPhotos] = useState<MediaFileRecord[]>([]);

  // Add section modal state
  const [customAliasInput, setCustomAliasInput] = useState('');

  // Load site's own persistent media library when opening the image picker
  useEffect(() => {
    if (!imagePickerRequest) return;
    let active = true;
    void listMediaFilesApi(false)
      .then((files) => {
        if (active) {
          setSiteUploadedPhotos(files.filter((f) => f.kind === 'image' && !f.deletedAt));
        }
      })
      .catch(() => {
        if (active) setSiteUploadedPhotos([]);
      });
    return () => {
      active = false;
    };
  }, [imagePickerRequest]);

  const handleFileUpload = async (e: ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file || !imagePickerRequest) return;
    setUploadError('');
    setUploadStatus('Otimizando foto do dispositivo...');
    setUploading(true);

    try {
      const prepared = await prepareImageForUpload(file);
      setUploadStatus(
        prepared.wasCompressed
          ? `Foto otimizada (${Math.round(prepared.sizeBytes / 1024)} KB). Enviando...`
          : 'Enviando foto...'
      );
      const result = await uploadMediaFileApi({
        dataUrl: prepared.dataUrl,
        filename: prepared.filename,
      });

      imagePickerRequest.onSelect(result.url);
      closeImagePicker();
    } catch (err) {
      setUploadError(err instanceof Error ? err.message : 'Erro ao enviar imagem.');
    } finally {
      setUploading(false);
      setUploadStatus('');
      e.target.value = '';
    }
  };

  if (!isEditMode) return null;

  const pageSections = config.pages[activePage] || [];
  const staticAliases = COMPONENT_ALIAS_REGISTRY.filter((item) => item.page === activePage);
  const customSectionAliases = pageSections
    .filter((s) => s.kind === 'custom')
    .flatMap((s) => {
      const entries: Array<{
        code?: string;
        alias: string;
        kind: string;
        friendlyName: string;
        description: string;
      }> = [
        {
          alias: s.alias,
          kind: 'secao',
          friendlyName: s.label,
          description: `Seção personalizada: ${s.label}`,
        },
      ];
      if (s.customType === 'image_two_texts') {
        entries.push(
          {
            alias: `foto_${s.alias}`,
            kind: 'imagem',
            friendlyName: `Foto (${s.label})`,
            description: `Imagem da seção ${s.alias}`,
          },
          {
            alias: `titulo_${s.alias}`,
            kind: 'texto',
            friendlyName: `Título (${s.label})`,
            description: `Título da seção ${s.alias}`,
          },
          {
            alias: `texto1_${s.alias}`,
            kind: 'texto',
            friendlyName: `Texto 1 (${s.label})`,
            description: `Texto 1 da seção ${s.alias}`,
          },
          {
            alias: `texto2_${s.alias}`,
            kind: 'texto',
            friendlyName: `Texto 2 (${s.label})`,
            description: `Texto 2 da seção ${s.alias}`,
          }
        );
      } else if (s.customType === 'carousel' && s.data?.slides) {
        s.data.slides.forEach((sl, idx) => {
          entries.push({
            alias: sl.alias,
            kind: 'imagem',
            friendlyName: `Slide ${idx + 1} (${s.label})`,
            description: `Foto ${idx + 1} do carrossel ${s.alias}`,
          });
        });
      }
      return entries;
    });

  const buildPlainPrompt = (item: {
    code?: string;
    alias: string;
    kind: string;
    friendlyName: string;
  }) => {
    const ref = item.code
      ? `o ${item.code} (${item.friendlyName})`
      : `o #${item.alias} (${item.friendlyName})`;
    if (item.kind === 'imagem') return `Trocar a foto d${ref} por esta foto que enviei.`;
    if (item.kind === 'texto') return `Trocar o texto d${ref} por: "..."`;
    if (item.kind === 'bloco') return `Esconder ou ajustar ${ref}.`;
    return `Ajustar a seção ${ref}.`;
  };

  const handleCopyPrompt = (item: {
    code?: string;
    alias: string;
    kind: string;
    friendlyName: string;
  }) => {
    const promptText = buildPlainPrompt(item);
    if (typeof navigator !== 'undefined' && navigator.clipboard) {
      void navigator.clipboard.writeText(promptText);
    }
    setCopiedPromptAlias(item.alias);
    notify(`Pedido pronto copiado: "${promptText}"`);
    setTimeout(() => setCopiedPromptAlias(null), 1800);
  };

  const confirmDialogCopy: Record<
    'exit' | 'discard' | 'reset',
    { title: string; body: string; confirmLabel: string; danger?: boolean }
  > = {
    exit: {
      title: 'Sair do editor sem publicar?',
      body: 'Você tem alterações feitas nesta tela que ainda não foram salvas nem publicadas. Se sair agora, elas serão descartadas.',
      confirmLabel: 'Sair e descartar alterações',
      danger: true,
    },
    discard: {
      title: 'Descartar alterações não salvas?',
      body: 'O site voltará para o estado publicado atual e as edições feitas agora serão descartadas.',
      confirmLabel: 'Sim, descartar edições',
      danger: true,
    },
    reset: {
      title: 'Restaurar o desenho padrão do site?',
      body: 'As fotos, textos e ordem das seções voltarão ao modelo inicial no rascunho. Você ainda poderá usar "Desfazer" ou cancelar antes de publicar.',
      confirmLabel: 'Restaurar no editor',
    },
  };

  return (
    <>
      {/* Local Browser Draft Recovery Banner */}
      {recoverableLocalDraft && (
        <div className="fixed top-20 left-1/2 -translate-x-1/2 z-50 w-[94vw] max-w-2xl bg-[#FFFBEB] border-2 border-[#D97706] text-[#10241D] p-4 shadow-xl flex flex-col sm:flex-row items-start sm:items-center justify-between gap-3">
          <div className="text-sm">
            <p className="font-semibold text-[#92400E]">
              Rascunho recuperado automaticamente neste navegador
            </p>
            <p className="text-xs text-[#78350F] mt-0.5">
              Salvo em{' '}
              {new Date(recoverableLocalDraft.savedAt).toLocaleString('pt-BR', {
                dateStyle: 'short',
                timeStyle: 'short',
              })}
              . Deseja continuar de onde parou?
            </p>
          </div>
          <div className="flex items-center gap-2 shrink-0">
            <button
              type="button"
              onClick={restoreLocalDraft}
              className="px-3.5 py-2 bg-[#15803D] hover:bg-[#166534] text-white text-xs font-semibold cursor-pointer"
            >
              Recuperar rascunho
            </button>
            <button
              type="button"
              onClick={dismissLocalDraft}
              className="px-3 py-2 bg-white border border-[#D97706] text-[#92400E] text-xs font-semibold cursor-pointer"
            >
              Ignorar
            </button>
          </div>
        </div>
      )}

      {/* Live Toast Feedback */}
      {toastMessage && (
        <div className="fixed bottom-24 left-1/2 -translate-x-1/2 z-50 px-4 py-3 bg-[#0F172A] text-white text-sm font-medium border border-[#38BDF8] shadow-lg max-w-[92vw] text-center">
          {toastMessage}
        </div>
      )}

      {/* Simplified Bottom Visual Editor Toolbar */}
      <div className="fixed bottom-0 inset-x-0 z-40 bg-[#0F172A]/95 backdrop-blur-xs text-white border-t-2 border-[#0284C7] shadow-2xl">
        <div className="max-w-7xl mx-auto px-3 sm:px-6 py-3 flex flex-wrap items-center justify-between gap-3">
          <div className="flex flex-wrap items-center gap-2.5 text-sm">
            <span className="inline-flex items-center gap-1.5 font-semibold text-[#7DD3FC]">
              <Sparkles className="w-4 h-4" />
              Editor da Página
            </span>
            <span className="text-white/40 hidden sm:inline" aria-hidden="true">
              |
            </span>
            <span className="text-white/90 text-xs sm:text-sm">
              <strong>{PAGE_LABELS[activePage]}</strong>
            </span>
            {hasUnsavedChanges && (
              <span className="px-2 py-0.5 bg-[#D97706] text-white text-xs font-bold">
                Alterações não publicadas
              </span>
            )}
          </div>

          <div className="flex flex-wrap items-center gap-2">
            {/* Visible Undo button (in-session undo OR jump to saved versions) */}
            <button
              type="button"
              onClick={() => {
                if (canUndo) {
                  undoLastChange();
                } else {
                  openVersionHistory();
                }
              }}
              title={
                canUndo
                  ? `Desfazer a última alteração (${undoCount} passo(s) na sessão)`
                  : 'Abrir histórico de versões salvas para voltar atrás'
              }
              className="inline-flex items-center gap-1.5 px-3 py-2 bg-white/15 hover:bg-white/25 border border-white/30 text-white text-xs sm:text-sm font-semibold cursor-pointer"
            >
              {canUndo ? <Undo2 className="w-4 h-4" /> : <History className="w-4 h-4" />}
              <span>{canUndo ? `Desfazer (${undoCount})` : 'Versões'}</span>
            </button>

            {/* Save Draft */}
            <button
              type="button"
              disabled={savingDraft}
              onClick={() => void saveDraft()}
              title="Salvar rascunho sem publicar para o público ainda"
              className="inline-flex items-center gap-1.5 px-3 py-2 bg-[#0284C7] hover:bg-[#0369A1] text-white text-xs sm:text-sm font-semibold disabled:opacity-50 cursor-pointer"
            >
              <FileClock className="w-4 h-4" />
              <span>{savingDraft ? 'Salvando...' : 'Salvar rascunho'}</span>
            </button>

            {/* Preview Before / After */}
            <button
              type="button"
              disabled={savingDraft}
              onClick={async () => {
                if (hasUnsavedChanges) {
                  const ok = await saveDraft();
                  if (ok) openDraftPreview();
                } else {
                  openDraftPreview();
                }
              }}
              title="Ver como o site vai ficar antes de publicar"
              className="inline-flex items-center gap-1.5 px-3 py-2 bg-[#D97706] hover:bg-[#B45309] text-white text-xs sm:text-sm font-semibold disabled:opacity-50 cursor-pointer"
            >
              <Eye className="w-4 h-4" />
              <span>{hasDraft && !hasUnsavedChanges ? 'Ver prévia' : 'Prévia'}</span>
            </button>

            {/* Publish Live */}
            <button
              type="button"
              disabled={saving}
              onClick={() => void saveChanges()}
              className="inline-flex items-center gap-1.5 px-4 py-2 bg-[#15803D] hover:bg-[#166534] text-white text-xs sm:text-sm font-semibold disabled:opacity-50 cursor-pointer"
            >
              <Save className="w-4 h-4" />
              <span>{saving ? 'Publicando...' : 'Publicar'}</span>
            </button>

            {/* Secondary Actions Menu ("Mais opções") */}
            <div className="relative">
              <button
                type="button"
                onClick={() => setMoreMenuOpen((prev) => !prev)}
                aria-expanded={moreMenuOpen}
                className="inline-flex items-center gap-1 px-3 py-2 bg-white/10 hover:bg-white/20 border border-white/25 text-white text-xs sm:text-sm font-medium cursor-pointer"
              >
                <MoreHorizontal className="w-4 h-4" />
                <span className="hidden sm:inline">Mais opções</span>
                <ChevronDown className="w-3.5 h-3.5" />
              </button>

              {moreMenuOpen && (
                <div className="absolute right-0 bottom-12 w-60 bg-white text-[#10241D] border border-[#CBE2DE] shadow-2xl py-1.5 z-50">
                  <button
                    type="button"
                    onClick={() => {
                      setMoreMenuOpen(false);
                      openAddSectionModal(activePage);
                    }}
                    className="w-full px-4 py-2.5 text-left text-sm hover:bg-[#F0F9FF] flex items-center gap-2.5 cursor-pointer"
                  >
                    <Plus className="w-4 h-4 text-[#0284C7]" />
                    <span>Adicionar nova seção</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      setMoreMenuOpen(false);
                      setAliasDrawerOpen(true);
                    }}
                    className="w-full px-4 py-2.5 text-left text-sm hover:bg-[#F0F9FF] flex items-center gap-2.5 cursor-pointer"
                  >
                    <Tag className="w-4 h-4 text-[#0284C7]" />
                    <span>Mapa numerado (01–39)</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      setShowAliases(!showAliases);
                      setMoreMenuOpen(false);
                    }}
                    className="w-full px-4 py-2.5 text-left text-sm hover:bg-[#F0F9FF] flex items-center gap-2.5 cursor-pointer"
                  >
                    {showAliases ? (
                      <EyeOff className="w-4 h-4 text-[#436157]" />
                    ) : (
                      <Eye className="w-4 h-4 text-[#0284C7]" />
                    )}
                    <span>{showAliases ? 'Esconder números na tela' : 'Mostrar números na tela'}</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      setMoreMenuOpen(false);
                      openVersionHistory();
                    }}
                    className="w-full px-4 py-2.5 text-left text-sm hover:bg-[#F0F9FF] flex items-center gap-2.5 cursor-pointer"
                  >
                    <History className="w-4 h-4 text-[#0284C7]" />
                    <span>Histórico de versões salvas</span>
                  </button>
                  <div className="my-1 border-t border-[#CBE2DE]" />
                  {hasUnsavedChanges && (
                    <button
                      type="button"
                      onClick={() => {
                        setMoreMenuOpen(false);
                        discardChanges();
                      }}
                      className="w-full px-4 py-2.5 text-left text-sm text-[#9A3412] hover:bg-[#FFF7ED] flex items-center gap-2.5 cursor-pointer"
                    >
                      <X className="w-4 h-4" />
                      <span>Descartar alterações agora</span>
                    </button>
                  )}
                  <button
                    type="button"
                    onClick={() => {
                      setMoreMenuOpen(false);
                      resetToDefault();
                    }}
                    className="w-full px-4 py-2.5 text-left text-sm text-[#9A3412] hover:bg-[#FFF7ED] flex items-center gap-2.5 cursor-pointer"
                  >
                    <RotateCcw className="w-4 h-4" />
                    <span>Restaurar desenho padrão</span>
                  </button>
                </div>
              )}
            </div>

            {/* Exit */}
            <button
              type="button"
              onClick={() => {
                setMoreMenuOpen(false);
                exitEditMode();
              }}
              className="inline-flex items-center gap-1 px-3 py-2 bg-[#9A3412] hover:bg-[#7C2D12] text-white text-xs sm:text-sm font-semibold cursor-pointer"
            >
              <X className="w-4 h-4" />
              <span>Sair</span>
            </button>
          </div>
        </div>
      </div>

      {/* Confirmation Guard Modal (Exit / Discard / Reset) */}
      {pendingConfirmation && (
        <div
          role="dialog"
          aria-modal="true"
          aria-label={confirmDialogCopy[pendingConfirmation].title}
          className="fixed inset-0 z-[60] bg-black/70 flex items-center justify-center p-4"
        >
          <div className="bg-white border border-[#CBE2DE] max-w-md w-full p-6 space-y-4 text-[#10241D] shadow-2xl">
            <div className="flex items-start gap-3">
              <div className="p-2 bg-[#FFF7ED] text-[#9A3412] border border-[#FED7AA] shrink-0">
                <AlertTriangle className="w-5 h-5" />
              </div>
              <div>
                <h3 className="text-lg font-display font-semibold">
                  {confirmDialogCopy[pendingConfirmation].title}
                </h3>
                <p className="text-sm text-[#436157] mt-1 leading-relaxed">
                  {confirmDialogCopy[pendingConfirmation].body}
                </p>
              </div>
            </div>

            <div className="flex flex-wrap justify-end gap-2 pt-2 border-t border-[#CBE2DE]">
              <button
                type="button"
                onClick={cancelPendingAction}
                className="px-4 py-2 border border-[#CBE2DE] bg-white hover:bg-[#F7FBF9] text-sm font-medium text-[#10241D] cursor-pointer"
              >
                Continuar editando
              </button>
              {pendingConfirmation === 'exit' && (
                <button
                  type="button"
                  onClick={async () => {
                    cancelPendingAction();
                    const ok = await saveDraft();
                    if (ok) exitEditMode();
                  }}
                  className="px-4 py-2 bg-[#0284C7] hover:bg-[#0369A1] text-white text-sm font-semibold cursor-pointer"
                >
                  Salvar rascunho e sair
                </button>
              )}
              <button
                type="button"
                onClick={confirmPendingAction}
                className={`px-4 py-2 text-white text-sm font-semibold cursor-pointer ${
                  confirmDialogCopy[pendingConfirmation].danger
                    ? 'bg-[#9A3412] hover:bg-[#7C2D12]'
                    : 'bg-[#15803D] hover:bg-[#166534]'
                }`}
              >
                {confirmDialogCopy[pendingConfirmation].confirmLabel}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Inline Image Picker Modal */}
      {imagePickerRequest && (
        <div
          role="dialog"
          aria-modal="true"
          aria-label="Trocar imagem diretamente no site"
          className="fixed inset-0 z-50 bg-black/70 flex items-center justify-center p-3 sm:p-5 overflow-y-auto"
        >
          <div className="bg-white border border-[#CBE2DE] max-w-4xl w-full max-h-[90vh] flex flex-col overflow-hidden text-[#10241D]">
            <div className="px-5 py-4 border-b border-[#CBE2DE] bg-[#F0F9FF] flex items-center justify-between gap-4">
              <div>
                <div className="flex items-center gap-2">
                  <span className="font-mono-tabular text-xs font-bold px-2 py-0.5 bg-[#0C4A6E] text-[#7DD3FC]">
                    #{imagePickerRequest.alias}
                  </span>
                  <span className="text-xs font-semibold uppercase tracking-wider text-[#0284C7]">
                    Trocar Foto no Site
                  </span>
                </div>
                <h3 className="text-lg font-display font-semibold text-[#10241D] mt-1">
                  {imagePickerRequest.label}
                </h3>
              </div>
              <button
                type="button"
                onClick={closeImagePicker}
                aria-label="Fechar seletor de imagem"
                className="p-1.5 text-[#436157] hover:text-[#10241D] cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <div className="p-5 overflow-y-auto space-y-6">
              {/* Upload from Device (with HEIC + Auto-Compression) + Paste URL */}
              <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                <div className="border border-[#BAE6FD] bg-[#F0F9FF] p-4 space-y-2.5">
                  <p className="text-sm font-semibold text-[#0369A1] inline-flex items-center gap-1.5">
                    <Upload className="w-4 h-4" />
                    Enviar Foto do Celular ou Computador
                  </p>
                  <p className="text-xs text-[#436157] leading-relaxed">
                    Aceita fotos JPG, PNG, WEBP e iPhone (HEIC). Fotos grandes são otimizadas e
                    reduzidas automaticamente antes de subir.
                  </p>
                  <label className="inline-flex items-center gap-2 px-4 py-2.5 bg-[#15803D] hover:bg-[#166534] text-white text-sm font-semibold cursor-pointer">
                    <Upload className="w-4 h-4" />
                    {uploading ? 'Processando...' : 'Escolher Foto'}
                    <input
                      type="file"
                      accept="image/*,.heic,.heif"
                      disabled={uploading}
                      onChange={handleFileUpload}
                      className="hidden"
                    />
                  </label>
                  {uploadStatus && (
                    <p className="text-xs text-[#0369A1] font-medium">{uploadStatus}</p>
                  )}
                  {uploadError && (
                    <p className="text-xs text-[#9A3412] font-medium">{uploadError}</p>
                  )}
                </div>

                <form
                  onSubmit={(e) => {
                    e.preventDefault();
                    const trimmed = urlInput.trim();
                    if (!trimmed) return;
                    imagePickerRequest.onSelect(trimmed);
                    setUrlInput('');
                    closeImagePicker();
                  }}
                  className="border border-[#CBE2DE] bg-[#F7FBF9] p-4 space-y-2.5"
                >
                  <p className="text-sm font-semibold text-[#10241D] inline-flex items-center gap-1.5">
                    <Link2 className="w-4 h-4 text-[#0284C7]" />
                    Usar Endereço de Imagem (Link)
                  </p>
                  <input
                    type="text"
                    placeholder="https://... ou /assets/uploads/..."
                    value={urlInput}
                    onChange={(e) => setUrlInput(e.target.value)}
                    className="w-full bg-white border border-[#CBE2DE] px-3 py-2 text-sm"
                  />
                  <div className="flex flex-wrap items-center gap-2">
                    <button
                      type="submit"
                      className="px-4 py-2 bg-[#0284C7] hover:bg-[#0369A1] text-white text-sm font-semibold cursor-pointer"
                    >
                      Aplicar Link
                    </button>
                    {imagePickerRequest.onReset && (
                      <button
                        type="button"
                        onClick={() => {
                          imagePickerRequest.onReset?.();
                          closeImagePicker();
                        }}
                        className="px-3.5 py-2 border border-[#CBE2DE] bg-white text-sm text-[#436157] hover:border-[#10241D] cursor-pointer"
                      >
                        Restaurar Original
                      </button>
                    )}
                  </div>
                </form>
              </div>

              {/* Site's Own Persistent Uploaded Photos */}
              {siteUploadedPhotos.length > 0 && (
                <div>
                  <h4 className="text-xs font-semibold uppercase tracking-wider text-[#15803D] mb-3">
                    Fotos enviadas por você neste site ({siteUploadedPhotos.length})
                  </h4>
                  <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-4 gap-3">
                    {siteUploadedPhotos.slice(0, 12).map((item) => {
                      const isActive = imagePickerRequest.currentUrl === item.url;
                      return (
                        <button
                          key={item.id}
                          type="button"
                          onClick={() => {
                            imagePickerRequest.onSelect(item.url);
                            closeImagePicker();
                          }}
                          className={`text-left border transition-all cursor-pointer overflow-hidden ${
                            isActive
                              ? 'border-2 border-[#15803D] ring-2 ring-[#15803D]/25'
                              : 'border-[#CBE2DE] hover:border-[#0284C7]'
                          }`}
                        >
                          <div className="aspect-[4/3] bg-[#F0FDF4] overflow-hidden">
                            <img
                              src={item.url}
                              alt={item.originalName}
                              className="w-full h-full object-cover object-top"
                            />
                          </div>
                          <div className="p-2 bg-white">
                            <span className="text-xs font-medium text-[#10241D] line-clamp-1">
                              {item.originalName}
                            </span>
                            <span className="text-[11px] text-[#436157]">
                              {Math.max(1, Math.round(item.sizeBytes / 1024))} KB
                            </span>
                          </div>
                        </button>
                      );
                    })}
                  </div>
                </div>
              )}

              {/* Built-in Portal Photo Gallery */}
              <div>
                <h4 className="text-xs font-semibold uppercase tracking-wider text-[#436157] mb-3">
                  Ou escolha uma foto da Biblioteca Padrão (1 clique)
                </h4>
                <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-4 gap-3">
                  {PORTAL_IMAGE_LIBRARY.map((item) => {
                    const isActive = imagePickerRequest.currentUrl === item.url;
                    return (
                      <button
                        key={item.id}
                        type="button"
                        onClick={() => {
                          imagePickerRequest.onSelect(item.url);
                          closeImagePicker();
                        }}
                        className={`text-left border transition-all cursor-pointer overflow-hidden ${
                          isActive
                            ? 'border-2 border-[#15803D] ring-2 ring-[#15803D]/25'
                            : 'border-[#CBE2DE] hover:border-[#0284C7]'
                        }`}
                      >
                        <div className="aspect-[4/3] bg-[#F0F9FF] overflow-hidden">
                          <img
                            src={item.url}
                            alt={item.label}
                            referrerPolicy="no-referrer"
                            className="w-full h-full object-cover object-top"
                          />
                        </div>
                        <div className="p-2 bg-white">
                          <span className="text-[11px] font-semibold text-[#0284C7] block">
                            {item.category}
                          </span>
                          <span className="text-xs font-medium text-[#10241D] line-clamp-2">
                            {item.label}
                          </span>
                        </div>
                      </button>
                    );
                  })}
                </div>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* Add New Section Modal */}
      {addSectionModal && (
        <div
          role="dialog"
          aria-modal="true"
          aria-label="Adicionar nova seção na página"
          className="fixed inset-0 z-50 bg-black/70 flex items-center justify-center p-4"
        >
          <div className="bg-white border border-[#CBE2DE] max-w-2xl w-full p-6 space-y-5 text-[#10241D]">
            <div className="flex items-center justify-between pb-3 border-b border-[#CBE2DE]">
              <div>
                <p className="text-xs uppercase tracking-wider font-semibold text-[#0284C7]">
                  Página: {PAGE_LABELS[addSectionModal.page]}
                </p>
                <h3 className="text-xl font-display font-semibold">Adicionar Nova Seção</h3>
              </div>
              <button
                type="button"
                onClick={closeAddSectionModal}
                aria-label="Fechar"
                className="p-1 text-[#436157] cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <div>
              <label
                htmlFor="new-section-alias"
                className="block text-sm font-semibold text-[#436157] mb-1"
              >
                Nome curto da nova seção (opcional)
              </label>
              <input
                id="new-section-alias"
                type="text"
                placeholder="Ex: destaque_cooperativa, carrossel_feira, aviso_palestra"
                value={customAliasInput}
                onChange={(e) => setCustomAliasInput(e.target.value)}
                className="w-full border border-[#CBE2DE] bg-[#F7FBF9] px-3 py-2 text-sm font-mono-tabular"
              />
              {customAliasInput.trim() && (
                <p className="text-xs text-[#0284C7] mt-1 font-mono-tabular">
                  Identificador: #{sanitizeAlias(customAliasInput, 'nova_secao')}
                </p>
              )}
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              {[
                {
                  type: 'image_two_texts' as CustomSectionType,
                  icon: LayoutTemplate,
                  title: '1 Foto + 2 Textos',
                  desc: 'Foto destacada à esquerda com título e dois blocos de texto editáveis à direita.',
                },
                {
                  type: 'carousel' as CustomSectionType,
                  icon: Images,
                  title: 'Carrossel de Fotos',
                  desc: 'Slides com setas, legendas e troca de foto diretamente em cima do slide.',
                },
                {
                  type: 'two_columns' as CustomSectionType,
                  icon: Columns2,
                  title: 'Grade 2 Colunas',
                  desc: 'Dois cartões lado a lado com foto e texto independentes.',
                },
                {
                  type: 'callout_banner' as CustomSectionType,
                  icon: Megaphone,
                  title: 'Faixa de Comunicado',
                  desc: 'Banner verde agro com chamada em destaque e botão de ação.',
                },
              ].map((tpl) => {
                const Icon = tpl.icon;
                return (
                  <button
                    key={tpl.type}
                    type="button"
                    onClick={() => {
                      addSection(
                        addSectionModal.page,
                        tpl.type,
                        customAliasInput,
                        addSectionModal.insertAfterIndex
                      );
                      setCustomAliasInput('');
                    }}
                    className="text-left p-4 border border-[#CBE2DE] hover:border-[#0284C7] hover:bg-[#F0F9FF] transition-colors space-y-1.5 cursor-pointer"
                  >
                    <div className="flex items-center gap-2 text-[#0284C7] font-semibold text-sm">
                      <Icon className="w-4 h-4" />
                      <span>{tpl.title}</span>
                    </div>
                    <p className="text-xs text-[#436157] leading-relaxed">{tpl.desc}</p>
                  </button>
                );
              })}
            </div>
          </div>
        </div>
      )}

      {/* Numbered Visual Site Map Drawer (01..39) */}
      {aliasDrawerOpen && (
        <div
          role="dialog"
          aria-modal="true"
          aria-label="Mapa Visual Numerado do Portal"
          className="fixed inset-0 z-50 bg-black/60 flex justify-end"
        >
          <div className="bg-white w-full max-w-lg h-full flex flex-col border-l border-[#CBE2DE] text-[#10241D]">
            <div className="p-5 bg-[#0C4A6E] text-white flex items-center justify-between gap-3">
              <div>
                <p className="text-xs uppercase tracking-widest text-[#7DD3FC] font-semibold">
                  Mapa Visual Numerado · Linguagem Simples
                </p>
                <h3 className="text-lg font-display font-semibold">
                  Áreas da Página — {PAGE_LABELS[activePage]}
                </h3>
              </div>
              <button
                type="button"
                onClick={() => setAliasDrawerOpen(false)}
                aria-label="Fechar mapa visual"
                className="p-1.5 text-white/80 hover:text-white cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <div className="p-4 bg-[#F0F9FF] border-b border-[#BAE6FD] text-sm text-[#0369A1] leading-relaxed">
              Cada espaço do site tem um <strong>número fixo</strong>. Para pedir qualquer ajuste,
              basta dizer o número — por exemplo: <strong>“Trocar a foto do 01”</strong> ou{' '}
              <strong>“Esconder o 06”</strong>.
            </div>

            <div className="flex-1 overflow-y-auto divide-y divide-[#CBE2DE] p-4">
              {[...staticAliases, ...customSectionAliases].map((item) => {
                const isCopied = copiedAlias === item.alias;
                const isPromptCopied = copiedPromptAlias === item.alias;
                return (
                  <div
                    key={item.alias}
                    className="py-3 flex flex-col sm:flex-row sm:items-center justify-between gap-2.5 text-sm"
                  >
                    <div className="min-w-0 flex items-start gap-2.5">
                      <span className="shrink-0 w-8 h-8 flex items-center justify-center font-mono-tabular font-bold text-xs bg-[#0284C7] text-white">
                        {item.code || '★'}
                      </span>
                      <div className="min-w-0">
                        <div className="flex flex-wrap items-center gap-1.5">
                          <span className="font-semibold text-[#10241D]">{item.friendlyName}</span>
                          <span className="text-[11px] uppercase tracking-wider text-[#436157] bg-[#F7FBF9] border border-[#CBE2DE] px-1.5 py-0.5">
                            {item.kind}
                          </span>
                        </div>
                        <p className="font-mono-tabular text-xs text-[#0284C7] mt-0.5">
                          #{item.alias}
                        </p>
                        <p className="text-[#436157] text-xs mt-0.5">{item.description}</p>
                      </div>
                    </div>
                    <div className="flex items-center gap-1.5 shrink-0 pl-10 sm:pl-0">
                      <button
                        type="button"
                        onClick={() => copyAlias(item.alias)}
                        className={`inline-flex items-center gap-1 px-2.5 py-1.5 text-xs font-semibold cursor-pointer ${
                          isCopied
                            ? 'bg-[#15803D] text-white'
                            : 'bg-[#F0F9FF] text-[#0284C7] border border-[#BAE6FD] hover:bg-[#0284C7] hover:text-white'
                        }`}
                      >
                        {isCopied ? <Check className="w-3.5 h-3.5" /> : <Copy className="w-3.5 h-3.5" />}
                        {isCopied ? 'Copiado' : item.code ? `Nº ${item.code}` : 'Copiar'}
                      </button>
                      <button
                        type="button"
                        onClick={() => handleCopyPrompt(item)}
                        title="Copiar frase pronta para pedir alteração"
                        className={`inline-flex items-center gap-1 px-2.5 py-1.5 text-xs font-semibold cursor-pointer ${
                          isPromptCopied
                            ? 'bg-[#15803D] text-white'
                            : 'bg-[#F0FDF4] text-[#15803D] border border-[#BBF7D0] hover:bg-[#15803D] hover:text-white'
                        }`}
                      >
                        {isPromptCopied ? (
                          <Check className="w-3.5 h-3.5" />
                        ) : (
                          <MessageSquarePlus className="w-3.5 h-3.5" />
                        )}
                        {isPromptCopied ? 'Pronto' : 'Pedido'}
                      </button>
                    </div>
                  </div>
                );
              })}
            </div>
          </div>
        </div>
      )}
    </>
  );
}
