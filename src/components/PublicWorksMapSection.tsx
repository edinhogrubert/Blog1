import {
  APIProvider,
  APILoadingStatus,
  AdvancedMarker,
  InfoWindow,
  Map as GoogleMap,
  Pin,
  useAdvancedMarkerRef,
  useApiLoadingStatus,
  useMap,
  useMapsLibrary,
} from '@vis.gl/react-google-maps';
import L from 'leaflet';
import 'leaflet/dist/leaflet.css';
import { AlertTriangle, Compass, Filter, Layers, Loader2, Map as MapIcon, Satellite } from 'lucide-react';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import type { InterventionType, PublicWork, WorkStatus } from '../types/portal';

interface PublicWorksMapSectionProps {
  works: PublicWork[];
  municipalities: string[];
  selectedMunicipalityFilter: string;
}

type MapTypeOption = 'roadmap' | 'satellite' | 'hybrid';

const DEFAULT_CENTER = { lat: -27.4986, lng: -54.1011 };
const DEFAULT_ZOOM = 10;
const MAPS_API_KEY = (import.meta.env.VITE_GOOGLE_MAPS_API_KEY as string | undefined)?.trim() || '';

function escapeHtml(raw: string): string {
  return raw
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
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

function statusPinColor(status: WorkStatus): string {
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

function statusTextClass(status: WorkStatus): string {
  switch (status) {
    case 'Concluída':
      return 'text-[#15803D]';
    case 'Em Execução':
      return 'text-[#0284C7]';
    case 'Licitação':
      return 'text-[#D97706]';
    default:
      return 'text-[#57534E]';
  }
}

function statusBgClass(status: WorkStatus): string {
  switch (status) {
    case 'Concluída':
      return 'bg-[#15803D]';
    case 'Em Execução':
      return 'bg-[#0284C7]';
    case 'Licitação':
      return 'bg-[#D97706]';
    default:
      return 'bg-[#57534E]';
  }
}

function progressWidthClass(percent: number): string {
  const clamped = Math.max(0, Math.min(100, Math.round(percent / 5) * 5));
  const map: Record<number, string> = {
    0: 'w-0',
    5: 'w-[5%]',
    10: 'w-[10%]',
    15: 'w-[15%]',
    20: 'w-[20%]',
    25: 'w-1/4',
    30: 'w-[30%]',
    35: 'w-[35%]',
    40: 'w-[40%]',
    45: 'w-[45%]',
    50: 'w-1/2',
    55: 'w-[55%]',
    60: 'w-[60%]',
    65: 'w-[65%]',
    70: 'w-[70%]',
    75: 'w-3/4',
    80: 'w-[80%]',
    85: 'w-[85%]',
    90: 'w-[90%]',
    95: 'w-[95%]',
    100: 'w-full',
  };
  return map[clamped] ?? 'w-0';
}

interface WorkMarkerProps {
  work: PublicWork;
  isSelected: boolean;
  isInfoOpen: boolean;
  onSelect: (id: string) => void;
  onCloseInfo: () => void;
}

function WorkMarker({ work, isSelected, isInfoOpen, onSelect, onCloseInfo }: WorkMarkerProps) {
  const [markerRef, marker] = useAdvancedMarkerRef();
  const pinColor = statusPinColor(work.status);

  return (
    <>
      <AdvancedMarker
        ref={markerRef}
        position={{ lat: work.lat, lng: work.lng }}
        title={`${work.title} — ${work.municipality}`}
        zIndex={isSelected ? 20 : 1}
        onClick={() => onSelect(work.id)}
      >
        <Pin
          background={pinColor}
          borderColor="#FFFFFF"
          glyphColor="#FFFFFF"
          scale={isSelected ? 1.25 : 1}
        />
      </AdvancedMarker>

      {isSelected && isInfoOpen && marker && (
        <InfoWindow anchor={marker} maxWidth={280} onCloseClick={onCloseInfo}>
          <div className="p-1 text-left font-sans">
            <p className="text-[11px] font-semibold uppercase tracking-wide text-[#0284C7]">
              {work.interventionType} · {work.municipality}
            </p>
            <h4 className="text-sm font-semibold text-[#10241D] mt-0.5 leading-snug">
              {work.title}
            </h4>
            <p className="text-xs text-[#436157] mt-1">{work.neighborhood}</p>
            <div className="mt-2 pt-2 border-t border-[#E2E8F0] flex items-center justify-between gap-3 text-xs">
              <span className={`font-semibold ${statusTextClass(work.status)}`}>{work.status}</span>
              <span className="font-mono font-semibold text-[#10241D]">
                {work.progressPercent}% concluído
              </span>
            </div>
            <p className="text-[11px] text-[#57534E] mt-1">
              Investimento:{' '}
              <strong className="text-[#10241D]">
                {work.budget.toLocaleString('pt-BR', {
                  style: 'currency',
                  currency: 'BRL',
                  maximumFractionDigits: 0,
                })}
              </strong>
            </p>
          </div>
        </InfoWindow>
      )}
    </>
  );
}

interface MapCameraControllerProps {
  activeLat: number | null;
  activeLng: number | null;
  fitNonce: number;
  works: PublicWork[];
}

function MapCameraController({ activeLat, activeLng, fitNonce, works }: MapCameraControllerProps) {
  const map = useMap();
  const coreLib = useMapsLibrary('core');
  const worksRef = useRef(works);
  worksRef.current = works;

  // Smoothly pan to the newly selected work
  useEffect(() => {
    if (!map || activeLat === null || activeLng === null) return;
    map.panTo({ lat: activeLat, lng: activeLng });
    const currentZoom = map.getZoom();
    if (typeof currentZoom === 'number' && currentZoom < 12) {
      map.setZoom(13);
    }
  }, [map, activeLat, activeLng]);

  // Fit bounds when the user clicks "Enquadrar todas" or changes filters
  useEffect(() => {
    if (!map || fitNonce === 0) return;
    const list = worksRef.current;
    if (list.length === 0) {
      map.panTo(DEFAULT_CENTER);
      map.setZoom(DEFAULT_ZOOM);
      return;
    }
    if (list.length === 1) {
      map.panTo({ lat: list[0].lat, lng: list[0].lng });
      map.setZoom(14);
      return;
    }
    if (!coreLib) return;
    const bounds = new coreLib.LatLngBounds();
    list.forEach((w) => bounds.extend({ lat: w.lat, lng: w.lng }));
    map.fitBounds(bounds, 48);
  }, [map, coreLib, fitNonce]);

  return null;
}

function MapsStatusOverlay() {
  const status = useApiLoadingStatus();

  if (status === APILoadingStatus.LOADED) {
    return null;
  }

  if (status === APILoadingStatus.AUTH_FAILURE || status === APILoadingStatus.FAILED) {
    return (
      <div className="absolute inset-0 z-10 flex flex-col items-center justify-center bg-[#F0F9FF]/95 p-6 text-center">
        <AlertTriangle className="w-7 h-7 text-amber-600 mb-2" />
        <p className="text-sm font-semibold text-[#10241D]">
          Mapa temporariamente indisponível
        </p>
        <p className="text-xs text-[#436157] mt-1 max-w-md">
          Você pode consultar todas as obras, investimentos e andamento na lista completa ao lado.
        </p>
      </div>
    );
  }

  return (
    <div className="absolute inset-0 z-10 flex items-center justify-center bg-[#F0F9FF]/80">
      <div className="flex items-center gap-2 bg-white border border-[#BAE6FD] px-4 py-2.5 text-xs font-medium text-[#10241D] shadow-sm">
        <Loader2 className="w-4 h-4 animate-spin text-[#0284C7]" />
        Carregando mapa interativo de obras...
      </div>
    </div>
  );
}

interface FreeLeafletWorksMapProps {
  works: PublicWork[];
  activeWork: PublicWork | null;
  mapType: MapTypeOption;
  fitNonce: number;
  onSelect: (id: string) => void;
}

function FreeLeafletWorksMap({
  works,
  activeWork,
  mapType,
  fitNonce,
  onSelect,
}: FreeLeafletWorksMapProps) {
  const containerRef = useRef<HTMLDivElement | null>(null);
  const mapRef = useRef<L.Map | null>(null);
  const tileLayerRef = useRef<L.TileLayer | null>(null);
  const markersLayerRef = useRef<L.LayerGroup | null>(null);
  const [mapError, setMapError] = useState(false);

  // Initialize Leaflet map once
  useEffect(() => {
    if (!containerRef.current || mapRef.current) return;
    try {
      const map = L.map(containerRef.current, {
        center: [DEFAULT_CENTER.lat, DEFAULT_CENTER.lng],
        zoom: DEFAULT_ZOOM,
        scrollWheelZoom: false,
      });
      markersLayerRef.current = L.layerGroup().addTo(map);
      mapRef.current = map;
      return () => {
        map.remove();
        mapRef.current = null;
        tileLayerRef.current = null;
        markersLayerRef.current = null;
      };
    } catch {
      setMapError(true);
    }
  }, []);

  // Switch between OpenStreetMap (free) and Esri World Imagery Satellite (free)
  useEffect(() => {
    const map = mapRef.current;
    if (!map) return;

    if (tileLayerRef.current) {
      map.removeLayer(tileLayerRef.current);
    }

    const isSatellite = mapType === 'hybrid' || mapType === 'satellite';
    const tileUrl = isSatellite
      ? 'https://server.arcgisonline.com/ArcGIS/rest/services/World_Imagery/MapServer/tile/{z}/{y}/{x}'
      : 'https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png';
    const attribution = isSatellite
      ? 'Imagens &copy; Esri · Satélite'
      : '&copy; OpenStreetMap';

    tileLayerRef.current = L.tileLayer(tileUrl, {
      attribution,
      maxZoom: 18,
    }).addTo(map);
  }, [mapType]);

  // Render colored circle markers for filtered works
  useEffect(() => {
    const map = mapRef.current;
    const layer = markersLayerRef.current;
    if (!map || !layer) return;

    layer.clearLayers();

    works.forEach((work) => {
      const isSelected = activeWork?.id === work.id;
      const color = statusPinColor(work.status);
      const marker = L.circleMarker([work.lat, work.lng], {
        radius: isSelected ? 11 : 8,
        fillColor: color,
        color: '#FFFFFF',
        weight: isSelected ? 3 : 2,
        opacity: 1,
        fillOpacity: 0.95,
      });

      const budgetText = work.budget.toLocaleString('pt-BR', {
        style: 'currency',
        currency: 'BRL',
        maximumFractionDigits: 0,
      });

      marker.bindTooltip(`${work.title} — ${work.municipality}`, {
        direction: 'top',
        offset: [0, -8],
      });

      marker.bindPopup(
        `<div style="min-width:190px;font-family:sans-serif">` +
          `<div style="font-size:10px;font-weight:700;text-transform:uppercase;color:#0284C7">${escapeHtml(work.interventionType)} · ${escapeHtml(work.municipality)}</div>` +
          `<div style="font-size:13px;font-weight:700;color:#10241D;margin-top:2px">${escapeHtml(work.title)}</div>` +
          `<div style="font-size:11px;color:#436157;margin-top:2px">${escapeHtml(work.neighborhood)}</div>` +
          `<div style="font-size:11px;margin-top:6px;padding-top:6px;border-top:1px solid #E2E8F0;display:flex;justify-content:space-between;gap:8px">` +
          `<strong style="color:${color}">${escapeHtml(work.status)}</strong>` +
          `<span>${work.progressPercent}% concluído</span>` +
          `</div>` +
          `<div style="font-size:11px;color:#57534E;margin-top:3px">Investimento: <strong style="color:#10241D">${escapeHtml(budgetText)}</strong></div>` +
          `</div>`
      );

      marker.on('click', () => onSelect(work.id));
      marker.addTo(layer);

      if (isSelected) {
        marker.bringToFront();
      }
    });
  }, [works, activeWork, onSelect]);

  // Smoothly focus the selected work
  useEffect(() => {
    const map = mapRef.current;
    if (!map || !activeWork) return;
    const currentZoom = map.getZoom();
    map.flyTo([activeWork.lat, activeWork.lng], currentZoom < 12 ? 12 : currentZoom, {
      duration: 0.45,
    });
  }, [activeWork]);

  // Fit bounds on filter change or "Enquadrar todas" click
  useEffect(() => {
    const map = mapRef.current;
    if (!map || fitNonce === 0) return;
    if (works.length === 0) {
      map.setView([DEFAULT_CENTER.lat, DEFAULT_CENTER.lng], DEFAULT_ZOOM);
      return;
    }
    if (works.length === 1) {
      map.setView([works[0].lat, works[0].lng], 13);
      return;
    }
    const bounds = L.latLngBounds(works.map((w) => [w.lat, w.lng] as [number, number]));
    map.fitBounds(bounds, { padding: [36, 36] });
  }, [fitNonce, works]);

  if (mapError) {
    return (
      <div className="w-full h-full flex flex-col items-center justify-center bg-[#F0F9FF] p-6 text-center">
        <AlertTriangle className="w-7 h-7 text-[#0284C7] mb-2" />
        <p className="text-sm font-semibold text-[#10241D]">
          Mapa temporariamente indisponível
        </p>
        <p className="text-xs text-[#436157] mt-1 max-w-md">
          Você pode consultar todas as obras, investimentos e andamento na lista completa ao lado.
        </p>
      </div>
    );
  }

  return <div ref={containerRef} className="w-full h-full z-0" />;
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
  const [infoOpen, setInfoOpen] = useState<boolean>(true);
  const [mapType, setMapType] = useState<MapTypeOption>('roadmap');
  const [fitNonce, setFitNonce] = useState<number>(0);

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

  const handleSelectWork = useCallback((id: string) => {
    setSelectedWorkId(id);
    setInfoOpen(true);
  }, []);

  const handleCloseInfo = useCallback(() => {
    setInfoOpen(false);
  }, []);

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
            Acompanhe cada intervenção em execução nos municípios atendidos com mapa interativo,
            visão de satélite e detalhamento físico vinculado aos investimentos regionais.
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
              onChange={(e) => {
                setMunFilter(e.target.value);
                setFitNonce((n) => n + 1);
              }}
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
              onChange={(e) => {
                setNeighborhoodFilter(e.target.value);
                setFitNonce((n) => n + 1);
              }}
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
              onChange={(e) => {
                setTypeFilter(e.target.value as 'Todos' | InterventionType);
                setFitNonce((n) => n + 1);
              }}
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
              onChange={(e) => {
                setStatusFilter(e.target.value as 'Todos' | WorkStatus);
                setFitNonce((n) => n + 1);
              }}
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
          {/* Interactive Google Maps Canvas */}
          <div className="lg:col-span-7 flex flex-col border border-[#DFD9CE] bg-[#FBF9F5]">
            <div className="px-4 py-2.5 border-b border-[#DFD9CE] flex flex-wrap items-center justify-between gap-2 text-xs text-[#57534E]">
              <span className="inline-flex items-center gap-1.5 font-medium text-[#1C1917]">
                <Layers className="w-3.5 h-3.5 text-[#14532D]" />
                {filteredWorks.length} obra(s) exibida(s) no mapa
              </span>

              <div className="flex flex-wrap items-center gap-2">
                <div className="inline-flex border border-[#CBE2DE] bg-white overflow-hidden">
                  <button
                    type="button"
                    onClick={() => setMapType('roadmap')}
                    className={`px-2.5 py-1 inline-flex items-center gap-1 font-medium cursor-pointer transition-colors ${
                      mapType === 'roadmap'
                        ? 'bg-[#0284C7] text-white'
                        : 'text-[#436157] hover:bg-[#F0F9FF]'
                    }`}
                  >
                    <MapIcon className="w-3 h-3" />
                    Mapa
                  </button>
                  <button
                    type="button"
                    onClick={() => setMapType('hybrid')}
                    className={`px-2.5 py-1 inline-flex items-center gap-1 font-medium border-l border-[#CBE2DE] cursor-pointer transition-colors ${
                      mapType === 'hybrid'
                        ? 'bg-[#0284C7] text-white'
                        : 'text-[#436157] hover:bg-[#F0F9FF]'
                    }`}
                  >
                    <Satellite className="w-3 h-3" />
                    Satélite
                  </button>
                </div>

                <button
                  type="button"
                  onClick={() => setFitNonce((n) => n + 1)}
                  className="px-2.5 py-1 border border-[#CBE2DE] bg-white text-[#10241D] hover:bg-[#F0FDF4] inline-flex items-center gap-1 font-medium cursor-pointer transition-colors"
                >
                  <Compass className="w-3 h-3 text-[#15803D]" />
                  Enquadrar todas
                </button>
              </div>
            </div>

            <div className="px-4 py-1.5 border-b border-[#EAE4DA] bg-white flex flex-wrap items-center gap-4 text-[11px] font-medium text-[#57534E]">
              <span className="inline-flex items-center gap-1.5">
                <span className="w-2.5 h-2.5 rounded-full bg-[#0284C7] inline-block" />
                Em Execução
              </span>
              <span className="inline-flex items-center gap-1.5">
                <span className="w-2.5 h-2.5 rounded-full bg-[#15803D] inline-block" />
                Concluída
              </span>
              <span className="inline-flex items-center gap-1.5">
                <span className="w-2.5 h-2.5 rounded-full bg-[#D97706] inline-block" />
                Licitação
              </span>
              <span className="inline-flex items-center gap-1.5">
                <span className="w-2.5 h-2.5 rounded-full bg-[#57534E] inline-block" />
                Planejada
              </span>
            </div>

            <div
              className="relative w-full h-[360px] sm:h-[450px] lg:h-[520px]"
              aria-label="Mapa interativo de obras públicas"
            >
              {MAPS_API_KEY ? (
                <APIProvider
                  apiKey={MAPS_API_KEY}
                  language="pt-BR"
                  region="BR"
                  libraries={['marker']}
                >
                  <MapsStatusOverlay />
                  <GoogleMap
                    className="w-full h-full"
                    mapId="DEMO_MAP_ID"
                    defaultCenter={DEFAULT_CENTER}
                    defaultZoom={DEFAULT_ZOOM}
                    mapTypeId={mapType}
                    gestureHandling="cooperative"
                    streetViewControl={false}
                    mapTypeControl={false}
                    fullscreenControl={true}
                    internalUsageAttributionIds={['gmp_mcp_codeassist_v1_aistudio']}
                  >
                    <MapCameraController
                      activeLat={activeWork ? activeWork.lat : null}
                      activeLng={activeWork ? activeWork.lng : null}
                      fitNonce={fitNonce}
                      works={filteredWorks}
                    />
                    {filteredWorks.map((work) => (
                      <WorkMarker
                        key={work.id}
                        work={work}
                        isSelected={activeWork?.id === work.id}
                        isInfoOpen={infoOpen}
                        onSelect={handleSelectWork}
                        onCloseInfo={handleCloseInfo}
                      />
                    ))}
                  </GoogleMap>
                </APIProvider>
              ) : (
                <FreeLeafletWorksMap
                  works={filteredWorks}
                  activeWork={activeWork}
                  mapType={mapType}
                  fitNonce={fitNonce}
                  onSelect={handleSelectWork}
                />
              )}
            </div>
          </div>

          {/* Works Directory & Active Inspector */}
          <div className="lg:col-span-5 flex flex-col gap-4">
            {activeWork ? (
              <div className="border border-[#DFD9CE] bg-[#FBF9F5] p-5">
                <div className="flex items-center justify-between gap-2 text-xs text-[#57534E] mb-2">
                  <span>
                    {activeWork.interventionType} · {activeWork.neighborhood} ·{' '}
                    {activeWork.municipality}
                  </span>
                  <span className={`font-semibold ${statusTextClass(activeWork.status)}`}>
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
                  <div
                    role="progressbar"
                    aria-valuenow={activeWork.progressPercent}
                    aria-valuemin={0}
                    aria-valuemax={100}
                    aria-label={`Execução física de ${activeWork.title}`}
                    className="w-full h-2 bg-[#DFD9CE] overflow-hidden"
                  >
                    <div
                      className={`h-full transition-all duration-300 ${statusBgClass(activeWork.status)} ${progressWidthClass(activeWork.progressPercent)}`}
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
                    setFitNonce((n) => n + 1);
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
                    onClick={() => handleSelectWork(work.id)}
                    className={`w-full text-left px-4 py-3 transition-colors flex items-start justify-between gap-3 cursor-pointer ${
                      selected ? 'bg-[#F0F9FF]' : 'hover:bg-[#FBF9F5]'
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
