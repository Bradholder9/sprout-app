import { useState } from "react";
import { useLocation } from "wouter";
import {
  useGetGardenZones, useCreateGardenZone, useDeleteGardenZone,
  usePlacePlantInZone, useRemovePlantFromZone,
  useListPlants,
  getListPlantsQueryKey,
} from "@workspace/api-client-react";
import { useQueryClient } from "@tanstack/react-query";
import { ChevronLeft, Map, Plus, Trash2, Leaf, X } from "lucide-react";
import BottomNav from "@/components/BottomNav";

const COMPASS_LABELS = ["N", "NE", "E", "SE", "S", "SW", "W", "NW", ""];
const CANVAS_TYPES = [
  { value: "none", label: "No background" },
  { value: "photo", label: "Garden photo" },
  { value: "grid", label: "Grid overlay" },
];

interface PlantDot {
  positionId?: number;
  plantId: number;
  plantName: string;
  displayPhotoUrl?: string | null;
  xPercent: number;
  yPercent: number;
}

function ZoneCanvas({
  zoneId,
  positions,
  onAddPlant,
  onRemovePlant,
}: {
  zoneId: number;
  positions: PlantDot[];
  onAddPlant: (zoneId: number, x: number, y: number) => void;
  onRemovePlant: (zoneId: number, plantId: number) => void;
}) {
  const [adding, setAdding] = useState(false);

  const handleCanvasClick = (e: React.MouseEvent<HTMLDivElement>) => {
    if (!adding) return;
    const rect = e.currentTarget.getBoundingClientRect();
    const x = ((e.clientX - rect.left) / rect.width) * 100;
    const y = ((e.clientY - rect.top) / rect.height) * 100;
    onAddPlant(zoneId, Math.round(x), Math.round(y));
    setAdding(false);
  };

  return (
    <div className="relative w-full rounded-2xl overflow-hidden border border-border-color" style={{ paddingBottom: "60%" }}>
      {/* Background */}
      <div
        className={`absolute inset-0 ${adding ? "cursor-crosshair" : "cursor-default"}`}
        style={{ background: "repeating-linear-gradient(0deg, transparent, transparent 19px, #c0d4c0 19px, #c0d4c0 20px), repeating-linear-gradient(90deg, transparent, transparent 19px, #c0d4c0 19px, #c0d4c0 20px), #e8f0e8" }}
        onClick={handleCanvasClick}
      >
        {/* Plant dots */}
        {positions.map((dot) => (
          <div
            key={dot.plantId}
            className="absolute"
            style={{ left: `${dot.xPercent}%`, top: `${dot.yPercent}%`, transform: "translate(-50%, -50%)" }}
          >
            <div className="relative group">
              <div
                className="w-8 h-8 rounded-full border-2 border-white shadow-md overflow-hidden bg-sage-light"
                title={dot.plantName}
              >
                {dot.displayPhotoUrl ? (
                  <img src={dot.displayPhotoUrl} alt={dot.plantName} className="w-full h-full object-cover" />
                ) : (
                  <div className="w-full h-full flex items-center justify-center">
                    <Leaf size={14} className="text-sage" />
                  </div>
                )}
              </div>
              {/* Tooltip + remove */}
              <div className="absolute bottom-full left-1/2 -translate-x-1/2 mb-1 opacity-0 group-hover:opacity-100 transition-opacity pointer-events-none group-hover:pointer-events-auto z-10">
                <div className="bg-forest text-cream rounded-lg px-2 py-1 text-[10px] font-sans whitespace-nowrap flex items-center gap-1.5 shadow">
                  {dot.plantName}
                  <button
                    className="pointer-events-auto"
                    onClick={(e) => { e.stopPropagation(); onRemovePlant(zoneId, dot.plantId); }}
                  >
                    <X size={10} className="text-cream/70 hover:text-cream" />
                  </button>
                </div>
              </div>
            </div>
          </div>
        ))}

        {/* Empty state */}
        {positions.length === 0 && !adding && (
          <div className="absolute inset-0 flex items-center justify-center pointer-events-none">
            <p className="font-sans text-[12px] text-sage opacity-60">Tap "Place Plant" then tap to position</p>
          </div>
        )}

        {adding && (
          <div className="absolute inset-0 flex items-center justify-center pointer-events-none">
            <p className="font-sans text-[12px] text-forest bg-white/70 px-3 py-1.5 rounded-full">
              Tap anywhere to place the plant
            </p>
          </div>
        )}
      </div>

      {/* Place button */}
      <div className="absolute bottom-3 right-3">
        <button
          onClick={(e) => { e.stopPropagation(); setAdding(v => !v); }}
          className={`flex items-center gap-1.5 px-3 py-1.5 rounded-full font-sans text-[11px] font-medium shadow transition-colors ${
            adding ? "bg-terracotta text-cream" : "bg-forest text-cream"
          }`}
        >
          {adding ? <X size={12} /> : <Plus size={12} />}
          {adding ? "Cancel" : "Place Plant"}
        </button>
      </div>
    </div>
  );
}

interface PlantPickerModalProps {
  plants: Array<{ id: number; commonName: string; nickname?: string | null; displayPhotoUrl?: string | null }>;
  onSelect: (plantId: number) => void;
  onClose: () => void;
}

function PlantPickerModal({ plants, onSelect, onClose }: PlantPickerModalProps) {
  return (
    <div className="fixed inset-0 bg-black/40 z-50 flex items-end" onClick={onClose}>
      <div
        className="bg-cream w-full max-w-[480px] mx-auto rounded-t-3xl p-5 max-h-[70vh] overflow-y-auto"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-center justify-between mb-4">
          <p className="font-serif font-semibold text-lg text-forest">Choose a plant</p>
          <button onClick={onClose}><X size={20} className="text-sage" /></button>
        </div>
        <div className="flex flex-col gap-2">
          {plants.map((p) => (
            <button
              key={p.id}
              onClick={() => onSelect(p.id)}
              className="flex items-center gap-3 p-3 rounded-2xl bg-parchment border border-border-color active:scale-[0.98] transition-transform text-left"
            >
              <div className="w-10 h-10 rounded-full overflow-hidden bg-sage-light shrink-0">
                {p.displayPhotoUrl ? (
                  <img src={p.displayPhotoUrl} alt={p.commonName} className="w-full h-full object-cover" />
                ) : (
                  <div className="w-full h-full flex items-center justify-center">
                    <Leaf size={16} className="text-sage" />
                  </div>
                )}
              </div>
              <div>
                <p className="font-sans font-medium text-sm text-forest">{p.nickname ?? p.commonName}</p>
                {p.nickname && <p className="font-sans text-[11px] text-sage">{p.commonName}</p>}
              </div>
            </button>
          ))}
        </div>
      </div>
    </div>
  );
}

export default function GardenMap() {
  const [, navigate] = useLocation();
  const queryClient = useQueryClient();
  const [showNewZone, setShowNewZone] = useState(false);
  const [newZoneName, setNewZoneName] = useState("");
  const [pendingPlacement, setPendingPlacement] = useState<{ zoneId: number; x: number; y: number } | null>(null);

  const { data: zones, isLoading } = useGetGardenZones();
  const { data: plants } = useListPlants({}, { query: { queryKey: getListPlantsQueryKey({}) } });
  const { mutate: createZone } = useCreateGardenZone();
  const { mutate: deleteZone } = useDeleteGardenZone();
  const { mutate: placeInZone } = usePlacePlantInZone();
  const { mutate: removePlant } = useRemovePlantFromZone();

  const handleCreateZone = () => {
    if (!newZoneName.trim()) return;
    createZone(
      { data: { name: newZoneName.trim() } },
      {
        onSuccess: () => {
          queryClient.invalidateQueries({ queryKey: ["getGardenZones"] });
          setNewZoneName("");
          setShowNewZone(false);
        },
      }
    );
  };

  const handleDeleteZone = (zoneId: number) => {
    if (!window.confirm("Remove this zone?")) return;
    deleteZone(
      { zoneId },
      { onSuccess: () => queryClient.invalidateQueries({ queryKey: ["getGardenZones"] }) }
    );
  };

  const handleAddPlantToCanvas = (zoneId: number, x: number, y: number) => {
    setPendingPlacement({ zoneId, x, y });
  };

  const handlePlantSelected = (plantId: number) => {
    if (!pendingPlacement) return;
    placeInZone(
      {
        zoneId: pendingPlacement.zoneId,
        data: { plant_id: plantId, x_percent: pendingPlacement.x, y_percent: pendingPlacement.y },
      },
      {
        onSuccess: () => {
          queryClient.invalidateQueries({ queryKey: ["getGardenZones"] });
          setPendingPlacement(null);
        },
      }
    );
  };

  const handleRemovePlant = (zoneId: number, plantId: number) => {
    removePlant(
      { zoneId, plantId },
      { onSuccess: () => queryClient.invalidateQueries({ queryKey: ["getGardenZones"] }) }
    );
  };

  const plantsList = (plants ?? []).map(p => ({
    id: p.id,
    commonName: p.commonName,
    nickname: p.nickname,
    displayPhotoUrl: p.displayPhotoUrl,
  }));

  type ZoneWithPositions = {
    id: number;
    name: string;
    canvasType?: string | null;
    facingDirection?: string | null;
    positions?: Array<{
      plantId?: number;
      xPercent?: number;
      yPercent?: number;
      plant?: { id: number; commonName: string; nickname?: string | null; displayPhotoUrl?: string | null } | null;
    }>;
  };

  return (
    <div className="min-h-[100dvh] bg-cream pb-20 max-w-[480px] mx-auto">
      {/* Header */}
      <div className="flex items-center gap-3 px-5 pt-6 pb-4">
        <button onClick={() => navigate("/garden")} data-testid="back-button">
          <ChevronLeft size={24} className="text-forest" />
        </button>
        <div className="flex-1">
          <h1 className="font-serif font-semibold text-[24px] text-forest">Garden Map</h1>
          <p className="font-sans text-[12px] text-sage">{(zones ?? []).length} zone{(zones ?? []).length !== 1 ? "s" : ""}</p>
        </div>
        <Map size={22} className="text-sage shrink-0" />
      </div>

      <div className="px-5">
        {isLoading ? (
          <div className="flex flex-col gap-4">
            {[1, 2].map((i) => <div key={i} className="h-48 bg-parchment rounded-2xl animate-pulse" />)}
          </div>
        ) : (
          <>
            {/* Zones */}
            {(zones as ZoneWithPositions[] ?? []).map((zone) => {
              const dots: PlantDot[] = (zone.positions ?? [])
                .filter(p => p.plantId && p.xPercent != null && p.yPercent != null)
                .map(p => ({
                  plantId: p.plantId!,
                  plantName: p.plant?.nickname ?? p.plant?.commonName ?? "Plant",
                  displayPhotoUrl: p.plant?.displayPhotoUrl,
                  xPercent: p.xPercent!,
                  yPercent: p.yPercent!,
                }));

              return (
                <div key={zone.id} className="mb-5">
                  <div className="flex items-center justify-between mb-2">
                    <div>
                      <h2 className="font-serif font-medium text-[17px] text-forest">{zone.name}</h2>
                      {zone.facingDirection && (
                        <p className="font-sans text-[11px] text-sage">Facing {zone.facingDirection}</p>
                      )}
                    </div>
                    <button
                      onClick={() => handleDeleteZone(zone.id)}
                      className="p-2 text-sage active:text-terracotta transition-colors"
                    >
                      <Trash2 size={16} />
                    </button>
                  </div>
                  <ZoneCanvas
                    zoneId={zone.id}
                    positions={dots}
                    onAddPlant={handleAddPlantToCanvas}
                    onRemovePlant={handleRemovePlant}
                  />
                </div>
              );
            })}

            {/* Empty state */}
            {(!zones || zones.length === 0) && !showNewZone && (
              <div className="flex flex-col items-center text-center gap-4 py-12">
                <div className="w-16 h-16 rounded-full bg-[#e8f0e8] flex items-center justify-center">
                  <Map size={28} className="text-sage" />
                </div>
                <div>
                  <p className="font-serif font-medium text-lg text-forest">No zones yet</p>
                  <p className="font-sans text-sm text-sage mt-1">
                    Create zones for different areas — front garden, balcony, greenhouse.
                  </p>
                </div>
              </div>
            )}

            {/* Add zone form */}
            {showNewZone ? (
              <div className="bg-parchment border border-border-color rounded-2xl p-4 mb-4">
                <p className="font-serif font-medium text-base text-forest mb-3">New zone</p>
                <input
                  type="text"
                  value={newZoneName}
                  onChange={(e) => setNewZoneName(e.target.value)}
                  placeholder="e.g. Front garden, Balcony, Greenhouse"
                  className="w-full px-4 py-3 rounded-xl border border-border-color font-sans text-sm text-forest placeholder:text-sage bg-cream focus:outline-none focus:border-sage"
                  autoFocus
                  onKeyDown={(e) => e.key === "Enter" && handleCreateZone()}
                />
                <div className="flex gap-2 mt-3">
                  <button
                    onClick={handleCreateZone}
                    className="flex-1 py-2.5 rounded-full bg-forest text-cream font-sans text-sm font-medium"
                  >
                    Create Zone
                  </button>
                  <button
                    onClick={() => { setShowNewZone(false); setNewZoneName(""); }}
                    className="py-2.5 px-4 rounded-full border border-border-color text-sage font-sans text-sm"
                  >
                    Cancel
                  </button>
                </div>
              </div>
            ) : (
              <button
                onClick={() => setShowNewZone(true)}
                className="w-full py-3 rounded-2xl border-2 border-dashed border-sage flex items-center justify-center gap-2 font-sans text-sm text-sage active:opacity-70 transition-opacity"
              >
                <Plus size={16} />
                Add Zone
              </button>
            )}
          </>
        )}
      </div>

      {/* Plant picker modal */}
      {pendingPlacement && (
        <PlantPickerModal
          plants={plantsList}
          onSelect={handlePlantSelected}
          onClose={() => setPendingPlacement(null)}
        />
      )}

      <BottomNav />
    </div>
  );
}
