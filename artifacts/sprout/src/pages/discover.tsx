import { useMemo } from "react";
import { format, differenceInDays, isBefore, startOfDay } from "date-fns";
import {
  useGetMe,
  useListPlants,
  getGetMeQueryKey,
  getListPlantsQueryKey,
} from "@workspace/api-client-react";
import BottomNav from "@/components/BottomNav";
import { getMonthlyDayLengths } from "@/lib/sunCalc";

// ── Types ─────────────────────────────────────────────────────────────────────

interface ClimateProfile {
  zone?: string;
  displayName?: string;
  lat?: number;
  lon?: number;
  lastFrost?: string | null;
  lastFrostSafe?: string | null;
  firstFrost?: string | null;
  growingSeasonDays?: number;
  frostFree?: boolean;
}

// ── Helpers ───────────────────────────────────────────────────────────────────

function currentSeason(): "spring" | "summer" | "fall" | "winter" {
  const m = new Date().getMonth();
  if ([2, 3, 4].includes(m)) return "spring";
  if ([5, 6, 7].includes(m)) return "summer";
  if ([8, 9, 10].includes(m)) return "fall";
  return "winter";
}

function seasonEmoji(s: string) {
  return s === "spring" ? "🌱" : s === "summer" ? "☀️" : s === "fall" ? "🍂" : "❄️";
}

function seasonLabel(s: string) {
  return s.charAt(0).toUpperCase() + s.slice(1);
}

function parseMMDD(mmdd: string | null | undefined, year: number): Date | null {
  if (!mmdd) return null;
  const [mm, dd] = mmdd.split("-").map(Number);
  if (!mm || !dd) return null;
  return new Date(year, mm - 1, dd);
}

function formatShortDate(d: Date) {
  return format(d, "MMM d");
}

// ── Section: Daylight chart ───────────────────────────────────────────────────

function DaylightChart({ lat, lon }: { lat: number; lon: number }) {
  const data = useMemo(() => getMonthlyDayLengths(lat, lon), [lat, lon]);
  const maxHours = Math.max(...data.map(d => d.hours));
  const minHours = Math.min(...data.map(d => d.hours));
  const currentMonth = new Date().getMonth();

  const seasonColors: Record<string, string> = {
    spring: "#3d7a52",
    summer: "#c0572a",
    fall: "#c97d1a",
    winter: "#4a9ab5",
  };

  return (
    <div className="bg-parchment rounded-2xl border border-border-color p-4">
      <p className="font-sans font-medium text-[11px] text-sage uppercase tracking-wider mb-1">Daylight through the year</p>
      <p className="font-sans text-[12px] text-sage mb-4">{maxHours}h peak · {minHours}h low</p>
      <div className="flex items-end gap-[3px] h-20">
        {data.map(({ month, month_index, hours, season }) => {
          const pct = ((hours - minHours) / (maxHours - minHours)) * 100;
          const barHeight = 20 + (pct / 100) * 80;
          const isCurrentMonth = month_index === currentMonth;
          const color = seasonColors[season];
          return (
            <div key={month_index} className="flex-1 flex flex-col items-center justify-end gap-1">
              <div
                className="w-full rounded-t-sm transition-all"
                style={{
                  height: `${barHeight}%`,
                  background: color,
                  opacity: isCurrentMonth ? 1 : 0.45,
                }}
              />
              <span
                className="font-sans text-[8px] uppercase"
                style={{ color: isCurrentMonth ? "#1c3a28" : "#7a9e7e" }}
              >
                {month}
              </span>
            </div>
          );
        })}
      </div>
    </div>
  );
}

// ── Section: Season progress ──────────────────────────────────────────────────

function SeasonProgress({ cp }: { cp: ClimateProfile }) {
  const today = new Date();
  const year = today.getFullYear();

  if (cp.frostFree) {
    return (
      <div className="bg-parchment rounded-2xl border border-border-color p-4">
        <p className="font-sans font-medium text-[11px] text-sage uppercase tracking-wider mb-1">Growing season</p>
        <p className="font-serif text-[18px] text-forest">Year-round growing 🌴</p>
        <p className="font-sans text-[12px] text-sage mt-1">Frost-free zone — your garden grows all year.</p>
      </div>
    );
  }

  const safeDate = parseMMDD(cp.lastFrostSafe ?? cp.lastFrost, year);
  const firstFrostDate = parseMMDD(cp.firstFrost, year);

  if (!safeDate || !firstFrostDate) return null;

  const totalDays = differenceInDays(firstFrostDate, safeDate);
  const elapsed = Math.max(0, differenceInDays(today, safeDate));
  const pct = Math.min(100, Math.max(0, Math.round((elapsed / totalDays) * 100)));
  const daysLeft = Math.max(0, differenceInDays(firstFrostDate, today));
  const isActive = today >= safeDate && today <= firstFrostDate;

  return (
    <div className="bg-parchment rounded-2xl border border-border-color p-4">
      <div className="flex items-center justify-between mb-3">
        <p className="font-sans font-medium text-[11px] text-sage uppercase tracking-wider">Growing season</p>
        <span className="font-sans text-[11px] text-sage">{cp.growingSeasonDays ?? totalDays} days total</span>
      </div>
      <div className="relative h-2 bg-sage-light rounded-full overflow-hidden mb-3">
        <div
          className="absolute left-0 top-0 h-full rounded-full transition-all"
          style={{ width: `${pct}%`, background: "linear-gradient(90deg, #3d7a52, #7a9e7e)" }}
        />
      </div>
      <div className="flex justify-between items-end">
        <div>
          <p className="font-sans text-[10px] text-sage uppercase tracking-wide">Safe to plant</p>
          <p className="font-sans font-medium text-[13px] text-forest">{formatShortDate(safeDate)}</p>
        </div>
        {isActive && (
          <div className="text-center">
            <p className="font-serif text-[22px] text-forest">{daysLeft}</p>
            <p className="font-sans text-[10px] text-sage">days left</p>
          </div>
        )}
        <div className="text-right">
          <p className="font-sans text-[10px] text-sage uppercase tracking-wide">First frost</p>
          <p className="font-sans font-medium text-[13px] text-forest">{formatShortDate(firstFrostDate)}</p>
        </div>
      </div>
    </div>
  );
}

// ── Section: On this day ──────────────────────────────────────────────────────

function OnThisDay({ plants }: { plants: { id: number; commonName: string; nickname: string | null; displayPhotoUrl: string | null; tagPhotoUrl: string | null; createdAt: string }[] }) {
  const today = new Date();
  const todayMMDD = format(today, "MM-dd");
  const thisYear = today.getFullYear();

  const memories = plants.filter(p => {
    if (!p.createdAt) return false;
    const addedYear = new Date(p.createdAt).getFullYear();
    if (addedYear >= thisYear) return false;
    const addedMMDD = format(new Date(p.createdAt), "MM-dd");
    return addedMMDD === todayMMDD;
  });

  const oldest = [...plants].sort((a, b) =>
    new Date(a.createdAt ?? 0).getTime() - new Date(b.createdAt ?? 0).getTime()
  ).slice(0, 1)[0];

  const showMemory = memories.length > 0 ? memories[0] : oldest;

  if (!showMemory) return null;

  const yearsAgo = showMemory.createdAt
    ? thisYear - new Date(showMemory.createdAt).getFullYear()
    : 0;
  const addedDate = showMemory.createdAt ? format(new Date(showMemory.createdAt), "MMMM d, yyyy") : "";
  const isActualMemory = memories.length > 0 && yearsAgo > 0;

  return (
    <div className="bg-parchment rounded-2xl border border-border-color overflow-hidden">
      <div className="flex gap-3 p-4">
        {(showMemory.displayPhotoUrl ?? showMemory.tagPhotoUrl) ? (
          <img
            src={(showMemory.displayPhotoUrl ?? showMemory.tagPhotoUrl)!}
            alt={showMemory.nickname ?? showMemory.commonName}
            className="w-16 h-16 rounded-xl object-cover shrink-0"
          />
        ) : (
          <div className="w-16 h-16 rounded-xl bg-sage-light flex items-center justify-center shrink-0">
            <span className="text-[28px]">🌿</span>
          </div>
        )}
        <div className="flex-1 min-w-0 flex flex-col justify-center">
          <p className="font-sans font-medium text-[11px] text-sage uppercase tracking-wider mb-0.5">
            {isActualMemory ? "On this day" : "Your first plant"}
          </p>
          <p className="font-serif text-[16px] text-forest leading-tight">
            {showMemory.nickname ?? showMemory.commonName}
          </p>
          <p className="font-sans text-[11px] text-sage mt-0.5">
            {isActualMemory
              ? `Added ${yearsAgo} year${yearsAgo !== 1 ? "s" : ""} ago · ${addedDate}`
              : addedDate ? `Added ${addedDate}` : ""}
          </p>
        </div>
      </div>
    </div>
  );
}

// ── Section: Coming up ────────────────────────────────────────────────────────

function ComingUp({ plants }: { plants: { id: number; commonName: string; nickname: string | null; nextTask?: { dueDate: string; taskType: string; taskTitle: string } | null }[] }) {
  const today = startOfDay(new Date());

  const upcoming = plants
    .filter(p => p.nextTask?.dueDate)
    .map(p => ({
      plantName: p.nickname ?? p.commonName,
      taskTitle: p.nextTask!.taskTitle,
      dueDate: p.nextTask!.dueDate,
    }))
    .sort((a, b) => a.dueDate.localeCompare(b.dueDate))
    .slice(0, 4);

  if (upcoming.length === 0) return null;

  return (
    <div>
      <p className="font-sans font-medium text-[11px] text-sage uppercase tracking-wider mb-2">Coming up</p>
      <div className="flex flex-col gap-2">
        {upcoming.map((item, i) => {
          const dueDate = new Date(item.dueDate);
          const daysUntil = differenceInDays(startOfDay(dueDate), today);
          const isOverdue = isBefore(dueDate, today);
          return (
            <div key={i} className="flex items-center gap-3 p-3 rounded-xl bg-parchment border border-border-color">
              <div className="flex-1 min-w-0">
                <p className="font-sans font-medium text-sm text-forest truncate">{item.taskTitle}</p>
                <p className="font-sans text-[11px] text-sage truncate">{item.plantName}</p>
              </div>
              <span className={`font-sans text-[11px] shrink-0 ${isOverdue ? "text-terracotta" : "text-sage"}`}>
                {isOverdue ? "Overdue" : daysUntil === 0 ? "Today" : daysUntil === 1 ? "Tomorrow" : `In ${daysUntil}d`}
              </span>
            </div>
          );
        })}
      </div>
    </div>
  );
}

// ── Main ──────────────────────────────────────────────────────────────────────

export default function Memory() {
  const { data: me } = useGetMe({ query: { queryKey: getGetMeQueryKey() } });
  const { data: plants } = useListPlants({}, { query: { queryKey: getListPlantsQueryKey({}) } });

  const cp = me?.climateProfile as ClimateProfile | null;
  const lat = cp?.lat;
  const lon = cp?.lon;
  const season = currentSeason();
  const hasSunData = lat !== undefined && lon !== undefined;

  const plantList = (plants ?? [] as unknown[]) as {
    id: number;
    commonName: string;
    nickname: string | null;
    displayPhotoUrl: string | null;
    tagPhotoUrl: string | null;
    createdAt: string;
    nextTask?: { dueDate: string; taskType: string; taskTitle: string } | null;
  }[];

  if (!me?.climateProfile) {
    return (
      <div className="min-h-[100dvh] bg-cream pb-24 max-w-[480px] mx-auto">
        <div className="px-5 pt-6 pb-2">
          <p className="font-sans font-medium text-[11px] text-sage uppercase tracking-widest mb-0.5">
            {format(new Date(), "MMMM yyyy").toUpperCase()}
          </p>
          <h1 className="font-serif text-[28px] text-forest">Your garden's story</h1>
        </div>
        <div className="flex flex-col items-center gap-3 px-5 py-16 text-center">
          <span className="text-[40px]">📍</span>
          <p className="font-serif font-medium text-base text-forest">Set your location first</p>
          <p className="font-sans text-sm text-sage">Add your city in Settings to unlock seasonal tracking and daylight data.</p>
        </div>
        <BottomNav />
      </div>
    );
  }

  return (
    <div className="min-h-[100dvh] bg-cream pb-24 max-w-[480px] mx-auto">

      {/* Header */}
      <div className="px-5 pt-6 pb-4">
        <p className="font-sans font-medium text-[11px] text-sage uppercase tracking-widest mb-0.5">
          {format(new Date(), "MMMM yyyy").toUpperCase()}
        </p>
        <h1 className="font-serif text-[28px] text-forest">Your garden's story</h1>
        <div className="mt-2 inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full bg-forest">
          <span className="text-[12px]">{seasonEmoji(season)}</span>
          <span className="font-sans text-[11px] text-cream">
            {seasonLabel(season)} {cp?.zone ? `· Zone ${cp.zone}` : ""}
          </span>
        </div>
      </div>

      <div className="px-5 flex flex-col gap-5">

        {/* C2: On this day */}
        {plantList.length > 0 && (
          <div>
            <OnThisDay plants={plantList} />
          </div>
        )}

        {/* C3: Season progress */}
        {cp && <SeasonProgress cp={cp} />}

        {/* C4: Coming up */}
        <ComingUp plants={plantList} />

        {/* C5: Daylight chart */}
        {hasSunData && <DaylightChart lat={lat!} lon={lon!} />}

        {/* Empty state */}
        {plantList.length === 0 && (
          <div className="flex flex-col items-center gap-3 py-10 text-center">
            <span className="text-[48px]">🌱</span>
            <p className="font-serif font-medium text-base text-forest">No plants yet</p>
            <p className="font-sans text-sm text-sage">Add your first plant and Sprout will start tracking your garden's story.</p>
          </div>
        )}
      </div>

      <BottomNav />
    </div>
  );
}
