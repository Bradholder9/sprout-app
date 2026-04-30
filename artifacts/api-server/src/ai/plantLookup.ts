import { getPlantCareData, type PerenualData } from "../utils/perenual";
import { getBotanicalFacts, type TrefleData } from "../utils/trefle";

export interface VerifiedPlantData {
  perenual: PerenualData | null;
  trefle: TrefleData | null;
  sources_available: { perenual: boolean; trefle: boolean };
}

export async function gatherVerifiedPlantData(
  scientificName: string | null | undefined,
  commonName: string | null | undefined
): Promise<VerifiedPlantData> {
  // Strip cultivar name before API lookup — neither API handles cultivars
  // "Lavandula angustifolia 'Hidcote Blue'" → "Lavandula angustifolia"
  const cleanScientific = scientificName
    ? scientificName.replace(/['"].*['"]/, "").replace(/\(.*\)/, "").trim()
    : null;

  const [perenualResult, trefleResult] = await Promise.allSettled([
    getPlantCareData(cleanScientific, commonName ?? null),
    getBotanicalFacts(cleanScientific, commonName ?? null),
  ]);

  return {
    perenual: perenualResult.status === "fulfilled" ? perenualResult.value : null,
    trefle: trefleResult.status === "fulfilled" ? trefleResult.value : null,
    sources_available: {
      perenual: perenualResult.status === "fulfilled" && !!perenualResult.value,
      trefle: trefleResult.status === "fulfilled" && !!trefleResult.value,
    },
  };
}
