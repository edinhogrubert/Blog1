import { FileText, Landmark, MapPin, Newspaper, Search, X } from 'lucide-react';
import { useMemo, useState } from 'react';
import { logEngagementEvent } from '../services/portalService';
import type {
  Amendment,
  Article,
  Proposal,
  PublicDocument,
  PublicWork,
} from '../types/portal';

interface AdvancedSearchModalProps {
  open: boolean;
  onClose: () => void;
  articles: Article[];
  proposals: Proposal[];
  works: PublicWork[];
  amendments: Amendment[];
  documents: PublicDocument[];
  municipalities: string[];
  onOpenArticle: (article: Article) => void;
  onNavigateSection: (sectionId: string) => void;
}

type SearchTypeFilter = 'todos' | 'noticia' | 'proposta' | 'obra' | 'emenda' | 'documento';

export function AdvancedSearchModal({
  open,
  onClose,
  articles,
  proposals,
  works,
  amendments,
  documents,
  municipalities,
  onOpenArticle,
  onNavigateSection,
}: AdvancedSearchModalProps) {
  const [queryText, setQueryText] = useState('');
  const [typeFilter, setTypeFilter] = useState<SearchTypeFilter>('todos');
  const [munFilter, setMunFilter] = useState('Todas');

  const results = useMemo(() => {
    const q = queryText.trim().toLowerCase();
    const list: Array<{
      id: string;
      kind: Exclude<SearchTypeFilter, 'todos'>;
      label: string;
      title: string;
      meta: string;
      snippet: string;
      action: () => void;
    }> = [];

    if (typeFilter === 'todos' || typeFilter === 'noticia') {
      articles.forEach((a) => {
        if (munFilter !== 'Todas' && a.municipality !== munFilter) return;
        const hay = `${a.title} ${a.subtitle} ${a.category} ${a.municipality} ${a.neighborhood}`.toLowerCase();
        if (!q || hay.includes(q)) {
          list.push({
            id: a.id,
            kind: 'noticia',
            label: 'Notícia',
            title: a.title,
            meta: `${a.category} · ${a.municipality} · ${a.publishedAt}`,
            snippet: a.subtitle,
            action: () => {
              onClose();
              onOpenArticle(a);
            },
          });
        }
      });
    }

    if (typeFilter === 'todos' || typeFilter === 'proposta') {
      proposals.forEach((p) => {
        const hay = `${p.code} ${p.title} ${p.axis} ${p.summary} ${p.municipalityScope}`.toLowerCase();
        if (munFilter !== 'Todas' && !p.municipalityScope.toLowerCase().includes(munFilter.toLowerCase()) && !p.municipalityScope.includes('Todas')) return;
        if (!q || hay.includes(q)) {
          list.push({
            id: p.id,
            kind: 'proposta',
            label: 'Proposta',
            title: `${p.code} — ${p.title}`,
            meta: `${p.axis} · ${p.status}`,
            snippet: p.summary,
            action: () => {
              onClose();
              onNavigateSection('propostas-emendas');
            },
          });
        }
      });
    }

    if (typeFilter === 'todos' || typeFilter === 'obra') {
      works.forEach((w) => {
        if (munFilter !== 'Todas' && w.municipality !== munFilter) return;
        const hay = `${w.title} ${w.municipality} ${w.neighborhood} ${w.interventionType} ${w.description}`.toLowerCase();
        if (!q || hay.includes(q)) {
          list.push({
            id: w.id,
            kind: 'obra',
            label: 'Obra Pública',
            title: w.title,
            meta: `${w.municipality} (${w.neighborhood}) · ${w.interventionType} · ${w.progressPercent}%`,
            snippet: w.description,
            action: () => {
              onClose();
              onNavigateSection('mapa-obras');
            },
          });
        }
      });
    }

    if (typeFilter === 'todos' || typeFilter === 'emenda') {
      amendments.forEach((am) => {
        if (munFilter !== 'Todas' && am.municipality !== munFilter) return;
        const hay = `${am.number} ${am.title} ${am.municipality} ${am.area}`.toLowerCase();
        if (!q || hay.includes(q)) {
          list.push({
            id: am.id,
            kind: 'emenda',
            label: 'Emenda',
            title: `${am.number} — ${am.title}`,
            meta: `${am.municipality} · ${am.area} · ${am.status}`,
            snippet: `Valor destinado: ${am.allocatedValue.toLocaleString('pt-BR', { style: 'currency', currency: 'BRL', maximumFractionDigits: 0 })}`,
            action: () => {
              onClose();
              onNavigateSection('transparencia');
            },
          });
        }
      });
    }

    if (typeFilter === 'todos' || typeFilter === 'documento') {
      documents.forEach((d) => {
        const hay = `${d.code} ${d.title} ${d.category} ${d.summary}`.toLowerCase();
        if (!q || hay.includes(q)) {
          list.push({
            id: d.id,
            kind: 'documento',
            label: 'Documento',
            title: `${d.code} — ${d.title}`,
            meta: `${d.category} · ${d.year}`,
            snippet: d.summary,
            action: () => {
              onClose();
              onNavigateSection('documentos-publicos');
            },
          });
        }
      });
    }

    return list;
  }, [queryText, typeFilter, munFilter, articles, proposals, works, amendments, documents, onClose, onOpenArticle, onNavigateSection]);

  if (!open) return null;

  const handleSearchChange = (val: string) => {
    setQueryText(val);
    if (val.trim().length >= 3) {
      void logEngagementEvent({
        eventType: 'search_query',
        targetId: val.trim().slice(0, 60),
        municipality: munFilter,
      });
    }
  };

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label="Busca avançada no portal"
      className="fixed inset-0 z-50 bg-black/60 flex items-start justify-center p-4 pt-12 overflow-y-auto"
    >
      <div className="bg-[#FBF9F5] border border-[#DFD9CE] max-w-3xl w-full">
        <div className="bg-white border-b border-[#DFD9CE] px-6 py-4 flex items-center justify-between">
          <div className="flex items-center gap-2">
            <Search className="w-4 h-4 text-[#14532D]" />
            <h3 className="text-lg font-display font-semibold text-[#1C1917]">
              Busca Avançada do Portal
            </h3>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Fechar busca"
            className="p-1 text-[#57534E] hover:text-[#1C1917] cursor-pointer"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <div className="p-6 space-y-4">
          <div className="grid grid-cols-1 sm:grid-cols-12 gap-3">
            <div className="sm:col-span-6">
              <input
                type="search"
                autoFocus
                value={queryText}
                onChange={(e) => handleSearchChange(e.target.value)}
                placeholder="Buscar por bairro, obra, emenda, PL ou palavra-chave..."
                className="w-full bg-white border border-[#DFD9CE] px-3.5 py-2.5 text-sm focus:outline-none focus:border-[#14532D]"
              />
            </div>
            <div className="sm:col-span-3">
              <select
                aria-label="Filtrar tipo de conteúdo"
                value={typeFilter}
                onChange={(e) => setTypeFilter(e.target.value as SearchTypeFilter)}
                className="w-full bg-white border border-[#DFD9CE] px-3 py-2.5 text-sm"
              >
                <option value="todos">Todo o portal</option>
                <option value="noticia">Notícias</option>
                <option value="obra">Obras no Mapa</option>
                <option value="emenda">Emendas</option>
                <option value="proposta">Propostas</option>
                <option value="documento">Documentos</option>
              </select>
            </div>
            <div className="sm:col-span-3">
              <select
                aria-label="Filtrar por município"
                value={munFilter}
                onChange={(e) => setMunFilter(e.target.value)}
                className="w-full bg-white border border-[#DFD9CE] px-3 py-2.5 text-sm"
              >
                <option value="Todas">Todas as cidades</option>
                {municipalities.map((m) => (
                  <option key={m} value={m}>
                    {m}
                  </option>
                ))}
              </select>
            </div>
          </div>

          <p className="text-xs text-[#57534E] font-mono-tabular">
            {results.length} resultado(s) encontrado(s)
          </p>

          <div className="max-h-[55vh] overflow-y-auto divide-y divide-[#DFD9CE] border border-[#DFD9CE] bg-white">
            {results.length === 0 ? (
              <div className="p-8 text-center text-sm text-[#57534E]">
                Nenhum registro encontrado para os filtros atuais.
              </div>
            ) : (
              results.map((item) => (
                <button
                  key={`${item.kind}-${item.id}`}
                  type="button"
                  onClick={item.action}
                  className="w-full text-left p-4 hover:bg-[#FBF9F5] transition-colors flex items-start gap-3 cursor-pointer"
                >
                  <div className="mt-0.5 text-[#14532D] shrink-0">
                    {item.kind === 'noticia' && <Newspaper className="w-4 h-4" />}
                    {item.kind === 'obra' && <MapPin className="w-4 h-4" />}
                    {(item.kind === 'emenda' || item.kind === 'proposta') && (
                      <Landmark className="w-4 h-4" />
                    )}
                    {item.kind === 'documento' && <FileText className="w-4 h-4" />}
                  </div>
                  <div className="min-w-0">
                    <p className="text-xs text-[#57534E]">
                      <strong className="text-[#14532D]">{item.label}</strong> · {item.meta}
                    </p>
                    <p className="text-sm font-display font-semibold text-[#1C1917] mt-0.5">
                      {item.title}
                    </p>
                    <p className="text-xs text-[#57534E] line-clamp-2 mt-0.5">{item.snippet}</p>
                  </div>
                </button>
              ))
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
