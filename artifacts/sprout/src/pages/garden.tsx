import { useState } from "react";
import { Link, useLocation } from "wouter";
import { useListPlants, useDeletePlant, getListPlantsQueryKey } from "@workspace/api-client-react";
import type { Plant } from "@workspace/api-client-react";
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

function CalendarTab() {
  const { data: plants = [] } = useListPlants({});
  // Gather upcoming tasks from nextTask on each plant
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
  const [activeGardenTab, setActiveGardenTab] = useState<GardenTab>("Map");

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
