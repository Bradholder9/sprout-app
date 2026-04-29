import { useState } from "react";
import { Link, useLocation } from "wouter";
import { useListPlants, getListPlantsQueryKey } from "@workspace/api-client-react";
import type { Plant } from "@workspace/api-client-react";
import BottomNav from "@/components/BottomNav";
import { Droplets, Sprout, Scissors, Calendar, Leaf } from "lucide-react";

const filters = ["All", "Indoor", "Outdoor", "Needs attention"] as const;
type Filter = typeof filters[number];

function taskTypeIcon(type: string) {
  switch (type) {
    case "watering": return <Droplets size={12} className="text-[#5aaac4]" />;
    case "fertilizing": return <Sprout size={12} className="text-[#d4a853]" />;
    case "pruning": return <Scissors size={12} className="text-forest" />;
    default: return <Calendar size={12} className="text-sage" />;
  }
}

function PlantFallback() {
  return (
    <div className="w-full h-full flex items-center justify-center bg-[#e8f0e8]">
      <Leaf size={32} className="text-sage" />
    </div>
  );
}

function PlantCard({ plant }: { plant: Plant }) {
  return (
    <Link to={`/plant/${plant.id}`} data-testid={`plant-card-${plant.id}`}>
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
  );
}

function AddPlantCard() {
  const [, navigate] = useLocation();
  return (
    <div
      onClick={() => navigate("/add-plant")}
      className="cursor-pointer rounded-2xl flex flex-col items-center justify-center gap-1 active:scale-[0.98] transition-transform"
      style={{
        background: "#f5f0e8",
        border: "1.5px dashed #8aab8c",
        borderRadius: "16px",
        minHeight: "185px",
      }}
      data-testid="add-plant-card"
    >
      <span className="font-serif font-medium text-[28px] text-sage leading-none">+</span>
      <span className="font-sans text-[13px] text-sage mt-1">Add a plant</span>
    </div>
  );
}

export default function Garden() {
  const [activeFilter, setActiveFilter] = useState<Filter>("All");

  const params = (() => {
    if (activeFilter === "Indoor") return { locationType: "indoor" };
    if (activeFilter === "Outdoor") return { locationType: "outdoor" };
    if (activeFilter === "Needs attention") return { needsAttention: true };
    return {};
  })();

  const { data: plants, isLoading } = useListPlants(params, {
    query: { queryKey: getListPlantsQueryKey(params) },
  });

  return (
    <div className="min-h-[100dvh] bg-cream pb-20 max-w-[480px] mx-auto">
      <div className="px-5 pt-6 pb-4">
        <h1 className="font-serif font-semibold text-[28px] text-forest">Your Garden</h1>
      </div>

      {/* Filter chips */}
      <div className="px-5 mb-4 flex gap-2 overflow-x-auto pb-1 scrollbar-hide">
        {filters.map((f) => (
          <button
            key={f}
            onClick={() => setActiveFilter(f)}
            className={`shrink-0 px-3 py-1.5 rounded-full font-sans text-sm transition-colors ${
              activeFilter === f
                ? "bg-forest text-cream"
                : "border border-border-color text-sage"
            }`}
            data-testid={`filter-${f.toLowerCase().replace(" ", "-")}`}
          >
            {f}
          </button>
        ))}
      </div>

      {/* Grid */}
      <div className="px-5">
        {isLoading ? (
          <div className="grid grid-cols-2 gap-3">
            {[1, 2, 3, 4].map((i) => (
              <div key={i} className="h-[185px] bg-parchment border border-border-color rounded-2xl animate-pulse" />
            ))}
          </div>
        ) : (
          <div className="grid grid-cols-2 gap-3">
            {(plants ?? []).map((plant) => (
              <PlantCard key={plant.id} plant={plant} />
            ))}
            <AddPlantCard />
          </div>
        )}

        {!isLoading && (!plants || plants.length === 0) && (
          <div className="text-center pt-6 pb-2">
            <p className="font-sans text-sm text-sage">No plants yet — add one above to get started.</p>
          </div>
        )}
      </div>

      <BottomNav />
    </div>
  );
}
