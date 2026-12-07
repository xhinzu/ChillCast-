import type { RadioBrowserStation, RadioCountry } from './directory';

export interface SelectedPlace {
  kind: 'country' | 'state' | 'point' | 'world';
  label: string;
  countryCode?: string;
  countryName?: string;
  state?: string;
  lat?: number;
  lon?: number;
  radiusKm?: 25 | 100 | 300;
}

export interface CountryCentroid {
  code: string;
  numericId: string;
  name: string;
  lat: number;
  lon: number;
}

export interface CityEntry {
  name: string;
  countryCode: string;
  lat: number;
  lon: number;
}

export interface GlobeClusterPoint {
  id: string;
  lat: number;
  lon: number;
  count: number;
  label: string;
  countryCode?: string;
  isCentroidFallback?: boolean;
}

export const COUNTRY_CENTROIDS: CountryCentroid[] = [
  { code: 'US', numericId: '840', name: 'United States', lat: 39.8283, lon: -98.5795 },
  { code: 'CA', numericId: '124', name: 'Canada', lat: 56.1304, lon: -106.3468 },
  { code: 'MX', numericId: '484', name: 'Mexico', lat: 23.6345, lon: -102.5528 },
  { code: 'BR', numericId: '076', name: 'Brazil', lat: -14.235, lon: -51.9253 },
  { code: 'AR', numericId: '032', name: 'Argentina', lat: -38.4161, lon: -63.6167 },
  { code: 'CO', numericId: '170', name: 'Colombia', lat: 4.5709, lon: -74.2973 },
  { code: 'CL', numericId: '152', name: 'Chile', lat: -35.6751, lon: -71.543 },
  { code: 'PE', numericId: '604', name: 'Peru', lat: -9.19, lon: -75.0152 },
  { code: 'VE', numericId: '862', name: 'Venezuela', lat: 6.4238, lon: -66.5897 },
  { code: 'EC', numericId: '218', name: 'Ecuador', lat: -1.8312, lon: -78.1834 },
  { code: 'GB', numericId: '826', name: 'United Kingdom', lat: 55.3781, lon: -3.436 },
  { code: 'IE', numericId: '372', name: 'Ireland', lat: 53.1424, lon: -7.6921 },
  { code: 'FR', numericId: '250', name: 'France', lat: 46.2276, lon: 2.2137 },
  { code: 'DE', numericId: '276', name: 'Germany', lat: 51.1657, lon: 10.4515 },
  { code: 'ES', numericId: '724', name: 'Spain', lat: 40.4637, lon: -3.7492 },
  { code: 'PT', numericId: '620', name: 'Portugal', lat: 39.3999, lon: -8.2245 },
  { code: 'IT', numericId: '380', name: 'Italy', lat: 41.8719, lon: 12.5674 },
  { code: 'NL', numericId: '528', name: 'Netherlands', lat: 52.1326, lon: 5.2913 },
  { code: 'BE', numericId: '056', name: 'Belgium', lat: 50.5039, lon: 4.4699 },
  { code: 'CH', numericId: '756', name: 'Switzerland', lat: 46.8182, lon: 8.2275 },
  { code: 'AT', numericId: '040', name: 'Austria', lat: 47.5162, lon: 14.5501 },
  { code: 'SE', numericId: '752', name: 'Sweden', lat: 60.1282, lon: 18.6435 },
  { code: 'NO', numericId: '578', name: 'Norway', lat: 60.472, lon: 8.4689 },
  { code: 'FI', numericId: '246', name: 'Finland', lat: 61.9241, lon: 25.7482 },
  { code: 'DK', numericId: '208', name: 'Denmark', lat: 56.2639, lon: 9.5018 },
  { code: 'PL', numericId: '616', name: 'Poland', lat: 51.9194, lon: 19.1451 },
  { code: 'CZ', numericId: '203', name: 'Czechia', lat: 49.8175, lon: 15.473 },
  { code: 'HU', numericId: '348', name: 'Hungary', lat: 47.1625, lon: 19.5033 },
  { code: 'RO', numericId: '642', name: 'Romania', lat: 45.9432, lon: 24.9668 },
  { code: 'GR', numericId: '300', name: 'Greece', lat: 39.0742, lon: 21.8243 },
  { code: 'TR', numericId: '792', name: 'Turkey', lat: 38.9637, lon: 35.2433 },
  { code: 'UA', numericId: '804', name: 'Ukraine', lat: 48.3794, lon: 31.1656 },
  { code: 'RU', numericId: '643', name: 'Russia', lat: 61.524, lon: 105.3188 },
  { code: 'IN', numericId: '356', name: 'India', lat: 20.5937, lon: 78.9629 },
  { code: 'PK', numericId: '586', name: 'Pakistan', lat: 30.3753, lon: 69.3451 },
  { code: 'BD', numericId: '050', name: 'Bangladesh', lat: 23.685, lon: 90.3563 },
  { code: 'LK', numericId: '144', name: 'Sri Lanka', lat: 7.8731, lon: 80.7718 },
  { code: 'JP', numericId: '392', name: 'Japan', lat: 36.2048, lon: 138.2529 },
  { code: 'KR', numericId: '410', name: 'South Korea', lat: 35.9078, lon: 127.7669 },
  { code: 'CN', numericId: '156', name: 'China', lat: 35.8617, lon: 104.1954 },
  { code: 'TW', numericId: '158', name: 'Taiwan', lat: 23.6978, lon: 120.9605 },
  { code: 'TH', numericId: '764', name: 'Thailand', lat: 15.87, lon: 100.9925 },
  { code: 'VN', numericId: '704', name: 'Vietnam', lat: 14.0583, lon: 108.2772 },
  { code: 'PH', numericId: '608', name: 'Philippines', lat: 12.8797, lon: 121.774 },
  { code: 'ID', numericId: '360', name: 'Indonesia', lat: -0.7893, lon: 113.9213 },
  { code: 'MY', numericId: '458', name: 'Malaysia', lat: 4.2105, lon: 101.9758 },
  { code: 'SG', numericId: '702', name: 'Singapore', lat: 1.3521, lon: 103.8198 },
  { code: 'AU', numericId: '036', name: 'Australia', lat: -25.2744, lon: 133.7751 },
  { code: 'NZ', numericId: '554', name: 'New Zealand', lat: -40.9006, lon: 174.886 },
  { code: 'ZA', numericId: '710', name: 'South Africa', lat: -30.5595, lon: 22.9375 },
  { code: 'NG', numericId: '566', name: 'Nigeria', lat: 9.082, lon: 8.6753 },
  { code: 'KE', numericId: '404', name: 'Kenya', lat: -0.0236, lon: 37.9062 },
  { code: 'EG', numericId: '818', name: 'Egypt', lat: 26.8206, lon: 30.8025 },
  { code: 'MA', numericId: '504', name: 'Morocco', lat: 31.7917, lon: -7.0926 },
  { code: 'AE', numericId: '784', name: 'United Arab Emirates', lat: 23.4241, lon: 53.8478 },
  { code: 'SA', numericId: '682', name: 'Saudi Arabia', lat: 23.8859, lon: 45.0792 },
  { code: 'IL', numericId: '376', name: 'Israel', lat: 31.0461, lon: 34.8516 },
  { code: 'JM', numericId: '388', name: 'Jamaica', lat: 18.1096, lon: -77.2975 },
  { code: 'CU', numericId: '192', name: 'Cuba', lat: 21.5218, lon: -77.7812 },
  { code: 'IS', numericId: '352', name: 'Iceland', lat: 64.9631, lon: -19.0208 },
];

const CENTROID_BY_CODE = new Map(COUNTRY_CENTROIDS.map((c) => [c.code, c]));
const CENTROID_BY_NUMERIC = new Map(COUNTRY_CENTROIDS.map((c) => [c.numericId, c]));

export function getCountryCentroid(codeOrNumeric: string): CountryCentroid | undefined {
  const clean = codeOrNumeric.trim().toUpperCase();
  return CENTROID_BY_CODE.get(clean) || CENTROID_BY_NUMERIC.get(clean);
}

export function findCountryByWorldAtlasFeature(
  numericId?: string | number,
  name?: string
): CountryCentroid | undefined {
  if (numericId !== undefined) {
    const padded = String(numericId).padStart(3, '0');
    const byNum = CENTROID_BY_NUMERIC.get(padded) || CENTROID_BY_NUMERIC.get(String(numericId));
    if (byNum) return byNum;
  }
  if (name) {
    const lower = name.trim().toLowerCase();
    return COUNTRY_CENTROIDS.find(
      (c) =>
        c.name.toLowerCase() === lower ||
        (lower === 'united states of america' && c.code === 'US')
    );
  }
  return undefined;
}

export const MAJOR_CITIES: CityEntry[] = [
  { name: 'New York', countryCode: 'US', lat: 40.7128, lon: -74.006 },
  { name: 'Los Angeles', countryCode: 'US', lat: 34.0522, lon: -118.2437 },
  { name: 'Chicago', countryCode: 'US', lat: 41.8781, lon: -87.6298 },
  { name: 'Miami', countryCode: 'US', lat: 25.7617, lon: -80.1918 },
  { name: 'Austin', countryCode: 'US', lat: 30.2672, lon: -97.7431 },
  { name: 'Seattle', countryCode: 'US', lat: 47.6062, lon: -122.3321 },
  { name: 'Toronto', countryCode: 'CA', lat: 43.6532, lon: -79.3832 },
  { name: 'Vancouver', countryCode: 'CA', lat: 49.2827, lon: -123.1207 },
  { name: 'Montreal', countryCode: 'CA', lat: 45.5017, lon: -73.5673 },
  { name: 'Mexico City', countryCode: 'MX', lat: 19.4326, lon: -99.1332 },
  { name: 'Sao Paulo', countryCode: 'BR', lat: -23.5505, lon: -46.6333 },
  { name: 'Rio de Janeiro', countryCode: 'BR', lat: -22.9068, lon: -43.1729 },
  { name: 'Buenos Aires', countryCode: 'AR', lat: -34.6037, lon: -58.3816 },
  { name: 'Bogota', countryCode: 'CO', lat: 4.711, lon: -74.0721 },
  { name: 'Santiago', countryCode: 'CL', lat: -33.4489, lon: -70.6693 },
  { name: 'Lima', countryCode: 'PE', lat: -12.0464, lon: -77.0428 },
  { name: 'London', countryCode: 'GB', lat: 51.5074, lon: -0.1278 },
  { name: 'Manchester', countryCode: 'GB', lat: 53.4808, lon: -2.2426 },
  { name: 'Dublin', countryCode: 'IE', lat: 53.3498, lon: -6.2603 },
  { name: 'Paris', countryCode: 'FR', lat: 48.8566, lon: 2.3522 },
  { name: 'Lyon', countryCode: 'FR', lat: 45.764, lon: 4.8357 },
  { name: 'Berlin', countryCode: 'DE', lat: 52.52, lon: 13.405 },
  { name: 'Munich', countryCode: 'DE', lat: 48.1351, lon: 11.582 },
  { name: 'Hamburg', countryCode: 'DE', lat: 53.5511, lon: 9.9937 },
  { name: 'Madrid', countryCode: 'ES', lat: 40.4168, lon: -3.7038 },
  { name: 'Barcelona', countryCode: 'ES', lat: 41.3874, lon: 2.1686 },
  { name: 'Lisbon', countryCode: 'PT', lat: 38.7223, lon: -9.1393 },
  { name: 'Rome', countryCode: 'IT', lat: 41.9028, lon: 12.4964 },
  { name: 'Milan', countryCode: 'IT', lat: 45.4642, lon: 9.19 },
  { name: 'Amsterdam', countryCode: 'NL', lat: 52.3676, lon: 4.9041 },
  { name: 'Brussels', countryCode: 'BE', lat: 50.8503, lon: 4.3517 },
  { name: 'Zurich', countryCode: 'CH', lat: 47.3769, lon: 8.5417 },
  { name: 'Vienna', countryCode: 'AT', lat: 48.2082, lon: 16.3738 },
  { name: 'Stockholm', countryCode: 'SE', lat: 59.3293, lon: 18.0686 },
  { name: 'Oslo', countryCode: 'NO', lat: 59.9139, lon: 10.7522 },
  { name: 'Helsinki', countryCode: 'FI', lat: 60.1699, lon: 24.9384 },
  { name: 'Copenhagen', countryCode: 'DK', lat: 55.6761, lon: 12.5683 },
  { name: 'Warsaw', countryCode: 'PL', lat: 52.2297, lon: 21.0122 },
  { name: 'Prague', countryCode: 'CZ', lat: 50.0755, lon: 14.4378 },
  { name: 'Athens', countryCode: 'GR', lat: 37.9838, lon: 23.7275 },
  { name: 'Istanbul', countryCode: 'TR', lat: 41.0082, lon: 28.9784 },
  { name: 'Kyiv', countryCode: 'UA', lat: 50.4501, lon: 30.5234 },
  { name: 'Moscow', countryCode: 'RU', lat: 55.7558, lon: 37.6173 },
  { name: 'Mumbai', countryCode: 'IN', lat: 19.076, lon: 72.8777 },
  { name: 'Delhi', countryCode: 'IN', lat: 28.7041, lon: 77.1025 },
  { name: 'Bengaluru', countryCode: 'IN', lat: 12.9716, lon: 77.5946 },
  { name: 'Kochi', countryCode: 'IN', lat: 9.9312, lon: 76.2673 },
  { name: 'Chennai', countryCode: 'IN', lat: 13.0827, lon: 80.2707 },
  { name: 'Hyderabad', countryCode: 'IN', lat: 17.385, lon: 78.4867 },
  { name: 'Kolkata', countryCode: 'IN', lat: 22.5726, lon: 88.3639 },
  { name: 'Tokyo', countryCode: 'JP', lat: 35.6762, lon: 139.6503 },
  { name: 'Osaka', countryCode: 'JP', lat: 34.6937, lon: 135.5023 },
  { name: 'Seoul', countryCode: 'KR', lat: 37.5665, lon: 126.978 },
  { name: 'Busan', countryCode: 'KR', lat: 35.1796, lon: 129.0756 },
  { name: 'Taipei', countryCode: 'TW', lat: 25.033, lon: 121.5654 },
  { name: 'Bangkok', countryCode: 'TH', lat: 13.7563, lon: 100.5018 },
  { name: 'Singapore', countryCode: 'SG', lat: 1.3521, lon: 103.8198 },
  { name: 'Jakarta', countryCode: 'ID', lat: -6.2088, lon: 106.8456 },
  { name: 'Manila', countryCode: 'PH', lat: 14.5995, lon: 120.9842 },
  { name: 'Kuala Lumpur', countryCode: 'MY', lat: 3.139, lon: 101.6869 },
  { name: 'Sydney', countryCode: 'AU', lat: -33.8688, lon: 151.2093 },
  { name: 'Melbourne', countryCode: 'AU', lat: -37.8136, lon: 144.9631 },
  { name: 'Auckland', countryCode: 'NZ', lat: -36.8485, lon: 174.7633 },
  { name: 'Johannesburg', countryCode: 'ZA', lat: -26.2041, lon: 28.0473 },
  { name: 'Cape Town', countryCode: 'ZA', lat: -33.9249, lon: 18.4241 },
  { name: 'Lagos', countryCode: 'NG', lat: 6.5244, lon: 3.3792 },
  { name: 'Nairobi', countryCode: 'KE', lat: -1.2921, lon: 36.8219 },
  { name: 'Cairo', countryCode: 'EG', lat: 30.0444, lon: 31.2357 },
  { name: 'Dubai', countryCode: 'AE', lat: 25.2048, lon: 55.2708 },
  { name: 'Kingston', countryCode: 'JM', lat: 17.9712, lon: -76.7936 },
  { name: 'Reykjavik', countryCode: 'IS', lat: 64.1466, lon: -21.9426 },
];

export function latLonToVector3(
  lat: number,
  lon: number,
  radius = 1.5
): [number, number, number] {
  const phi = (90 - lat) * (Math.PI / 180);
  const theta = (lon + 180) * (Math.PI / 180);
  const x = -radius * Math.sin(phi) * Math.cos(theta);
  const y = radius * Math.cos(phi);
  const z = radius * Math.sin(phi) * Math.sin(theta);
  return [x, y, z];
}

export function vector3ToLatLon(x: number, y: number, z: number): { lat: number; lon: number } {
  const r = Math.sqrt(x * x + y * y + z * z) || 1;
  const lat = 90 - Math.acos(Math.max(-1, Math.min(1, y / r))) * (180 / Math.PI);
  const theta = Math.atan2(z, -x);
  let lon = theta * (180 / Math.PI) - 180;
  if (lon < -180) lon += 360;
  if (lon > 180) lon -= 360;
  return { lat, lon };
}

export function aggregateGlobePoints(
  stations: RadioBrowserStation[],
  countries: RadioCountry[],
  zoomDistance: number
): GlobeClusterPoint[] {
  // Far zoom: aggregate by country from cached country counts + centroids
  if (zoomDistance > 3.5) {
    const out: GlobeClusterPoint[] = [];
    for (const c of countries) {
      const centroid = getCountryCentroid(c.iso_3166_1);
      if (!centroid || c.stationcount <= 0) continue;
      out.push({
        id: `country-${centroid.code}`,
        lat: centroid.lat,
        lon: centroid.lon,
        count: c.stationcount,
        label: centroid.name,
        countryCode: centroid.code,
      });
    }
    // If countries list hasn't loaded yet, fall back to centroids with station markers
    if (out.length === 0) {
      for (const c of COUNTRY_CENTROIDS.slice(0, 30)) {
        out.push({
          id: `country-${c.code}`,
          lat: c.lat,
          lon: c.lon,
          count: 1,
          label: c.name,
          countryCode: c.code,
        });
      }
    }
    return out;
  }

  // Close zoom: aggregate stations into ~1-degree grid cells
  const grid = new Map<string, GlobeClusterPoint>();
  for (const st of stations) {
    let lat = st.lat;
    let lon = st.lon;
    let isFallback = false;
    if (lat === null || lon === null) {
      const centroid = getCountryCentroid(st.countryCode);
      if (!centroid) continue;
      lat = centroid.lat;
      lon = centroid.lon;
      isFallback = true;
    }
    const gLat = Math.round(lat);
    const gLon = Math.round(lon);
    const key = `${gLat}:${gLon}`;
    const existing = grid.get(key);
    if (existing) {
      existing.count += 1;
    } else {
      grid.set(key, {
        id: `grid-${key}`,
        lat: gLat,
        lon: gLon,
        count: 1,
        label: st.state || st.name,
        countryCode: st.countryCode,
        isCentroidFallback: isFallback,
      });
    }
  }
  return Array.from(grid.values());
}

const RECENT_PLACES_KEY = 'myujiku_radio_recent_places_v1';
const FAVORITE_PLACES_KEY = 'myujiku_radio_fav_places_v1';

export function placeKey(p: SelectedPlace): string {
  if (p.kind === 'world') return 'world';
  if (p.kind === 'country') return `country:${p.countryCode || p.label}`;
  if (p.kind === 'state') return `state:${p.countryCode || ''}:${p.state || p.label}`;
  return `point:${(p.lat ?? 0).toFixed(2)}:${(p.lon ?? 0).toFixed(2)}`;
}

export function loadRecentPlaces(): SelectedPlace[] {
  if (typeof window === 'undefined') return [];
  try {
    const raw = localStorage.getItem(RECENT_PLACES_KEY);
    return raw ? JSON.parse(raw) : [];
  } catch {
    return [];
  }
}

export function pushRecentPlace(place: SelectedPlace): SelectedPlace[] {
  const key = placeKey(place);
  const next = [place, ...loadRecentPlaces().filter((p) => placeKey(p) !== key)].slice(0, 8);
  if (typeof window !== 'undefined') {
    try {
      localStorage.setItem(RECENT_PLACES_KEY, JSON.stringify(next));
    } catch {}
  }
  return next;
}

export function loadFavoritePlaces(): SelectedPlace[] {
  if (typeof window === 'undefined') return [];
  try {
    const raw = localStorage.getItem(FAVORITE_PLACES_KEY);
    return raw ? JSON.parse(raw) : [];
  } catch {
    return [];
  }
}

export function toggleFavoritePlace(place: SelectedPlace): SelectedPlace[] {
  const key = placeKey(place);
  const current = loadFavoritePlaces();
  const exists = current.some((p) => placeKey(p) === key);
  const next = exists
    ? current.filter((p) => placeKey(p) !== key)
    : [place, ...current].slice(0, 20);
  if (typeof window !== 'undefined') {
    try {
      localStorage.setItem(FAVORITE_PLACES_KEY, JSON.stringify(next));
    } catch {}
  }
  return next;
}

export function clearPlacesStorage(): void {
  if (typeof window === 'undefined') return;
  try {
    localStorage.removeItem(RECENT_PLACES_KEY);
    localStorage.removeItem(FAVORITE_PLACES_KEY);
  } catch {}
}

