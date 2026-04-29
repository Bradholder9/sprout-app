import { useState } from "react";
import { useParams, useLocation } from "wouter";
import {
  useGetPlant,
  useDeletePlant,
  useGetMe,
  getGetPlantQueryKey,
  getListPlantsQueryKey,
} from "@workspace/api-client-react";
import { useQueryClient } from "@tanstack/react-query";
import { useToast } from "@/hooks/use-toast";
import { ChevronLeft, Edit2, Leaf, Lock } from "lucide-react";
import BottomNav from "@/components/BottomNav";

const SEASONS = ["Spring", "Summer", "Fall", "Winter"];
const CARE_TABS = ["Watering", "Feeding", "Pruning", "Seasonal"] as const;
type Tab = typeof CARE_TABS[number];

function LockedTab() {
  return (
    <div className="flex flex-col items-center gap-3 py-12 text-center">
      <div className="w-12 h-12 rounded-full bg-sage-light flex items-center justify-center">
        <Lock size={20} className="text-sage" />
      </div>
      <p className="font-serif font-medium text-base text-forest">Premium feature</p>
      <p className="font-sans text-sm text-sage">Unlock detailed pruning and seasonal schedules with Sprout Premium.</p>
      <button className="mt-2 px-5 py-2 rounded-full border border-terracotta text-terracotta font-sans text-sm">
        Unlock with Premium →
      </button>
    </div>
  );
}

export default function PlantProfile() {
  const { plantId } = useParams<{ plantId: string }>();
  const [, navigate] = useLocation();
  const [activeTab, setActiveTab] = useState<Tab>("Watering");
  const queryClient = useQueryClient();
  const { toast } = useToast();

  const { data: me } = useGetMe();
  const { data: plant, isLoading } = useGetPlant(Number(plantId), {
    query: { enabled: !!plantId, queryKey: getGetPlantQueryKey(Number(plantId)) },
  });
  const { mutate: deletePlant } = useDeletePlant();

  const isPremium = me?.isPremium ?? false;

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
      },
    );
  };

  if (isLoading) {
    return (
      <div className="min-h-[100dvh] bg-cream flex items-center justify-center max-w-[480px] mx-auto">
        <div className="animate-pulse">
          <Leaf size={40} className="text-sage" />
        </div>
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

  const schedule = plant.schedule as Record<string, unknown> | null | undefined;

  const watering = schedule?.watering as Record<string, { intervalDays?: number; notes?: string }> | undefined;
  const feeding = schedule?.fertilizer as Array<{ phase?: string; npk?: string; intervalDays?: number; notes?: string; organicAlternatives?: string[] }> | undefined;
  const pruning = schedule?.pruning as Array<{ timing?: string; notes?: string }> | undefined;
  const seasonal = schedule?.seasonal as Array<{ month?: string; task?: string; priority?: string }> | undefined;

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

      {/* Hero */}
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
              {plant.locationType.replace("_", " ")}
            </span>
          )}
        </div>
        {plant.scientificName && (
          <p className="font-sans italic text-sm text-sage mt-2 text-center">{plant.scientificName}</p>
        )}
        {plant.tagPhotoUrl && plant.tagPhotoUrl !== plant.displayPhotoUrl && (
          <a href={plant.tagPhotoUrl} target="_blank" rel="noreferrer" className="block text-center font-sans text-sm text-terracotta mt-1">
            View original tag →
          </a>
        )}
      </div>

      {/* Info pills */}
      <div className="px-5 flex flex-wrap gap-2 mb-5">
        {plant.sunRequirements && (
          <span className="px-3 py-1 rounded-full bg-sage-light text-sage font-sans text-[11px] capitalize">
            {plant.sunRequirements.replace("_", " ")}
          </span>
        )}
        {plant.waterNeeds && (
          <span className="px-3 py-1 rounded-full bg-water-blue text-blue-700 font-sans text-[11px] capitalize">
            {plant.waterNeeds} water
          </span>
        )}
        {plant.plantType && (
          <span className="px-3 py-1 rounded-full bg-prune-green text-forest-mid font-sans text-[11px] capitalize">
            {plant.plantType}
          </span>
        )}
      </div>

      {/* Tabs */}
      <div className="px-5">
        <div className="flex overflow-x-auto border-b border-border-color mb-4 scrollbar-hide">
          {CARE_TABS.map((tab) => (
            <button
              key={tab}
              onClick={() => setActiveTab(tab)}
              className={`shrink-0 px-4 pb-2 font-sans text-sm transition-colors ${
                activeTab === tab
                  ? "text-forest border-b-2 border-forest font-medium"
                  : "text-sage"
              }`}
              data-testid={`tab-${tab.toLowerCase()}`}
            >
              {tab}
            </button>
          ))}
        </div>

        {/* Watering */}
        {activeTab === "Watering" && (
          <div>
            {watering ? (
              <div className="grid grid-cols-2 gap-3">
                {SEASONS.map((season) => {
                  const s = watering[season.toLowerCase()] as { intervalDays?: number; notes?: string } | undefined;
                  if (!s) return null;
                  return (
                    <div key={season} className="p-4 rounded-2xl bg-parchment border border-border-color">
                      <p className="font-sans font-medium text-[12px] text-sage uppercase tracking-wide">{season}</p>
                      <p className="font-serif font-medium text-[20px] text-forest mt-1">
                        {s.intervalDays ?? "—"} days
                      </p>
                      {s.notes && <p className="font-sans text-[11px] text-sage mt-1">{s.notes}</p>}
                    </div>
                  );
                })}
              </div>
            ) : (
              <p className="font-sans text-sm text-sage text-center py-8">No watering schedule yet. Build a schedule to see this.</p>
            )}
          </div>
        )}

        {/* Feeding */}
        {activeTab === "Feeding" && (
          isPremium ? (
            <div className="flex flex-col gap-3">
              {feeding && feeding.length > 0 ? feeding.map((phase, i) => (
                <div key={i} className="p-4 rounded-2xl bg-parchment border-l-[3px] border-amber border-t border-r border-b border-border-color">
                  {phase.phase && <p className="font-sans font-medium text-sm text-forest">{phase.phase}</p>}
                  {phase.npk && (
                    <span className="inline-block mt-1 px-2 py-0.5 rounded-full bg-[#f5e6c0] text-[#8a5e1a] font-sans font-medium text-[10px]">
                      NPK: {phase.npk}
                    </span>
                  )}
                  {phase.intervalDays && (
                    <p className="font-sans text-[12px] text-sage mt-1">Every {phase.intervalDays} days</p>
                  )}
                  {phase.notes && <p className="font-sans text-[11px] text-sage mt-1 italic">{phase.notes}</p>}
                  {phase.organicAlternatives && phase.organicAlternatives.length > 0 && (
                    <div className="flex flex-wrap gap-1 mt-2">
                      {phase.organicAlternatives.map((alt, j) => (
                        <span key={j} className="px-2 py-0.5 bg-prune-green rounded-full font-sans text-[10px] text-forest-mid">{alt}</span>
                      ))}
                    </div>
                  )}
                </div>
              )) : (
                <p className="font-sans text-sm text-sage text-center py-8">No feeding schedule available yet.</p>
              )}
            </div>
          ) : (
            <LockedTab />
          )
        )}

        {/* Pruning */}
        {activeTab === "Pruning" && (
          isPremium ? (
            <div className="flex flex-col gap-3">
              {pruning && pruning.length > 0 ? pruning.map((item, i) => (
                <div key={i} className="p-4 rounded-2xl bg-parchment border border-border-color">
                  {item.timing && <p className="font-sans font-medium text-sm text-forest">{item.timing}</p>}
                  {item.notes && <p className="font-sans text-[12px] text-sage mt-1">{item.notes}</p>}
                </div>
              )) : (
                <p className="font-sans text-sm text-sage text-center py-8">No pruning schedule available yet.</p>
              )}
            </div>
          ) : (
            <LockedTab />
          )
        )}

        {/* Seasonal */}
        {activeTab === "Seasonal" && (
          isPremium ? (
            <div className="flex flex-col gap-2">
              {seasonal && seasonal.length > 0 ? seasonal.map((item, i) => {
                const dotColor = item.priority === "high" ? "bg-terracotta" : item.priority === "medium" ? "bg-amber" : "bg-sage";
                return (
                  <div key={i} className="flex items-start gap-3 p-3 rounded-xl bg-parchment border border-border-color">
                    <div className={`w-2 h-2 rounded-full mt-1.5 shrink-0 ${dotColor}`} />
                    <div>
                      {item.month && <p className="font-sans font-medium text-[11px] text-sage uppercase tracking-wide">{item.month}</p>}
                      {item.task && <p className="font-sans text-sm text-forest mt-0.5">{item.task}</p>}
                    </div>
                  </div>
                );
              }) : (
                <p className="font-sans text-sm text-sage text-center py-8">No seasonal schedule available yet.</p>
              )}
            </div>
          ) : (
            <LockedTab />
          )
        )}
      </div>

      <BottomNav />
    </div>
  );
}
