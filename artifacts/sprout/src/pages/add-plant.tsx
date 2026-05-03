import { useState, useRef } from "react";
import { useLocation } from "wouter";
import {
  useExtractTag,
  useUploadTagPhoto,
  useUploadPlantPhoto,
  useCreatePlant,
  useGenerateSchedule,
  useListPlants,
  getListPlantsQueryKey,
  useGetMe,
  getGetMeQueryKey,
} from "@workspace/api-client-react";
import type { ExtractedPlantData } from "@workspace/api-client-react";
import { useQueryClient } from "@tanstack/react-query";
import { useToast } from "@/hooks/use-toast";
import { compressImage } from "@/lib/imageUtils";
import { Camera, Search, ChevronLeft, Leaf } from "lucide-react";
import UpgradeModal from "@/components/UpgradeModal";

const LOCATION_TYPES = [
  { value: "indoor",    label: "Indoor",     icon: "🏠" },
  { value: "outdoor",   label: "Outdoor",    icon: "🌿" },
  { value: "greenhouse",label: "Greenhouse", icon: "🌱" },
  { value: "raised_bed",label: "Raised bed", icon: "🪴" },
  { value: "container", label: "Container",  icon: "🫙" },
];

const SUN_OPTS   = ["Full sun", "Partial", "Shade"];
const WATER_OPTS = ["Low", "Medium", "High"];
const PLANT_TYPES = [
  "Annual","Perennial","Shrub","Tree","Vegetable",
  "Herb","Fruit","Houseplant","Succulent","Fern","Other",
];

function LeafLoader({ message, subtitle }: { message: string; subtitle?: string }) {
  return (
    <div className="fixed inset-0 bg-cream flex flex-col items-center justify-center z-50 max-w-[480px] mx-auto">
      <div className="animate-bounce">
        <Leaf size={48} className="text-forest" />
      </div>
      <p className="font-serif font-medium text-lg text-forest mt-6">{message}</p>
      {subtitle && <p className="font-sans text-[13px] text-sage mt-2">{subtitle}</p>}
    </div>
  );
}

export default function AddPlant() {
  const [, navigate] = useLocation();
  const queryClient = useQueryClient();
  const { toast } = useToast();
  const [step, setStep] = useState<"A" | "B" | "C">("A");
  const [upgradeOpen, setUpgradeOpen] = useState(false);
  const [generatingSchedule, setGeneratingSchedule] = useState(false);

  // Step A
  const [tagPreview, setTagPreview] = useState<string | null>(null);
  const [tagBase64, setTagBase64] = useState<string | null>(null);
  const [tagMime, setTagMime] = useState<string>("image/jpeg");
  const [backTagPreview, setBackTagPreview] = useState<string | null>(null);
  const [backTagBase64, setBackTagBase64] = useState<string | null>(null);
  const [, setExtractedData] = useState<ExtractedPlantData | null>(null);
  const [showSearch, setShowSearch] = useState(false);
  const tagInputRef = useRef<HTMLInputElement>(null);
  const backTagInputRef = useRef<HTMLInputElement>(null);

  // Step B
  const [commonName, setCommonName] = useState("");
  const [scientificName, setScientificName] = useState("");
  const [plantType, setPlantType] = useState("");
  const [sunReq, setSunReq] = useState("");
  const [waterNeeds, setWaterNeeds] = useState("");
  const [careNotes, setCareNotes] = useState("");
  const [nickname, setNickname] = useState("");
  const [plantPhotoPreview, setPlantPhotoPreview] = useState<string | null>(null);
  const [plantPhotoBase64, setPlantPhotoBase64] = useState<string | null>(null);
  const [plantPhotoMime, setPlantPhotoMime] = useState<string>("image/jpeg");
  const plantInputRef = useRef<HTMLInputElement>(null);

  // Step C
  const [locationType, setLocationType] = useState("");

  const { mutate: extractTag, isPending: extracting } = useExtractTag();
  const { mutate: uploadTag, isPending: uploadingTag } = useUploadTagPhoto();
  const { mutate: uploadPlant, isPending: uploadingPlant } = useUploadPlantPhoto();
  const { mutate: createPlant, isPending: creatingPlant } = useCreatePlant();
  const { mutate: generateSchedule } = useGenerateSchedule();
  const { data: plants } = useListPlants({}, { query: { queryKey: getListPlantsQueryKey({}) } });
  const { data: me } = useGetMe({ query: { queryKey: getGetMeQueryKey() } });

  const handleTagPhoto = async (file: File) => {
    const compressed = await compressImage(file);
    setTagPreview(URL.createObjectURL(file));
    setTagBase64(compressed.imageBase64);
    setTagMime(compressed.mimeType);
  };

  const handleBackTagPhoto = async (file: File) => {
    const compressed = await compressImage(file);
    setBackTagPreview(URL.createObjectURL(file));
    setBackTagBase64(compressed.imageBase64);
  };

  const handleExtract = () => {
    if (!tagBase64) return;
    extractTag(
      { data: { imageBase64: tagBase64, mimeType: tagMime, backImageBase64: backTagBase64 ?? undefined } },
      {
        onSuccess: (data) => {
          setExtractedData(data);
          setCommonName(data.commonName ?? "");
          setScientificName(data.scientificName ?? "");
          setPlantType(data.plantType ?? "");
          setSunReq(data.sunRequirements ?? "");
          setWaterNeeds(data.waterNeeds ?? "");
          setCareNotes(data.careNotes ?? "");
          if (data.needsFallback) setShowSearch(true);
          setStep("B");
        },
        onError: () => {
          toast({ title: "Something went wrong reading that tag — try searching by name instead.", variant: "destructive" });
          setShowSearch(true);
        },
      },
    );
  };

  const handlePlantPhoto = async (file: File) => {
    const compressed = await compressImage(file);
    setPlantPhotoPreview(URL.createObjectURL(file));
    setPlantPhotoBase64(compressed.imageBase64);
    setPlantPhotoMime(compressed.mimeType);
  };

  const handleConfirm = () => {
    if (!locationType || !commonName) return;

    if (!me?.isPremium && plants && plants.length >= 5) {
      setUpgradeOpen(true);
      return;
    }

    const doCreate = (tagPhotoUrl?: string, plantPhotoUrl?: string) => {
      createPlant(
        {
          data: {
            commonName,
            scientificName: scientificName || undefined,
            nickname: nickname || undefined,
            plantType: plantType || undefined,
            locationType,
            sunRequirements: sunReq || undefined,
            waterNeeds: waterNeeds || undefined,
            tagPhotoUrl,
            plantPhotoUrl,
          },
        },
        {
          onSuccess: (plant) => {
            setGeneratingSchedule(true);
            generateSchedule(
              { plantId: plant.id },
              {
                onSuccess: () => {
                  queryClient.invalidateQueries({ queryKey: getListPlantsQueryKey({}) });
                  navigate(`/plant/${plant.id}`);
                },
                onError: () => {
                  queryClient.invalidateQueries({ queryKey: getListPlantsQueryKey({}) });
                  toast({ title: "We couldn't build your schedule right now — tap to retry.", variant: "destructive" });
                  navigate(`/plant/${plant.id}`);
                },
              },
            );
          },
          onError: (err: unknown) => {
            setGeneratingSchedule(false);
            const isUpgrade = (err as { data?: { upgradeRequired?: boolean } })?.data?.upgradeRequired;
            if (isUpgrade) {
              setUpgradeOpen(true);
            } else {
              toast({ title: "Something went wrong — please try again.", variant: "destructive" });
            }
          },
        },
      );
    };

    if (tagBase64) {
      uploadTag(
        { data: { imageBase64: tagBase64, mimeType: tagMime } },
        {
          onSuccess: (tagResult) => {
            if (plantPhotoBase64) {
              uploadPlant(
                { data: { imageBase64: plantPhotoBase64, mimeType: plantPhotoMime } },
                {
                  onSuccess: (plantResult) => doCreate(tagResult.url, plantResult.url),
                  onError: () => doCreate(tagResult.url),
                },
              );
            } else {
              doCreate(tagResult.url);
            }
          },
          onError: () => doCreate(undefined),
        },
      );
    } else if (plantPhotoBase64) {
      uploadPlant(
        { data: { imageBase64: plantPhotoBase64, mimeType: plantPhotoMime } },
        {
          onSuccess: (plantResult) => doCreate(undefined, plantResult.url),
          onError: () => doCreate(undefined),
        },
      );
    } else {
      doCreate(undefined, undefined);
    }
  };

  const isWorking = extracting || uploadingTag || uploadingPlant || creatingPlant || generatingSchedule;

  if (generatingSchedule) {
    return <LeafLoader message="Building your schedule…" subtitle="This just takes a moment…" />;
  }
  if (extracting) {
    return <LeafLoader message="Reading your tag…" />;
  }

  /* ---- shared page header ---- */
  const stepTitle =
    step === "A" ? "New arrival 🌱" :
    step === "B" ? "Does this look right?" :
    "Where does it live?";

  return (
    <div className="min-h-[100dvh] bg-cream pb-20 max-w-[480px] mx-auto">
      <UpgradeModal open={upgradeOpen} onClose={() => setUpgradeOpen(false)} />

      {/* Header */}
      <div className="flex items-center gap-3 px-5 pt-6 pb-4">
        {step !== "A" && (
          <button
            onClick={() => setStep(step === "C" ? "B" : "A")}
            className="p-1 -ml-1"
            data-testid="back-button"
          >
            <ChevronLeft size={24} className="text-forest" />
          </button>
        )}
        <h1 className="font-serif font-semibold text-[28px] text-forest leading-tight">
          {stepTitle}
        </h1>
      </div>

      {/* ── Step A: Tag upload ── */}
      {step === "A" && (
        <div className="px-5 flex flex-col gap-4">

          {!tagPreview ? (
            /* Before any photo: large single upload zone */
            <>
              <div
                className="w-full rounded-2xl border-2 border-dashed border-sage flex flex-col items-center justify-center gap-2 cursor-pointer bg-cream active:bg-[#e8f0e8] transition-colors overflow-hidden"
                style={{ minHeight: "220px" }}
                onClick={() => tagInputRef.current?.click()}
                data-testid="tag-upload-area"
              >
                <Camera size={32} className="text-sage" />
                <p className="font-sans text-sm text-sage">Tap to upload or take a photo</p>
              </div>
              <input
                ref={tagInputRef}
                type="file"
                accept="image/*"
                className="hidden"
                onChange={(e) => { const f = e.target.files?.[0]; if (f) handleTagPhoto(f); }}
              />
              <p className="font-sans text-[11px] text-sage italic -mt-2">
                💡 Tip: Wipe any soil or moisture off the tag first — cleaner tags read more accurately.
              </p>
              <p className="font-sans text-[12px] text-sage italic -mt-2">
                The plastic or paper label that came with your plant from the nursery
              </p>
            </>
          ) : (
            /* After front photo: two-slot layout */
            <>
              <div className="flex gap-3">
                {/* Front slot */}
                <div className="flex-1 flex flex-col gap-1.5">
                  <p className="font-sans text-[10px] text-sage uppercase tracking-wide text-center">Front ✓</p>
                  <div
                    className="w-full rounded-xl overflow-hidden cursor-pointer"
                    style={{ height: 80 }}
                    onClick={() => tagInputRef.current?.click()}
                    data-testid="tag-upload-area"
                  >
                    <img src={tagPreview} alt="Front of tag" className="w-full h-full object-cover" />
                  </div>
                  <input
                    ref={tagInputRef}
                    type="file"
                    accept="image/*"
                    className="hidden"
                    onChange={(e) => { const f = e.target.files?.[0]; if (f) handleTagPhoto(f); }}
                  />
                </div>
                {/* Back slot */}
                <div className="flex-1 flex flex-col gap-1.5">
                  <p className="font-sans text-[10px] text-sage uppercase tracking-wide text-center">Back (optional)</p>
                  {backTagPreview ? (
                    <div
                      className="w-full rounded-xl overflow-hidden cursor-pointer"
                      style={{ height: 80 }}
                      onClick={() => backTagInputRef.current?.click()}
                    >
                      <img src={backTagPreview} alt="Back of tag" className="w-full h-full object-cover" />
                    </div>
                  ) : (
                    <div
                      className="w-full rounded-xl border-2 border-dashed border-sage flex flex-col items-center justify-center gap-1 cursor-pointer bg-cream active:bg-[#e8f0e8] transition-colors"
                      style={{ height: 80 }}
                      onClick={() => backTagInputRef.current?.click()}
                    >
                      <Camera size={18} className="text-sage" />
                      <p className="font-sans text-[9px] text-sage text-center leading-tight">📷 Add back of tag</p>
                    </div>
                  )}
                  <input
                    ref={backTagInputRef}
                    type="file"
                    accept="image/*"
                    className="hidden"
                    onChange={(e) => { const f = e.target.files?.[0]; if (f) handleBackTagPhoto(f); }}
                  />
                </div>
              </div>
              <p className="font-sans text-[10px] text-sage italic -mt-1">
                The back often has watering and care details the front doesn't show.
              </p>
              {!backTagPreview && (
                <button
                  className="font-sans text-[12px] text-left -mt-1"
                  style={{ color: "#7a9e7e" }}
                  onClick={handleExtract}
                  disabled={isWorking}
                >
                  This tag only has one side →
                </button>
              )}
            </>
          )}

          {/* "Read this tag" — always visible once front is captured */}
          {tagPreview && (
            <button
              className="w-full h-[52px] rounded-[14px] bg-terracotta text-cream font-sans font-medium text-sm active:scale-[0.97] transition-transform"
              onClick={handleExtract}
              disabled={isWorking}
              data-testid="read-tag-button"
            >
              {extracting ? "Reading tag…" : "Read this tag →"}
            </button>
          )}

          <div className="text-center">
            <p className="font-sans text-sm text-sage">or</p>
          </div>

          {/* Manual search */}
          <div className="flex flex-col gap-3">
            <div className="flex items-center gap-2 p-3 rounded-xl border border-border-color bg-parchment">
              <Search size={18} className="text-sage shrink-0" />
              <input
                type="text"
                placeholder="Search by plant name…"
                className="flex-1 font-sans text-sm text-forest outline-none bg-transparent placeholder-sage"
                value={commonName}
                onChange={(e) => setCommonName(e.target.value)}
                data-testid="plant-name-search"
              />
            </div>
            {commonName.trim().length > 2 && (
              <button
                className="w-full h-[52px] rounded-[14px] bg-terracotta text-cream font-sans font-medium text-sm active:scale-[0.97] transition-transform"
                onClick={() => setStep("B")}
                data-testid="search-continue"
              >
                Continue →
              </button>
            )}
          </div>
        </div>
      )}

      {/* ── Step B: Confirm details ── */}
      {step === "B" && (
        <div className="px-5 flex flex-col gap-4">
          {tagPreview && (
            <div className="w-full rounded-xl overflow-hidden" style={{ height: "180px" }}>
              <img src={tagPreview} alt="Plant tag" className="w-full h-full object-cover" />
            </div>
          )}

          <div className="flex flex-col gap-3">
            {/* Plant name */}
            <div>
              <label className="font-sans text-[11px] text-sage uppercase tracking-wide">Plant name</label>
              <input
                type="text"
                value={commonName}
                onChange={(e) => setCommonName(e.target.value)}
                className="w-full px-4 py-3 rounded-xl border border-border-color bg-cream text-forest text-sm font-sans outline-none focus:border-terracotta mt-1"
                data-testid="common-name-input"
              />
            </div>

            {/* Scientific name */}
            <div>
              <label className="font-sans text-[11px] text-sage uppercase tracking-wide">Scientific name (optional)</label>
              <input
                type="text"
                value={scientificName}
                onChange={(e) => setScientificName(e.target.value)}
                className="w-full px-4 py-3 rounded-xl border border-border-color bg-cream text-forest text-sm font-sans outline-none focus:border-terracotta mt-1 italic"
                data-testid="scientific-name-input"
              />
            </div>

            {/* Type — pill chips (horizontal scroll) */}
            <div>
              <label className="font-sans text-[11px] text-sage uppercase tracking-wide mb-2 block">Type</label>
              <div
                className="flex gap-2 overflow-x-auto pb-1"
                style={{ WebkitOverflowScrolling: "touch", scrollbarWidth: "none" }}
                data-testid="plant-type-pills"
              >
                {PLANT_TYPES.map((t) => {
                  const val = t.toLowerCase();
                  const selected = plantType === val;
                  return (
                    <button
                      key={t}
                      onClick={() => setPlantType(selected ? "" : val)}
                      className={`shrink-0 px-[14px] py-2 rounded-full font-sans text-[13px] transition-colors whitespace-nowrap ${
                        selected
                          ? "bg-forest text-cream font-medium"
                          : "bg-white border border-[#e8e4de] text-forest"
                      }`}
                      data-testid={`type-${val}`}
                    >
                      {t}
                    </button>
                  );
                })}
              </div>
            </div>

            {/* Sun requirements */}
            <div>
              <label className="font-sans text-[11px] text-sage uppercase tracking-wide mb-2 block">Sun requirements</label>
              <div className="flex gap-2">
                {SUN_OPTS.map((opt) => {
                  const val = opt.toLowerCase().replace(" ", "_");
                  const selected = sunReq === val;
                  return (
                    <button
                      key={opt}
                      onClick={() => setSunReq(selected ? "" : val)}
                      className={`flex-1 py-2 rounded-lg font-sans text-sm transition-colors ${
                        selected
                          ? "bg-forest text-cream"
                          : "bg-white border border-[#e8e4de] text-forest"
                      }`}
                      data-testid={`sun-${opt.toLowerCase()}`}
                    >
                      {opt}
                    </button>
                  );
                })}
              </div>
            </div>

            {/* Water needs */}
            <div>
              <label className="font-sans text-[11px] text-sage uppercase tracking-wide mb-2 block">Water needs</label>
              <div className="flex gap-2">
                {WATER_OPTS.map((opt) => {
                  const val = opt.toLowerCase();
                  const selected = waterNeeds === val;
                  return (
                    <button
                      key={opt}
                      onClick={() => setWaterNeeds(selected ? "" : val)}
                      className={`flex-1 py-2 rounded-lg font-sans text-sm transition-colors ${
                        selected
                          ? "bg-forest text-cream"
                          : "bg-white border border-[#e8e4de] text-forest"
                      }`}
                      data-testid={`water-${opt.toLowerCase()}`}
                    >
                      {opt}
                    </button>
                  );
                })}
              </div>
            </div>

            {/* Care notes */}
            <div>
              <label className="font-sans text-[11px] text-sage uppercase tracking-wide">Care notes (optional)</label>
              <textarea
                value={careNotes}
                onChange={(e) => setCareNotes(e.target.value)}
                rows={2}
                className="w-full px-4 py-3 rounded-xl border border-border-color bg-cream text-forest text-sm font-sans outline-none focus:border-terracotta mt-1 resize-none"
                placeholder="Any notes from the tag…"
                data-testid="care-notes-input"
              />
            </div>
          </div>

          {/* Plant photo upload */}
          <div className="border-t border-border-color pt-4">
            <p className="font-serif font-medium text-base text-forest mb-3">Show us your plant</p>
            <div
              className="w-full rounded-xl border-2 border-dashed border-sage flex flex-col items-center justify-center gap-2 cursor-pointer bg-cream overflow-hidden"
              style={{ minHeight: "120px" }}
              onClick={() => plantInputRef.current?.click()}
              data-testid="plant-photo-area"
            >
              {plantPhotoPreview ? (
                <img src={plantPhotoPreview} alt="Plant" className="w-full h-full object-cover" style={{ minHeight: "120px" }} />
              ) : (
                <>
                  <Camera size={24} className="text-sage" />
                  <p className="font-sans text-xs text-sage">Tap to add plant photo</p>
                </>
              )}
            </div>
            <input
              ref={plantInputRef}
              type="file"
              accept="image/*"
              className="hidden"
              onChange={(e) => { const f = e.target.files?.[0]; if (f) handlePlantPhoto(f); }}
            />
            {!plantPhotoPreview && (
              <button
                className="mt-2 font-sans text-sm text-sage underline"
                onClick={() => setStep("C")}
                data-testid="skip-plant-photo"
              >
                Skip for now →
              </button>
            )}
          </div>

          <button
            className="w-full h-[52px] rounded-[14px] bg-terracotta text-cream font-sans font-medium text-sm active:scale-[0.97] transition-transform disabled:opacity-60"
            onClick={() => setStep("C")}
            disabled={!commonName.trim()}
            data-testid="confirm-details"
          >
            Looks right →
          </button>
        </div>
      )}

      {/* ── Step C: Location ── */}
      {step === "C" && (
        <div className="px-5 flex flex-col gap-5">
          <p className="font-serif font-semibold text-[24px] text-forest">Where does this plant live?</p>

          {/* 2-column grid, last item (container) spans full width */}
          <div className="grid grid-cols-2 gap-3">
            {LOCATION_TYPES.slice(0, 4).map(({ value, label, icon }) => (
              <button
                key={value}
                onClick={() => setLocationType(value)}
                className={`h-[70px] rounded-xl flex flex-col items-center justify-center gap-1 font-sans text-sm transition-colors ${
                  locationType === value ? "bg-forest text-cream" : "bg-parchment border border-border-color text-forest"
                }`}
                data-testid={`location-${value}`}
              >
                <span className="text-xl">{icon}</span>
                <span>{label}</span>
              </button>
            ))}
            {/* Container — full width */}
            <button
              onClick={() => setLocationType("container")}
              className={`col-span-2 h-[70px] rounded-xl flex flex-row items-center justify-center gap-3 font-sans text-sm transition-colors ${
                locationType === "container" ? "bg-forest text-cream" : "bg-parchment border border-border-color text-forest"
              }`}
              data-testid="location-container"
            >
              <span className="text-xl">🫙</span>
              <span>Container</span>
            </button>
          </div>

          <div>
            <label className="font-sans text-[11px] text-sage uppercase tracking-wide">Nickname (optional)</label>
            <input
              type="text"
              value={nickname}
              onChange={(e) => setNickname(e.target.value)}
              className="w-full px-4 py-3 rounded-xl border border-border-color bg-cream text-forest text-sm font-sans outline-none focus:border-terracotta mt-1"
              placeholder="e.g. Kitchen Basil"
              data-testid="nickname-input"
            />
          </div>

          <button
            className="w-full h-[52px] rounded-[14px] bg-terracotta text-cream font-sans font-medium text-sm active:scale-[0.97] transition-transform disabled:opacity-60"
            onClick={handleConfirm}
            disabled={!locationType || !commonName || isWorking}
            data-testid="build-schedule"
          >
            Build my schedule →
          </button>
        </div>
      )}
    </div>
  );
}
