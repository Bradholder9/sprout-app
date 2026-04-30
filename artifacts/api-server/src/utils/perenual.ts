const PERENUAL_BASE = "https://perenual.com/api";
const cache = new Map<string, PerenualData | null>();

export interface PerenualData {
  perenual_id: number;
  matched_scientific_name: string | null;
  watering: string | null;
  watering_general_benchmark: { value: string; unit: string } | null;
  sunlight: string[] | null;
  pruning_month: string[] | null;
  pruning_count: { amount: number; interval: string } | null;
  growth_rate: string | null;
  maintenance: string | null;
  flowering_season: string | null;
  harvest_season: string | null;
  harvest_method: string | null;
  hardiness: { min: string; max: string } | null;
  soil: string[] | null;
  ph_minimum: number | null;
  ph_maximum: number | null;
  cycle: string | null;
  pest_susceptibility: string[] | null;
  poisonous_to_humans: boolean;
  poisonous_to_pets: boolean;
  edible_fruit: boolean;
  fruiting_season: string | null;
  indoor: boolean;
  data_source: string;
  data_confidence: string;
}

export async function getPlantCareData(
  scientificName: string | null,
  commonName: string | null
): Promise<PerenualData | null> {
  const apiKey = process.env.perenual_api;
  if (!apiKey) return null;

  const searchTerm = scientificName || commonName;
  if (!searchTerm) return null;

  const cacheKey = searchTerm.toLowerCase().trim();
  if (cache.has(cacheKey)) return cache.get(cacheKey) ?? null;

  try {
    const searchRes = await fetch(
      `${PERENUAL_BASE}/species-list?key=${apiKey}&q=${encodeURIComponent(searchTerm)}&page=1`
    );
    if (!searchRes.ok) { cache.set(cacheKey, null); return null; }

    const searchData = await searchRes.json() as { data?: Array<{ id: number; scientific_name?: string[] }> };
    if (!searchData.data || searchData.data.length === 0) { cache.set(cacheKey, null); return null; }

    const speciesId = searchData.data[0].id;
    const detailRes = await fetch(`${PERENUAL_BASE}/species/details/${speciesId}?key=${apiKey}`);
    if (!detailRes.ok) { cache.set(cacheKey, null); return null; }

    const d = await detailRes.json() as Record<string, unknown>;

    const careData: PerenualData = {
      perenual_id: speciesId,
      matched_scientific_name: (searchData.data[0].scientific_name?.[0]) ?? null,
      watering: (d.watering as string) || null,
      watering_general_benchmark: (d.watering_general_benchmark as { value: string; unit: string }) || null,
      sunlight: (d.sunlight as string[]) || null,
      pruning_month: (d.pruning_month as string[]) || null,
      pruning_count: (d.pruning_count as { amount: number; interval: string }) || null,
      growth_rate: (d.growth_rate as string) || null,
      maintenance: (d.maintenance as string) || null,
      flowering_season: (d.flowering_season as string) || null,
      harvest_season: (d.harvest_season as string) || null,
      harvest_method: (d.harvest_method as string) || null,
      hardiness: (d.hardiness as { min: string; max: string }) || null,
      soil: (d.soil as string[]) || null,
      ph_minimum: ((d.ph as Record<string, number>)?.minimum) ?? null,
      ph_maximum: ((d.ph as Record<string, number>)?.maximum) ?? null,
      cycle: (d.cycle as string) || null,
      pest_susceptibility: (d.pest_susceptibility as string[]) || null,
      poisonous_to_humans: Boolean(d.poisonous_to_humans),
      poisonous_to_pets: Boolean(d.poisonous_to_pets),
      edible_fruit: Boolean(d.edible_fruit),
      fruiting_season: (d.fruiting_season as string) || null,
      indoor: Boolean(d.indoor),
      data_source: "Perenual Plant Database",
      data_confidence: "species_level",
    };

    cache.set(cacheKey, careData);
    return careData;
  } catch {
    cache.set(cacheKey, null);
    return null;
  }
}
