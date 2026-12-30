import { HEIGHT, WIDTH } from './mapData.ts';

export const EXODUS_GEO_BOUNDS = {
  minLat: 27.6,
  maxLat: 32.4,
  minLng: 30.6,
  maxLng: 36.2,
};

export type KnowledgeKind = 'city' | 'mountain' | 'river' | 'oasis' | 'sea' | 'landmark';

export type KnowledgePoint = {
  name: string;
  en: string;
  lat: number;
  lng: number;
  x: number;
  y: number;
  history: string;
  verseRefs: string[];
  kind: KnowledgeKind;
  tier: 1 | 2 | 3;
};

export type KnowledgeCluster = {
  id: string;
  x: number;
  y: number;
  primary: KnowledgePoint;
  items: KnowledgePoint[];
  isJerusalemHub: boolean;
  tier: 1 | 2 | 3;
};

export type KnowledgeDataset = {
  clusters: KnowledgeCluster[];
  jerusalemInset: KnowledgePoint[];
  missingStations: string[];
};

type RankingConfig = {
  pinnedTier1?: string[];
  stationAliases?: Record<string, string | null>;
};

export function projectLatLngToGrid(lat: number, lng: number): { x: number; y: number } | null {
  if (!Number.isFinite(lat) || !Number.isFinite(lng)) return null;
  const { minLat, maxLat, minLng, maxLng } = EXODUS_GEO_BOUNDS;
  if (lat < minLat || lat > maxLat || lng < minLng || lng > maxLng) return null;
  const x = Math.round(((lng - minLng) / (maxLng - minLng)) * (WIDTH - 1));
  const y = Math.round(((maxLat - lat) / (maxLat - minLat)) * (HEIGHT - 1));
  if (x < 0 || x >= WIDTH || y < 0 || y >= HEIGHT) return null;
  return { x, y };
}

function parseCsvRows(text: string): string[][] {
  const rows: string[][] = [];
  let row: string[] = [];
  let cell = '';
  let inQuotes = false;
  for (let i = 0; i < text.length; i++) {
    const ch = text[i];
    if (inQuotes) {
      if (ch === '"' && text[i + 1] === '"') {
        cell += '"';
        i++;
      } else if (ch === '"') {
        inQuotes = false;
      } else {
        cell += ch;
      }
    } else if (ch === '"') {
      inQuotes = true;
    } else if (ch === ',') {
      row.push(cell);
      cell = '';
    } else if (ch === '\n' || ch === '\r') {
      if (ch === '\r' && text[i + 1] === '\n') i++;
      row.push(cell);
      rows.push(row);
      row = [];
      cell = '';
    } else {
      cell += ch;
    }
  }
  if (cell.length > 0 || row.length > 0) {
    row.push(cell);
    rows.push(row);
  }
  return rows;
}

function classifyKind(name: string, en: string): KnowledgeKind {
  const text = `${name} ${en}`.toLowerCase();
  if (text.includes('山') || text.includes('mount') || text.includes('hill')) return 'mountain';
  if (text.includes('河') || text.includes('river') || text.includes('brook')) return 'river';
  if (text.includes('海') || text.includes('sea') || text.includes('gulf')) return 'sea';
  if (text.includes('以琳') || text.includes('瑪拉') || text.includes('泉') || text.includes('井')) {
    return 'oasis';
  }
  if (text.includes('曠野') || text.includes('wilderness') || text.includes('desert')) {
    return 'landmark';
  }
  return 'city';
}

function isJerusalemArea(lat: number, lng: number): boolean {
  return Math.abs(lat - 31.7767) <= 0.12 && Math.abs(lng - 35.2342) <= 0.12;
}

export function visibleClustersForZoom(
  clusters: KnowledgeCluster[],
  zoom: number
): KnowledgeCluster[] {
  if (zoom < 0.85) {
    return clusters.filter((c) => c.tier === 1 || c.isJerusalemHub);
  }
  if (zoom < 1.25) {
    return clusters.filter((c) => c.tier <= 2 || c.isJerusalemHub);
  }
  return clusters;
}

export async function loadKnowledgePoints(): Promise<KnowledgeDataset> {
  const [locRes, rankRes] = await Promise.all([
    fetch('./data/locations.csv'),
    fetch('./data/knowledge-ranking.json').catch(() => null),
  ]);
  if (!locRes.ok) {
    throw new Error(`無法載入 locations.csv (${locRes.status})`);
  }
  const csvText = await locRes.text();
  const ranking: RankingConfig =
    rankRes && rankRes.ok ? ((await rankRes.json()) as RankingConfig) : {};
  const pinnedSet = new Set(ranking.pinnedTier1 ?? []);
  const rows = parseCsvRows(csvText);
  if (rows.length < 2) {
    return { clusters: [], jerusalemInset: [], missingStations: [] };
  }
  const header = rows[0];
  const idx = (col: string) => header.indexOf(col);
  const nameIdx = idx('name');
  const enIdx = idx('en');
  const latIdx = idx('lat');
  const lngIdx = idx('lng');
  const histIdx = idx('history');
  const verseIdx = idx('verse_ref');

  const points: KnowledgePoint[] = [];
  const jerusalemInset: KnowledgePoint[] = [];
  const nameSet = new Set<string>();

  for (let i = 1; i < rows.length; i++) {
    const r = rows[i];
    const name = (r[nameIdx] ?? '').trim();
    if (!name) continue;
    nameSet.add(name);
    const lat = Number.parseFloat(r[latIdx] ?? '');
    const lng = Number.parseFloat(r[lngIdx] ?? '');
    const projected = projectLatLngToGrid(lat, lng);
    if (!projected) continue;

    const en = (r[enIdx] ?? '').trim() || '資料待補';
    const history = (r[histIdx] ?? '').trim() || '資料待補';
    const rawRefs = (r[verseIdx] ?? '').trim();
    const verseRefs = rawRefs
      ? rawRefs
          .split(/[;|]/)
          .map((s) => s.trim())
          .filter(Boolean)
      : [];
    const tier: 1 | 2 | 3 =
      pinnedSet.has(name) || verseRefs.length >= 3
        ? 1
        : verseRefs.length >= 1
          ? 2
          : 3;

    const pt: KnowledgePoint = {
      name,
      en,
      lat,
      lng,
      x: projected.x,
      y: projected.y,
      history,
      verseRefs,
      kind: classifyKind(name, en),
      tier,
    };

    if (isJerusalemArea(lat, lng)) {
      jerusalemInset.push(pt);
    } else {
      points.push(pt);
    }
  }

  const byTile = new Map<string, KnowledgePoint[]>();
  for (const pt of points) {
    const k = `${pt.x},${pt.y}`;
    const list = byTile.get(k);
    if (list) list.push(pt);
    else byTile.set(k, [pt]);
  }

  const clusters: KnowledgeCluster[] = [];
  for (const [k, items] of byTile.entries()) {
    items.sort((a, b) => a.tier - b.tier || b.verseRefs.length - a.verseRefs.length);
    const primary = items[0];
    clusters.push({
      id: `kp-${k}`,
      x: primary.x,
      y: primary.y,
      primary,
      items,
      isJerusalemHub: false,
      tier: primary.tier,
    });
  }

  if (jerusalemInset.length > 0) {
    jerusalemInset.sort(
      (a, b) =>
        (a.name === '耶路撒冷' ? -1 : b.name === '耶路撒冷' ? 1 : 0) ||
        a.tier - b.tier ||
        b.verseRefs.length - a.verseRefs.length
    );
    const hub = jerusalemInset[0];
    clusters.push({
      id: 'kp-jerusalem-hub',
      x: hub.x,
      y: hub.y,
      primary: hub,
      items: jerusalemInset,
      isJerusalemHub: true,
      tier: 1,
    });
  }

  const missingStations: string[] = [];
  for (const [station, mapped] of Object.entries(ranking.stationAliases ?? {})) {
    if (!mapped || !nameSet.has(mapped)) {
      missingStations.push(station);
    }
  }

  return { clusters, jerusalemInset, missingStations };
}
