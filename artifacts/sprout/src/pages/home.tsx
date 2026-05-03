import { useState, useEffect, useRef } from "react";
import { useLocation } from "wouter";
import { format, isToday, isBefore, parseISO, startOfDay, addDays } from "date-fns";
import {
  useGetDashboardSummary,
  useGetMe,
  useListTasks,
  useListPlants,
  useCompleteTask,
  getListTasksQueryKey,
  getGetDashboardSummaryQueryKey,
  getGetMeQueryKey,
  getListPlantsQueryKey,
} from "@workspace/api-client-react";
import type { Task } from "@workspace/api-client-react";
import { useQueryClient } from "@tanstack/react-query";
import { useToast } from "@/hooks/use-toast";
import BottomNav from "@/components/BottomNav";
import { Droplets, Sprout, Scissors, Calendar, Snowflake, Check, Sun } from "lucide-react";
import { useUser } from "@clerk/react";
import { getDailyData } from "@/lib/sunCalc";

// ── Types ─────────────────────────────────────────────────────────────────────

interface HomeSummary {
  weekly_summary: string;
  seasonal_headline: string;
  seasonal_subtext: string;
  season: string;
}

interface ClimateProfile {
  zone?: string;
  displayName?: string;
  growingSeasonDays?: number;
  frostFree?: boolean;
  lat?: number;
  lon?: number;
}

// ── Home summary caching ──────────────────────────────────────────────────────

function getISOWeekKey(): string {
  const d = new Date();
  const tmp = new Date(Date.UTC(d.getFullYear(), d.getMonth(), d.getDate()));
  const day = tmp.getUTCDay() || 7;
  tmp.setUTCDate(tmp.getUTCDate() + 4 - day);
  const yearStart = new Date(Date.UTC(tmp.getUTCFullYear(), 0, 1));
  const week = Math.ceil((((tmp.getTime() - yearStart.getTime()) / 86400000) + 1) / 7);
  return `${tmp.getUTCFullYear()}-W${week}`;
}

function getCachedSummary(): HomeSummary | null {
  try {
    const key = `sprout_home_summary_${getISOWeekKey()}`;
    const raw = localStorage.getItem(key);
    return raw ? JSON.parse(raw) as HomeSummary : null;
  } catch { return null; }
}

function cacheSummary(data: HomeSummary) {
  try {
    localStorage.setItem(`sprout_home_summary_${getISOWeekKey()}`, JSON.stringify(data));
  } catch {}
}

// ── Task icon ─────────────────────────────────────────────────────────────────

function taskIconBg(taskType: string): string {
  switch (taskType) {
    case "watering":    return "#ddf0f7";
    case "fertilizing": return "#fdf2dc";
    case "frost_alert": return "rgba(192,87,42,0.1)";
    default:            return "#e4ede5";
  }
}

function taskIconEl(taskType: string) {
  switch (taskType) {
    case "watering":    return <Droplets size={17} className="text-[#4a9ab5]" />;
    case "fertilizing": return <Sprout size={17} className="text-amber" />;
    case "pruning":     return <Scissors size={17} className="text-forest" />;
    case "frost_alert": return <Snowflake size={17} style={{ color: "#c0572a" }} />;
    default:            return <Calendar size={17} className="text-sage" />;
  }
}

// ── Task card ─────────────────────────────────────────────────────────────────

function TaskCard({ task, onComplete }: { task: Task; onComplete: (id: number) => void }) {
  const [completing, setCompleting] = useState(false);
  const [expanded, setExpanded] = useState(false);

  if (completing) return null;

  const detail = task.taskDetail ?? "";
  const isOverdue = !task.completedAt && isBefore(parseISO(task.dueDate), startOfDay(new Date()));

  return (
    <div
      className="rounded-2xl border overflow-hidden"
      style={{ background: "#faf6ef", borderColor: "#e0d8cc", borderRadius: 14 }}
      data-testid={`task-card-${task.id}`}
      onClick={() => detail && setExpanded(e => !e)}
    >
      {/* Collapsed row — ~56px */}
      <div className="flex items-center gap-3 px-3.5 py-3">
        <div
          className="w-9 h-9 rounded-[10px] flex items-center justify-center shrink-0"
          style={{ background: taskIconBg(task.taskType) }}
        >
          {taskIconEl(task.taskType)}
        </div>
        <div className="flex-1 min-w-0">
          <p className="font-sans font-medium text-[11px] text-sage leading-none mb-0.5 truncate">{task.plantName}</p>
          <p className={`font-sans font-medium text-[14px] leading-tight truncate ${isOverdue ? "text-terracotta" : "text-forest"}`}>{task.taskTitle}</p>
        </div>
        <button
          className="shrink-0 w-6 h-6 rounded-full border-[1.5px] border-[#b8d8ba] flex items-center justify-center active:scale-90 transition-transform"
          onClick={(e) => { e.stopPropagation(); setCompleting(true); onComplete(task.id); }}
          aria-label="Complete task"
          data-testid={`complete-task-${task.id}`}
        >
          <Check size={12} className="text-forest" />
        </button>
      </div>
      {/* Expanded detail — slides open */}
      <div style={{ maxHeight: expanded ? "200px" : "0px", overflow: "hidden", transition: "max-height 250ms ease" }}>
        <div className="px-3.5 pb-3 pt-2.5 border-t border-[#e0d8cc]">
          <p className="font-sans text-[13px] text-sage leading-relaxed">{detail}</p>
          {task.npkNote && (
            <span className="inline-block mt-1.5 px-2 py-0.5 rounded-full bg-amber-light text-amber font-sans font-medium text-[10px]">{task.npkNote}</span>
          )}
        </div>
      </div>
    </div>
  );
}

// ── Season icon ───────────────────────────────────────────────────────────────

function seasonEmoji(season: string) {
  return season === "spring" ? "🌱" : season === "summer" ? "☀️" : season === "fall" ? "🍂" : "❄️";
}

function seasonBg(season: string) {
  return season === "spring" ? "linear-gradient(135deg, #2a5438, #3d7a52)"
    : season === "summer" ? "linear-gradient(135deg, #c0572a, #d4722e)"
    : season === "fall"   ? "linear-gradient(135deg, #8a4a1a, #c97d1a)"
    : "linear-gradient(135deg, #2a3a4a, #1c3a28)";
}

// ── Main component ─────────────────────────────────────────────────────────────

export default function Home() {
  const [, navigate] = useLocation();
  const { user: clerkUser } = useUser();
  const queryClient = useQueryClient();
  const { toast } = useToast();
  const today = new Date();
  const todayStr = format(today, "yyyy-MM-dd");

  const { data: me } = useGetMe({ query: { queryKey: getGetMeQueryKey() } });
  const { data: dashboard } = useGetDashboardSummary({ query: { queryKey: getGetDashboardSummaryQueryKey() } });
  const { data: todayTasks } = useListTasks({ date: todayStr }, { query: { queryKey: getListTasksQueryKey({ date: todayStr }) } });
  const { data: plants } = useListPlants({}, { query: { queryKey: getListPlantsQueryKey({}) } });
  const { mutate: completeTask } = useCompleteTask();

  const [summary, setSummary] = useState<HomeSummary | null>(() => getCachedSummary());
  const [summaryLoading, setSummaryLoading] = useState(false);
  const fetchedRef = useRef(false);

  const cp = me?.climateProfile as ClimateProfile | null;
  const lat = cp?.lat;
  const lon = cp?.lon;
  const sunData = (lat !== undefined && lon !== undefined) ? getDailyData(lat, lon) : null;

  useEffect(() => {
    if (fetchedRef.current || !me?.climateProfile || summary) return;
    fetchedRef.current = true;
    setSummaryLoading(true);
    fetch("/api/ai/home-summary", { method: "POST" })
      .then(r => r.ok ? r.json() : null)
      .then((data: HomeSummary | null) => { if (data) { cacheSummary(data); setSummary(data); } })
      .catch(() => {})
      .finally(() => setSummaryLoading(false));
  }, [me?.climateProfile, summary]);

  const handleComplete = (taskId: number) => {
    completeTask({ taskId }, {
      onSuccess: () => {
        queryClient.invalidateQueries({ queryKey: getListTasksQueryKey({ date: todayStr }) });
        queryClient.invalidateQueries({ queryKey: getGetDashboardSummaryQueryKey() });
      },
      onError: () => toast({ title: "Something went wrong — please try again.", variant: "destructive" }),
    });
  };

  const firstName = me?.firstName ?? clerkUser?.firstName ?? "there";
  const greeting = (() => {
    const h = today.getHours();
    return h < 12 ? "Good morning" : h < 17 ? "Good afternoon" : "Good evening";
  })();
  const dayLabel = format(today, "EEEE, MMMM d").toUpperCase();

  // Week strip
  const weekDays = Array.from({ length: 7 }, (_, i) => {
    const d = addDays(startOfDay(today), i - 3);
    return {
      date: d,
      label: format(d, "EEE").slice(0, 2).toUpperCase(),
      isToday: isToday(d),
      isPast: isBefore(d, startOfDay(today)),
      isFuture: !isToday(d) && !isBefore(d, startOfDay(today)),
    };
  });
  const weekActivity = dashboard?.weeklyActivity ?? [];
  const getActivity = (d: Date) => weekActivity.find(a => a.date === format(d, "yyyy-MM-dd"));

  // Garden snapshot
  const activeTasks = (todayTasks ?? []).filter(t => !t.completedAt);
  const overdueTasks = activeTasks.filter(t => isBefore(parseISO(t.dueDate), startOfDay(today)));
  const todayOnlyTasks = activeTasks.filter(t => !isBefore(parseISO(t.dueDate), startOfDay(today)));
  const overdueIds = new Set(overdueTasks.map(t => t.plantId).filter(Boolean) as number[]);
  const todayIds = new Set(todayOnlyTasks.map(t => t.plantId).filter(Boolean) as number[]);

  const allPlants = plants ?? [];
  const snapshotPlants = [...allPlants]
    .sort((a, b) => {
      const aUrgency = overdueIds.has(a.id) ? 0 : todayIds.has(a.id) ? 1 : 2;
      const bUrgency = overdueIds.has(b.id) ? 0 : todayIds.has(b.id) ? 1 : 2;
      return aUrgency - bUrgency;
    })
    .slice(0, 3);

  const pendingCount = activeTasks.length;

  return (
    <div className="min-h-[100dvh] bg-cream pb-20 max-w-[480px] mx-auto">

      {/* ── A2: Greeting ─────────────────────────────────────────── */}
      <div className="px-5 pt-6 pb-3">
        <p className="font-sans font-medium text-[11px] text-sage uppercase tracking-widest">{dayLabel}</p>
        <h1 className="font-serif text-[30px] text-forest leading-tight mt-0.5">
          {greeting}, {firstName}
        </h1>
        {pendingCount > 0 && (
          <p className="font-sans text-[13px] text-sage mt-1">
            {pendingCount} task{pendingCount !== 1 ? "s" : ""} need attention today
          </p>
        )}
      </div>

      {/* ── A3: AI weekly summary ─────────────────────────────────── */}
      {(summaryLoading || summary) && (
        <div className="mx-5 mb-3 p-4 rounded-2xl bg-parchment border border-border-color">
          {summaryLoading && !summary ? (
            <div className="flex items-center gap-2">
              <div className="w-4 h-4 rounded-full border-2 border-sage border-t-transparent animate-spin" />
              <p className="font-sans text-[13px] text-sage">Reading your garden…</p>
            </div>
          ) : summary?.weekly_summary ? (
            <p className="font-sans text-[13px] text-forest leading-relaxed">{summary.weekly_summary}</p>
          ) : null}
        </div>
      )}

      {/* ── A4: Climate pill ──────────────────────────────────────── */}
      {cp && (
        <div className="px-5 mb-4">
          <div className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full bg-forest">
            <span className="font-sans text-[11px] text-cream">
              {[cp.zone ? `Zone ${cp.zone}` : null, cp.displayName, `${cp.frostFree ? 365 : (cp.growingSeasonDays ?? 0)} growing days`].filter(Boolean).join(" · ")}
            </span>
          </div>
        </div>
      )}

      {/* ── A5: Sun strip ─────────────────────────────────────────── */}
      {sunData && (
        <div className="px-5 mb-4">
          <div className="grid grid-cols-4 gap-2">
            {[
              { label: "Sunrise", value: sunData.sunrise, icon: "🌅" },
              { label: "Solar noon", value: sunData.solar_noon, icon: "☀️" },
              { label: "Sunset", value: sunData.sunset, icon: "🌇" },
              { label: "Daylight", value: sunData.day_length_formatted, icon: "⏱" },
            ].map(({ label, value, icon }) => (
              <div key={label} className="bg-parchment rounded-[14px] border border-border-color px-2 py-3 flex flex-col items-center gap-1">
                <span className="text-[16px]">{icon}</span>
                <p className="font-sans font-medium text-[11px] text-forest text-center leading-none">{value}</p>
                <p className="font-sans text-[9px] text-sage text-center uppercase tracking-wide leading-none">{label}</p>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* ── A6: Seasonal intelligence card ────────────────────────── */}
      {summary?.seasonal_headline && (
        <div className="mx-5 mb-4 rounded-2xl overflow-hidden" style={{ background: seasonBg(summary.season) }}>
          <div className="px-4 py-4">
            <div className="flex items-center gap-2 mb-2">
              <span className="text-[22px]">{seasonEmoji(summary.season)}</span>
              <p className="font-sans font-medium text-[11px] text-cream/70 uppercase tracking-widest">{summary.season}</p>
            </div>
            <p className="font-serif text-[18px] text-cream leading-snug">{summary.seasonal_headline}</p>
            {summary.seasonal_subtext && (
              <p className="font-sans text-[12px] text-cream/80 mt-1.5 leading-relaxed">{summary.seasonal_subtext}</p>
            )}
          </div>
        </div>
      )}

      {/* ── A7: Garden snapshot ───────────────────────────────────── */}
      <div className="mx-5 mb-4" style={{ marginTop: 10 }}>
        <div className="rounded-[18px] border border-[#e0d8cc]" style={{ background: "#faf6ef", padding: 14 }}>
          <div className="flex items-center justify-between">
            <p className="font-serif font-medium text-[16px] text-forest">Your garden today</p>
            <p className="font-sans text-[10px] text-sage">{allPlants.length} plant{allPlants.length !== 1 ? "s" : ""}</p>
          </div>
          {allPlants.length === 0 ? (
            <p className="font-sans text-[12px] text-sage italic text-center mt-4 pb-1">Add your first plant →</p>
          ) : (
            <>
              <div className="flex gap-2 mt-3">
                {snapshotPlants.map(plant => {
                  const isOverduePlant = overdueIds.has(plant.id);
                  const isTodayPlant = todayIds.has(plant.id);
                  const dotColor = isOverduePlant ? "#f44336" : isTodayPlant ? "#ff9800" : "#4caf50";
                  const cellBg = (isOverduePlant || isTodayPlant) ? "#fdf8f0" : "#f4f9f4";
                  const cellBorder = (isOverduePlant || isTodayPlant) ? "#e8d4b0" : "#b8d8ba";
                  const statusText = isOverduePlant ? "Overdue" : isTodayPlant ? "Due today" : "All good";
                  const statusColor = (isOverduePlant || isTodayPlant) ? "#c0572a" : "#7a9e7e";
                  return (
                    <button
                      key={plant.id}
                      className="flex-1 flex flex-col items-center relative"
                      style={{ background: cellBg, border: `1px solid ${cellBorder}`, borderRadius: 11, padding: "10px 9px" }}
                      onClick={() => navigate(`/plant/${plant.id}`)}
                    >
                      <div
                        className="absolute rounded-full border-[1.5px] border-white"
                        style={{ top: 6, right: 6, width: 7, height: 7, background: dotColor }}
                      />
                      {plant.displayPhotoUrl ? (
                        <img src={plant.displayPhotoUrl} alt="" className="w-10 h-10 rounded-full object-cover mb-1.5" />
                      ) : (
                        <div className="w-10 h-10 rounded-full bg-sage-light flex items-center justify-center mb-1.5">
                          <span className="text-[18px]">🌿</span>
                        </div>
                      )}
                      <p className="font-sans font-semibold text-[9px] text-forest text-center leading-tight line-clamp-2">
                        {plant.nickname ?? plant.commonName}
                      </p>
                      <p className="font-sans text-[8px] text-center mt-0.5" style={{ color: statusColor }}>{statusText}</p>
                    </button>
                  );
                })}
              </div>
              {allPlants.length > 3 && (
                <p className="font-sans text-[10px] text-sage text-center mt-2">+ {allPlants.length - 3} more plants</p>
              )}
            </>
          )}
        </div>
      </div>

      {/* ── A8: Today's tasks (max 3) ─────────────────────────────── */}
      <div className="px-5 mt-2">
        <div className="flex items-center justify-between mb-3">
          <h2 className="font-serif text-[18px] text-forest">Today</h2>
          {pendingCount > 3 && (
            <span className="font-sans text-[12px] text-sage">{pendingCount} tasks</span>
          )}
        </div>
        {activeTasks.length === 0 ? (
          <div className="flex flex-col items-center gap-3 py-10 text-center">
            <Sun size={32} className="text-sage opacity-40" />
            <p className="font-serif text-lg text-forest">All done for today</p>
            <p className="font-sans text-sm text-sage">Your garden is well looked after.</p>
          </div>
        ) : (
          <div className="flex flex-col gap-2">
            {activeTasks.slice(0, 3).map(task => (
              <TaskCard key={task.id} task={task} onComplete={handleComplete} />
            ))}
            {activeTasks.length > 3 ? (
              <button
                onClick={() => navigate("/garden?tab=Calendar")}
                className="font-sans text-[12px] text-sage text-center py-1 w-full active:opacity-70 transition-opacity"
                data-testid="see-week-plan-link"
              >
                See this week's plan →
              </button>
            ) : activeTasks.length > 0 ? (
              <button
                onClick={() => navigate("/garden?tab=Calendar")}
                className="font-sans text-[12px] text-sage text-center py-1 w-full active:opacity-70 transition-opacity"
              >
                See this week's plan →
              </button>
            ) : null}
          </div>
        )}
      </div>

      {/* ── A9: Week bar strip ────────────────────────────────────── */}
      <div className="px-5 mt-6 mb-2">
        <div className="flex justify-between items-end">
          {weekDays.map(({ date, label, isToday: todayDay, isPast, isFuture }) => {
            const act = getActivity(date);
            const hasCompleted = (act?.completedCount ?? 0) > 0;
            const hasTasks = (act?.taskCount ?? 0) > 0;
            const dayNum = format(date, "d");

            let barBg = "";
            let numColor = "text-sage";
            if (todayDay) {
              barBg = "bg-terracotta";
              numColor = "text-terracotta";
            } else if (isPast && hasCompleted) {
              barBg = "bg-forest";
              numColor = "text-forest";
            } else if (isPast) {
              barBg = "bg-border-color";
              numColor = "text-sage opacity-50";
            } else if (isFuture && hasTasks) {
              barBg = "bg-sage-light border border-sage";
              numColor = "text-sage";
            } else {
              barBg = "border border-border-color";
              numColor = "text-sage opacity-30";
            }

            return (
              <div key={date.toISOString()} className="flex flex-col items-center gap-1.5">
                <span className="font-sans text-[9px] text-sage uppercase">{label}</span>
                <div className={`w-7 h-8 rounded-md ${barBg}`} />
                <span className={`font-sans font-medium text-[11px] ${numColor}`}>{dayNum}</span>
              </div>
            );
          })}
        </div>
      </div>

      <BottomNav />
    </div>
  );
}
