import {
  AlertTriangle,
  Bell,
  BellRing,
  CloudRain,
  Droplets,
  MapPin,
  Search,
  Sun,
  Wind,
} from 'lucide-react';
import { useEffect, useState } from 'react';
import type { Municipality, ServiceAlert, WeatherForecast } from '../types/portal';

interface WeatherAndAlertsStripProps {
  municipalities: Municipality[];
  selectedMunicipality: string;
  onSelectMunicipality: (name: string) => void;
  alerts: ServiceAlert[];
  onOpenSearch: () => void;
}

function describeWeatherCode(code: number): string {
  if (code === 0) return 'Céu limpo';
  if (code <= 3) return 'Parcialmente nublado';
  if (code <= 48) return 'Neblina';
  if (code <= 57) return 'Garoa leve';
  if (code <= 67) return 'Chuva';
  if (code <= 82) return 'Pancadas de chuva';
  return 'Tempestade';
}

export function WeatherAndAlertsStrip({
  municipalities,
  selectedMunicipality,
  onSelectMunicipality,
  alerts,
  onOpenSearch,
}: WeatherAndAlertsStripProps) {
  const [forecast, setForecast] = useState<WeatherForecast | null>(null);
  const [loading, setLoading] = useState(false);
  const [pushStatus, setPushStatus] = useState<'default' | 'granted' | 'denied' | 'unsupported'>(() => {
    if (typeof window === 'undefined' || !('Notification' in window)) return 'unsupported';
    return Notification.permission;
  });
  const [showWeatherDetails, setShowWeatherDetails] = useState(false);

  const activeMun =
    municipalities.find((m) => m.name === selectedMunicipality) || municipalities[0];

  useEffect(() => {
    if (!activeMun) return;
    let cancelled = false;
    setLoading(true);
    fetch(
      `/api/weather?lat=${activeMun.lat}&lng=${activeMun.lng}&name=${encodeURIComponent(activeMun.name)}`
    )
      .then((res) => (res.ok ? res.json() : null))
      .then((data: WeatherForecast | null) => {
        if (!cancelled) {
          setForecast(data);
          setLoading(false);
        }
      })
      .catch(() => {
        if (!cancelled) setLoading(false);
      });

    return () => {
      cancelled = true;
    };
  }, [activeMun]);

  const activeAlerts = alerts.filter((a) => a.active);
  const latestAlert = activeAlerts[0];

  const handleEnablePush = async () => {
    if (typeof window === 'undefined' || !('Notification' in window)) {
      setPushStatus('unsupported');
      return;
    }
    const perm = await Notification.requestPermission();
    setPushStatus(perm);
    if (perm === 'granted' && latestAlert) {
      new Notification(`Alerta Cívico · ${latestAlert.municipality}`, {
        body: `${latestAlert.title}: ${latestAlert.message}`,
      });
    }
  };

  return (
    <section
      aria-label="Serviço meteorológico e alertas públicos da Região Celeiro"
      className="bg-[#F0F9FF] border-b border-[#CBE2DE] py-8 sm:py-10"
    >
      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
        <div className="bg-white border border-[#BAE6FD] p-5 sm:p-6 space-y-5">
          {/* Panel Header + Actions */}
          <div className="flex flex-col lg:flex-row lg:items-center lg:justify-between gap-4 pb-4 border-b border-[#CBE2DE]">
            <div>
              <p className="text-[11px] uppercase tracking-widest font-semibold text-[#0284C7] mb-1">
                Monitoramento Rural &amp; Escoamento da Safra
              </p>
              <h2 className="text-xl sm:text-2xl font-display font-semibold text-[#10241D]">
                Clima na Região Celeiro &amp; Avisos Públicos
              </h2>
            </div>

            <div className="flex flex-col sm:flex-row items-stretch sm:items-center gap-2.5 w-full lg:w-auto">
              <button
                type="button"
                onClick={onOpenSearch}
                className="inline-flex items-center justify-center gap-1.5 px-3.5 py-2 bg-[#F0F9FF] border border-[#BAE6FD] text-xs font-semibold text-[#0369A1] hover:border-[#0284C7] transition-colors cursor-pointer"
              >
                <Search className="w-3.5 h-3.5 text-[#0284C7]" />
                Busca Avançada no Portal
              </button>

              <button
                type="button"
                onClick={handleEnablePush}
                className={`inline-flex items-center justify-center gap-1.5 px-3.5 py-2 border text-xs font-semibold transition-colors cursor-pointer ${
                  pushStatus === 'granted'
                    ? 'bg-[#15803D] border-[#15803D] text-white'
                    : 'bg-[#F0FDF4] border-[#BBF7D0] text-[#15803D] hover:border-[#15803D]'
                }`}
              >
                {pushStatus === 'granted' ? (
                  <>
                    <BellRing className="w-3.5 h-3.5" />
                    Alertas Push Ativos
                  </>
                ) : (
                  <>
                    <Bell className="w-3.5 h-3.5" />
                    {pushStatus === 'denied' ? 'Notificações Bloqueadas' : 'Ativar Alertas Push'}
                  </>
                )}
              </button>
            </div>
          </div>

          {/* Responsive Weather Grid */}
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-4 items-stretch">
            {/* City Selector & Live Metrics */}
            <div className="lg:col-span-7 bg-[#F7FBF9] border border-[#CBE2DE] p-4 flex flex-col justify-between gap-4">
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                <div className="flex items-center gap-2">
                  <MapPin className="w-4 h-4 text-[#15803D] shrink-0" />
                  <label htmlFor="mun-weather-select" className="text-xs font-semibold text-[#436157]">
                    Município selecionado:
                  </label>
                </div>
                <select
                  id="mun-weather-select"
                  value={activeMun?.name || ''}
                  onChange={(e) => onSelectMunicipality(e.target.value)}
                  className="w-full sm:w-56 bg-white border border-[#CBE2DE] px-3 py-2 text-xs font-semibold text-[#10241D] focus:outline-none focus:border-[#0284C7]"
                >
                  {municipalities.map((m) => (
                    <option key={m.id} value={m.name}>
                      {m.name} ({m.state})
                    </option>
                  ))}
                </select>
              </div>

              {loading ? (
                <p className="text-xs text-[#436157] py-2">Atualizando previsão de chuva...</p>
              ) : forecast?.current ? (
                <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                  <div className="bg-white border border-[#CBE2DE] p-3">
                    <span className="text-[11px] text-[#436157] block mb-1">Condição Atual</span>
                    <div className="flex items-center gap-2 font-mono-tabular text-sm font-semibold text-[#10241D]">
                      {forecast.current.precipitation > 0 || forecast.current.weather_code >= 51 ? (
                        <CloudRain className="w-4 h-4 text-[#0284C7] shrink-0" />
                      ) : (
                        <Sun className="w-4 h-4 text-[#D97706] shrink-0" />
                      )}
                      <span>{Math.round(forecast.current.temperature_2m)}°C</span>
                    </div>
                    <span className="text-xs text-[#436157] block mt-0.5">
                      {describeWeatherCode(forecast.current.weather_code)}
                    </span>
                  </div>

                  <div className="bg-white border border-[#CBE2DE] p-3">
                    <span className="text-[11px] text-[#436157] block mb-1">Chuva Agora</span>
                    <div className="flex items-center gap-1.5 font-mono-tabular text-sm font-semibold text-[#0284C7]">
                      <Droplets className="w-4 h-4 shrink-0" />
                      <span>{forecast.current.precipitation.toFixed(1)} mm</span>
                    </div>
                    <span className="text-xs text-[#436157] block mt-0.5">
                      {forecast.hourly.precipitation_probability?.[0] ?? 0}% de probabilidade
                    </span>
                  </div>

                  <div className="bg-white border border-[#CBE2DE] p-3 flex flex-col justify-between">
                    <div>
                      <span className="text-[11px] text-[#436157] block mb-1">Vento &amp; Semana</span>
                      <div className="flex items-center gap-1.5 font-mono-tabular text-sm font-semibold text-[#10241D]">
                        <Wind className="w-4 h-4 text-[#436157] shrink-0" />
                        <span>{Math.round(forecast.current.wind_speed_10m)} km/h</span>
                      </div>
                    </div>
                    <button
                      type="button"
                      onClick={() => setShowWeatherDetails((v) => !v)}
                      className="mt-1.5 text-left text-xs font-semibold text-[#15803D] hover:underline cursor-pointer"
                    >
                      {showWeatherDetails ? 'Ocultar previsão de 5 dias' : 'Ver previsão de 5 dias →'}
                    </button>
                  </div>
                </div>
              ) : (
                <p className="text-xs text-[#436157] py-2">
                  Dados climáticos temporariamente indisponíveis.
                </p>
              )}
            </div>

            {/* Active Public Service Alert Card */}
            <div className="lg:col-span-5 bg-[#FFFBEB] border border-[#FDE68A] p-4 flex flex-col justify-between">
              {latestAlert ? (
                <>
                  <div>
                    <div className="flex flex-wrap items-center justify-between gap-2 mb-2">
                      <span className="inline-flex items-center gap-1.5 text-[11px] font-bold uppercase tracking-wider text-[#9A3412]">
                        <AlertTriangle className="w-3.5 h-3.5 shrink-0" />
                        {latestAlert.severity} · {latestAlert.category}
                      </span>
                      <span className="text-[11px] font-semibold text-[#9A3412]">
                        {latestAlert.municipality}
                      </span>
                    </div>
                    <p className="text-sm font-display font-semibold text-[#10241D] mb-1">
                      {latestAlert.title}
                    </p>
                    <p className="text-xs text-[#436157] leading-relaxed">
                      {latestAlert.message}
                    </p>
                  </div>
                  {activeAlerts.length > 1 && (
                    <p className="text-[11px] text-[#9A3412] font-mono-tabular font-medium mt-3 pt-2 border-t border-[#FDE68A]">
                      +{activeAlerts.length - 1} outro(s) aviso(s) regional(is) ativo(s)
                    </p>
                  )}
                </>
              ) : (
                <div className="flex items-center justify-center h-full text-xs text-[#436157]">
                  Sem alertas meteorológicos ativos no momento para a região.
                </div>
              )}
            </div>
          </div>

          {/* 5-Day Expandable Rain Forecast */}
          {showWeatherDetails && forecast?.daily && (
            <div className="pt-4 border-t border-[#CBE2DE] grid grid-cols-2 sm:grid-cols-3 md:grid-cols-5 gap-3">
              {forecast.daily.time.map((day, idx) => (
                <div key={day} className="bg-[#F0F9FF] border border-[#BAE6FD] p-3 text-xs">
                  <p className="font-semibold text-[#10241D] font-mono-tabular">
                    {new Date(`${day}T12:00:00`).toLocaleDateString('pt-BR', {
                      weekday: 'short',
                      day: '2-digit',
                      month: '2-digit',
                    })}
                  </p>
                  <p className="text-[#436157] mt-0.5 truncate">
                    {describeWeatherCode(forecast.daily!.weather_code[idx])}
                  </p>
                  <p className="font-mono-tabular font-semibold text-[#10241D] mt-1.5">
                    {Math.round(forecast.daily!.temperature_2m_min[idx])}° /{' '}
                    {Math.round(forecast.daily!.temperature_2m_max[idx])}°C
                  </p>
                  <p className="font-mono-tabular text-[#15803D] font-medium mt-0.5">
                    Chuva: {forecast.daily!.precipitation_sum[idx].toFixed(1)} mm (
                    {forecast.daily!.precipitation_probability_max[idx]}%)
                  </p>
                </div>
              ))}
            </div>
          )}
        </div>
      </div>
    </section>
  );
}
