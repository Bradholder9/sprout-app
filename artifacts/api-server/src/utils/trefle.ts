const TREFLE_BASE = "https://trefle.io/api/v1";
const cache = new Map<string, TrefleData | null>();

export interface TrefleData {
  trefle_id: number;
  scientific_name: string;
  minimum_temperature_degC: number | null;
  minimum_temperature_degF: number | null;
  light_requirement: number | null;
  soil_humidity: number | null;
  drought_tolerance: string | null;
  soil_nutriments: number | null;
  ph_minimum: number | null;
  ph_maximum: number | null;
  growth_rate: string | null;
  growth_habit: string | null;
  average_height_cm: number | null;
  duration: string[] | null;
  edible: boolean;
  edible_part: string[] | null;
  vegetable: boolean;
  spread_cm: number | null;
  planting_days_to_harvest: number | null;
  data_source: string;
  data_confidence: string;
}

export async function getBotanicalFacts(
  scientificName: string | null,
  commonName: string | null
): Promise<TrefleData | null> {
  const apiKey = process.env.trefle_api;
  if (!apiKey) return null;

  const searchTerm = scientificName || commonName;
  if (!searchTerm) return null;

  const cacheKey = `trefle_${searchTerm.toLowerCase().trim()}`;
  if (cache.has(cacheKey)) return cache.get(cacheKey) ?? null;

  try {
    const searchRes = await fetch(
      `${TREFLE_BASE}/plants/search?token=${apiKey}&q=${encodeURIComponent(searchTerm)}&limit=1`
    );
    if (!searchRes.ok) { cache.set(cacheKey, null); return null; }

    const searchData = await searchRes.json() as { data?: Array<{ id: number }> };
    if (!searchData.data || searchData.data.length === 0) { cache.set(cacheKey, null); return null; }

    const plantId = searchData.data[0].id;
    const detailRes = await fetch(`${TREFLE_BASE}/species/${plantId}?token=${apiKey}`);
    if (!detailRes.ok) { cache.set(cacheKey, null); return null; }

    const raw = await detailRes.json() as { data?: Record<string, unknown> };
    const d = raw.data ?? {};

    const growth = (d.growth as Record<string, unknown>) ?? {};
    const specs = (d.specifications as Record<string, unknown>) ?? {};
    const minTemp = (growth.minimum_temperature as Record<string, number> | undefined);
    const avgHeight = (specs.average_height as Record<string, number> | undefined);
    const spread = (growth.spread as Record<string, number> | undefined);
    const ph = (growth.ph as { minimum?: number; maximum?: number } | undefined);

    const botanicalFacts: TrefleData = {
      trefle_id: Number(d.id),
      scientific_name: String(d.scientific_name ?? ""),
      minimum_temperature_degC: minTemp?.deg_c ?? null,
      minimum_temperature_degF: minTemp?.deg_f ?? null,
      light_requirement: (growth.light as number) ?? null,
      soil_humidity: (growth.soil_humidity as number) ?? null,
      drought_tolerance: (specs.drought_tolerance as string) ?? null,
      soil_nutriments: (growth.soil_nutriments as number) ?? null,
      ph_minimum: ph?.minimum ?? null,
      ph_maximum: ph?.maximum ?? null,
      growth_rate: (specs.growth_rate as string) ?? null,
      growth_habit: (specs.growth_habit as string) ?? null,
      average_height_cm: avgHeight?.cm ?? null,
      duration: (d.duration as string[]) ?? null,
      edible: Boolean(d.edible),
      edible_part: (d.edible_part as string[]) ?? null,
      vegetable: Boolean(d.vegetable),
      spread_cm: spread?.cm ?? null,
      planting_days_to_harvest: (growth.days_to_harvest as number) ?? null,
      data_source: "Trefle Botanical Database",
      data_confidence: "species_level",
    };

    cache.set(cacheKey, botanicalFacts);
    return botanicalFacts;
  } catch {
    cache.set(cacheKey, null);
    return null;
  }
}
