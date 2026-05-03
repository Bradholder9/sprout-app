import { anthropic } from "@workspace/integrations-anthropic-ai";
import { ClimateProfile } from "./climate";
import { gatherVerifiedPlantData, VerifiedPlantData } from "./plantLookup";
import { PerenualData } from "../utils/perenual";
import { TrefleData } from "../utils/trefle";

export interface FertilizerPhase {
  phase: string;
  months_start: string;
  months_end: string;
  product_type: string;
  npk: string | null;
  amount_per_plant: string | null;
  frequency: string;
  application_method: string;
  rationale: string;
  data_source: string;
}

export interface SeasonalTask {
  task: string;
  month: string;
  description: string;
  priority: "critical" | "high" | "medium" | "low";
  outdoor_only: boolean;
  frost_related: boolean;
  data_source: string;
  icon_type: string;
}

export interface PlantSchedule {
  schedule_summary: string;
  data_confidence: {
    overall: string;
    tag_data_used: boolean;
    perenual_data_used: boolean;
    trefle_data_used: boolean;
    claude_knowledge_gaps: string[];
  };
  watering: {
    spring_frequency_days: number;
    summer_frequency_days: number;
    fall_frequency_days: number;
    winter_frequency_days: number | null;
    technique: string;
    seasonal_notes: string;
    data_source: string;
    confidence: string;
    // legacy aliases for UI compatibility
    spring_days?: number;
    summer_days?: number;
    fall_days?: number;
    winter_days?: number | null;
    notes?: string;
  };
  fertilizer: {
    schedule: FertilizerPhase[];
    organic_alternatives: string[];
    stop_date: string | null;
    climate_note: string;
    signs_overfeeding: string;
    signs_underfeeding: string;
    // legacy aliases
    signs_of_overfeeding?: string;
    signs_of_underfeeding?: string;
    data_source: string;
  };
  pruning: Array<{
    task: string;
    timing_months: string[];
    technique: string;
    rationale: string;
    climate_consideration: string;
    data_source: string;
    // legacy aliases
    timing?: string;
    notes?: string;
  }>;
  seasonal_tasks: SeasonalTask[];
  seasonal_summary: {
    spring: string;
    summer: string;
    fall: string;
    winter: string | null;
  };
  survival_risks: Array<{
    risk: string;
    description: string;
    mitigation: string;
    severity: string;
    data_source: string;
  }>;
  frost_sensitive: boolean;
  frost_action: string | null;
  safe_planting_date: string | null;
  harvest_guidance: string | null;
  photo_milestones: Array<{ milestone: string; expected_timing: string; what_to_photograph: string }>;
  cultivar_notes: string | null;
  source_transparency: {
    tag_contributions: string;
    perenual_contributions: string;
    trefle_contributions: string;
    climate_contributions: string;
    claude_contributions: string;
  };
  climate_warnings: string[];
  _verified_sources?: VerifiedPlantData;
  _climate?: ClimateProfile;
  _qa?: { passed: boolean; attempts: number; degraded?: boolean; warnings?: unknown[]; confirmations?: string[] };
}

function buildTagContext(plant: Record<string, unknown>): string {
  const lines: string[] = [];
  const p = (f: string) => plant[f] as string | null | undefined;
  if (p("commonName") || p("common_name")) lines.push(`Common name: ${p("commonName") ?? p("common_name")}`);
  if (p("scientificName") || p("scientific_name")) lines.push(`Scientific name: ${p("scientificName") ?? p("scientific_name")}`);
  if (p("cultivarName") || p("cultivar_name")) lines.push(`Cultivar: ${p("cultivarName") ?? p("cultivar_name")}`);
  if (p("plantType") || p("plant_type")) lines.push(`Type: ${p("plantType") ?? p("plant_type")}`);
  if (p("sunRequirements") || p("sun_requirements")) lines.push(`Sun (from tag): ${p("sunRequirements") ?? p("sun_requirements")}`);
  if (p("waterNeeds") || p("water_needs")) lines.push(`Water (from tag): ${p("waterNeeds") ?? p("water_needs")}`);
  if (p("matureHeightCm") || p("mature_height")) lines.push(`Height (from tag): ${p("matureHeightCm") ?? p("mature_height")}`);
  if (p("bloomTime") || p("bloom_time")) lines.push(`Bloom time (from tag): ${p("bloomTime") ?? p("bloom_time")}`);
  if (p("specialFeatures") || p("special_features")) lines.push(`Features: ${p("specialFeatures") ?? p("special_features")}`);
  if (p("fertilizerOnTag") || p("fertilizer_on_tag")) lines.push(`Fertilizer (FROM TAG — use exactly): ${p("fertilizerOnTag") ?? p("fertilizer_on_tag")}`);
  if (p("soilNotes") || p("soil_notes")) lines.push(`Soil (FROM TAG — use exactly): ${p("soilNotes") ?? p("soil_notes")}`);
  if (p("growerNotes") || p("grower_notes")) lines.push(`Grower notes (HIGHEST PRIORITY): ${p("growerNotes") ?? p("grower_notes")}`);
  if (p("allOtherText") || p("all_other_text")) lines.push(`Other tag text: ${p("allOtherText") ?? p("all_other_text")}`);
  if (p("careNotes")) lines.push(`Care notes: ${p("careNotes")}`);
  return lines.length > 0 ? lines.join("\n") : "Plant added by name — no tag scanned.";
}

function buildPerenualContext(p: PerenualData | null): string {
  if (!p) return "Perenual data unavailable.";
  const lines = [`Perenual match: ${p.matched_scientific_name}`];
  if (p.watering) lines.push(`Watering category: ${p.watering}`);
  if (p.watering_general_benchmark?.value) lines.push(`Watering benchmark: every ${p.watering_general_benchmark.value} ${p.watering_general_benchmark.unit}`);
  if (p.sunlight?.length) lines.push(`Sunlight: ${p.sunlight.join(", ")}`);
  if (p.pruning_month?.length) lines.push(`Pruning months: ${p.pruning_month.join(", ")}`);
  if (p.growth_rate) lines.push(`Growth rate: ${p.growth_rate}`);
  if (p.flowering_season) lines.push(`Flowering season: ${p.flowering_season}`);
  if (p.harvest_season) lines.push(`Harvest season: ${p.harvest_season}`);
  if (p.hardiness?.min && p.hardiness?.max) lines.push(`USDA hardiness: Zone ${p.hardiness.min} to ${p.hardiness.max}`);
  if (p.cycle) lines.push(`Plant cycle: ${p.cycle}`);
  if (p.poisonous_to_humans) lines.push(`WARNING: poisonous to humans`);
  if (p.poisonous_to_pets) lines.push(`WARNING: poisonous to pets`);
  return lines.join("\n");
}

function buildTrefleContext(t: TrefleData | null): string {
  if (!t) return "Trefle data unavailable.";
  const lines = [`Trefle match: ${t.scientific_name}`];
  if (t.minimum_temperature_degC !== null) lines.push(`CRITICAL — Min survival temp: ${t.minimum_temperature_degC}°C`);
  if (t.light_requirement !== null) lines.push(`Light: ${t.light_requirement}/10`);
  if (t.soil_humidity !== null) lines.push(`Soil humidity pref: ${t.soil_humidity}/10`);
  if (t.drought_tolerance) lines.push(`Drought tolerance: ${t.drought_tolerance}`);
  if (t.ph_minimum !== null) lines.push(`pH range: ${t.ph_minimum}–${t.ph_maximum}`);
  if (t.growth_rate) lines.push(`Growth rate: ${t.growth_rate}`);
  if (t.duration?.length) lines.push(`Lifespan: ${t.duration.join(", ")}`);
  if (t.edible) lines.push(`Edible: yes — parts: ${t.edible_part?.join(", ") ?? "unspecified"}`);
  return lines.join("\n");
}

function buildClimateContext(profile: ClimateProfile, locationType: string): string {
  return [
    `Location type: ${locationType}`,
    `City: ${profile.city ?? ""}, ${profile.province ?? ""}`,
    `Hardiness zone: ${profile.zone ?? ""}`,
    `Climate period: 1991–2020 (ERA5-Land reanalysis)`,
    ``,
    `SPRING FROST (when does freezing weather end?):`,
    `  Average last frost (50% risk): ${profile.lastFrost ?? "unknown"}`,
    `  Almanac date (30% risk): ${profile.lastFrostPublished ?? ""}`,
    `  SAFE PLANTING DATE (10% risk): ${profile.lastFrostSafe ?? "unknown"}`,
    `  Earliest on record: ${profile.lastFrostEarliest ?? ""}`,
    `  Latest on record: ${profile.lastFrostLatest ?? ""}`,
    ``,
    `FALL FROST (when does freezing weather begin?):`,
    `  Average first frost (50%): ${profile.firstFrost ?? "unknown"}`,
    `  Earliest on record: ${profile.firstFrostEarliest ?? ""}`,
    `  Latest on record: ${profile.firstFrostLatest ?? ""}`,
    ``,
    `Growing season: ${profile.growingSeasonDays ?? "unknown"} days`,
    `Frost free: ${profile.frostFree ? "yes" : "no"}`,
    `Climate: ${profile.climateType ?? ""} (${profile.koppen ?? ""})`,
    `Summer avg high: ${profile.summerHighAvgC ?? ""}°C`,
    `Winter avg low: ${profile.winterLowAvgC ?? ""}°C`,
    `Data source: ${profile.dataSource ?? "ERA5 reanalysis"}`,
  ].join("\n");
}

function buildDataSourceSummary(verifiedData: VerifiedPlantData, plant: Record<string, unknown>): string {
  const hasTag = !!(plant.commonName || plant.common_name);
  return [
    `Tag data: ${hasTag ? "YES — tag scanned" : "NO — name search only"}`,
    `Perenual: ${verifiedData.perenual ? "YES — " + verifiedData.perenual.matched_scientific_name : "NO"}`,
    `Trefle: ${verifiedData.trefle ? "YES — " + verifiedData.trefle.scientific_name : "NO"}`,
    `Climate: YES — NRC zone + ERA5 frost dates`,
  ].join("\n");
}

export async function generateSchedule(
  plantData: Record<string, unknown>,
  locationType: string,
  climateProfile: ClimateProfile,
  correctionContext?: string | null,
  preloadedVerifiedData?: VerifiedPlantData
): Promise<PlantSchedule> {
  const scientificName = (plantData.scientificName ?? plantData.scientific_name) as string | null | undefined;
  const commonName = (plantData.commonName ?? plantData.common_name) as string | null | undefined;

  const verifiedData = preloadedVerifiedData ?? await gatherVerifiedPlantData(scientificName, commonName);

  const tagContext = buildTagContext(plantData);
  const perenualContext = buildPerenualContext(verifiedData.perenual);
  const trefleContext = buildTrefleContext(verifiedData.trefle);
  const climateContext = buildClimateContext(climateProfile, locationType);
  const dataSourceSummary = buildDataSourceSummary(verifiedData, plantData);

  const today = new Date().toISOString().split("T")[0];

  const systemPrompt = `You are a master horticulturalist creating precise, personalised plant care schedules. You have verified data from multiple sources.

DATA AUTHORITY HIERARCHY — follow strictly:
1. TAG DATA — highest authority. Grower-written, cultivar-specific. Use exactly.
2. PERENUAL DATA — verified species-level care benchmarks. Use as baseline.
3. TREFLE DATA — verified botanical facts. Hard constraints — never contradict.
4. CLIMATE DATA — government-verified. Use to adapt schedules seasonally.
5. YOUR KNOWLEDGE — fills gaps only. Label as "Sprout's interpretation".

Return ONLY valid JSON. No markdown. No preamble.`;

  const userPrompt = `Generate a complete care schedule. Today is ${today}.

=== TIER 1: PLANT TAG DATA (highest authority) ===
${tagContext}

=== TIER 2: PERENUAL SPECIES CARE DATA ===
${perenualContext}

=== TIER 3: TREFLE BOTANICAL FACTS (hard biological constraints) ===
${trefleContext}

=== TIER 4: CLIMATE AND LOCATION (government-verified) ===
${climateContext}

=== DATA SOURCE STATUS ===
${dataSourceSummary}

${correctionContext ?? ""}

Return this JSON structure:
{
  "schedule_summary": "2-3 sentences. Mention cultivar and city. Be specific.",
  "data_confidence": {
    "overall": "high/medium/low",
    "tag_data_used": boolean,
    "perenual_data_used": boolean,
    "trefle_data_used": boolean,
    "claude_knowledge_gaps": ["areas where verified data was unavailable"]
  },
  "watering": {
    "spring_frequency_days": number,
    "summer_frequency_days": number,
    "fall_frequency_days": number,
    "winter_frequency_days": number or null,
    "technique": "specific technique — where, how deep, what to check",
    "seasonal_notes": "climate-specific adjustments",
    "data_source": "tag/perenual/trefle/claude",
    "confidence": "high/medium/low"
  },
  "fertilizer": {
    "schedule": [{
      "phase": "phase name",
      "months_start": "MM",
      "months_end": "MM",
      "product_type": "specific product",
      "npk": "N-P-K ratio e.g. 10-10-10 or null",
      "amount_per_plant": "specific amount e.g. 30g or null",
      "frequency": "how often",
      "application_method": "exactly how to apply",
      "rationale": "one sentence why",
      "data_source": "tag/perenual/claude"
    }],
    "organic_alternatives": ["specific alternatives"],
    "stop_date": "MM-DD — when to stop before first frost",
    "climate_note": "zone-specific timing note",
    "signs_overfeeding": "specific visual signs",
    "signs_underfeeding": "specific visual signs",
    "data_source": "tag/perenual/claude"
  },
  "pruning": [{
    "task": "specific task name",
    "timing_months": ["MM"],
    "technique": "exactly how — tools, where to cut, how much",
    "rationale": "why at this time",
    "climate_consideration": "Zone-specific timing notes",
    "data_source": "tag/perenual/claude"
  }],
  "seasonal_tasks": [{
    "task": "specific task",
    "month": "MM",
    "description": "what to do and why",
    "priority": "critical/high/medium/low",
    "outdoor_only": boolean,
    "frost_related": boolean,
    "data_source": "tag/perenual/climate/claude",
    "icon_type": "water/feed/prune/harvest/protect/plant/inspect/photo"
  }],
  "seasonal_summary": {
    "spring": "2 sentences",
    "summer": "2 sentences",
    "fall": "2 sentences",
    "winter": "1-2 sentences or null"
  },
  "survival_risks": [{
    "risk": "risk name",
    "description": "what could damage this plant",
    "mitigation": "exactly what to do",
    "severity": "critical/high/medium/low",
    "data_source": "trefle/climate/tag/claude"
  }],
  "frost_sensitive": boolean,
  "frost_action": "specific action before first frost or null",
  "safe_planting_date": "MM-DD from climate profile",
  "harvest_guidance": "for edibles — when and how. Sensory indicators. Null for non-edibles.",
  "photo_milestones": [{
    "milestone": "e.g. First flowers",
    "expected_timing": "approximate timing",
    "what_to_photograph": "what to look for"
  }],
  "cultivar_notes": "specific notes about this cultivar vs the species, or null",
  "source_transparency": {
    "tag_contributions": "what came from the tag",
    "perenual_contributions": "what came from Perenual",
    "trefle_contributions": "what came from Trefle",
    "climate_contributions": "what came from climate data",
    "claude_contributions": "what required Claude to fill gaps"
  },
  "climate_warnings": ["array of specific warnings for this plant in this climate, or empty array"]
}`;

  const message = await anthropic.messages.create({
    model: "claude-sonnet-4-6",
    max_tokens: 8192,
    system: systemPrompt,
    messages: [{ role: "user", content: userPrompt }],
  });

  const text = message.content[0].type === "text" ? message.content[0].text : "";
  let schedule: PlantSchedule;
  try {
    schedule = JSON.parse(text.replace(/```json|```/g, "").trim()) as PlantSchedule;
  } catch {
    throw new Error("Failed to parse schedule response");
  }

  // Add legacy aliases for backward compatibility with existing UI
  if (schedule.watering) {
    schedule.watering.spring_days = schedule.watering.spring_frequency_days;
    schedule.watering.summer_days = schedule.watering.summer_frequency_days;
    schedule.watering.fall_days = schedule.watering.fall_frequency_days;
    schedule.watering.winter_days = schedule.watering.winter_frequency_days;
    schedule.watering.notes = schedule.watering.technique;
  }

  // Legacy alias for pruning
  if (Array.isArray(schedule.pruning)) {
    schedule.pruning = schedule.pruning.map(p => ({
      ...p,
      timing: p.timing_months?.join(", ") ?? "",
      notes: p.climate_consideration ?? p.rationale ?? "",
    }));
  }

  // Legacy fertilizer aliases
  if (schedule.fertilizer) {
    schedule.fertilizer.signs_of_overfeeding = schedule.fertilizer.signs_overfeeding;
    schedule.fertilizer.signs_of_underfeeding = schedule.fertilizer.signs_underfeeding;
  }

  schedule._verified_sources = verifiedData;

  return schedule;
}
