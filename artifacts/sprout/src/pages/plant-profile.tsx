import { useEffect, useState, type ReactNode } from "react";
import { useParams, useLocation } from "wouter";
import {
  useGetPlant,
  useDeletePlant,
  useGetMe,
  useGenerateSchedule,
  getGetPlantQueryKey,
  getListPlantsQueryKey,
} from "@workspace/api-client-react";
import { useQueryClient, useQuery } from "@tanstack/react-query";
import { useToast } from "@/hooks/use-toast";
import {
  ChevronLeft, Edit2, Leaf, Lock, Loader2, Sparkles,
  ShieldCheck, AlertTriangle, Info, ChevronDown, ChevronUp,
} from "lucide-react";
import BottomNav from "@/components/BottomNav";
import { assessSunMatch, getSeasonalSunData } from "@/lib/sunCalc";

/* ---------- types ---------- */

interface WateringData {
  spring_frequency_days?: number;
  summer_frequency_days?: number;
  fall_frequency_days?: number;
  winter_frequency_days?: number | null;
  // legacy aliases
  spring_days?: number;
  summer_days?: number;
  fall_days?: number;
  winter_days?: number | null;
  technique?: string;
  notes?: string;
  seasonal_notes?: string;
  data_source?: string;
  confidence?: string;
}

interface FertilizerPhaseData {
  phase?: string;
  months_start?: string;
  months_end?: string;
  product_type?: string;
  npk?: string;
  frequency?: string;
  application_method?: string;
  rationale?: string;
  data_source?: string;
}

interface FertilizerData {
  schedule?: FertilizerPhaseData[];
  organic_alternatives?: string[];
  climate_note?: string;
  signs_overfeeding?: string;
  signs_underfeeding?: string;
  signs_of_overfeeding?: string;
  signs_of_underfeeding?: string;
  data_source?: string;
}

interface PruningData {
  task?: string;
  timing_months?: string[];
  timing?: string;
  technique?: string;
  rationale?: string;
  climate_consideration?: string;
  notes?: string;
  data_source?: string;
}

interface SeasonalTaskData {
  task?: string;
  month?: string;
  description?: string;
  priority?: "critical" | "high" | "medium" | "low";
  outdoor_only?: boolean;
  frost_related?: boolean;
  data_source?: string;
  icon_type?: string;
}

interface DataConfidence {
  overall?: "high" | "medium" | "low";
  tag_data_used?: boolean;
  perenual_data_used?: boolean;
  trefle_data_used?: boolean;
  claude_knowledge_gaps?: string[];
}

interface SourceTransparency {
  tag_contributions?: string;
  perenual_contributions?: string;
  trefle_contributions?: string;
  climate_contributions?: string;
  claude_contributions?: string;
}

interface ScheduleData {
  schedule_summary?: string;
  data_confidence?: DataConfidence;
  source_transparency?: SourceTransparency;
  watering?: WateringData;
  fertilizer?: FertilizerData;
  pruning?: PruningData[];
  seasonal_tasks?: SeasonalTaskData[];
  frost_sensitive?: boolean;
  frost_action?: string | null;
  climate_warnings?: string[];
  harvest_guidance?: string | null;
  cultivar_notes?: string | null;
  _qa?: { passed: boolean; attempts: number; degraded?: boolean };
}

/* ---------- sub-components ---------- */

function ConfidenceBadge({ confidence, sources, qaResult }: {
  confidence?: DataConfidence;
  sources?: SourceTransparency;
  qaResult?: ScheduleData["_qa"];
}) {
  const [open, setOpen] = useState(false);
  if (!confidence) return null;

  const level = confidence.overall ?? "medium";
  const color =
    level === "high" ? { bg: "#d4e6d5", text: "#1a5c2e", icon: ShieldCheck } :
    level === "medium" ? { bg: "#fef9ec", text: "#a05e1a", icon: Info } :
    { bg: "#fce8e8", text: "#b33030", icon: AlertTriangle };
  const Icon = color.icon;

  const sourcesUsed = [
    confidence.tag_data_used && "Tag",
    confidence.perenual_data_used && "Perenual",
    confidence.trefle_data_used && "Trefle",
    "Climate",
  ].filter(Boolean) as string[];

  return (
    <div className="mb-4">
      <button
        onClick={() => setOpen(v => !v)}
        className="flex items-center gap-2 px-3 py-1.5 rounded-full font-sans text-[11px] font-medium transition-opacity active:opacity-70"
        style={{ background: color.bg, color: color.text }}
      >
        <Icon size={12} />
        <span>{level === "high" ? "High confidence" : level === "medium" ? "Medium confidence" : "Low confidence"}</span>
        {sourcesUsed.length > 0 && (
          <span className="opacity-60">· {sourcesUsed.join(", ")}</span>
        )}
        <span className="opacity-50">{open ? "▲" : "▼"}</span>
      </button>
      {open && (
        <div className="mt-2 p-3 rounded-xl text-[11px] font-sans leading-relaxed" style={{ background: color.bg, color: color.text }}>
          {sources?.tag_contributions && sources.tag_contributions !== "No tag data" && (
            <p><strong>Tag:</strong> {sources.tag_contributions}</p>
          )}
          {sources?.perenual_contributions && (
            <p className="mt-1"><strong>Perenual:</strong> {sources.perenual_contributions}</p>
          )}
          {sources?.trefle_contributions && (
            <p className="mt-1"><strong>Trefle:</strong> {sources.trefle_contributions}</p>
          )}
          {sources?.climate_contributions && (
            <p className="mt-1"><strong>Climate:</strong> {sources.climate_contributions}</p>
          )}
          {sources?.claude_contributions && (
            <p className="mt-1"><strong>Sprout:</strong> {sources.claude_contributions}</p>
          )}
          {confidence.claude_knowledge_gaps && confidence.claude_knowledge_gaps.length > 0 && (
            <p className="mt-1 opacity-70"><strong>Gaps:</strong> {confidence.claude_knowledge_gaps.join(", ")}</p>
          )}
          {qaResult?.degraded && (
            <p className="mt-1 font-medium">⚠ Schedule generated with degraded quality — some details may be approximate.</p>
          )}
        </div>
      )}
    </div>
  );
}

function LockedTab({ onUpgrade }: { onUpgrade?: () => void }) {
  return (
    <div className="flex flex-col items-center gap-3 py-12 text-center">
      <div className="w-12 h-12 rounded-full bg-sage-light flex items-center justify-center">
        <Lock size={20} className="text-sage" />
      </div>
      <p className="font-serif font-medium text-base text-forest">Premium feature</p>
      <p className="font-sans text-sm text-sage">Unlock detailed feeding, pruning and seasonal care with Sprout Premium.</p>
      <button
        onClick={onUpgrade}
        className="mt-2 px-5 py-2 rounded-full border border-terracotta text-terracotta font-sans text-sm"
      >
        Unlock with Premium →
      </button>
    </div>
  );
}

function GeneratingState() {
  return (
    <div className="flex flex-col items-center gap-3 py-12 text-center">
      <Loader2 size={28} className="text-sage animate-spin" />
      <p className="font-serif font-medium text-base text-forest">Building your care schedule…</p>
      <p className="font-sans text-sm text-sage">Cross-referencing botanical databases and your local climate.</p>
    </div>
  );
}

function NoScheduleState({ onGenerate, generating }: { onGenerate: () => void; generating: boolean }) {
  return (
    <div className="flex flex-col items-center gap-3 py-12 text-center">
      <div className="w-12 h-12 rounded-full bg-sage-light flex items-center justify-center">
        <Sparkles size={20} className="text-sage" />
      </div>
      <p className="font-serif font-medium text-base text-forest">No schedule yet</p>
      <p className="font-sans text-sm text-sage">Generate a personalised care plan tailored to your climate.</p>
      <button
        onClick={onGenerate}
        disabled={generating}
        className="mt-2 px-5 py-2.5 rounded-full bg-terracotta text-cream font-sans text-sm font-medium disabled:opacity-60 flex items-center gap-2"
      >
        {generating ? <Loader2 size={14} className="animate-spin" /> : <Sparkles size={14} />}
        {generating ? "Generating…" : "Generate schedule"}
      </button>
    </div>
  );
}

function SourceTag({ source }: { source?: string }) {
  if (!source) return null;
  const labels: Record<string, { label: string; color: string }> = {
    tag: { label: "From tag", color: "#1a3a2a" },
    perenual: { label: "Perenual", color: "#2563eb" },
    trefle: { label: "Trefle", color: "#7c3aed" },
    climate: { label: "Climate data", color: "#0891b2" },
    claude: { label: "Sprout's interpretation", color: "#8aab8c" },
  };
  const key = source.toLowerCase().split("/")[0].trim();
  const info = labels[key] ?? { label: source, color: "#8aab8c" };
  return (
    <span
      className="inline-block px-1.5 py-0.5 rounded font-sans text-[9px] font-medium mt-1 opacity-80"
      style={{ background: info.color + "18", color: info.color }}
    >
      {info.label}
    </span>
  );
}

function monthLabel(m?: string): string {
  if (!m) return "";
  const n = parseInt(m, 10);
  if (isNaN(n)) return m;
  const names = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];
  return names[n - 1] ?? m;
}

/* ---------- main component ---------- */

export default function PlantProfile() {
  const { plantId } = useParams<{ plantId: string }>();
  const [, navigate] = useLocation();
  const queryClient = useQueryClient();
  const { toast } = useToast();

  const { data: me } = useGetMe();
  const { data: plant, isLoading } = useGetPlant(Number(plantId), {
    query: { enabled: !!plantId, queryKey: getGetPlantQueryKey(Number(plantId)) },
  });
  const { mutate: deletePlant } = useDeletePlant();
  const { mutate: generateSchedule, isPending: generating } = useGenerateSchedule();

  const { data: frostForecastData } = useQuery({
    queryKey: ["frost-forecast"],
    queryFn: async () => {
      const res = await fetch("/api/climate/frost-forecast");
      if (!res.ok) return null;
      return res.json() as Promise<{ frost_forecast: {
        has_frost_in_forecast: boolean;
        has_light_frost_risk: boolean;
        next_frost_date: string | null;
        next_frost_min_temp: number | null;
        days_until_next_frost: number | null;
        safe_to_plant_now: boolean;
      } }>;
    },
    enabled: !!(me?.climateProfile as { lat?: number } | null)?.lat && !!(plant?.schedule as ScheduleData | null | undefined)?.frost_sensitive,
    staleTime: 1000 * 60 * 60 * 3,
  });

  useEffect(() => {
    if (plant && !plant.schedule && !generating) {
      generateSchedule(
        { plantId: Number(plantId) },
        {
          onSuccess: (updated) => {
            queryClient.setQueryData(getGetPlantQueryKey(Number(plantId)), updated);
            queryClient.invalidateQueries({ queryKey: getListPlantsQueryKey({}) });
          },
          onError: () => {},
        }
      );
    }
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [plant?.id, plant?.schedule]);

  const handleManualGenerate = () => {
    generateSchedule(
      { plantId: Number(plantId) },
      {
        onSuccess: (updated) => {
          queryClient.setQueryData(getGetPlantQueryKey(Number(plantId)), updated);
          queryClient.invalidateQueries({ queryKey: getListPlantsQueryKey({}) });
          toast({ title: "Schedule ready!" });
        },
        onError: () => toast({ title: "Couldn't generate schedule — please try again.", variant: "destructive" }),
      }
    );
  };

  const handleDelete = () => {
    if (!window.confirm("Remove this plant from your garden?")) return;
    deletePlant(
      { plantId: Number(plantId) },
      {
        onSuccess: () => {
          queryClient.invalidateQueries({ queryKey: getListPlantsQueryKey({}) });
          navigate("/garden");
        },
        onError: () => toast({ title: "Something went wrong — please try again.", variant: "destructive" }),
      }
    );
  };

  if (isLoading) {
    return (
      <div className="min-h-[100dvh] bg-cream flex items-center justify-center max-w-[480px] mx-auto">
        <div className="animate-pulse"><Leaf size={40} className="text-sage" /></div>
      </div>
    );
  }

  if (!plant) {
    return (
      <div className="min-h-[100dvh] bg-cream flex flex-col items-center justify-center max-w-[480px] mx-auto px-5 text-center gap-3">
        <p className="font-serif font-medium text-lg text-forest">Plant not found</p>
        <button className="font-sans text-sm text-terracotta" onClick={() => navigate("/garden")}>Back to garden</button>
      </div>
    );
  }

  const isPremium = me?.isPremium ?? false;
  const schedule = plant.schedule as ScheduleData | null | undefined;
  const hasSchedule = !!schedule;

  const cp = me?.climateProfile as {
    lat?: number; lon?: number;
    city?: string; province?: string;
    lastFrost?: string | null;
    lastFrostPublished?: string | null;
    lastFrostSafe?: string | null;
    lastFrostEarliest?: string | null;
    lastFrostLatest?: string | null;
    firstFrost?: string | null;
    firstFrostSafe?: string | null;
    firstFrostEarliest?: string | null;
    frostFree?: boolean;
  } | null;
  const lat = cp?.lat;
  const lon = cp?.lon;

  const forecast = frostForecastData?.frost_forecast ?? null;

  const watering = schedule?.watering;
  const fertilizer = schedule?.fertilizer;
  const pruning = schedule?.pruning;
  const seasonalTasks = schedule?.seasonal_tasks;

  // Sun match: compute using user location + "mixed" facing as fallback
  const sunMatch = (() => {
    if (!plant.sunRequirements || lat === undefined || lon === undefined) return null;
    try {
      const sunData = getSeasonalSunData(lat, lon, "mixed");
      const month = new Date().getMonth();
      const seasonKey =
        month >= 2 && month <= 4 ? "spring" :
        month >= 5 && month <= 7 ? "summer" :
        month >= 8 && month <= 10 ? "fall" : "winter";
      const currentCat = sunData.seasonal[seasonKey]?.sun_category ?? null;
      return assessSunMatch(plant.sunRequirements, currentCat);
    } catch {
      return null;
    }
  })();

  // Support both new field names and legacy aliases
  const wateringRows = watering ? [
    { label: "Spring", days: watering.spring_frequency_days ?? watering.spring_days },
    { label: "Summer", days: watering.summer_frequency_days ?? watering.summer_days },
    { label: "Fall",   days: watering.fall_frequency_days   ?? watering.fall_days   },
    { label: "Winter", days: watering.winter_frequency_days ?? watering.winter_days  },
  ].filter(r => r.days != null) : [];

  return (
    <div className="min-h-[100dvh] bg-cream pb-20 max-w-[480px] mx-auto">
      {/* Header */}
      <div className="flex items-center justify-between px-5 pt-6 pb-4">
        <button onClick={() => navigate("/garden")} data-testid="back-button">
          <ChevronLeft size={24} className="text-forest" />
        </button>
        <h1 className="font-serif font-semibold text-[22px] text-forest text-center flex-1 px-2 truncate">
          {plant.nickname ?? plant.commonName}
        </h1>
        <button onClick={handleDelete} data-testid="edit-button">
          <Edit2 size={20} className="text-sage" />
        </button>
      </div>

      {/* Hero photo */}
      <div className="px-5 mb-5">
        <div className="relative h-[200px] rounded-2xl overflow-hidden">
          {plant.displayPhotoUrl ? (
            <img src={plant.displayPhotoUrl} alt={plant.commonName} className="w-full h-full object-cover" />
          ) : (
            <div className="w-full h-full bg-sage-light flex items-center justify-center">
              <Leaf size={48} className="text-sage" />
            </div>
          )}
          {plant.locationType && (
            <span className="absolute bottom-3 right-3 px-2.5 py-1 rounded-full bg-forest text-cream font-sans text-[11px] capitalize">
              {plant.locationType.replace(/_/g, " ")}
            </span>
          )}
        </div>
        <div className="mt-2 flex items-center justify-between gap-2">
          {plant.scientificName && (
            <p className="font-sans italic text-sm text-sage">
              {plant.scientificName}
              {(plant as unknown as { cultivarName?: string }).cultivarName && (
                <span className="not-italic font-medium ml-1">
                  '{(plant as unknown as { cultivarName?: string }).cultivarName}'
                </span>
              )}
            </p>
          )}
          {plant.tagPhotoUrl && plant.tagPhotoUrl !== plant.displayPhotoUrl && (
            <a href={plant.tagPhotoUrl} target="_blank" rel="noreferrer" className="shrink-0 font-sans text-sm text-terracotta">
              Tag →
            </a>
          )}
        </div>
      </div>

      {/* Info pills */}
      <div className="px-5 flex flex-wrap gap-2 mb-4">
        {plant.sunRequirements && (
          <span className="px-3 py-1 rounded-full font-sans font-medium text-[11px] capitalize" style={{ background: "#e4ede5", color: "#7a9e7e" }}>
            ☀ {plant.sunRequirements.replace(/_/g, " ")}
          </span>
        )}
        {plant.waterNeeds && (
          <span className="px-3 py-1 rounded-full font-sans text-[11px] capitalize" style={{ background: "#e4ede5", color: "#7a9e7e" }}>
            💧 {plant.waterNeeds} water
          </span>
        )}
        {plant.plantType && (
          <span className="px-3 py-1 rounded-full font-sans text-[11px] capitalize" style={{ background: "#e4ede5", color: "#7a9e7e" }}>
            {plant.plantType}
          </span>
        )}
        {(plant as unknown as { bloomTime?: string }).bloomTime && (
          <span className="px-3 py-1 rounded-full font-sans text-[11px]" style={{ background: "#f9e8f0", color: "#9a3f6e" }}>
            🌸 Blooms {(plant as unknown as { bloomTime?: string }).bloomTime}
          </span>
        )}
      </div>

      {/* Summary */}
      {schedule?.schedule_summary && (
        <div className="px-5 mb-3">
          <p className="font-sans text-[13px] text-sage leading-relaxed">{schedule.schedule_summary}</p>
        </div>
      )}

      {/* Cultivar notes */}
      {schedule?.cultivar_notes && (
        <div className="mx-5 mb-3 px-4 py-3 rounded-[10px] bg-parchment border border-border-color">
          <p className="font-sans text-[12px] text-forest leading-relaxed">
            <span className="font-medium">Cultivar note: </span>{schedule.cultivar_notes}
          </p>
        </div>
      )}

      {/* Confidence badge */}
      <div className="px-5 mb-2">
        <ConfidenceBadge
          confidence={schedule?.data_confidence}
          sources={schedule?.source_transparency}
          qaResult={schedule?._qa}
        />
      </div>

      {/* Frost banner — 4-state smart banner */}
      {schedule?.frost_sensitive && !cp?.frostFree && (() => {
        const locationName = cp?.city && cp?.province ? `${cp.city}, ${cp.province}` : "your area";

        // Parse MM-DD date to a Date object for this year
        const parseMmDd = (mmdd: string | null | undefined): Date | null => {
          if (!mmdd) return null;
          const [mm, dd] = mmdd.split("-").map(Number);
          const d = new Date();
          d.setMonth(mm - 1, dd);
          d.setHours(0, 0, 0, 0);
          return d;
        };
        const fmt = (mmdd: string | null | undefined) => {
          if (!mmdd) return "";
          const [mm, dd] = mmdd.split("-").map(Number);
          return `${["Jan","Feb","Mar","Apr","May","Jun","Jul","Aug","Sep","Oct","Nov","Dec"][mm-1]} ${dd}`;
        };

        const today = new Date(); today.setHours(0, 0, 0, 0);
        const safeDate = parseMmDd(cp?.lastFrostSafe);
        const avgDate = parseMmDd(cp?.lastFrost);
        const firstFallAvg = parseMmDd(cp?.firstFrost);

        // STATE 1 — Red: frost in 14-day forecast (overrides everything)
        if (forecast?.has_frost_in_forecast) {
          const nextDate = forecast.next_frost_date ? fmt(forecast.next_frost_date.slice(5)) : "";
          const minTemp = forecast.next_frost_min_temp != null ? `${forecast.next_frost_min_temp}°C` : "";
          return (
            <div className="mx-5 mb-4 px-4 py-3 rounded-[10px] border-l-[3px]" style={{ background: "#fde8e8", borderLeftColor: "#c0572a", borderTop: "1px solid #f4b8b8", borderRight: "1px solid #f4b8b8", borderBottom: "1px solid #f4b8b8" }}>
              <p className="font-sans font-medium text-[13px] leading-[1.5]" style={{ color: "#8a1a1a" }}>🚨 Frost forecast — do not plant outdoors yet</p>
              <p className="font-sans text-[11px] leading-[1.6] mt-1" style={{ color: "#8a1a1a" }}>
                Frost predicted {nextDate}{minTemp ? ` (forecast low: ${minTemp})` : ""}.
                {schedule.frost_action ? ` ${schedule.frost_action}` : " Protect tender plants or keep indoors."}
              </p>
            </div>
          );
        }

        // STATE 2 — Amber: before safe planting date
        if (safeDate && today < safeDate) {
          const isRiskWindow = avgDate && today >= avgDate;
          if (isRiskWindow) {
            // Risk window: between avg and safe
            return (
              <div className="mx-5 mb-4 px-4 py-3 rounded-[10px] border-l-[3px]" style={{ background: "#fdf0dc", borderLeftColor: "#d4922a", borderTop: "1px solid #f0d090", borderRight: "1px solid #f0d090", borderBottom: "1px solid #f0d090" }}>
                <p className="font-sans font-medium text-[13px] leading-[1.5]" style={{ color: "#8a5e1a" }}>⚠️ Planting risk window — frost still possible</p>
                <p className="font-sans text-[11px] leading-[1.6] mt-1" style={{ color: "#8a5e1a" }}>
                  {fmt(cp?.lastFrost)} is the average last frost in {locationName}, but frost has occurred as late as {fmt(cp?.lastFrostLatest)}.
                  Safe planting date is {fmt(cp?.lastFrostSafe)} — check the 14-day forecast before planting outdoors.
                </p>
              </div>
            );
          }
          // Before average date
          return (
            <div className="mx-5 mb-4 px-4 py-3 rounded-[10px] border-l-[3px]" style={{ background: "#fdf0dc", borderLeftColor: "#d4922a", borderTop: "1px solid #f0d090", borderRight: "1px solid #f0d090", borderBottom: "1px solid #f0d090" }}>
              <p className="font-sans font-medium text-[13px] leading-[1.5]" style={{ color: "#8a5e1a" }}>❄️ Safe to plant after {fmt(cp?.lastFrostSafe)} — frost likely before then</p>
              <p className="font-sans text-[11px] leading-[1.6] mt-1" style={{ color: "#8a5e1a" }}>
                {locationName} average last frost: {fmt(cp?.lastFrost)}. In 9 out of 10 years, frost is done by {fmt(cp?.lastFrostSafe)}.
                Always check the forecast before planting.
              </p>
            </div>
          );
        }

        // Fall approach — within 3 weeks of average first fall frost
        if (firstFallAvg) {
          const daysToFall = Math.floor((firstFallAvg.getTime() - today.getTime()) / 86_400_000);
          if (daysToFall >= 0 && daysToFall <= 21) {
            return (
              <div className="mx-5 mb-4 px-4 py-3 rounded-[10px] border-l-[3px]" style={{ background: "#fdf0dc", borderLeftColor: "#d4922a", borderTop: "1px solid #f0d090", borderRight: "1px solid #f0d090", borderBottom: "1px solid #f0d090" }}>
                <p className="font-sans font-medium text-[13px] leading-[1.5]" style={{ color: "#8a5e1a" }}>❄️ Frost season approaching — protect tender plants by {fmt(cp?.firstFrostSafe)}</p>
                <p className="font-sans text-[11px] leading-[1.6] mt-1" style={{ color: "#8a5e1a" }}>
                  Average first frost in {locationName}: {fmt(cp?.firstFrost)}. In 9 out of 10 years, first frost comes after {fmt(cp?.firstFrostSafe)}
                  {cp?.firstFrostEarliest ? ` — but it can arrive as early as ${fmt(cp.firstFrostEarliest)}` : ""}.
                </p>
              </div>
            );
          }
        }

        // STATE 4 — Green: after safe date + no frost in forecast
        if (safeDate && today >= safeDate && forecast?.safe_to_plant_now !== false) {
          return (
            <div className="mx-5 mb-4 px-4 py-3 rounded-[10px] border-l-[3px]" style={{ background: "#e4ede5", borderLeftColor: "#7a9e7e", borderTop: "1px solid #c5d9c6", borderRight: "1px solid #c5d9c6", borderBottom: "1px solid #c5d9c6" }}>
              <p className="font-sans font-medium text-[13px] leading-[1.5]" style={{ color: "#1a5c2e" }}>✓ Safe to plant in {locationName}</p>
              <p className="font-sans text-[11px] leading-[1.6] mt-1" style={{ color: "#1a5c2e" }}>
                Past your safe planting date ({fmt(cp?.lastFrostSafe)}) and no frost in the 14-day forecast.
              </p>
            </div>
          );
        }

        // Fallback: original simple frost action note
        if (schedule.frost_action) {
          return (
            <div className="mx-5 mb-4 px-4 py-3 rounded-[10px] border-l-[3px]" style={{ background: "#fdf0dc", borderLeftColor: "#d4922a", borderTop: "1px solid #f0d090", borderRight: "1px solid #f0d090", borderBottom: "1px solid #f0d090" }}>
              <p className="font-sans text-[13px] leading-[1.6]" style={{ color: "#8a5e1a" }}>
                <span className="font-medium">❄️ Frost sensitive:</span> {schedule.frost_action}
              </p>
            </div>
          );
        }
        return null;
      })()}

      {/* Harvest guidance */}
      {schedule?.harvest_guidance && (
        <div className="mx-5 mb-4 px-4 py-3 rounded-[10px]" style={{ background: "#f0f7e0", border: "1px solid #c6e0a0" }}>
          <p className="font-sans text-[13px] leading-[1.6]" style={{ color: "#3d5c1a" }}>
            <span className="font-medium">🥬 Harvest:</span> {schedule.harvest_guidance}
          </p>
        </div>
      )}

      {/* Watering season cards */}
      <div className="px-5 mb-5">
        <p className="font-sans font-medium text-[11px] text-sage uppercase tracking-wider mb-3">Watering schedule</p>
        {generating && !hasSchedule ? (
          <GeneratingState />
        ) : wateringRows.length > 0 ? (
          <>
            <div className="grid grid-cols-2 gap-3">
              {wateringRows.map(({ label, days }) => {
                const emoji = label === "Spring" ? "🌸" : label === "Summer" ? "☀️" : label === "Fall" ? "🍂" : "❄️";
                return (
                  <div key={label} className="p-4 rounded-2xl bg-parchment border border-border-color">
                    <p className="font-sans text-[11px] text-sage mb-1">{emoji} {label}</p>
                    {days != null ? (
                      <p className="font-serif font-medium text-[22px] text-forest">
                        {days}<span className="text-[13px] text-sage font-sans font-normal ml-1">days</span>
                      </p>
                    ) : (
                      <p className="font-serif text-[16px] text-sage">Dormant</p>
                    )}
                  </div>
                );
              })}
            </div>
            {(watering?.technique || watering?.notes) && (
              <p className="font-sans text-[12px] text-sage mt-3 leading-relaxed">
                {watering.technique ?? watering.notes}
              </p>
            )}
            {watering?.seasonal_notes && (
              <p className="font-sans text-[11px] text-sage mt-2 leading-relaxed italic">
                {watering.seasonal_notes}
              </p>
            )}
            {watering?.data_source && <SourceTag source={watering.data_source} />}
          </>
        ) : (
          <NoScheduleState onGenerate={handleManualGenerate} generating={generating} />
        )}
      </div>

      {/* Sun match context */}
      {sunMatch && (
        <div
          className="mx-5 mb-4 px-4 py-3 rounded-2xl flex items-start gap-2"
          style={{
            background: sunMatch.type === "good" ? "#e4ede5" : "#fdf0dc",
            border: `1px solid ${sunMatch.type === "good" ? "#c5d9c6" : "#f0d090"}`,
          }}
        >
          <span className="text-[14px] mt-0.5">{sunMatch.icon}</span>
          <p className="font-sans text-[12px] leading-relaxed" style={{ color: sunMatch.type === "good" ? "#3d7a52" : "#8a5e1a" }}>
            {sunMatch.label}
          </p>
        </div>
      )}

      {/* Seasonal tasks */}
      {isPremium && seasonalTasks && seasonalTasks.length > 0 && (
        <CollapsibleSection title="Seasonal tasks" defaultOpen>
          <div className="px-5 flex flex-col gap-2 mb-2">
            {seasonalTasks.map((item, i) => {
              const dotColor =
                item.priority === "critical" || item.priority === "high" ? "bg-terracotta" :
                item.priority === "medium" ? "bg-[#d4a853]" : "bg-sage";
              return (
                <div key={i} className="flex items-start gap-3 p-3 rounded-xl bg-parchment border border-border-color">
                  <div className={`w-2 h-2 rounded-full mt-1.5 shrink-0 ${dotColor}`} />
                  <div className="flex-1 min-w-0">
                    {item.month && (
                      <p className="font-sans font-medium text-[11px] text-sage uppercase tracking-wide">
                        {monthLabel(item.month)}{item.frost_related && <span className="ml-1">❄️</span>}
                      </p>
                    )}
                    {item.task && <p className="font-sans text-sm text-forest mt-0.5">{item.task}</p>}
                    {item.description && <p className="font-sans text-[11px] text-sage mt-0.5 leading-relaxed">{item.description}</p>}
                    {item.data_source && <SourceTag source={item.data_source} />}
                  </div>
                </div>
              );
            })}
            {schedule?.climate_warnings && schedule.climate_warnings.length > 0 && (
              <div className="p-3 rounded-xl bg-[#fff7ed] border border-[#fed7aa]">
                <p className="font-sans font-medium text-[11px] text-orange-700 mb-1">Climate notes</p>
                {schedule.climate_warnings.map((w, i) => (
                  <p key={i} className="font-sans text-[11px] text-orange-700 mt-0.5">• {w}</p>
                ))}
              </div>
            )}
          </div>
        </CollapsibleSection>
      )}

      {/* Feeding */}
      {isPremium && fertilizer?.schedule && fertilizer.schedule.length > 0 && (
        <CollapsibleSection title="Feeding">
          <div className="px-5 flex flex-col gap-3 mb-2">
            {fertilizer.schedule.map((phase, i) => (
              <div key={i} className="p-4 rounded-2xl bg-parchment border-l-[3px] border-[#d4a853] border-t border-r border-b border-border-color">
                {phase.phase && <p className="font-sans font-medium text-sm text-forest">{phase.phase}</p>}
                {(phase.months_start || phase.months_end) && (
                  <p className="font-sans text-[11px] text-sage mt-0.5">
                    {monthLabel(phase.months_start)}
                    {phase.months_end && phase.months_end !== phase.months_start && ` – ${monthLabel(phase.months_end)}`}
                  </p>
                )}
                {phase.npk && (
                  <span className="inline-block mt-1.5 px-2 py-0.5 rounded-full bg-[#f5e6c0] text-[#8a5e1a] font-sans font-medium text-[10px]">
                    NPK {phase.npk}
                  </span>
                )}
                {phase.product_type && <p className="font-sans text-[12px] text-forest mt-1 font-medium">{phase.product_type}</p>}
                {phase.frequency && <p className="font-sans text-[12px] text-sage mt-0.5">{phase.frequency}</p>}
                {phase.rationale && <p className="font-sans text-[11px] text-sage mt-1 italic">{phase.rationale}</p>}
                {phase.application_method && <p className="font-sans text-[11px] text-sage mt-1">{phase.application_method}</p>}
                {phase.data_source && <SourceTag source={phase.data_source} />}
              </div>
            ))}
            {fertilizer.organic_alternatives && fertilizer.organic_alternatives.length > 0 && (
              <div className="p-3 rounded-xl bg-[#d4e6d5]">
                <p className="font-sans text-[11px] text-forest font-medium mb-1.5">Organic alternatives</p>
                <div className="flex flex-wrap gap-1.5">
                  {fertilizer.organic_alternatives.map((alt, i) => (
                    <span key={i} className="px-2 py-0.5 bg-white/60 rounded-full font-sans text-[10px] text-forest">{alt}</span>
                  ))}
                </div>
              </div>
            )}
            {fertilizer.climate_note && <p className="font-sans text-[11px] text-sage mt-1 leading-relaxed">{fertilizer.climate_note}</p>}
          </div>
        </CollapsibleSection>
      )}

      {/* Pruning */}
      {isPremium && pruning && pruning.length > 0 && (
        <CollapsibleSection title="Pruning">
          <div className="px-5 flex flex-col gap-3 mb-2">
            {pruning.map((item, i) => (
              <div key={i} className="p-4 rounded-2xl bg-parchment border border-border-color">
                {item.task && <p className="font-sans font-medium text-sm text-forest">{item.task}</p>}
                {item.timing_months && item.timing_months.length > 0 && (
                  <p className="font-sans text-[12px] text-sage mt-0.5">{item.timing_months.map(monthLabel).join(", ")}</p>
                )}
                {!item.timing_months?.length && item.timing && (
                  <p className="font-sans text-[12px] text-sage mt-0.5">{item.timing}</p>
                )}
                {item.technique && <p className="font-sans text-[11px] text-sage mt-1 leading-relaxed">{item.technique}</p>}
                {(item.climate_consideration ?? item.notes) && (
                  <p className="font-sans text-[11px] text-sage mt-1 italic">{item.climate_consideration ?? item.notes}</p>
                )}
                {item.data_source && <SourceTag source={item.data_source} />}
              </div>
            ))}
          </div>
        </CollapsibleSection>
      )}

      {/* Premium upsell */}
      {!isPremium && hasSchedule && (
        <div className="mx-5 mb-5"><LockedTab /></div>
      )}

      <BottomNav />
    </div>
  );
}

/* ---------- CollapsibleSection ---------- */

function CollapsibleSection({
  title, children, defaultOpen = false,
}: {
  title: string;
  children: ReactNode;
  defaultOpen?: boolean;
}) {
  const [open, setOpen] = useState(defaultOpen);
  return (
    <div className="mb-2">
      <button
        className="flex items-center justify-between w-full px-5 py-3"
        onClick={() => setOpen(v => !v)}
      >
        <p className="font-sans font-medium text-[11px] text-sage uppercase tracking-wider">{title}</p>
        {open ? <ChevronUp size={14} className="text-sage" /> : <ChevronDown size={14} className="text-sage" />}
      </button>
      {open && children}
    </div>
  );
}
