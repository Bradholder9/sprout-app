import { ClimateProfile } from "../ai/climate";

const SEASON_MONTHS: Record<string, number[]> = {
  spring: [3, 4, 5],
  summer: [6, 7, 8],
  fall: [9, 10, 11],
  winter: [12, 1, 2],
};

function getCurrentSeason(): string {
  const m = new Date().getMonth() + 1;
  for (const [s, months] of Object.entries(SEASON_MONTHS)) {
    if (months.includes(m)) return s;
  }
  return "spring";
}

function getNextSeason(current: string): string {
  const order = ["spring", "summer", "fall", "winter"];
  return order[(order.indexOf(current) + 1) % 4];
}

function monthToSeason(m: number): string {
  for (const [s, months] of Object.entries(SEASON_MONTHS)) {
    if (months.includes(m)) return s;
  }
  return "spring";
}

interface PlantWithSchedule {
  id: number;
  commonName: string;
  nickname: string | null;
  schedule: Record<string, unknown> | null;
}

interface NeedItem {
  category: string;
  product_type: string;
  npk: string | null;
  amount_per_plant: string | null;
  frequency: string | null;
  application_method: string | null;
  rationale: string | null;
  organic_alternatives: string[];
  phase_name: string;
  season: string;
  urgency: "now" | "soon" | "later";
  plant_id: number;
  plant_name: string;
  data_source: string;
}

interface GroupedItem {
  id: string;
  category: string;
  product_type: string;
  npk: string | null;
  urgency: "now" | "soon" | "later";
  season: string;
  application_method: string | null;
  rationale: string | null;
  organic_alternatives: string[];
  data_source: string;
  plants: Array<{
    plant_id: number;
    plant_name: string;
    use_for: string;
    frequency: string | null;
    amount_per_plant: string | null;
  }>;
  checked: boolean;
}

function groupProducts(needs: NeedItem[]): GroupedItem[] {
  const groups = new Map<string, GroupedItem>();
  for (const need of needs) {
    const key = `${need.category}_${need.product_type.toLowerCase().trim()}_${need.npk ?? "none"}_${need.urgency}`;
    if (groups.has(key)) {
      const g = groups.get(key)!;
      if (!g.plants.find(p => p.plant_id === need.plant_id)) {
        g.plants.push({
          plant_id: need.plant_id,
          plant_name: need.plant_name,
          use_for: need.phase_name,
          frequency: need.frequency,
          amount_per_plant: need.amount_per_plant,
        });
      }
    } else {
      groups.set(key, {
        id: key,
        category: need.category,
        product_type: need.product_type,
        npk: need.npk,
        urgency: need.urgency,
        season: need.season,
        application_method: need.application_method ?? null,
        rationale: need.rationale ?? null,
        organic_alternatives: need.organic_alternatives,
        data_source: need.data_source,
        plants: [{
          plant_id: need.plant_id,
          plant_name: need.plant_name,
          use_for: need.phase_name,
          frequency: need.frequency,
          amount_per_plant: need.amount_per_plant,
        }],
        checked: false,
      });
    }
  }
  return Array.from(groups.values());
}

export function generateShoppingList(
  plants: PlantWithSchedule[],
  climateProfile: ClimateProfile | null
) {
  const currentSeason = getCurrentSeason();
  const nextSeason = getNextSeason(currentSeason);
  const currentMonth = new Date().getMonth() + 1;
  const allNeeds: NeedItem[] = [];

  for (const plant of plants) {
    const schedule = plant.schedule;
    if (!schedule) continue;
    const plantName = plant.nickname ?? plant.commonName;
    const fertilizer = schedule.fertilizer as Record<string, unknown> | undefined;
    const fertSchedule = fertilizer?.schedule as Array<Record<string, unknown>> | undefined;

    for (const phase of (fertSchedule ?? [])) {
      const start = parseInt(String(phase.months_start ?? "1"), 10);
      const end = parseInt(String(phase.months_end ?? "12"), 10);
      const phaseSeason = monthToSeason(start);
      const urgency: "now" | "soon" | "later" =
        start <= currentMonth && end >= currentMonth ? "now"
        : phaseSeason === currentSeason || phaseSeason === nextSeason ? "soon"
        : "later";

      allNeeds.push({
        category: "fertilizer",
        product_type: String(phase.product_type ?? "Fertilizer"),
        npk: (phase.npk as string) || null,
        amount_per_plant: (phase.amount_per_plant as string) || null,
        frequency: (phase.frequency as string) || null,
        application_method: (phase.application_method as string) || null,
        rationale: (phase.rationale as string) || null,
        organic_alternatives: (fertilizer?.organic_alternatives as string[]) || [],
        phase_name: String(phase.phase ?? ""),
        season: phaseSeason,
        urgency,
        plant_id: plant.id,
        plant_name: plantName,
        data_source: String(phase.data_source ?? "claude"),
      });
    }

    if (schedule.frost_sensitive && schedule.frost_action) {
      const firstFrostMonth = parseInt(
        String(climateProfile?.firstFrost ?? "10-01").split("-")[0], 10
      );
      const monthsUntil = firstFrostMonth - currentMonth;
      const frostUrgency: "now" | "soon" | "later" =
        monthsUntil <= 1 ? "now" : monthsUntil <= 2 ? "soon" : "later";

      allNeeds.push({
        category: "protection",
        product_type: "Frost protection supplies",
        npk: null,
        amount_per_plant: null,
        frequency: null,
        application_method: null,
        rationale: String(schedule.frost_action),
        organic_alternatives: [],
        phase_name: "Frost protection",
        season: monthToSeason(firstFrostMonth),
        urgency: frostUrgency,
        plant_id: plant.id,
        plant_name: plantName,
        data_source: "climate",
      });
    }
  }

  const grouped = groupProducts(allNeeds);
  grouped.sort((a, b) => {
    const order = { now: 0, soon: 1, later: 2 };
    return order[a.urgency] - order[b.urgency] || a.product_type.localeCompare(b.product_type);
  });

  return {
    current_season: currentSeason,
    next_season: nextSeason,
    sections: {
      buy_now: grouped.filter(i => i.urgency === "now"),
      buy_soon: grouped.filter(i => i.urgency === "soon"),
      plan_ahead: grouped.filter(i => i.urgency === "later"),
    },
    total_items: grouped.length,
    generated_at: new Date().toISOString(),
  };
}
