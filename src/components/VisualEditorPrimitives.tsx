import {
  ArrowDown,
  ArrowUp,
  Camera,
  Check,
  Copy,
  Eye,
  EyeOff,
  Pencil,
  Plus,
  Trash2,
  X,
} from 'lucide-react';
import { useState, type ReactNode } from 'react';
import { useVisualEditor } from '../contexts/VisualEditorContext';
import { getAliasCode, getAliasInfo } from '../lib/visualBuilder';
import type { PageSectionItem, PortalPage } from '../types/portal';

interface AliasBadgeProps {
  alias: string;
  compact?: boolean;
  tone?: 'sky' | 'dark';
}

export function AliasBadge({ alias, compact = false, tone = 'sky' }: AliasBadgeProps) {
  const { isEditMode, showAliases, copiedAlias, copyAlias } = useVisualEditor();
  if (!isEditMode || !showAliases) return null;

  const isCopied = copiedAlias === alias;
  const code = getAliasCode(alias);
  const info = getAliasInfo(alias);

  return (
    <button
      type="button"
      onClick={(e) => {
        e.stopPropagation();
        e.preventDefault();
        copyAlias(alias);
      }}
      title={
        info
          ? `Área ${info.code} — ${info.friendlyName} (#${alias}). Clique para copiar.`
          : `Clique para copiar o identificador #${alias}`
      }
      className={`inline-flex items-center gap-1 font-mono-tabular font-semibold tracking-tight transition-colors cursor-pointer shrink-0 border ${
        compact ? 'px-1.5 py-0.5 text-[10px]' : 'px-2 py-0.5 text-[11px]'
      } ${
        isCopied
          ? 'bg-[#15803D] text-white border-[#15803D]'
          : tone === 'dark'
          ? 'bg-[#0C4A6E]/95 text-[#E0F2FE] border-[#7DD3FC]/60 hover:bg-[#0284C7] hover:text-white'
          : 'bg-[#0F172A]/90 text-[#7DD3FC] border-[#38BDF8]/60 hover:bg-[#0284C7] hover:text-white'
      }`}
    >
      {code && (
        <span
          className={`px-1 py-0.2 font-bold ${
            isCopied ? 'bg-white/25 text-white' : 'bg-[#0284C7] text-white'
          }`}
        >
          {code}
        </span>
      )}
      <span>#{alias}</span>
      {isCopied ? <Check className="w-3 h-3" /> : <Copy className="w-2.5 h-2.5 opacity-80" />}
    </button>
  );
}

interface EditableSectionFrameProps {
  page: PortalPage;
  section: PageSectionItem;
  index: number;
  total: number;
  children: ReactNode;
}

export function EditableSectionFrame({
  page,
  section,
  index,
  total,
  children,
}: EditableSectionFrameProps) {
  const {
    isEditMode,
    moveSection,
    toggleSectionHidden,
    deleteSection,
    updateSectionAlias,
    openAddSectionModal,
  } = useVisualEditor();

  const [editingAlias, setEditingAlias] = useState(false);
  const [aliasDraft, setAliasDraft] = useState(section.alias);

  if (!isEditMode) {
    if (section.hidden) return null;
    return <div data-section-alias={section.alias}>{children}</div>;
  }

  return (
    <div
      data-section-alias={section.alias}
      className={`relative border-y-2 transition-all ${
        section.hidden
          ? 'border-[#D97706] bg-[#FFFBEB]/60'
          : 'border-[#0284C7]/70'
      }`}
    >
      {/* Top Manager Section Bar */}
      <div
        className={`sticky top-16 z-30 px-3 sm:px-5 py-2 flex flex-wrap items-center justify-between gap-2 text-xs border-b ${
          section.hidden
            ? 'bg-[#FEF3C7] border-[#F59E0B] text-[#78350F]'
            : 'bg-[#0C4A6E] border-[#0284C7] text-white'
        }`}
      >
        <div className="flex flex-wrap items-center gap-2">
          <span className="font-mono-tabular font-bold px-2 py-0.5 bg-black/20 text-[11px]">
            Posição {index + 1}/{total}
          </span>

          <div className="inline-flex items-center border border-white/25 bg-black/15">
            <button
              type="button"
              disabled={index === 0}
              onClick={() => moveSection(page, section.id, 'up')}
              title="Subir seção uma posição"
              className="inline-flex items-center gap-1 px-2 py-1 hover:bg-white/15 disabled:opacity-35 cursor-pointer disabled:cursor-not-allowed"
            >
              <ArrowUp className="w-3.5 h-3.5" />
              <span className="hidden sm:inline">Subir</span>
            </button>
            <button
              type="button"
              disabled={index === total - 1}
              onClick={() => moveSection(page, section.id, 'down')}
              title="Descer seção uma posição"
              className="inline-flex items-center gap-1 px-2 py-1 border-l border-white/25 hover:bg-white/15 disabled:opacity-35 cursor-pointer disabled:cursor-not-allowed"
            >
              <ArrowDown className="w-3.5 h-3.5" />
              <span className="hidden sm:inline">Descer</span>
            </button>
          </div>

          {editingAlias ? (
            <form
              onSubmit={(e) => {
                e.preventDefault();
                updateSectionAlias(page, section.id, aliasDraft);
                setEditingAlias(false);
              }}
              className="inline-flex items-center gap-1"
            >
              <input
                type="text"
                value={aliasDraft}
                onChange={(e) => setAliasDraft(e.target.value)}
                aria-label="Editar alias da seção"
                className="px-2 py-0.5 text-xs font-mono-tabular bg-white text-[#10241D] border border-[#38BDF8] w-44"
              />
              <button
                type="submit"
                className="p-1 bg-[#15803D] text-white cursor-pointer"
                aria-label="Salvar alias"
              >
                <Check className="w-3.5 h-3.5" />
              </button>
              <button
                type="button"
                onClick={() => {
                  setAliasDraft(section.alias);
                  setEditingAlias(false);
                }}
                className="p-1 bg-black/30 text-white cursor-pointer"
                aria-label="Cancelar"
              >
                <X className="w-3.5 h-3.5" />
              </button>
            </form>
          ) : (
            <div className="inline-flex items-center gap-1.5">
              <AliasBadge alias={section.alias} tone="dark" />
              <button
                type="button"
                onClick={() => {
                  setAliasDraft(section.alias);
                  setEditingAlias(true);
                }}
                title="Renomear alias desta seção"
                className="p-1 hover:bg-white/15 cursor-pointer"
                aria-label="Renomear alias da seção"
              >
                <Pencil className="w-3 h-3" />
              </button>
            </div>
          )}

          <span className="hidden md:inline text-[11px] opacity-85 truncate max-w-[260px]">
            {section.label}
          </span>
        </div>

        <div className="flex flex-wrap items-center gap-1.5">
          <button
            type="button"
            onClick={() => openAddSectionModal(page, index)}
            className="inline-flex items-center gap-1 px-2.5 py-1 bg-[#15803D] hover:bg-[#166534] text-white text-[11px] font-semibold cursor-pointer"
          >
            <Plus className="w-3.5 h-3.5" />
            <span>Seção abaixo</span>
          </button>

          <button
            type="button"
            onClick={() => toggleSectionHidden(page, section.id)}
            className={`inline-flex items-center gap-1 px-2.5 py-1 text-[11px] font-semibold border cursor-pointer ${
              section.hidden
                ? 'bg-[#15803D] text-white border-[#15803D]'
                : 'bg-white/10 text-white border-white/30 hover:bg-white/20'
            }`}
          >
            {section.hidden ? (
              <>
                <Eye className="w-3.5 h-3.5" />
                Mostrar
              </>
            ) : (
              <>
                <EyeOff className="w-3.5 h-3.5" />
                Ocultar
              </>
            )}
          </button>

          <button
            type="button"
            onClick={() => deleteSection(page, section.id)}
            title="Excluir esta seção da página"
            className="inline-flex items-center gap-1 px-2.5 py-1 bg-[#9A3412] hover:bg-[#7C2D12] text-white text-[11px] font-semibold cursor-pointer"
          >
            <Trash2 className="w-3.5 h-3.5" />
            <span className="hidden sm:inline">Excluir</span>
          </button>
        </div>
      </div>

      {section.hidden && (
        <div className="bg-[#FEF3C7] text-[#92400E] text-xs font-semibold px-4 py-1.5 text-center border-b border-[#F59E0B]">
          Seção oculta para visitantes públicos — visível apenas no Modo Gestor
        </div>
      )}

      <div className={section.hidden ? 'opacity-40 grayscale-[35%]' : ''}>{children}</div>
    </div>
  );
}

interface EditableImageProps {
  alias: string;
  label: string;
  src: string;
  alt: string;
  className?: string;
  overlayPosition?: 'top-right' | 'top-left' | 'bottom-right' | 'center';
  hideable?: boolean;
  /** Optional custom setter for custom sections/carousel slides instead of global imageOverrides */
  onCustomChange?: (newUrl: string) => void;
}

export function EditableImage({
  alias,
  label,
  src,
  alt,
  className = 'w-full h-full object-cover',
  overlayPosition = 'top-right',
  hideable = true,
  onCustomChange,
}: EditableImageProps) {
  const {
    isEditMode,
    getImageUrl,
    setImageOverride,
    resetImageOverride,
    isComponentHidden,
    toggleComponentHidden,
    openImagePicker,
  } = useVisualEditor();

  const hidden = hideable && isComponentHidden(alias);
  const resolvedSrc = onCustomChange ? src : getImageUrl(alias, src);

  if (hidden && !isEditMode) {
    return null;
  }

  const posClasses =
    overlayPosition === 'top-left'
      ? 'top-3 left-3'
      : overlayPosition === 'bottom-right'
      ? 'bottom-3 right-3'
      : overlayPosition === 'center'
      ? 'top-1/2 left-1/2 -translate-x-1/2 -translate-y-1/2'
      : 'top-3 right-3';

  return (
    <>
      <img
        src={resolvedSrc}
        alt={alt}
        referrerPolicy="no-referrer"
        data-alias={alias}
        className={`${className} ${hidden && isEditMode ? 'opacity-25 grayscale' : ''}`}
      />

      {isEditMode && (
        <div
          className={`absolute ${posClasses} z-20 flex flex-wrap items-center gap-1.5 p-1.5 bg-[#0F172A]/85 backdrop-blur-xs border border-[#38BDF8]/80 shadow-md`}
        >
          <AliasBadge alias={alias} compact />
          <button
            type="button"
            onClick={(e) => {
              e.stopPropagation();
              e.preventDefault();
              openImagePicker({
                alias,
                label,
                currentUrl: resolvedSrc,
                defaultUrl: src,
                onSelect: (newUrl) => {
                  if (onCustomChange) {
                    onCustomChange(newUrl);
                  } else {
                    setImageOverride(alias, newUrl);
                  }
                },
                onReset: onCustomChange ? undefined : () => resetImageOverride(alias),
              });
            }}
            className="inline-flex items-center gap-1.5 px-2.5 py-1 bg-[#0284C7] hover:bg-[#0369A1] text-white text-[11px] font-semibold cursor-pointer whitespace-nowrap"
          >
            <Camera className="w-3.5 h-3.5" />
            Trocar Imagem
          </button>
          {hideable && (
            <button
              type="button"
              onClick={(e) => {
                e.stopPropagation();
                e.preventDefault();
                toggleComponentHidden(alias);
              }}
              title={hidden ? 'Mostrar imagem' : 'Ocultar imagem'}
              className={`p-1 border cursor-pointer ${
                hidden
                  ? 'bg-[#15803D] text-white border-[#15803D]'
                  : 'bg-white/10 text-white border-white/30 hover:bg-white/25'
              }`}
              aria-label={hidden ? 'Mostrar imagem' : 'Ocultar imagem'}
            >
              {hidden ? <Eye className="w-3.5 h-3.5" /> : <EyeOff className="w-3.5 h-3.5" />}
            </button>
          )}
        </div>
      )}
    </>
  );
}

interface EditableTextProps {
  alias: string;
  defaultText: string;
  as?: 'h1' | 'h2' | 'h3' | 'h4' | 'p' | 'span' | 'div';
  className?: string;
  multiline?: boolean;
  hideable?: boolean;
  /** Optional custom controlled mode for custom sections */
  value?: string;
  onCustomChange?: (nextText: string) => void;
}

export function EditableText({
  alias,
  defaultText,
  as = 'p',
  className = '',
  multiline = false,
  hideable = true,
  value,
  onCustomChange,
}: EditableTextProps) {
  const {
    isEditMode,
    getText,
    setTextOverride,
    isComponentHidden,
    toggleComponentHidden,
  } = useVisualEditor();

  const [editing, setEditing] = useState(false);
  const currentText = onCustomChange ? (value ?? defaultText) : getText(alias, defaultText);
  const [draft, setDraft] = useState(currentText);
  const hidden = hideable && isComponentHidden(alias);

  if (hidden && !isEditMode) {
    return null;
  }

  const Tag = as;

  if (!isEditMode) {
    return (
      <Tag data-alias={alias} className={className}>
        {currentText}
      </Tag>
    );
  }

  if (editing) {
    return (
      <div
        data-alias={alias}
        className="relative z-20 bg-white text-[#10241D] border-2 border-[#0284C7] p-2.5 space-y-2 shadow-lg max-w-full"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-center justify-between gap-2">
          <AliasBadge alias={alias} compact />
          <span className="text-[10px] font-semibold uppercase text-[#0284C7]">Editando texto</span>
        </div>
        {multiline ? (
          <textarea
            rows={3}
            value={draft}
            onChange={(e) => setDraft(e.target.value)}
            className="w-full border border-[#BAE6FD] bg-[#F0F9FF] px-2.5 py-1.5 text-sm text-[#10241D]"
          />
        ) : (
          <input
            type="text"
            value={draft}
            onChange={(e) => setDraft(e.target.value)}
            className="w-full border border-[#BAE6FD] bg-[#F0F9FF] px-2.5 py-1.5 text-sm text-[#10241D]"
          />
        )}
        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={() => {
              const trimmed = draft.trim();
              if (trimmed.length > 0) {
                if (onCustomChange) {
                  onCustomChange(trimmed);
                } else {
                  setTextOverride(alias, trimmed);
                }
              }
              setEditing(false);
            }}
            className="inline-flex items-center gap-1 px-3 py-1 bg-[#15803D] text-white text-xs font-semibold cursor-pointer"
          >
            <Check className="w-3.5 h-3.5" />
            Aplicar
          </button>
          <button
            type="button"
            onClick={() => {
              setDraft(currentText);
              setEditing(false);
            }}
            className="px-2.5 py-1 border border-[#CBE2DE] text-xs text-[#436157] cursor-pointer"
          >
            Cancelar
          </button>
        </div>
      </div>
    );
  }

  return (
    <div
      data-alias={alias}
      className={`group/txt relative outline-1 outline-dashed outline-[#38BDF8]/70 outline-offset-2 ${
        hidden ? 'opacity-35' : ''
      }`}
    >
      <Tag className={className}>{currentText}</Tag>
      <div className="inline-flex flex-wrap items-center gap-1 mt-1">
        <AliasBadge alias={alias} compact />
        <button
          type="button"
          onClick={(e) => {
            e.stopPropagation();
            setDraft(currentText);
            setEditing(true);
          }}
          className="inline-flex items-center gap-1 px-1.5 py-0.5 bg-[#0284C7] hover:bg-[#0369A1] text-white text-[10px] font-semibold cursor-pointer"
        >
          <Pencil className="w-2.5 h-2.5" />
          Editar
        </button>
        {hideable && (
          <button
            type="button"
            onClick={(e) => {
              e.stopPropagation();
              toggleComponentHidden(alias);
            }}
            className={`inline-flex items-center gap-1 px-1.5 py-0.5 text-[10px] font-semibold cursor-pointer ${
              hidden
                ? 'bg-[#15803D] text-white'
                : 'bg-[#0F172A]/85 text-white hover:bg-[#9A3412]'
            }`}
          >
            {hidden ? <Eye className="w-2.5 h-2.5" /> : <EyeOff className="w-2.5 h-2.5" />}
            {hidden ? 'Mostrar' : 'Ocultar'}
          </button>
        )}
      </div>
    </div>
  );
}

interface EditableSubBlockProps {
  alias: string;
  label?: string;
  children: ReactNode;
  className?: string;
}

export function EditableSubBlock({ alias, label, children, className = '' }: EditableSubBlockProps) {
  const { isEditMode, isComponentHidden, toggleComponentHidden } = useVisualEditor();
  const hidden = isComponentHidden(alias);

  if (hidden && !isEditMode) {
    return null;
  }

  if (!isEditMode) {
    return (
      <div data-alias={alias} className={className}>
        {children}
      </div>
    );
  }

  return (
    <div
      data-alias={alias}
      className={`relative outline-1 outline-dashed outline-[#0284C7]/60 outline-offset-2 ${
        hidden ? 'opacity-35' : ''
      } ${className}`}
    >
      <div className="mb-1.5 flex flex-wrap items-center justify-between gap-1.5 bg-[#0F172A]/85 text-white px-2 py-1 text-[10px]">
        <div className="flex items-center gap-1.5">
          <AliasBadge alias={alias} compact />
          {label && <span className="opacity-85 hidden sm:inline">{label}</span>}
        </div>
        <button
          type="button"
          onClick={(e) => {
            e.stopPropagation();
            toggleComponentHidden(alias);
          }}
          className={`inline-flex items-center gap-1 px-1.5 py-0.5 font-semibold cursor-pointer ${
            hidden ? 'bg-[#15803D] text-white' : 'bg-white/15 hover:bg-[#9A3412]'
          }`}
        >
          {hidden ? <Eye className="w-3 h-3" /> : <EyeOff className="w-3 h-3" />}
          {hidden ? 'Mostrar parte' : 'Ocultar parte'}
        </button>
      </div>
      {children}
    </div>
  );
}
