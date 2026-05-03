import { useState } from "react";
import { Link, useLocation } from "wouter";
import { useListPlants, useDeletePlant, getListPlantsQueryKey, useListTasks, getListTasksQueryKey } from "@workspace/api-client-react";
import type { Plant } from "@workspace/api-client-react";
import { format } from "date-fns";
import { useQueryClient } from "@tanstack/react-query";
import { useToast } from "@/hooks/use-toast";
import BottomNav from "@/components/BottomNav";
import { Droplets, Sprout, Scissors, Calendar, Leaf, ShoppingCart, Trash2 } from "lucide-react";
import GardenMapInline from "./garden-map";

const GARDEN_TABS = ["Map", "List", "Calendar", "Shopping"] as const;
type GardenTab = typeof GARDEN_TABS[number];

const PLANT_FILTERS = ["All", "Indoor", "Outdoor", "Needs attention"] as const;
type PlantFilter = typeof PLANT_FILTERS[number];

function taskTypeIcon(type: string) {
  switch (type) {
    case "watering":    return <Droplets size={12} className="text-[#5aaac4]" />;
    case "fertilizing": return <Sprout size={12} className="text-[#d4a853]" />;
    case "pruning":     return <Scissors size={12} className="text-forest" />;
    default:            return <Calendar size={12} className="text-sage" />;
  }
}

function PlantFallback() {
  return (
    <div className="w-full h-full flex items-center justify-center bg-[#e8f0e8]">
      <Leaf size={32} className="text-sage" />
    </div>
  );
}

function PlantCard({ plant, onDelete }: { plant: Plant; onDelete: (id: number) => void }) {
  const [confirmDelete, setConfirmDelete] = useState(false);

  return (
    <div className="relative" data-testid={`plant-card-${plant.id}`}>
      {confirmDelete ? (
        <div className="bg-parchment border border-border-color rounded-2xl overflow-hidden h-full flex flex-col items-center justify-center gap-3 p-4" style={{ minHeight: 185 }}>
          <p className="font-serif text-sm text-forest text-center leading-snug">Remove {plant.nickname ?? plant.commonName}?</p>
          <p className="font-sans text-[11px] text-sage text-center">This deletes all tasks and schedule data.</p>
          <div className="flex gap-2 w-full">
            <button
              className="flex-1 py-2 rounded-xl border border-border-color font-sans text-sm text-sage"
              onClick={() => setConfirmDelete(false)}
            >
              Cancel
            </button>
            <button
              className="flex-1 py-2 rounded-xl bg-terracotta font-sans text-sm text-cream"
              onClick={() => onDelete(plant.id)}
              data-testid={`confirm-delete-${plant.id}`}
            >
              Delete
            </button>
          </div>
        </div>
      ) : (
        <Link to={`/plant/${plant.id}`}>
          <div className="bg-parchment border border-border-color rounded-2xl overflow-hidden active:scale-[0.98] transition-transform cursor-pointer">
            <div className="h-[120px] relative overflow-hidden">
              {plant.displayPhotoUrl ? (
                <img src={plant.displayPhotoUrl} alt={plant.commonName} className="w-full h-full object-cover" />
              ) : (
                <PlantFallback />
              )}
              {plant.locationType && (
                <span className="absolute top-2 right-2 px-2 py-0.5 rounded-full bg-forest text-cream font-sans text-[10px] capitalize">
                  {plant.locationType}
                </span>
              )}
              <button
                className="absolute top-2 left-2 w-7 h-7 rounded-full bg-white/80 flex items-center justify-center shadow-sm"
                onClick={(e) => { e.preventDefault(); e.stopPropagation(); setConfirmDelete(true); }}
                data-testid={`delete-plant-${plant.id}`}
              >
                <Trash2 size={13} className="text-terracotta" />
              </button>
            </div>
            <div className="p-3">
              <p className="font-serif font-medium text-sm text-forest leading-tight truncate">
                {plant.nickname ?? plant.commonName}
              </p>
              {plant.scientificName && (
                <p className="font-sans text-[11px] text-sage italic mt-0.5 truncate">{plant.scientificName}</p>
              )}
              {plant.nextTask && (
                <div className="flex items-center gap-1 mt-2">
                  {taskTypeIcon(plant.nextTask.taskType)}
                  <span className="font-sans text-[11px] text-sage truncate">{plant.nextTask.taskTitle}</span>
                </div>
              )}
            </div>
          </div>
        </Link>
      )}
    </div>
  );
}

function AddPlantCard() {
  const [, navigate] = useLocation();
  return (
    <div
      onClick={() => navigate("/add-plant")}
      className="cursor-pointer rounded-2xl flex flex-col items-center justify-center gap-1 active:scale-[0.98] transition-transform"
      style={{ background: "#f5f0e8", border: "1.5px dashed #8aab8c", borderRadius: "16px", minHeight: "185px" }}
      data-testid="add-plant-card"
    >
      <span className="font-serif font-medium text-[28px] text-sage leading-none">+</span>
      <span className="font-sans text-[13px] text-sage mt-1">Add a plant</span>
    </div>
  );
}

function ListTab() {
  const [activeFilter, setActiveFilter] = useState<PlantFilter>("All");
  const queryClient = useQueryClient();
  const { toast } = useToast();
  const params = (() => {
    if (activeFilter === "Indoor") return { locationType: "indoor" };
    if (activeFilter === "Outdoor") return { locationType: "outdoor" };
    if (activeFilter === "Needs attention") return { needsAttention: true };
    return {};
  })();
  const { data: plants, isLoading } = useListPlants(params, {
    query: { queryKey: getListPlantsQueryKey(params) },
  });
  const { mutate: deletePlant } = useDeletePlant();

  const handleDelete = (plantId: number) => {
    deletePlant({ plantId }, {
      onSuccess: () => {
        queryClient.invalidateQueries({ queryKey: getListPlantsQueryKey({}) });
        queryClient.invalidateQueries({ queryKey: getListPlantsQueryKey(params) });
        toast({ title: "Plant removed." });
      },
      onError: () => toast({ title: "Couldn't delete plant — please try again.", variant: "destructive" }),
    });
  };

  return (
    <>
      <div className="px-5 mb-4 flex gap-2 overflow-x-auto pb-1 scrollbar-hide">
        {PLANT_FILTERS.map((f) => (
          <button
            key={f}
            onClick={() => setActiveFilter(f)}
            className={`shrink-0 px-3 py-1.5 rounded-full font-sans text-sm transition-colors ${activeFilter === f ? "bg-forest text-cream" : "border border-border-color text-sage"}`}
            data-testid={`filter-${f.toLowerCase().replace(" ", "-")}`}
          >
            {f}
          </button>
        ))}
      </div>
      <div className="px-5">
        {isLoading ? (
          <div className="grid grid-cols-2 gap-3">
            {[1, 2, 3, 4].map((i) => (
              <div key={i} className="h-[185px] bg-parchment border border-border-color rounded-2xl animate-pulse" />
            ))}
          </div>
        ) : (
          <div className="grid grid-cols-2 gap-3">
            {(plants ?? []).map((plant) => <PlantCard key={plant.id} plant={plant} onDelete={handleDelete} />)}
            <AddPlantCard />
          </div>
        )}
        {!isLoading && (!plants || plants.length === 0) && (
          <div className="text-center pt-6 pb-2">
            <p className="font-sans text-sm text-sage">No plants yet — add one above to get started.</p>
          </div>
        )}
      </div>
    </>
  );
}

// ── Weekly view helpers ───────────────────────────────────────────────────────

function getWeekBounds(offset = 0) {
  const today = new Date();
  const dow = today.getDay();
  const monday = new Date(today);
  monday.setDate(today.getDate() - (dow === 0 ? 6 : dow - 1) + offset * 7);
  monday.setHours(0, 0, 0, 0);
  const sunday = new Date(monday);
  sunday.setDate(monday.getDate() + 6);
  return { start: monday, end: sunday };
}

function taskEmoji(type: string) {
  if (type === "watering")    return "💧";
  if (type === "fertilizing") return "🌿";
  if (type === "pruning")     return "✂️";
  return "🌱";
}

// ── This week view ────────────────────────────────────────────────────────────

function ThisWeekView() {
  const today = new Date();
  const todayStr = format(today, "yyyy-MM-dd");
  const { start: weekStart, end: weekEnd } = getWeekBounds(0);
  const { start: nextStart, end: nextEnd } = getWeekBounds(1);

  const weekStartStr = format(weekStart, "yyyy-MM-dd");
  const weekEndStr   = format(weekEnd,   "yyyy-MM-dd");
  const nextStartStr = format(nextStart, "yyyy-MM-dd");
  const nextEndStr   = format(nextEnd,   "yyyy-MM-dd");

  const [showNext, setShowNext] = useState(false);

  const { data: weekTasks = [] } = useListTasks(
    { dateFrom: weekStartStr, dateTo: weekEndStr, limit: 200 },
    { query: { queryKey: getListTasksQueryKey({ dateFrom: weekStartStr, dateTo: weekEndStr, limit: 200 }) } }
  );
  const { data: nextTasks = [] } = useListTasks(
    { dateFrom: nextStartStr, dateTo: nextEndStr, limit: 100 },
    { query: { queryKey: getListTasksQueryKey({ dateFrom: nextStartStr, dateTo: nextEndStr, limit: 100 }), enabled: showNext } }
  );

  const weekDays = Array.from({ length: 7 }, (_, i) => {
    const d = new Date(weekStart);
    d.setDate(weekStart.getDate() + i);
    return d;
  });

  const wateringTasks  = weekTasks.filter(t => t.taskType === "watering");
  const feedingTasks   = weekTasks.filter(t => t.taskType === "fertilizing");
  const pruningTasks   = weekTasks.filter(t => t.taskType === "pruning");
  const milestoneTasks = weekTasks.filter(t => t.isMilestone === 1);

  // Build plant × day grid for watering
  const wateringByPlant: Record<number, { name: string; days: Set<string> }> = {};
  wateringTasks.forEach(t => {
    if (!t.plantId) return;
    if (!wateringByPlant[t.plantId]) wateringByPlant[t.plantId] = { name: t.plantName ?? "Plant", days: new Set() };
    wateringByPlant[t.plantId].days.add(t.dueDate);
  });
  const wateringRows = Object.values(wateringByPlant);

  if (weekTasks.length === 0) {
    return (
      <div className="flex flex-col items-center justify-center py-16 px-5 text-center gap-4">
        <div className="w-14 h-14 rounded-full bg-[#e4ede5] flex items-center justify-center text-[26px]">📅</div>
        <p className="font-sans text-[13px] text-sage">No tasks scheduled this week. Add plants and generate care schedules to see your weekly plan.</p>
      </div>
    );
  }

  return (
    <div className="px-5 py-4 flex flex-col gap-6">

      {/* Week header */}
      <p className="font-serif font-medium text-[18px] text-forest">
        {format(weekStart, "MMM d")} – {format(weekEnd, "MMM d")}
      </p>

      {/* ── Watering ── */}
      {wateringRows.length > 0 && (
        <div>
          <div className="flex items-center justify-between mb-3">
            <div className="flex items-center gap-2">
              <span className="text-[15px]">💧</span>
              <span className="font-sans font-semibold text-[12px] text-forest uppercase tracking-wide">Watering</span>
            </div>
            <span className="font-sans text-[11px] text-sage">{wateringRows.length} plant{wateringRows.length !== 1 ? "s" : ""} this week</span>
          </div>

          <div className="bg-parchment border border-border-color rounded-xl overflow-hidden">
            {/* Header row */}
            <div className="grid border-b border-border-color" style={{ gridTemplateColumns: "1fr repeat(7, 34px)" }}>
              <div className="px-3 py-2" />
              {weekDays.map(d => {
                const ds = format(d, "yyyy-MM-dd");
                return (
                  <div key={ds} className={`flex items-center justify-center py-2 ${ds === todayStr ? "bg-[#ddf0f7]" : ""}`}>
                    <span className="font-sans text-[10px] text-sage uppercase">{format(d, "EEE").slice(0, 2)}</span>
                  </div>
                );
              })}
            </div>
            {/* Plant rows */}
            {wateringRows.map((row, i) => (
              <div
                key={i}
                className={`grid ${i < wateringRows.length - 1 ? "border-b border-border-color" : ""}`}
                style={{ gridTemplateColumns: "1fr repeat(7, 34px)" }}
              >
                <div className="px-3 py-2.5 flex items-center min-w-0">
                  <span className="font-sans text-[12px] text-sage truncate">{row.name}</span>
                </div>
                {weekDays.map(d => {
                  const ds = format(d, "yyyy-MM-dd");
                  return (
                    <div key={ds} className={`flex items-center justify-center py-2.5 ${ds === todayStr ? "bg-[#ddf0f7]" : ""}`}>
                      {row.days.has(ds) && <span className="text-[13px]">💧</span>}
                    </div>
                  );
                })}
              </div>
            ))}
          </div>

          {wateringRows.length > 1 && (
            <p className="font-sans text-[11px] text-sage italic mt-2">Check soil first — recent rain may mean some plants can skip a day.</p>
          )}
        </div>
      )}

      {/* ── Feeding ── */}
      {feedingTasks.length > 0 && (
        <div>
          <div className="flex items-center justify-between mb-3">
            <div className="flex items-center gap-2">
              <span className="text-[15px]">🌿</span>
              <span className="font-sans font-semibold text-[12px] text-forest uppercase tracking-wide">Feeding</span>
            </div>
            <span className="font-sans text-[11px] text-sage">{feedingTasks.length} plant{feedingTasks.length !== 1 ? "s" : ""} need feeding</span>
          </div>
          <div className="flex flex-col gap-2">
            {feedingTasks.map((t, i) => (
              <div key={i} className="flex items-center gap-3 bg-parchment border border-border-color rounded-xl px-3 py-3">
                <div className="flex-1 min-w-0">
                  <p className="font-sans font-medium text-[13px] text-forest truncate">{t.plantName}</p>
                  <p className="font-sans text-[11px] text-sage mt-0.5">{format(new Date(t.dueDate + "T12:00:00"), "EEEE")}</p>
                </div>
                {t.npkNote && (
                  <span className="shrink-0 px-2 py-0.5 rounded-full font-sans font-medium text-[10px]" style={{ background: "#fdf2dc", color: "#c97d1a" }}>
                    {t.npkNote.replace("NPK: ", "")}
                  </span>
                )}
              </div>
            ))}
          </div>
        </div>
      )}

      {/* ── Pruning & Maintenance ── */}
      {pruningTasks.length > 0 && (
        <div>
          <div className="flex items-center gap-2 mb-3">
            <span className="text-[15px]">✂️</span>
            <span className="font-sans font-semibold text-[12px] text-forest uppercase tracking-wide">Pruning & maintenance</span>
          </div>
          <div className="flex flex-col gap-2">
            {pruningTasks.map((t, i) => (
              <div key={i} className="flex items-start gap-3 bg-parchment border border-border-color rounded-xl px-3 py-3">
                <div className="flex-1 min-w-0">
                  <p className="font-sans font-medium text-[13px] text-forest">{t.plantName} — {t.taskTitle}</p>
                  {t.taskDetail && (
                    <p className="font-sans text-[11px] text-sage mt-0.5 leading-snug line-clamp-2">{t.taskDetail}</p>
                  )}
                </div>
                <span className="font-sans text-[11px] text-sage shrink-0 mt-0.5">{format(new Date(t.dueDate + "T12:00:00"), "EEE d")}</span>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* ── This week in your garden (milestones) ── */}
      {milestoneTasks.length > 0 && (
        <div>
          <div className="flex items-center gap-2 mb-3">
            <span className="text-[15px]">🌱</span>
            <span className="font-sans font-semibold text-[12px] text-forest uppercase tracking-wide">This week in your garden</span>
          </div>
          <div className="flex flex-col gap-2">
            {milestoneTasks.map((t, i) => (
              <div key={i} className="flex items-start gap-3 bg-parchment border border-border-color rounded-xl px-3 py-3">
                <div className="flex-1 min-w-0">
                  <p className="font-sans text-[13px] text-forest leading-snug line-clamp-2">
                    {t.weekSummaryText ?? t.taskTitle}
                  </p>
                  <p className="font-sans text-[11px] text-sage mt-1">{format(new Date(t.dueDate + "T12:00:00"), "MMM d")}</p>
                </div>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* ── Coming up next week ── */}
      <div>
        <button
          onClick={() => setShowNext(s => !s)}
          className="font-sans text-[12px] text-sage active:opacity-70 transition-opacity"
        >
          {showNext ? "Hide next week ↑" : "Show next week →"}
        </button>
        {showNext && (
          <div className="mt-3 flex flex-col gap-2">
            <p className="font-sans font-medium text-[11px] text-sage uppercase tracking-wide">
              {format(nextStart, "MMM d")} – {format(nextEnd, "MMM d")}
            </p>
            {nextTasks.length === 0 ? (
              <p className="font-sans text-[12px] text-sage italic">Nothing scheduled yet.</p>
            ) : nextTasks.slice(0, 6).map((t, i) => (
              <div key={i} className="flex items-center gap-3 bg-parchment border border-border-color rounded-xl px-3 py-2.5">
                <span className="text-[14px]">{taskEmoji(t.taskType)}</span>
                <div className="flex-1 min-w-0">
                  <p className="font-sans text-[12px] text-forest truncate">{t.plantName} — {t.taskTitle}</p>
                </div>
                <span className="font-sans text-[10px] text-sage shrink-0">{format(new Date(t.dueDate + "T12:00:00"), "EEE d")}</span>
              </div>
            ))}
          </div>
        )}
      </div>

    </div>
  );
}

// ── Month view (existing calendar) ───────────────────────────────────────────

function MonthView() {
  const { data: plants = [] } = useListPlants({});
  type TaskEntry = { plantName: string; photo: string | null; taskTitle: string; taskType: string; dueDate: string; plantId: number };
  const entries: TaskEntry[] = (plants as Plant[])
    .filter(p => p.nextTask?.dueDate)
    .map(p => ({
      plantId: p.id,
      plantName: p.nickname ?? p.commonName,
      photo: p.displayPhotoUrl ?? null,
      taskTitle: p.nextTask!.taskTitle,
      taskType: p.nextTask!.taskType,
      dueDate: p.nextTask!.dueDate,
    }))
    .sort((a, b) => a.dueDate.localeCompare(b.dueDate))
    .slice(0, 20);

  const today  = new Date().toISOString().split("T")[0];
  const groups = entries.reduce<Record<string, TaskEntry[]>>((acc, e) => {
    const key = e.dueDate === today ? "Today" : e.dueDate > today ? e.dueDate : "Overdue";
    if (!acc[key]) acc[key] = [];
    acc[key].push(e);
    return acc;
  }, {});

  if (entries.length === 0) {
    return (
      <div className="flex flex-col items-center justify-center py-16 px-5 text-center gap-4">
        <div className="w-14 h-14 rounded-full bg-[#e4ede5] flex items-center justify-center text-[26px]">📅</div>
        <p className="font-sans text-[13px] text-sage">Add plants and generate care schedules to see upcoming tasks here.</p>
      </div>
    );
  }

  return (
    <div className="px-5 py-2 flex flex-col gap-4">
      {Object.entries(groups).map(([date, tasks]) => (
        <div key={date}>
          <p className="font-sans font-semibold text-[11px] text-sage uppercase tracking-wide mb-2">
            {date === "Today" ? "Today" : date === "Overdue" ? "⚠ Overdue" : new Date(date + "T12:00:00").toLocaleDateString("en-GB", { weekday:"short", day:"numeric", month:"short" })}
          </p>
          <div className="flex flex-col gap-2">
            {tasks.map((t, i) => (
              <Link key={i} to={`/plant/${t.plantId}`}>
                <div className="flex items-center gap-3 bg-white border border-[#e0d8cc] rounded-xl px-3 py-2.5 cursor-pointer">
                  <div className="w-9 h-9 rounded-lg overflow-hidden shrink-0">
                    {t.photo ? <img src={t.photo} alt="" className="w-full h-full object-cover" /> : <div className="w-full h-full bg-[#e4ede5] flex items-center justify-center text-[18px]">🌿</div>}
                  </div>
                  <div className="flex-1 min-w-0">
                    <p className="font-sans font-medium text-[13px] text-forest truncate">{t.plantName}</p>
                    <div className="flex items-center gap-1">
                      {taskTypeIcon(t.taskType)}
                      <p className="font-sans text-[11px] text-sage truncate">{t.taskTitle}</p>
                    </div>
                  </div>
                </div>
              </Link>
            ))}
          </div>
        </div>
      ))}
    </div>
  );
}

// ── Calendar tab (sub-tab switcher) ──────────────────────────────────────────

function CalendarTab() {
  const [calView, setCalView] = useState<"week" | "month">(() => {
    const params = new URLSearchParams(window.location.search);
    return params.get("calView") === "month" ? "month" : "week";
  });

  return (
    <>
      <div className="flex gap-2 px-5 pt-3 pb-1">
        {(["week", "month"] as const).map(v => (
          <button
            key={v}
            onClick={() => setCalView(v)}
            className={`px-4 py-1.5 rounded-full font-sans text-sm transition-colors ${calView === v ? "bg-forest text-cream" : "text-sage border border-border-color"}`}
            data-testid={`cal-view-${v}`}
          >
            {v === "week" ? "This week" : "Month"}
          </button>
        ))}
      </div>
      {calView === "week" ? <ThisWeekView /> : <MonthView />}
    </>
  );
}

function ShoppingTab() {
  const [, navigate] = useLocation();
  return (
    <div className="px-5 py-8 flex flex-col items-center text-center gap-4">
      <div className="w-16 h-16 rounded-full bg-[#f5e8d5] flex items-center justify-center">
        <ShoppingCart size={28} className="text-terracotta" />
      </div>
      <div>
        <p className="font-serif font-semibold text-lg text-forest">Shopping List</p>
        <p className="font-sans text-sm text-sage mt-1">
          See exactly what fertilisers and supplies to buy for all your plants, sorted by urgency.
        </p>
      </div>
      <button
        onClick={() => navigate("/shopping")}
        className="mt-2 px-6 py-2.5 rounded-full bg-terracotta text-cream font-sans text-sm font-medium active:opacity-80 transition-opacity"
        data-testid="shopping-tab-link"
      >
        View Shopping List
      </button>
    </div>
  );
}

export default function Garden() {
  const [activeGardenTab, setActiveGardenTab] = useState<GardenTab>(() => {
    const p = new URLSearchParams(window.location.search);
    const t = p.get("tab");
    return (t && GARDEN_TABS.includes(t as GardenTab)) ? (t as GardenTab) : "Map";
  });

  return (
    <div className="min-h-[100dvh] bg-cream pb-20 max-w-[480px] mx-auto">
      <div className="px-5 pt-6 pb-3">
        <h1 className="font-serif font-semibold text-[28px] text-forest">Your Garden</h1>
      </div>

      {/* Garden tabs */}
      <div className="flex border-b border-border-color mb-0 px-1 overflow-x-auto scrollbar-hide">
        {GARDEN_TABS.map((tab) => (
          <button
            key={tab}
            onClick={() => setActiveGardenTab(tab)}
            className={`shrink-0 px-4 py-2.5 font-sans text-[13px] transition-colors whitespace-nowrap ${
              activeGardenTab === tab ? "text-forest border-b-2 border-terracotta font-medium" : "text-sage"
            }`}
            data-testid={`garden-tab-${tab.toLowerCase()}`}
          >
            {tab}
          </button>
        ))}
      </div>

      {/* Tab content */}
      <div className="mt-0">
        {activeGardenTab === "Map"      && <GardenMapInline />}
        {activeGardenTab === "List"     && <div className="mt-4"><ListTab /></div>}
        {activeGardenTab === "Calendar" && <CalendarTab />}
        {activeGardenTab === "Shopping" && <ShoppingTab />}
      </div>

      <BottomNav />
    </div>
  );
}
