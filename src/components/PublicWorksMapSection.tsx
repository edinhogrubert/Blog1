import L from 'leaflet';
import { Building2, Filter, Layers, MapPin, Navigation } from 'lucide-react';
import { useEffect, useMemo, useRef, useState } from 'react';
import type { InterventionType, PublicWork, WorkStatus } from '../types/portal';

interface PublicWorksMapSectionProps {
  works: PublicWork[];
  municipalities: string[];
  selectedMunicipalityFilter: string;
}

const INTERVENTION_TYPES: Array<'Todos' | InterventionType> = [
  'Todos',
  'Pavimentação',
  'Saúde',
  'Educação',
  'Saneamento',
  'Mobilidade',
  'Iluminação',
];

const STATUS_FILTERS: Array<'Todos' | WorkStatus> = [
  'Todos',
  'Em Execução',
  'Concluída',
  'Licitação',
  'Planejada',
];

function statusColorHex(status: WorkStatus): string {
  switch (status) {
    case 'Concluída':
      return '#15803D';
    case 'Em Execução':
      return '#0284C7';
    case 'Licitação':
      return '#D97706';
    default:
      return '#57534E';
  }
}

export function PublicWorksMapSection({
  works,
  municipalities,
  selectedMunicipalityFilter,
}: PublicWorksMapSectionProps) {
  const [munFilter, setMunFilter] = useState<string>('Todas');
  const [neighborhoodFilter, setNeighborhoodFilter] = useState<string>('Todos');
  const [typeFilter, setTypeFilter] = useState<'Todos' | InterventionType>('Todos');
  const [statusFilter, setStatusFilter] = useState<'Todos' | WorkStatus>('Todos');
  const [selectedWorkId, setSelectedWorkId] = useState<string | null>(works[0]?.id ?? null);

  const mapContainerRef = useRef<HTMLDivElement | null>(null);
  const mapInstanceRef = useRef<L.Map | null>(null);
  const markersLayerRef = useRef<L.LayerGroup | null>(null);

  useEffect(() => {
    if (selectedMunicipalityFilter && munFilter === 'Todas') {
      // Keep user's explicit choice unless they haven't changed it
    }
  }, [selectedMunicipalityFilter, munFilter]);

  const availableNeighborhoods = useMemo(() => {
    const base = munFilter === 'Todas' ? works : works.filter((w) => w.municipality === munFilter);
    return ['Todos', ...Array.from(new Set(base.map((w) => w.neighborhood))).sort()];
  }, [works, munFilter]);

  useEffect(() => {
    if (!availableNeighborhoods.includes(neighborhoodFilter)) {
      setNeighborhoodFilter('Todos');
    }
  }, [availableNeighborhoods, neighborhoodFilter]);

  const filteredWorks = useMemo(() => {
    return works.filter((w) => {
      if (munFilter !== 'Todas' && w.municipality !== munFilter) return false;
      if (neighborhoodFilter !== 'Todos' && w.neighborhood !== neighborhoodFilter) return false;
      if (typeFilter !== 'Todos' && w.interventionType !== typeFilter) return false;
      if (statusFilter !== 'Todos' && w.status !== statusFilter) return false;
      return true;
    });
  }, [works, munFilter, neighborhoodFilter, typeFilter, statusFilter]);

  const activeWork = useMemo(
    () => filteredWorks.find((w) => w.id === selectedWorkId) || filteredWorks[0] || null,
    [filteredWorks, selectedWorkId]
  );

  // Initialize Leaflet map once
  useEffect(() => {
    if (!mapContainerRef.current || mapInstanceRef.current) return;

    const map = L.map(mapContainerRef.current, {
      center: [-27.4986, -54.1011],
      zoom: 10,
      scrollWheelZoom: false,
    });

    L.tileLayer('https://{s}.basemaps.cartocdn.com/light_all/{z}/{x}/{y}{r}.png', {
      attribution: '&copy; OpenStreetMap &copy; CARTO',
      maxZoom: 19,
    }).addTo(map);

    const layerGroup = L.layerGroup().addTo(map);
    mapInstanceRef.current = map;
    markersLayerRef.current = layerGroup;

    const resizeTimer = window.setTimeout(() => {
      map.invalidateSize();
    }, 80);

    return () => {
      window.clearTimeout(resizeTimer);
      map.remove();
      mapInstanceRef.current = null;
      markersLayerRef.current = null;
    };
  }, []);

  // Sync filtered markers with Leaflet
  useEffect(() => {
    const map = mapInstanceRef.current;
    const layerGroup = markersLayerRef.current;
    if (!map || !layerGroup) return;

    layerGroup.clearLayers();

    filteredWorks.forEach((work) => {
      const isSelected = activeWork?.id === work.id;
      const color = statusColorHex(work.status);

      const marker = L.circleMarker([work.lat, work.lng], {
        radius: isSelected ? 11 : 8,
        fillColor: color,
        color: '#FFFFFF',
        weight: isSelected ? 3 : 2,
        opacity: 1,
        fillOpacity: 0.92,
      });

      marker.bindTooltip(
        `<div style="font-family:Plus Jakarta Sans,sans-serif;font-size:12px;">
          <strong>${work.title}</strong><br/>
          <span>${work.neighborhood} · ${work.municipality} (${work.progressPercent}%)</span>
        </div>`,
        { direction: 'top', offset: [0, -6] }
      );

      marker.on('click', () => {
        setSelectedWorkId(work.id);
      });

      marker.addTo(layerGroup);
    });

    if (activeWork) {
      map.panTo([activeWork.lat, activeWork.lng], { animate: true, duration: 0.35 });
    } else if (filteredWorks.length > 0) {
      const bounds = L.latLngBounds(filteredWorks.map((w) => [w.lat, w.lng] as [number, number]));
      map.fitBounds(bounds, { padding: [36, 36], maxZoom: 13 });
    }
  }, [filteredWorks, activeWork]);

  return (
    <section id="mapa-obras" className="py-16 border-b border-[#CBE2DE] bg-white">
      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
        <div className="flex flex-col lg:flex-row lg:items-end justify-between gap-6 mb-8 pb-6 border-b border-[#CBE2DE]">
          <div>
            <p className="text-xs uppercase tracking-widest text-[#0284C7] font-semibold mb-2">
              Fiscalização Territorial em Tempo Real
            </p>
            <h2 className="text-3xl sm:text-4xl font-display font-semibold text-[#10241D]">
              Mapa Interativo de Obras &amp; Projetos Locais
            </h2>
          </div>
          <p className="text-sm text-[#436157] max-w-xl leading-relaxed">
            Acompanhe cada intervenção em execução nos municípios atendidos. Filtre por bairro, tipo
            de intervenção e andamento físico vinculado aos investimentos regionais.
          </p>
        </div>

        {/* Filter Controls Bar */}
        <div className="bg-[#F0F9FF] border border-[#BAE6FD] p-4 mb-6 grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
          <div>
            <label htmlFor="work-mun-filter" className="block text-xs font-semibold text-[#57534E] mb-1">
              Município
            </label>
            <select
              id="work-mun-filter"
              value={munFilter}
              onChange={(e) => setMunFilter(e.target.value)}
              className="w-full bg-white border border-[#DFD9CE] px-3 py-2 text-sm text-[#1C1917] focus:outline-none focus:border-[#14532D]"
            >
              <option value="Todas">Todos os municípios</option>
              {municipalities.map((m) => (
                <option key={m} value={m}>
                  {m}
                </option>
              ))}
            </select>
          </div>

          <div>
            <label htmlFor="work-bairro-filter" className="block text-xs font-semibold text-[#57534E] mb-1">
              Bairro / Região
            </label>
            <select
              id="work-bairro-filter"
              value={neighborhoodFilter}
              onChange={(e) => setNeighborhoodFilter(e.target.value)}
              className="w-full bg-white border border-[#DFD9CE] px-3 py-2 text-sm text-[#1C1917] focus:outline-none focus:border-[#14532D]"
            >
              {availableNeighborhoods.map((b) => (
                <option key={b} value={b}>
                  {b === 'Todos' ? 'Todos os bairros' : b}
                </option>
              ))}
            </select>
          </div>

          <div>
            <label htmlFor="work-type-filter" className="block text-xs font-semibold text-[#57534E] mb-1">
              Tipo de Intervenção
            </label>
            <select
              id="work-type-filter"
              value={typeFilter}
              onChange={(e) => setTypeFilter(e.target.value as 'Todos' | InterventionType)}
              className="w-full bg-white border border-[#DFD9CE] px-3 py-2 text-sm text-[#1C1917] focus:outline-none focus:border-[#14532D]"
            >
              {INTERVENTION_TYPES.map((t) => (
                <option key={t} value={t}>
                  {t === 'Todos' ? 'Todas as intervenções' : t}
                </option>
              ))}
            </select>
          </div>

          <div>
            <label htmlFor="work-status-filter" className="block text-xs font-semibold text-[#57534E] mb-1">
              Situação da Obra
            </label>
            <select
              id="work-status-filter"
              value={statusFilter}
              onChange={(e) => setStatusFilter(e.target.value as 'Todos' | WorkStatus)}
              className="w-full bg-white border border-[#DFD9CE] px-3 py-2 text-sm text-[#1C1917] focus:outline-none focus:border-[#14532D]"
            >
              {STATUS_FILTERS.map((s) => (
                <option key={s} value={s}>
                  {s === 'Todos' ? 'Todas as situações' : s}
                </option>
              ))}
            </select>
          </div>
        </div>

        {/* Map + Works Sidebar Grid */}
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-stretch">
          {/* Interactive Map Canvas */}
          <div className="lg:col-span-7 flex flex-col border border-[#DFD9CE] bg-[#FBF9F5]">
            <div className="px-4 py-2.5 border-b border-[#DFD9CE] flex flex-wrap items-center justify-between gap-2 text-xs text-[#57534E]">
              <span className="inline-flex items-center gap-1.5 font-medium text-[#1C1917]">
                <Layers className="w-3.5 h-3.5 text-[#14532D]" />
                {filteredWorks.length} obra(s) exibida(s) no mapa
              </span>
              <div className="flex flex-wrap items-center gap-3 font-medium">
                <span>Azul: Em Execução</span>
                <span aria-hidden="true">·</span>
                <span>Verde: Concluída</span>
                <span aria-hidden="true">·</span>
                <span>Bronze: Licitação</span>
              </div>
            </div>
            <div
              ref={mapContainerRef}
              className="w-full h-[300px] sm:h-[420px] lg:flex-1 min-h-[300px] sm:min-h-[420px]"
              aria-label="Mapa interativo de obras públicas"
            />
          </div>

          {/* Works Directory & Active Inspector */}
          <div className="lg:col-span-5 flex flex-col gap-4">
            {activeWork ? (
              <div className="border border-[#DFD9CE] bg-[#FBF9F5] p-5">
                <div className="flex items-center justify-between gap-2 text-xs text-[#57534E] mb-2">
                  <span>
                    {activeWork.interventionType} · {activeWork.neighborhood} · {activeWork.municipality}
                  </span>
                  <span
                    className="font-semibold"
                    style={{ color: statusColorHex(activeWork.status) }}
                  >
                    {activeWork.status}
                  </span>
                </div>
                <h3 className="text-xl font-display font-semibold text-[#1C1917] mb-2">
                  {activeWork.title}
                </h3>
                <p className="text-sm text-[#57534E] leading-relaxed mb-4">
                  {activeWork.description}
                </p>

                <div className="mb-4">
                  <div className="flex items-center justify-between text-xs mb-1">
                    <span className="font-medium text-[#1C1917]">Execução Física</span>
                    <span className="font-mono-tabular font-semibold text-[#14532D]">
                      {activeWork.progressPercent}%
                    </span>
                  </div>
                  <div className="w-full h-2 bg-[#DFD9CE] overflow-hidden">
                    <div
                      className="h-full transition-all duration-300"
                      style={{
                        width: `${activeWork.progressPercent}%`,
                        backgroundColor: statusColorHex(activeWork.status),
                      }}
                    />
                  </div>
                </div>

                <dl className="grid grid-cols-2 gap-3 pt-3 border-t border-[#DFD9CE] text-xs">
                  <div>
                    <dt className="text-[#57534E]">Investimento Total</dt>
                    <dd className="font-mono-tabular font-semibold text-[#1C1917] mt-0.5">
                      {activeWork.budget.toLocaleString('pt-BR', {
                        style: 'currency',
                        currency: 'BRL',
                        maximumFractionDigits: 0,
                      })}
                    </dd>
                  </div>
                  <div>
                    <dt className="text-[#57534E]">Previsão / Entrega</dt>
                    <dd className="font-medium text-[#1C1917] mt-0.5">
                      {activeWork.expectedCompletion || 'Em acompanhamento'}
                    </dd>
                  </div>
                  <div>
                    <dt className="text-[#57534E]">Emenda Vinculada</dt>
                    <dd className="font-mono-tabular text-[#1B3B5A] font-medium mt-0.5">
                      {activeWork.amendmentRef || 'Recurso Direto'}
                    </dd>
                  </div>
                  <div>
                    <dt className="text-[#57534E]">Empresa / Órgão</dt>
                    <dd className="text-[#1C1917] mt-0.5 truncate">
                      {activeWork.contractor || 'Secretaria Municipal'}
                    </dd>
                  </div>
                </dl>
              </div>
            ) : (
              <div className="border border-[#DFD9CE] bg-[#FBF9F5] p-6 text-center">
                <Filter className="w-6 h-6 text-[#57534E] mx-auto mb-2" />
                <p className="text-sm font-medium text-[#1C1917]">
                  Nenhuma obra encontrada com os filtros selecionados
                </p>
                <button
                  type="button"
                  onClick={() => {
                    setMunFilter('Todas');
                    setNeighborhoodFilter('Todos');
                    setTypeFilter('Todos');
                    setStatusFilter('Todos');
                  }}
                  className="mt-3 px-3 py-1.5 text-xs font-medium bg-[#14532D] hover:bg-[#0F3D21] text-white cursor-pointer"
                >
                  Limpar filtros
                </button>
              </div>
            )}

            {/* Clickable Work List */}
            <div className="border border-[#DFD9CE] bg-white divide-y divide-[#DFD9CE] max-h-[260px] overflow-y-auto">
              {filteredWorks.map((work) => {
                const selected = activeWork?.id === work.id;
                return (
                  <button
                    key={work.id}
                    type="button"
                    onClick={() => setSelectedWorkId(work.id)}
                    className={`w-full text-left px-4 py-3 transition-colors flex items-start justify-between gap-3 cursor-pointer ${
                      selected ? 'bg-[#F3EFE8]' : 'hover:bg-[#FBF9F5]'
                    }`}
                  >
                    <div className="min-w-0">
                      <p className="text-xs text-[#57534E]">
                        {work.municipality} · {work.neighborhood} · {work.interventionType}
                      </p>
                      <p className="text-sm font-semibold text-[#1C1917] truncate mt-0.5">
                        {work.title}
                      </p>
                    </div>
                    <div className="shrink-0 text-right">
                      <span className="font-mono-tabular text-xs font-semibold text-[#14532D]">
                        {work.progressPercent}%
                      </span>
                      <span className="block text-[11px] text-[#57534E]">{work.status}</span>
                    </div>
                  </button>
                );
              })}
            </div>
          </div>
        </div>
      </div>
    </section>
  );
}
