import crypto from 'crypto';
import express from 'express';
import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';
import dotenv from 'dotenv';

dotenv.config();

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const uploadsDir = path.resolve(__dirname, 'public/assets/uploads');
const firebaseConfigPath = path.resolve(__dirname, 'firebase-applet-config.json');

function getFirebaseWebApiKey(): string {
  try {
    const raw = fs.readFileSync(firebaseConfigPath, 'utf-8');
    const parsed = JSON.parse(raw) as { apiKey?: string };
    return typeof parsed.apiKey === 'string' ? parsed.apiKey : '';
  } catch {
    return '';
  }
}

const PORT = 3000;

interface CacheEntry<T> {
  data: T;
  expiresAt: number;
}

const weatherCache = new Map<string, CacheEntry<unknown>>();
let federalCache: CacheEntry<unknown> | null = null;

async function fetchWithTimeout(url: string, options: RequestInit = {}, timeoutMs = 6500): Promise<Response> {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);
  try {
    return await fetch(url, { ...options, signal: controller.signal });
  } finally {
    clearTimeout(timer);
  }
}

async function startServer() {
  const app = express();
  app.use(express.json({ limit: '1mb' }));

  // Serve user-uploaded visual editor images in both dev and production
  fs.mkdirSync(uploadsDir, { recursive: true });
  app.use('/assets/uploads', express.static(uploadsDir));

  // Authenticated Image Upload for Visual Page Builder (Admin / Gestor)
  app.post('/api/media/upload', express.json({ limit: '6mb' }), async (req, res) => {
    try {
      const authHeader = req.headers.authorization || '';
      const idToken = authHeader.startsWith('Bearer ') ? authHeader.slice(7).trim() : '';
      if (!idToken) {
        res.status(401).json({ error: 'Autenticação necessária para enviar imagens.' });
        return;
      }

      const apiKey = getFirebaseWebApiKey();
      if (!apiKey) {
        res.status(500).json({ error: 'Configuração de autenticação indisponível no servidor.' });
        return;
      }

      const verifyRes = await fetchWithTimeout(
        `https://identitytoolkit.googleapis.com/v1/accounts:lookup?key=${encodeURIComponent(apiKey)}`,
        {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ idToken }),
        }
      );

      if (!verifyRes.ok) {
        res.status(401).json({ error: 'Sessão inválida ou expirada. Faça login novamente.' });
        return;
      }

      const verifyData = (await verifyRes.json()) as {
        users?: Array<{ email?: string; emailVerified?: boolean }>;
      };
      const verifiedUser = verifyData.users?.[0];
      if (!verifiedUser?.email || verifiedUser.emailVerified !== true) {
        res.status(403).json({ error: 'Conta sem e-mail verificado não autorizada para envio.' });
        return;
      }

      const dataUrl = typeof req.body?.dataUrl === 'string' ? req.body.dataUrl : '';
      const match = dataUrl.match(/^data:(image\/(?:jpeg|jpg|png|webp));base64,([A-Za-z0-9+/=]+)$/);
      if (!match) {
        res.status(400).json({ error: 'Formato inválido. Envie JPG, PNG ou WEBP.' });
        return;
      }

      const mime = match[1];
      const buffer = Buffer.from(match[2], 'base64');
      if (buffer.length === 0 || buffer.length > 4 * 1024 * 1024) {
        res.status(400).json({ error: 'A imagem deve ter no máximo 4 MB.' });
        return;
      }

      const ext = mime === 'image/png' ? 'png' : mime === 'image/webp' ? 'webp' : 'jpg';
      const filename = `img-${Date.now()}-${crypto.randomBytes(4).toString('hex')}.${ext}`;
      const targetPath = path.join(uploadsDir, filename);

      fs.mkdirSync(uploadsDir, { recursive: true });
      fs.writeFileSync(targetPath, buffer);

      res.json({ url: `/assets/uploads/${filename}` });
    } catch (error) {
      res.status(500).json({
        error: 'Não foi possível salvar a imagem enviada.',
        detail: error instanceof Error ? error.message : 'Erro interno',
      });
    }
  });

  // Health check
  app.get('/api/health', (_req, res) => {
    res.json({ ok: true, timestamp: new Date().toISOString() });
  });

  // Real-time weather & rain forecast via Open-Meteo API
  app.get('/api/weather', async (req, res) => {
    const lat = Number(req.query.lat ?? -27.4986);
    const lng = Number(req.query.lng ?? -54.1011);
    const name = String(req.query.name ?? 'Crissiumal');

    if (Number.isNaN(lat) || Number.isNaN(lng) || lat < -90 || lat > 90 || lng < -180 || lng > 180) {
      res.status(400).json({ error: 'Coordenadas inválidas para previsão do tempo.' });
      return;
    }

    const cacheKey = `${lat.toFixed(3)},${lng.toFixed(3)}`;
    const cached = weatherCache.get(cacheKey);
    if (cached && cached.expiresAt > Date.now()) {
      res.json(cached.data);
      return;
    }

    try {
      const url = new URL('https://api.open-meteo.com/v1/forecast');
      url.searchParams.set('latitude', String(lat));
      url.searchParams.set('longitude', String(lng));
      url.searchParams.set(
        'current',
        'temperature_2m,relative_humidity_2m,precipitation,rain,weather_code,wind_speed_10m'
      );
      url.searchParams.set('hourly', 'temperature_2m,precipitation_probability,precipitation');
      url.searchParams.set(
        'daily',
        'weather_code,temperature_2m_max,temperature_2m_min,precipitation_sum,precipitation_probability_max'
      );
      url.searchParams.set('timezone', 'America/Sao_Paulo');
      url.searchParams.set('forecast_days', '5');

      const response = await fetchWithTimeout(url.toString(), {
        headers: { Accept: 'application/json' },
      });

      if (!response.ok) {
        throw new Error(`Open-Meteo status ${response.status}`);
      }

      const raw = await response.json();
      const payload = {
        municipality: name,
        source: 'Open-Meteo (Tempo Real)',
        fetchedAt: new Date().toISOString(),
        current: raw.current ?? null,
        hourly: {
          time: (raw.hourly?.time ?? []).slice(0, 12),
          temperature_2m: (raw.hourly?.temperature_2m ?? []).slice(0, 12),
          precipitation_probability: (raw.hourly?.precipitation_probability ?? []).slice(0, 12),
          precipitation: (raw.hourly?.precipitation ?? []).slice(0, 12),
        },
        daily: raw.daily ?? null,
      };

      weatherCache.set(cacheKey, {
        data: payload,
        expiresAt: Date.now() + 10 * 60 * 1000,
      });

      res.json(payload);
    } catch (error) {
      res.status(502).json({
        error: 'Não foi possível consultar a previsão meteorológica em tempo real no momento.',
        detail: error instanceof Error ? error.message : 'Erro desconhecido',
      });
    }
  });

  // Real-time Federal Government Open Data Integration (Senado, Câmara, IBGE, Portal da Transparência)
  app.get('/api/transparency/federal', async (_req, res) => {
    if (federalCache && federalCache.expiresAt > Date.now()) {
      res.json(federalCache.data);
      return;
    }

    const ibgeCodes = '4306007|4321907|4309605|4321477|4309704|4302204';

    const [camaraRes, senadoRes, ibgeRes] = await Promise.allSettled([
      fetchWithTimeout(
        'https://dadosabertos.camara.leg.br/api/v2/proposicoes?siglaTipo=PL&ano=2025&ordem=DESC&ordenarPor=id&itens=6',
        { headers: { Accept: 'application/json' } }
      ),
      fetchWithTimeout(
        'https://legis.senado.leg.br/dadosabertos/materia/pesquisa/lista?sigla=PL&ano=2025',
        { headers: { Accept: 'application/json' } }
      ),
      fetchWithTimeout(
        `https://servicodados.ibge.gov.br/api/v1/localidades/municipios/${ibgeCodes}`,
        { headers: { Accept: 'application/json' } }
      ),
    ]);

    let camaraBills: Array<{
      id: number;
      siglaTipo: string;
      numero: number;
      ano: number;
      ementa: string;
      uri: string;
    }> = [];
    let camaraStatus = 'indisponivel';

    if (camaraRes.status === 'fulfilled' && camaraRes.value.ok) {
      try {
        const json = await camaraRes.value.json();
        camaraBills = Array.isArray(json?.dados)
          ? json.dados.slice(0, 6).map((item: any) => ({
              id: Number(item.id),
              siglaTipo: String(item.siglaTipo ?? 'PL'),
              numero: Number(item.numero ?? 0),
              ano: Number(item.ano ?? 2025),
              ementa: String(item.ementa ?? ''),
              uri: String(item.uri ?? ''),
            }))
          : [];
        camaraStatus = 'conectado';
      } catch {
        camaraStatus = 'erro_parse';
      }
    }

    let senadoMaterias: Array<{
      codigo: string;
      identificacao: string;
      ementa: string;
      data: string;
    }> = [];
    let senadoStatus = 'indisponivel';

    if (senadoRes.status === 'fulfilled' && senadoRes.value.ok) {
      try {
        const json = await senadoRes.value.json();
        const materias =
          json?.PesquisaBasicaMateria?.Materias?.Materia ??
          json?.ListaMaterias?.Materias?.Materia ??
          [];
        const arr = Array.isArray(materias) ? materias : [materias].filter(Boolean);
        senadoMaterias = arr.slice(0, 6).map((m: any) => ({
          codigo: String(m.Codigo ?? m.CodigoMateria ?? ''),
          identificacao: String(
            m.DescricaoIdentificacao ??
              `${m.Sigla ?? 'PL'} ${m.Numero ?? ''}/${m.Ano ?? ''}`.trim()
          ),
          ementa: String(m.Ementa ?? m.EmentaMateria ?? 'Matéria legislativa federal'),
          data: String(m.DataApresentacao ?? m.Data ?? ''),
        }));
        senadoStatus = senadoMaterias.length > 0 ? 'conectado' : 'sem_registros';
      } catch {
        senadoStatus = 'erro_parse';
      }
    }

    let ibgeMunicipalities: Array<{
      id: number;
      nome: string;
      microrregiao: string;
      mesorregiao: string;
      uf: string;
    }> = [];
    let ibgeStatus = 'indisponivel';

    if (ibgeRes.status === 'fulfilled' && ibgeRes.value.ok) {
      try {
        const json = await ibgeRes.value.json();
        const arr = Array.isArray(json) ? json : [json].filter(Boolean);
        ibgeMunicipalities = arr.map((m: any) => ({
          id: Number(m.id),
          nome: String(m.nome ?? ''),
          microrregiao: String(m.microrregiao?.nome ?? 'Três Passos'),
          mesorregiao: String(m.microrregiao?.mesorregiao?.nome ?? 'Noroeste Rio-grandense'),
          uf: String(m.microrregiao?.mesorregiao?.UF?.sigla ?? 'RS'),
        }));
        ibgeStatus = 'conectado';
      } catch {
        ibgeStatus = 'erro_parse';
      }
    }

    let portalTransparenciaStatus = 'chave_nao_configurada';
    let portalEmendas: Array<{
      codigoEmenda: string;
      ano: number;
      autor: string;
      funcao: string;
      valorEmpenhado: string;
      valorPago: string;
    }> = [];

    const transparenciaKey = process.env.TRANSPARENCIA_API_KEY?.trim();
    if (transparenciaKey) {
      try {
        const tRes = await fetchWithTimeout(
          'https://api.portaldatransparencia.gov.br/api-de-dados/emendas?ano=2025&pagina=1',
          {
            headers: {
              Accept: 'application/json',
              'chave-api-dados': transparenciaKey,
            },
          }
        );
        if (tRes.ok) {
          const tJson = await tRes.json();
          portalEmendas = Array.isArray(tJson)
            ? tJson.slice(0, 5).map((e: any) => ({
                codigoEmenda: String(e.codigoEmenda ?? ''),
                ano: Number(e.ano ?? 2025),
                autor: String(e.nomeAutor ?? e.autor ?? ''),
                funcao: String(e.funcao ?? ''),
                valorEmpenhado: String(e.valorEmpenhado ?? '0'),
                valorPago: String(e.valorPago ?? '0'),
              }))
            : [];
          portalTransparenciaStatus = 'conectado';
        } else {
          portalTransparenciaStatus = `status_${tRes.status}`;
        }
      } catch {
        portalTransparenciaStatus = 'erro_conexao';
      }
    }

    const result = {
      fetchedAt: new Date().toISOString(),
      sources: {
        senadoFederal: { status: senadoStatus, count: senadoMaterias.length },
        camaraDeputados: { status: camaraStatus, count: camaraBills.length },
        ibgeLocalidades: { status: ibgeStatus, count: ibgeMunicipalities.length },
        portalTransparencia: { status: portalTransparenciaStatus, count: portalEmendas.length },
      },
      senadoMaterias,
      camaraBills,
      ibgeMunicipalities,
      portalEmendas,
    };

    federalCache = {
      data: result,
      expiresAt: Date.now() + 15 * 60 * 1000,
    };

    res.json(result);
  });

  if (process.env.NODE_ENV !== 'production') {
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distDir = path.resolve(__dirname, 'dist');
    app.use(express.static(distDir));
    app.get('*', (_req, res) => {
      res.sendFile(path.join(distDir, 'index.html'));
    });
  }

  app.listen(PORT, '0.0.0.0', () => {
    console.log(`Portal Cívico server running on http://0.0.0.0:${PORT}`);
  });
}

startServer().catch((err) => {
  console.error('Failed to start Express server:', err);
  process.exit(1);
});
