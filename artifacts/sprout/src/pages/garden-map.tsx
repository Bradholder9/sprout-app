import { useState, useRef, useEffect, useCallback } from "react";
import { useLocation } from "wouter";
import {
  useGetGardenZones,
  useCreateGardenZone,
  useUpdateGardenZone,
  useDeleteGardenZone,
  usePlacePlantInZone,
  useUpdatePlantPosition,
  useRemovePlantFromZone,
  useListPlants,
  useGetMe,
  getGetGardenZonesQueryKey,
  getGetMeQueryKey,
  getListPlantsQueryKey,
} from "@workspace/api-client-react";
import type { Plant, GardenZone } from "@workspace/api-client-react";
import { useQueryClient } from "@tanstack/react-query";
import { Plus, MoreHorizontal, Pencil, Check, X, ChevronLeft, Camera } from "lucide-react";
import { compressImage } from "@/lib/imageUtils";
import { useUploadPlantPhoto } from "@workspace/api-client-react";
import BottomNav from "@/components/BottomNav";
import { getLiveSunArrow, getSeasonalSunData, getDailyData } from "@/lib/sunCalc";
import type { LiveSunArrow } from "@/lib/sunCalc";

// ── Types ────────────────────────────────────────────────────────────────────

interface BedShape {
  id: string;
  type: "rect" | "oval" | "thin_rect" | "corner";
  x: number; y: number; w: number; h: number;
  label: string;
  color: "sage" | "terracotta" | "amber" | "forest";
}
interface SketchStroke { points: Array<{ x: number; y: number }> }
interface SketchData { shapes: BedShape[]; strokes?: SketchStroke[] }

interface ZonePosition {
  id: number;
  plantId: number;
  instanceNumber: number;
  xPercent: number;
  yPercent: number;
  plant: { id: number; commonName: string; nickname: string | null; displayPhotoUrl: string | null } | null;
}

interface GhostPlant { plantId: number; name: string; photo: string | null; x: number; y: number }
interface TaskSheetInfo {
  plantId: number; name: string; photo: string | null;
  tasks: { type: string; title: string; detail?: string }[];
}

// ── Constants ─────────────────────────────────────────────────────────────────

const PRESET_NAMES = ["Backyard","Patio","Front garden","Back garden","Veggie plot","Raised bed","Herb garden","Indoors"];
const FACING_OPTIONS = [
  { value:"north", label:"↑ North" },
  { value:"south", label:"↓ South" },
  { value:"east",  label:"← East"  },
  { value:"west",  label:"→ West"  },
  { value:"mixed", label:"Mixed / Not sure" },
];
const BED_COLORS = {
  sage:       { fill:"rgba(138,171,140,0.12)", border:"rgba(138,171,140,0.5)",  text:"#8aab8c" },
  terracotta: { fill:"rgba(196,98,45,0.10)",   border:"rgba(196,98,45,0.45)",   text:"#c4622d" },
  amber:      { fill:"rgba(212,168,83,0.12)",  border:"rgba(212,168,83,0.5)",   text:"#d4a853" },
  forest:     { fill:"rgba(26,58,42,0.08)",    border:"rgba(26,58,42,0.35)",    text:"#1a3a2a" },
};
const HEALTH_COLORS = { green:"#4caf50", amber:"#ff9800", red:"#f44336" };

// ── Utilities ─────────────────────────────────────────────────────────────────

const uid = () => Math.random().toString(36).slice(2, 8);

function parseSketch(raw: string | null | undefined): { shapes: BedShape[]; strokes: SketchStroke[] } {
  try {
    const data = (raw ? JSON.parse(raw) : {}) as SketchData;
    return { shapes: data.shapes ?? [], strokes: data.strokes ?? [] };
  }
  catch { return { shapes: [], strokes: [] }; }
}

function getSeasonalBg(): string {
  const m = new Date().getMonth() + 1;
  if (m >= 3 && m <= 5) return "#f0f4ea";
  if (m >= 6 && m <= 8) return "#f4ede0";
  if (m >= 9 && m <= 11) return "#f5e8d4";
  return "#eff0f2";
}

function getHealth(plant: Plant): "green" | "amber" | "red" {
  const task = plant.nextTask;
  if (!task?.dueDate) return "green";
  const today = new Date().toISOString().split("T")[0];
  if (task.dueDate < today) return "red";
  if (task.dueDate === today) return "amber";
  return "green";
}

function taskIcon(type: string) {
  if (type === "watering")    return "💧";
  if (type === "fertilizing") return "🌿";
  if (type === "pruning")     return "✂️";
  return "📅";
}

// ── Facing Compass ────────────────────────────────────────────────────────────

function FacingCompass({ value, onChange }: { value: string; onChange: (dir: string) => void }) {
  const [heading, setHeading] = useState<number | null>(null);
  const [active, setActive]   = useState(false);
  const [error, setError]     = useState("");
  const listenerRef = useRef<((e: DeviceOrientationEvent) => void) | null>(null);

  useEffect(() => {
    return () => {
      if (listenerRef.current) window.removeEventListener("deviceorientation", listenerRef.current);
    };
  }, []);

  const activate = useCallback(async () => {
    try {
      // eslint-disable-next-line @typescript-eslint/no-explicit-any
      const DOE = DeviceOrientationEvent as unknown as { requestPermission?: () => Promise<string> };
      if (typeof DOE.requestPermission === "function") {
        const perm = await DOE.requestPermission();
        if (perm !== "granted") { setError("Allow compass in Settings → Safari."); return; }
      }
    } catch { setError("Compass not available on this device."); return; }

    const handler = (e: DeviceOrientationEvent) => {
      const h = (e as DeviceOrientationEvent & { webkitCompassHeading?: number }).webkitCompassHeading
        ?? (e.alpha != null ? (360 - e.alpha) % 360 : null);
      if (h != null) setHeading(Math.round(h));
    };
    listenerRef.current = handler;
    window.addEventListener("deviceorientation", handler);
    setActive(true);
  }, []);

  const facing: string | null = heading == null ? null
    : heading >= 315 || heading < 45  ? "north"
    : heading < 135                   ? "east"
    : heading < 225                   ? "south"
    : "west";

  const dialRot = heading ?? 0;
  const LABEL: Record<string, string> = { north:"North", south:"South", east:"East", west:"West", mixed:"Mixed" };

  return (
    <div className="mb-5">
      <div className="flex flex-col items-center mb-4">

        {/* Compass rose */}
        <div className="relative w-32 h-32">

          {/* Rotating dial */}
          <div className="absolute inset-0 rounded-full" style={{
            transform: `rotate(${-dialRot}deg)`,
            transition: active ? "transform 0.15s ease-out" : "none",
          }}>
            <svg viewBox="0 0 100 100" className="w-full h-full">
              <circle cx="50" cy="50" r="47" fill="#f4ede0" stroke="#e0d8cc" strokeWidth="2" />
              {/* Cardinal ticks */}
              {[0,45,90,135,180,225,270,315].map(a => (
                <line key={a}
                  x1={50 + 38 * Math.sin(a * Math.PI/180)} y1={50 - 38 * Math.cos(a * Math.PI/180)}
                  x2={50 + 45 * Math.sin(a * Math.PI/180)} y2={50 - 45 * Math.cos(a * Math.PI/180)}
                  stroke={a % 90 === 0 ? "#1a3a2a" : "#d0c8bc"} strokeWidth={a % 90 === 0 ? 2 : 1}
                />
              ))}
              {/* N/S/E/W labels */}
              <text x="50" y="17" textAnchor="middle" fontSize="13" fontWeight="bold" fill="#c0572a">N</text>
              <text x="85" y="54" textAnchor="middle" fontSize="11" fill="#1a3a2a">E</text>
              <text x="50" y="88" textAnchor="middle" fontSize="11" fill="#1a3a2a">S</text>
              <text x="15" y="54" textAnchor="middle" fontSize="11" fill="#1a3a2a">W</text>
            </svg>
          </div>

          {/* Fixed needle — always points up (toward where you're facing) */}
          {active && (
            <svg viewBox="0 0 100 100" className="absolute inset-0 w-full h-full" style={{ pointerEvents:"none" }}>
              <polygon points="50,22 46,50 54,50" fill="#c0572a" opacity="0.92" />
              <polygon points="50,78 46,50 54,50" fill="#7a9e7e" opacity="0.75" />
              <circle cx="50" cy="50" r="5" fill="#1a3a2a" />
              <circle cx="50" cy="50" r="2.5" fill="#f4ede0" />
            </svg>
          )}

          {/* Tap-to-activate overlay */}
          {!active && (
            <button onClick={activate} className="absolute inset-0 flex flex-col items-center justify-center rounded-full gap-0.5"
              style={{ background:"rgba(244,237,224,0.88)" }}>
              <span className="text-[30px]">🧭</span>
              <span className="font-sans text-[9px] text-sage">Tap to use</span>
            </button>
          )}
        </div>

        {/* Direction readout */}
        {active && facing ? (
          <div className="mt-2 text-center">
            <p className="font-sans text-[11px] text-sage">Your garden faces</p>
            <p className="font-serif font-semibold text-[20px] text-forest capitalize">{LABEL[facing]}</p>
          </div>
        ) : active ? (
          <p className="mt-2 font-sans text-[11px] text-sage">Calibrating…</p>
        ) : (
          <p className="mt-2 font-sans text-[11px] text-sage text-center leading-snug">
            Point your phone toward<br />the open side of your garden
          </p>
        )}

        {error && <p className="font-sans text-[10px] text-terracotta mt-1 text-center">{error}</p>}

        {/* Auto-select button */}
        {active && facing && (
          <button onClick={() => onChange(facing)}
            className="mt-2.5 px-5 py-1.5 rounded-full font-sans text-[13px] font-semibold text-cream"
            style={{ background: value === facing ? "#c0572a" : "#1a3a2a" }}>
            {value === facing ? `✓ ${LABEL[facing]} selected` : `Set as ${LABEL[facing]} →`}
          </button>
        )}
      </div>

      {/* Divider */}
      <div className="flex items-center gap-2 mb-3">
        <div className="flex-1 h-px bg-[#e0d8cc]" />
        <p className="font-sans text-[10px] text-sage">or choose manually</p>
        <div className="flex-1 h-px bg-[#e0d8cc]" />
      </div>
    </div>
  );
}

// ── Facing Sub-Menu (used inside ZoneMenuSheet) ───────────────────────────────

function FacingSubMenu({ initial, onSave }: { initial: string; onSave: (dir: string) => void }) {
  const [localFacing, setLocalFacing] = useState(initial);
  return (
    <div>
      <FacingCompass
        value={localFacing}
        onChange={dir => { setLocalFacing(dir); onSave(dir); }}
      />
      <div className="flex flex-wrap gap-2">
        {FACING_OPTIONS.map(o => (
          <button key={o.value} onClick={() => onSave(o.value)}
            className="px-4 py-2 rounded-full font-sans font-medium text-[12px]"
            style={localFacing === o.value
              ? { background:"#1a3a2a", color:"#f5f0e8" }
              : { background:"#f5f0e8", border:"1px solid #e0d8cc", color:"#8aab8c" }}>
            {o.label}
          </button>
        ))}
      </div>
    </div>
  );
}

// ── Zone Wizard ───────────────────────────────────────────────────────────────

function ZoneWizard({ onComplete, onCancel }: {
  onComplete: (name: string, canvasType: string, facing: string) => void;
  onCancel: () => void;
}) {
  const [step, setStep]     = useState<"1"|"2"|"paper"|"3">("1");
  const [name, setName]     = useState("");
  const [canvas, setCanvas] = useState("sketch");
  const [facing, setFacing] = useState("mixed");

  return (
    <div className="fixed inset-0 z-50 flex flex-col justify-end bg-black/40" onClick={onCancel}>
      <div
        className="bg-[#faf6ef] rounded-t-3xl px-5 pt-5 max-w-[480px] w-full mx-auto overflow-y-auto"
        style={{ maxHeight: "88vh", paddingBottom: "calc(env(safe-area-inset-bottom, 0px) + 88px)" }}
        onClick={e => e.stopPropagation()}
      >
        {/* Handle */}
        <div className="w-9 h-1 bg-[#e0d8cc] rounded-full mx-auto mb-5" />

        {step === "1" && (
          <>
            <p className="font-serif font-semibold text-[20px] text-forest mb-1">What do you call this area?</p>
            <p className="font-sans text-[14px] text-sage mb-4">You can have multiple zones — one per bed, area, or space.</p>
            <input
              autoFocus
              value={name}
              onChange={e => setName(e.target.value)}
              placeholder="e.g. Backyard, Patio, Front border, Veggie plot"
              className="w-full px-4 py-3 rounded-xl border border-[#e0d8cc] bg-cream font-sans text-[14px] text-forest outline-none focus:border-forest mb-4"
            />
            <div className="flex gap-2 overflow-x-auto pb-2 scrollbar-hide mb-6">
              {PRESET_NAMES.map(p => (
                <button
                  key={p}
                  onClick={() => setName(p)}
                  className="shrink-0 px-3 py-1.5 rounded-full bg-cream border border-forest font-sans text-[12px] font-medium text-forest"
                >
                  {p}
                </button>
              ))}
            </div>
            <button
              disabled={!name.trim()}
              onClick={() => setStep("2")}
              className="w-full py-3.5 rounded-2xl font-sans text-[15px] font-semibold text-cream transition-opacity"
              style={{ background: name.trim() ? "#c4622d" : "#e0d8cc" }}
            >
              Next →
            </button>
          </>
        )}

        {step === "2" && (
          <>
            <p className="font-serif font-semibold text-[20px] text-forest mb-1">
              How should we map your {name}?
            </p>
            <p className="font-sans text-[13px] text-sage mb-4">Pick what works best — you can change this later</p>

            {/* Recommended large card */}
            <button
              onClick={() => { setCanvas("sketch"); setStep("3"); }}
              className="relative w-full flex items-center gap-3 px-4 mb-2 rounded-xl border-[1.5px] border-forest text-left active:opacity-80"
              style={{ background:"#e4ede5", height:"90px" }}
            >
              <span className="text-[22px]">✏️</span>
              <div className="flex-1">
                <p className="font-sans font-semibold text-[14px] text-forest">Draw a simple map</p>
                <p className="font-sans text-[11px] text-sage leading-snug">Place bed shapes and draw freehand. Works for any garden — even with tree cover or if your garden is new.</p>
              </div>
              <span className="absolute top-2 right-2 px-1.5 py-0.5 rounded-full bg-forest text-cream font-sans text-[9px]">Recommended</span>
            </button>

            <button
              onClick={() => { setCanvas("photo"); setStep("3"); }}
              className="w-full flex items-center gap-3 px-4 mb-1 rounded-xl border border-[#e0d8cc] bg-white text-left active:opacity-80"
              style={{ height:"72px" }}
            >
              <span className="text-[18px]">📷</span>
              <div>
                <p className="font-sans font-medium text-[13px] text-forest">Take a photo of this area</p>
                <p className="font-sans text-[11px] text-sage">Good for raised beds, patios and containers.</p>
              </div>
            </button>
            <p className="font-sans text-[10px] text-sage italic px-1 mb-2">
              Tip: Some users take a screenshot of Google Maps satellite view if their garden is visible from above.
            </p>

            <button
              onClick={() => { setCanvas("paper_sketch"); setStep("paper"); }}
              className="w-full flex items-center gap-3 px-4 mb-2 rounded-xl border border-[#e0d8cc] bg-white text-left active:opacity-80"
              style={{ height:"72px" }}
            >
              <span className="text-[18px]">📄</span>
              <div>
                <p className="font-sans font-medium text-[13px] text-forest">Draw on paper and photograph it</p>
                <p className="font-sans text-[11px] text-sage leading-snug">Sketch your garden on paper, then take a photo of it. Often the easiest way to capture an irregular layout.</p>
              </div>
            </button>

            <button
              onClick={() => { setCanvas("plan"); setStep("3"); }}
              className="w-full flex items-center gap-3 px-4 mb-3 rounded-xl border border-[#e0d8cc] bg-white text-left active:opacity-80"
              style={{ height:"72px" }}
            >
              <span className="text-[18px]">🗺️</span>
              <div>
                <p className="font-sans font-medium text-[13px] text-forest">Upload a plan or sketch</p>
                <p className="font-sans text-[11px] text-sage">Have a garden layout already? Upload it as your canvas.</p>
              </div>
            </button>

            <button onClick={() => { setCanvas("none"); setStep("3"); }} className="w-full text-center py-2">
              <span className="font-sans text-[12px] text-sage">Skip the map — just assign plants to this zone →</span>
            </button>
          </>
        )}

        {step === "paper" && (
          <>
            <p className="font-serif font-semibold text-[20px] text-forest mb-2">Sketch your garden first</p>
            <p className="font-sans text-[14px] text-sage mb-5 leading-relaxed">
              Draw your garden on any paper — rough is fine. Mark where your beds are, paths, the house edge, any structures. Then come back and photograph it.
            </p>
            {/* Illustration */}
            <div className="w-full rounded-2xl bg-[#f0ece5] border border-[#e0d8cc] flex flex-col items-center justify-center py-8 mb-5 gap-2">
              <span className="text-[48px]">📝</span>
              <p className="font-sans text-[11px] text-sage italic">Any paper works — the rougher the better</p>
            </div>
            <button
              onClick={() => setStep("3")}
              className="w-full py-3.5 rounded-2xl bg-terracotta font-sans text-[15px] font-semibold text-cream mb-3"
            >
              I've drawn it — take a photo →
            </button>
            <button onClick={() => setStep("3")} className="w-full text-center py-2">
              <span className="font-sans text-[12px] text-sage">Take photo later →</span>
            </button>
          </>
        )}

        {step === "3" && (
          <>
            <p className="font-serif font-semibold text-[20px] text-forest mb-1">
              Which direction does {name} face?
            </p>
            <p className="font-sans text-[13px] text-sage mb-5">Helps us give better planting advice</p>
            <FacingCompass value={facing} onChange={setFacing} />
            <div className="flex flex-wrap gap-2 mb-8">
              {FACING_OPTIONS.map(o => (
                <button
                  key={o.value}
                  onClick={() => setFacing(o.value)}
                  className="px-4 py-2 rounded-full font-sans font-medium text-[12px] transition-colors"
                  style={facing === o.value
                    ? { background:"#1a3a2a", color:"#f5f0e8" }
                    : { background:"#f5f0e8", border:"1px solid #e0d8cc", color:"#8aab8c" }}
                >
                  {o.label}
                </button>
              ))}
            </div>
            <button
              onClick={() => onComplete(name.trim(), canvas, facing)}
              className="w-full py-3.5 rounded-2xl bg-terracotta font-sans text-[15px] font-semibold text-cream"
            >
              Create zone →
            </button>
          </>
        )}
      </div>
    </div>
  );
}

// ── Zone Menu Sheet ────────────────────────────────────────────────────────────

function ZoneMenuSheet({ zone, onClose, onRename, onChangeType, onChangeFacing, onDelete }: {
  zone: GardenZone;
  onClose: () => void;
  onRename: (name: string) => void;
  onChangeType: (type: string) => void;
  onChangeFacing: (dir: string) => void;
  onDelete: () => void;
}) {
  const [renameVal, setRenameVal] = useState(zone.name);
  const [subMenu, setSubMenu]     = useState<"rename"|"type"|"facing"|null>(null);

  return (
    <div className="fixed inset-0 z-50 flex flex-col justify-end bg-black/40" onClick={onClose}>
      <div className="bg-[#faf6ef] rounded-t-3xl px-5 pt-5 max-w-[480px] w-full mx-auto overflow-y-auto" style={{ maxHeight: "75vh", paddingBottom: "calc(env(safe-area-inset-bottom, 0px) + 88px)" }} onClick={e => e.stopPropagation()}>
        <div className="w-9 h-1 bg-[#e0d8cc] rounded-full mx-auto mb-5" />
        <p className="font-serif font-semibold text-[18px] text-forest mb-4 text-center">{zone.name}</p>

        {!subMenu && (
          <div className="flex flex-col gap-2">
            {[
              { label:"Rename zone", action:() => setSubMenu("rename") },
              { label:"Change canvas type", action:() => setSubMenu("type") },
              { label:"Edit facing direction", action:() => setSubMenu("facing") },
            ].map(({ label, action }) => (
              <button key={label} onClick={action}
                className="w-full py-3.5 rounded-2xl bg-[#f0ece5] font-sans text-[14px] font-medium text-forest text-left px-4">
                {label}
              </button>
            ))}
            <button onClick={onDelete}
              className="w-full py-3.5 rounded-2xl bg-[#fff0ee] font-sans text-[14px] font-medium text-red-600 text-left px-4 mt-1">
              Delete zone
            </button>
          </div>
        )}

        {subMenu === "rename" && (
          <div>
            <input value={renameVal} onChange={e => setRenameVal(e.target.value)}
              className="w-full px-4 py-3 rounded-xl border border-[#e0d8cc] bg-cream font-sans text-[14px] text-forest outline-none focus:border-forest mb-4" />
            <button onClick={() => { onRename(renameVal); onClose(); }}
              className="w-full py-3 rounded-2xl bg-forest text-cream font-sans text-[14px] font-semibold">Save</button>
          </div>
        )}

        {subMenu === "type" && (
          <div className="flex flex-col gap-2">
            {[["sketch","✏️ Draw a simple map"],["photo","📷 Take a photo"],["plan","🗺️ Upload a plan"],["none","📋 Just assign plants"]].map(([val,label]) => (
              <button key={val} onClick={() => { onChangeType(val); onClose(); }}
                className={`w-full py-3 rounded-2xl font-sans text-[14px] text-left px-4 ${zone.canvasType === val ? "bg-forest text-cream" : "bg-[#f0ece5] text-forest"}`}>
                {label}
              </button>
            ))}
          </div>
        )}

        {subMenu === "facing" && (
          <FacingSubMenu
            initial={zone.facingDirection ?? "mixed"}
            onSave={dir => { onChangeFacing(dir); onClose(); }}
          />
        )}
      </div>
    </div>
  );
}

// ── Task Bottom Sheet ──────────────────────────────────────────────────────────

function TaskSheet({ info, onClose }: { info: TaskSheetInfo; onClose: () => void }) {
  const [, navigate] = useLocation();
  return (
    <div className="fixed inset-0 z-50 flex flex-col justify-end bg-black/30" onClick={onClose}>
      <div className="bg-[#faf6ef] rounded-t-[20px] px-5 pt-4 max-w-[480px] w-full mx-auto overflow-y-auto" style={{ maxHeight: "70vh", paddingBottom: "calc(env(safe-area-inset-bottom, 0px) + 88px)" }} onClick={e => e.stopPropagation()}>
        <div className="w-9 h-1 bg-[#e0d8cc] rounded-full mx-auto mb-4" />
        <div className="flex items-center gap-3 mb-3">
          <div className="w-11 h-11 rounded-full overflow-hidden border-2 border-white shrink-0" style={{ boxShadow:"0 2px 8px rgba(0,0,0,0.2)" }}>
            {info.photo ? <img src={info.photo} alt="" className="w-full h-full object-cover" /> : <div className="w-full h-full bg-[#e4ede5] flex items-center justify-center text-[20px]">🌿</div>}
          </div>
          <p className="font-serif font-medium text-[20px] text-[#1c3a28]">{info.name}</p>
        </div>
        {info.tasks.length === 0 ? (
          <p className="font-sans text-[13px] text-sage italic text-center py-4">Nothing due today — all good ✓</p>
        ) : (
          <div className="flex flex-col gap-2 mb-4">
            {info.tasks.slice(0, 2).map((t, i) => (
              <div key={i} className="flex items-center gap-3 py-2">
                <div className="w-[30px] h-[30px] rounded-xl bg-[#e4ede5] flex items-center justify-center text-[16px] shrink-0">{taskIcon(t.type)}</div>
                <div>
                  <p className="font-sans font-medium text-[13px] text-forest">{t.title}</p>
                  {t.detail && <p className="font-sans text-[11px] text-sage truncate">{t.detail}</p>}
                </div>
              </div>
            ))}
          </div>
        )}
        <button
          onClick={() => { onClose(); navigate(`/plant/${info.plantId}`); }}
          className="w-full py-3 rounded-2xl bg-terracotta text-cream font-sans text-[14px] font-semibold mt-2"
        >
          View full profile →
        </button>
      </div>
    </div>
  );
}

// ── Bed Shape Toolbar Icon ─────────────────────────────────────────────────────

function ShapeIcon({ type }: { type: BedShape["type"] }) {
  const fill = "rgba(138,171,140,0.3)";
  const stroke = "#8aab8c";
  if (type === "rect")      return <svg width="42" height="26" viewBox="0 0 42 26"><rect x="1" y="1" width="40" height="24" rx="3" fill={fill} stroke={stroke} strokeWidth="1.5"/></svg>;
  if (type === "oval")      return <svg width="42" height="26" viewBox="0 0 42 26"><ellipse cx="21" cy="13" rx="20" ry="12" fill={fill} stroke={stroke} strokeWidth="1.5"/></svg>;
  if (type === "thin_rect") return <svg width="42" height="26" viewBox="0 0 42 26"><rect x="1" y="8" width="40" height="10" rx="2" fill={fill} stroke={stroke} strokeWidth="1.5"/></svg>;
  return (
    <svg width="42" height="26" viewBox="0 0 42 26">
      <path d="M1 1h24v10h16v14H1z" fill={fill} stroke={stroke} strokeWidth="1.5" strokeLinejoin="round"/>
    </svg>
  );
}

// ── Sketch Canvas ──────────────────────────────────────────────────────────────

function SketchCanvas({
  zone, allPlants, onSaveSketch, onPlacePlant, onMovePlant, onRemovePlant, lat, lon,
}: {
  zone: GardenZone & { positions: ZonePosition[] };
  allPlants: Plant[];
  onSaveSketch: (data: string) => void;
  onPlacePlant: (plantId: number, x: number, y: number) => void;
  onMovePlant: (positionId: number, x: number, y: number) => void;
  onRemovePlant: (positionId: number) => void;
  lat?: number;
  lon?: number;
}) {
  const parsed = parseSketch(zone.sketchData);
  const [shapes, setShapes]           = useState<BedShape[]>(parsed.shapes);
  const [strokes, setStrokes]         = useState<SketchStroke[]>(parsed.strokes);
  const [currentStroke, setCurrentStroke] = useState<Array<{x:number;y:number}>>([]);
  const [canvasMode, setCanvasMode]   = useState<"draw"|"place">("place");
  const [selectedId, setSelectedId]   = useState<string | null>(null);
  const [ghostPlant, setGhostPlant]   = useState<GhostPlant | null>(null);
  const [taskSheet, setTaskSheet]     = useState<TaskSheetInfo | null>(null);
  const [pendingRemoveId, setPendingRemoveId] = useState<number | null>(null);
  const [showClearConfirm, setShowClearConfirm] = useState(false);
  const [drawCursor, setDrawCursor]   = useState<{x:number;y:number}|null>(null);
  const [localDragPos, setLocalDragPos] = useState<{id: number; x: number; y: number} | null>(null);

  const canvasRef       = useRef<HTMLDivElement>(null);
  const strokeCanvasRef = useRef<HTMLCanvasElement>(null);
  const dragRef         = useRef<{
    type: "shape" | "resize" | "plant";
    id: string | number;
    handle?: string;
    startCX: number; startCY: number;
    startX: number; startY: number;
    startW?: number; startH?: number;
  } | null>(null);
  const dragPosRef  = useRef<{id: number; x: number; y: number} | null>(null);
  const lpTimer    = useRef<ReturnType<typeof setTimeout> | undefined>(undefined);
  const ghostStart = useRef<{ x: number; y: number; plant: Plant; dragging: boolean } | null>(null);
  const saveTimer  = useRef<ReturnType<typeof setTimeout> | undefined>(undefined);

  const positions = zone.positions as ZonePosition[];
  const canvasH = 400;
  const seasonBg = getSeasonalBg();
  const gridBg = `linear-gradient(to right, rgba(28,58,40,0.1) 1px, transparent 1px), linear-gradient(to bottom, rgba(28,58,40,0.1) 1px, transparent 1px), ${seasonBg}`;

  // Instance count per plant (for instance number badges)
  const instanceCountByPlant = positions.reduce<Record<number, number>>((acc, pos) => {
    acc[pos.plantId] = (acc[pos.plantId] ?? 0) + 1;
    return acc;
  }, {});

  // Debounced sketch save — includes both shapes and strokes
  const triggerSave = useCallback((nextShapes: BedShape[], nextStrokes: SketchStroke[]) => {
    clearTimeout(saveTimer.current);
    saveTimer.current = setTimeout(() => {
      onSaveSketch(JSON.stringify({ shapes: nextShapes, strokes: nextStrokes }));
    }, 900);
  }, [onSaveSketch]);

  const mutateShapes = (updater: (prev: BedShape[]) => BedShape[]) => {
    setShapes(prev => {
      const next = updater(prev);
      triggerSave(next, strokes);
      return next;
    });
  };

  // Add bed shape
  const addShape = (type: BedShape["type"]) => {
    const defaults: Record<BedShape["type"], { w: number; h: number }> = {
      rect: { w: 38, h: 28 }, oval: { w: 34, h: 24 }, thin_rect: { w: 55, h: 14 }, corner: { w: 42, h: 34 },
    };
    const { w, h } = defaults[type];
    const shape: BedShape = { id: uid(), type, x: 50 - w / 2, y: 50 - h / 2, w, h, label: "", color: "sage" };
    mutateShapes(prev => [...prev, shape]);
    setSelectedId(shape.id);
  };

  const pct = (px: number, dim: number) => (px / dim) * 100;

  // ── Stroke canvas rendering ──────────────────────────────────────────────────
  useEffect(() => {
    const canvas = strokeCanvasRef.current;
    const container = canvasRef.current;
    if (!canvas || !container) return;
    canvas.width = container.clientWidth;
    canvas.height = container.clientHeight;
    const ctx = canvas.getContext("2d");
    if (!ctx) return;
    ctx.clearRect(0, 0, canvas.width, canvas.height);
    const renderPts = (pts: Array<{x:number;y:number}>) => {
      if (pts.length < 2) return;
      const cw = canvas.width, ch = canvas.height;
      ctx.beginPath();
      ctx.moveTo(pts[0].x/100*cw, pts[0].y/100*ch);
      for (let i = 1; i < pts.length - 1; i++) {
        const midX = ((pts[i].x + pts[i+1].x)/2)/100*cw;
        const midY = ((pts[i].y + pts[i+1].y)/2)/100*ch;
        ctx.quadraticCurveTo(pts[i].x/100*cw, pts[i].y/100*ch, midX, midY);
      }
      const last = pts[pts.length-1];
      ctx.lineTo(last.x/100*cw, last.y/100*ch);
      ctx.strokeStyle = "#1c3a28";
      ctx.lineWidth = 2;
      ctx.lineCap = "round";
      ctx.lineJoin = "round";
      ctx.stroke();
    };
    strokes.forEach(s => renderPts(s.points));
    if (currentStroke.length > 1) renderPts(currentStroke);
  }, [strokes, currentStroke]);

  // Sync shapes + strokes when zone changes
  useEffect(() => {
    const p = parseSketch(zone.sketchData);
    setShapes(p.shapes);
    setStrokes(p.strokes);
  }, [zone.id]);

  // ── Shape pointer events ────────────────────────────────────────────────────

  const onShapeDown = (e: React.PointerEvent, shape: BedShape) => {
    if (canvasMode !== "place") return;
    e.stopPropagation();
    if (selectedId !== shape.id) { setSelectedId(shape.id); return; }
    dragRef.current = { type: "shape", id: shape.id, startCX: e.clientX, startCY: e.clientY, startX: shape.x, startY: shape.y };
    (e.currentTarget as Element).setPointerCapture(e.pointerId);
  };

  const onHandleDown = (e: React.PointerEvent, shape: BedShape, handle: string) => {
    if (canvasMode !== "place") return;
    e.stopPropagation();
    dragRef.current = { type: "resize", id: shape.id, handle, startCX: e.clientX, startCY: e.clientY, startX: shape.x, startY: shape.y, startW: shape.w, startH: shape.h };
    (e.currentTarget as Element).setPointerCapture(e.pointerId);
  };

  const onCanvasPointerDown = (e: React.PointerEvent) => {
    if (canvasMode !== "draw") return;
    e.stopPropagation();
    const rect = canvasRef.current!.getBoundingClientRect();
    const px = e.clientX - rect.left;
    const py = e.clientY - rect.top;
    setCurrentStroke([{ x: (px/rect.width)*100, y: (py/rect.height)*100 }]);
    setDrawCursor({ x: px, y: py });
    (e.currentTarget as Element).setPointerCapture(e.pointerId);
  };

  const onPointerMove = (e: React.PointerEvent) => {
    if (canvasMode === "draw") {
      if (!currentStroke.length) return;
      const rect = canvasRef.current!.getBoundingClientRect();
      const px = e.clientX - rect.left;
      const py = e.clientY - rect.top;
      setCurrentStroke(prev => [...prev, { x: (px/rect.width)*100, y: (py/rect.height)*100 }]);
      setDrawCursor({ x: px, y: py });
      return;
    }
    const dr = dragRef.current;
    if (!dr || !canvasRef.current) return;
    const rect = canvasRef.current.getBoundingClientRect();
    const dx = pct(e.clientX - dr.startCX, rect.width);
    const dy = pct(e.clientY - dr.startCY, rect.height);
    if (dr.type === "shape") {
      mutateShapes(prev => prev.map(s => s.id === dr.id
        ? { ...s, x: Math.max(0, Math.min(100 - s.w, dr.startX + dx)), y: Math.max(0, Math.min(100 - s.h, dr.startY + dy)) }
        : s));
    } else if (dr.type === "resize") {
      const handle = dr.handle!;
      mutateShapes(prev => prev.map(s => {
        if (s.id !== dr.id) return s;
        let { x, y, w, h } = { x: dr.startX, y: dr.startY, w: dr.startW!, h: dr.startH! };
        if (handle.includes("r")) w = Math.max(8, w + dx);
        if (handle.includes("l")) { x = dr.startX + dx; w = Math.max(8, dr.startW! - dx); }
        if (handle.includes("b")) h = Math.max(8, h + dy);
        if (handle.includes("t")) { y = dr.startY + dy; h = Math.max(8, dr.startH! - dy); }
        return { ...s, x, y, w, h };
      }));
    }
  };

  const onPointerUp = () => {
    if (canvasMode === "draw") {
      if (currentStroke.length >= 2) {
        const newStrokes = [...strokes, { points: currentStroke }];
        setStrokes(newStrokes);
        triggerSave(shapes, newStrokes);
      }
      setCurrentStroke([]);
      setDrawCursor(null);
      return;
    }
    dragRef.current = null;
  };

  const onCanvasClick = (e: React.MouseEvent) => {
    if (canvasMode === "place") { setSelectedId(null); setPendingRemoveId(null); }
  };

  const undoLastStroke = () => {
    const next = strokes.slice(0, -1);
    setStrokes(next);
    triggerSave(shapes, next);
  };

  // ── Plant dot pointer events ────────────────────────────────────────────────

  const onPlantDotDown = (e: React.PointerEvent, pos: ZonePosition) => {
    e.stopPropagation();
    if (canvasMode !== "place") return;
    dragRef.current = { type: "plant", id: pos.id, startCX: e.clientX, startCY: e.clientY, startX: pos.xPercent, startY: pos.yPercent };
    (e.currentTarget as Element).setPointerCapture(e.pointerId);
    lpTimer.current = setTimeout(() => setPendingRemoveId(pos.id), 300);
  };

  const onPlantDotMove = (e: React.PointerEvent) => {
    const dr = dragRef.current;
    if (!dr || dr.type !== "plant" || !canvasRef.current) return;
    e.stopPropagation();
    clearTimeout(lpTimer.current);
    setPendingRemoveId(null);
    const rect = canvasRef.current.getBoundingClientRect();
    const newX = Math.max(2, Math.min(98, dr.startX + pct(e.clientX - dr.startCX, rect.width)));
    const newY = Math.max(2, Math.min(98, dr.startY + pct(e.clientY - dr.startCY, rect.height)));
    const pos = { id: dr.id as number, x: newX, y: newY };
    dragPosRef.current = pos;
    setLocalDragPos(pos);
  };

  const onPlantDotUp = (e: React.PointerEvent) => {
    e.stopPropagation();
    clearTimeout(lpTimer.current);
    const dr = dragRef.current;
    const finalPos = dragPosRef.current;
    if (dr?.type === "plant" && finalPos) {
      onMovePlant(dr.id as number, Math.round(finalPos.x), Math.round(finalPos.y));
    }
    dragPosRef.current = null;
    setLocalDragPos(null);
    dragRef.current = null;
  };

  const onPlantDotTap = (pos: ZonePosition) => {
    const plant = allPlants.find(p => p.id === pos.plantId);
    const tasks = plant?.nextTask ? [{ type: plant.nextTask.taskType, title: plant.nextTask.taskTitle }] : [];
    setTaskSheet({ plantId: pos.plantId, name: pos.plant?.nickname ?? pos.plant?.commonName ?? "Plant", photo: pos.plant?.displayPhotoUrl ?? null, tasks });
  };

  // ── Tray drag — pointer-capture (works reliably on mobile) ──────────────────

  const startTrayDrag = (e: React.PointerEvent, plant: Plant) => {
    e.preventDefault();
    (e.currentTarget as Element).setPointerCapture(e.pointerId);
    ghostStart.current = { x: e.clientX, y: e.clientY, plant, dragging: false };
  };

  const onTrayPointerMove = (e: React.PointerEvent) => {
    const gs = ghostStart.current;
    if (!gs) return;
    if (!gs.dragging && (Math.abs(e.clientX - gs.x) > 6 || Math.abs(e.clientY - gs.y) > 6)) {
      gs.dragging = true;
      setGhostPlant({ plantId: gs.plant.id, name: gs.plant.nickname ?? gs.plant.commonName, photo: gs.plant.displayPhotoUrl ?? null, x: e.clientX, y: e.clientY });
    } else if (gs.dragging) {
      setGhostPlant(prev => prev ? { ...prev, x: e.clientX, y: e.clientY } : null);
    }
  };

  const onTrayPointerUp = (e: React.PointerEvent) => {
    const gs = ghostStart.current;
    ghostStart.current = null;
    if (!gs?.dragging) { setGhostPlant(null); return; }
    if (canvasRef.current) {
      const rect = canvasRef.current.getBoundingClientRect();
      if (e.clientX >= rect.left && e.clientX <= rect.right && e.clientY >= rect.top && e.clientY <= rect.bottom) {
        const x = Math.max(2, Math.min(98, Math.round(pct(e.clientX - rect.left, rect.width))));
        const y = Math.max(2, Math.min(98, Math.round(pct(e.clientY - rect.top, rect.height))));
        onPlacePlant(gs.plant.id, x, y);
      }
    }
    setGhostPlant(null);
  };

  return (
    <div className="flex flex-col">
      {/* Mode toggle + undo/clear */}
      <div className="flex items-center justify-between px-3 py-2">
        <div className="flex gap-1.5">
          {(["draw","place"] as const).map(mode => (
            <button key={mode}
              onClick={() => { setCanvasMode(mode); setSelectedId(null); setPendingRemoveId(null); }}
              className="px-3 py-1.5 rounded-full font-sans text-[12px] font-medium transition-colors"
              style={canvasMode === mode
                ? { background:"#1a3a2a", color:"#f5f0e8" }
                : { background:"#f4ede0", color:"#8aab8c", border:"1px solid #e0d8cc" }}>
              {mode === "draw" ? "✏️ Draw" : "🌱 Place plants"}
            </button>
          ))}
        </div>
        {canvasMode === "draw" && (
          <div className="flex gap-3">
            <button onClick={undoLastStroke} disabled={strokes.length === 0}
              className="font-sans text-[12px] text-sage transition-opacity"
              style={{ opacity: strokes.length === 0 ? 0.35 : 1 }}>← Undo</button>
            <button onClick={() => setShowClearConfirm(true)} disabled={strokes.length === 0}
              className="font-sans text-[12px] text-sage transition-opacity"
              style={{ opacity: strokes.length === 0 ? 0.35 : 1 }}>Clear</button>
          </div>
        )}
      </div>

      {/* Canvas */}
      <div
        ref={canvasRef}
        className="relative mx-3 rounded-2xl overflow-hidden select-none"
        style={{ height: canvasH, background: gridBg, backgroundSize: "24px 24px", touchAction: "none",
          cursor: canvasMode === "draw" ? "crosshair" : "default" }}
        onClick={onCanvasClick}
        onPointerDown={onCanvasPointerDown}
        onPointerMove={onPointerMove}
        onPointerUp={onPointerUp}
      >
        {/* Freehand stroke canvas */}
        <canvas ref={strokeCanvasRef} style={{ position:"absolute", inset:0, width:"100%", height:"100%", zIndex:1, pointerEvents:"none" }} />

        {/* Bed shapes */}
        {shapes.map(shape => {
          const col = BED_COLORS[shape.color];
          const isSelected = selectedId === shape.id && canvasMode === "place";
          const borderR = shape.type === "oval" ? "50%" : shape.type === "thin_rect" ? "6px" : "10px";
          const clipPath = shape.type === "corner" ? "polygon(0% 0%, 60% 0%, 60% 45%, 100% 45%, 100% 100%, 0% 100%)" : undefined;

          return (
            <div key={shape.id} style={{ position:"absolute", left:`${shape.x}%`, top:`${shape.y}%`, width:`${shape.w}%`, height:`${shape.h}%`, touchAction:"none", zIndex:2, pointerEvents: canvasMode === "draw" ? "none" : "auto" }}>
              <div
                style={{ position:"absolute", inset:0, background: col.fill, border:`1.5px solid ${col.border}`, borderRadius: borderR, clipPath, cursor: canvasMode === "place" ? "grab" : "default" }}
                onPointerDown={e => onShapeDown(e, shape)}
              >
                {shape.label && (
                  <span className="absolute inset-0 flex items-center justify-center font-sans font-medium text-[11px] truncate px-1"
                    style={{ color: col.text, opacity: 0.6 }}>
                    {shape.label}
                  </span>
                )}
              </div>

              {/* Resize handles */}
              {isSelected && [
                { k:"tl", style:{ top:-5, left:-5 } }, { k:"tr", style:{ top:-5, right:-5 } },
                { k:"bl", style:{ bottom:-5, left:-5 } }, { k:"br", style:{ bottom:-5, right:-5 } },
              ].map(({ k, style }) => (
                <div key={k} style={{ position:"absolute", width:8, height:8, background: col.border, borderRadius:2, ...style, touchAction:"none", cursor:"se-resize" }}
                  onPointerDown={e => onHandleDown(e, shape, k)} />
              ))}

              {/* Selection overlay */}
              {isSelected && (
                <div className="absolute -top-10 left-0 flex gap-1 z-10" onClick={e => e.stopPropagation()}>
                  <input
                    value={shape.label}
                    onChange={e => mutateShapes(prev => prev.map(s => s.id === shape.id ? { ...s, label: e.target.value } : s))}
                    placeholder="Label…"
                    className="h-7 px-2 rounded-lg bg-white border border-[#e0d8cc] font-sans text-[11px] outline-none w-24"
                  />
                  {(["sage","terracotta","amber","forest"] as const).map(c => (
                    <button key={c} style={{ width:18, height:18, borderRadius:4, background: BED_COLORS[c].border, outline: shape.color === c ? `2px solid #1a3a2a` : "none" }}
                      onClick={() => mutateShapes(prev => prev.map(s => s.id === shape.id ? { ...s, color: c } : s))} />
                  ))}
                  <button onClick={() => { mutateShapes(prev => prev.filter(s => s.id !== shape.id)); setSelectedId(null); }}
                    className="w-7 h-7 rounded-lg bg-red-100 flex items-center justify-center">
                    <X size={12} className="text-red-600" />
                  </button>
                </div>
              )}
            </div>
          );
        })}

        {/* Plant dots on canvas */}
        {positions.map(pos => {
          const plant = allPlants.find(p => p.id === pos.plantId);
          const health = plant ? getHealth(plant) : "green";
          const showRemove = pendingRemoveId === pos.id;
          const isDragging = localDragPos?.id === pos.id;
          const displayX = isDragging ? localDragPos!.x : pos.xPercent;
          const displayY = isDragging ? localDragPos!.y : pos.yPercent;

          return (
            <div
              key={pos.id}
              style={{
                position:"absolute", left:`${displayX}%`, top:`${displayY}%`,
                transform:"translate(-50%,-50%)", touchAction:"none", zIndex: isDragging ? 20 : 10,
                pointerEvents: canvasMode === "draw" ? "none" : "auto",
              }}
              onPointerDown={e => onPlantDotDown(e, pos)}
              onPointerMove={onPlantDotMove}
              onPointerUp={onPlantDotUp}
              onClick={() => onPlantDotTap(pos)}
            >
              {showRemove && (
                <button
                  className="absolute -top-2 -left-2 z-20 w-5 h-5 bg-red-500 rounded-full flex items-center justify-center"
                  onClick={e => { e.stopPropagation(); onRemovePlant(pos.id); setPendingRemoveId(null); }}
                >
                  <X size={10} className="text-white" />
                </button>
              )}
              <div className="relative w-11 h-11 rounded-full overflow-hidden border-[2.5px] border-white"
                style={{ boxShadow:"0 2px 8px rgba(0,0,0,0.2)" }}>
                {pos.plant?.displayPhotoUrl
                  ? <img src={pos.plant.displayPhotoUrl} alt="" className="w-full h-full object-cover" />
                  : <div className="w-full h-full bg-[#e4ede5] flex items-center justify-center text-[22px]">🌿</div>
                }
              </div>
              {/* Health dot */}
              <div className="absolute top-0 right-0 w-[10px] h-[10px] rounded-full border-[1.5px] border-white"
                style={{ background: HEALTH_COLORS[health] }} />
              {/* Instance badge — shown when 2+ of same plant in this zone */}
              {instanceCountByPlant[pos.plantId] > 1 && (
                <div className="absolute bottom-0 left-0 w-4 h-4 rounded-full border-[1.5px] border-white flex items-center justify-center"
                  style={{ background:"#1a3a2a", transform:"translate(-20%, 20%)" }}>
                  <span className="font-sans font-bold text-cream" style={{ fontSize:7 }}>{pos.instanceNumber}</span>
                </div>
              )}
              {/* Name label */}
              <div className="absolute top-full left-1/2 -translate-x-1/2 mt-0.5 px-1 py-0.5 rounded font-sans font-medium text-[9px] text-white whitespace-nowrap"
                style={{ background:"rgba(28,58,40,0.75)", maxWidth:72, overflow:"hidden", textOverflow:"ellipsis" }}>
                {(pos.plant?.nickname ?? pos.plant?.commonName ?? "Plant").slice(0, 12)}
              </div>
            </div>
          );
        })}

        {/* Draw cursor indicator */}
        {canvasMode === "draw" && drawCursor && (
          <div style={{ position:"absolute", left:drawCursor.x-6, top:drawCursor.y-6, width:12, height:12,
            borderRadius:"50%", background:"rgba(28,58,40,0.4)", zIndex:20, pointerEvents:"none" }} />
        )}

        {/* Live sun arrow */}
        {lat !== undefined && lon !== undefined && <LiveSunArrowOverlay lat={lat} lon={lon} />}
      </div>

      {/* Bed shape toolbar */}
      <div className="flex justify-center gap-2 px-3 py-3">
        {([
          { type:"rect" as const, label:"Raised bed" },
          { type:"oval" as const, label:"Flower bed" },
          { type:"thin_rect" as const, label:"Border" },
          { type:"corner" as const, label:"Corner bed" },
        ]).map(({ type, label }) => (
          <button key={type} onClick={() => addShape(type)}
            className="flex flex-col items-center justify-center gap-1 rounded-xl border border-[#e0d8cc] bg-cream active:scale-95 transition-transform"
            style={{ width:66, height:52 }}>
            <ShapeIcon type={type} />
            <span className="font-sans text-[9px] text-sage">{label}</span>
          </button>
        ))}
      </div>

      {/* Plant tray — only visible in place mode */}
      {canvasMode === "place" && (
        <div className="mx-3 mb-3 rounded-2xl border border-[#e0d8cc] bg-cream overflow-hidden" style={{ minHeight: 110 }}>
          {allPlants.length === 0 ? (
            <div className="h-[110px] flex items-center justify-center px-4 text-center">
              <p className="font-sans text-[12px] text-sage">Add plants to your collection, then place them on the map</p>
            </div>
          ) : (
            <div className="flex flex-col">
              <p className="font-sans text-[11px] text-sage px-3 pt-2 pb-1">Hold & drag to place in your garden</p>
              <div className="flex items-center gap-3 px-3 pb-3 overflow-x-auto scrollbar-hide" style={{ minHeight: 80 }}>
                {allPlants.map(plant => (
                  <div key={plant.id} className="shrink-0 flex flex-col items-center gap-1"
                    style={{ touchAction: "none" }}
                    onPointerDown={e => startTrayDrag(e, plant)}
                    onPointerMove={onTrayPointerMove}
                    onPointerUp={onTrayPointerUp}
                    onPointerCancel={() => { ghostStart.current = null; setGhostPlant(null); }}
                  >
                    <div className="w-11 h-11 rounded-full overflow-hidden border-2 border-white"
                      style={{ boxShadow:"0 1px 4px rgba(0,0,0,0.15)" }}>
                      {plant.displayPhotoUrl
                        ? <img src={plant.displayPhotoUrl} alt="" className="w-full h-full object-cover" draggable={false} />
                        : <div className="w-full h-full bg-[#e4ede5] flex items-center justify-center text-[20px]">🌿</div>}
                    </div>
                    <span className="font-sans text-[9px] text-sage text-center" style={{ maxWidth:48, overflow:"hidden", textOverflow:"ellipsis", whiteSpace:"nowrap" }}>
                      {(plant.nickname ?? plant.commonName).slice(0, 10)}
                    </span>
                  </div>
                ))}
              </div>
            </div>
          )}
        </div>
      )}

      {/* Ghost plant overlay */}
      {ghostPlant && (
        <div className="fixed z-50 pointer-events-none" style={{ left: ghostPlant.x - 22, top: ghostPlant.y - 22, width: 44, height: 44 }}>
          <div className="w-11 h-11 rounded-full overflow-hidden border-[2.5px] border-white opacity-90" style={{ boxShadow:"0 4px 16px rgba(0,0,0,0.3)" }}>
            {ghostPlant.photo ? <img src={ghostPlant.photo} alt="" className="w-full h-full object-cover" /> : <div className="w-full h-full bg-[#e4ede5] flex items-center justify-center text-[22px]">🌿</div>}
          </div>
        </div>
      )}

      {/* Task sheet */}
      {taskSheet && <TaskSheet info={taskSheet} onClose={() => setTaskSheet(null)} />}

      {/* Clear strokes confirm dialog */}
      {showClearConfirm && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/40"
          onClick={() => setShowClearConfirm(false)}>
          <div className="bg-[#faf6ef] rounded-2xl p-5 mx-6 max-w-[320px] w-full" onClick={e => e.stopPropagation()}>
            <p className="font-serif font-semibold text-[16px] text-forest mb-2">Clear your drawing?</p>
            <p className="font-sans text-[13px] text-sage mb-4">This removes all freehand strokes. Your bed shapes will be kept.</p>
            <div className="flex gap-2">
              <button onClick={() => setShowClearConfirm(false)}
                className="flex-1 py-2.5 rounded-xl font-sans text-[13px] text-sage border border-[#e0d8cc]">Keep</button>
              <button onClick={() => {
                const next: SketchStroke[] = [];
                setStrokes(next);
                triggerSave(shapes, next);
                setShowClearConfirm(false);
              }} className="flex-1 py-2.5 rounded-xl font-sans text-[13px] font-semibold text-cream bg-terracotta">Clear</button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}

// ── Photo Canvas (canvas_type = "photo" | "plan" | "paper_sketch") ───────────────

function PhotoCanvas({
  zone, allPlants, onSavePhotoUrl, onPlacePlant, onMovePlant, onRemovePlant,
}: {
  zone: GardenZone & { positions: ZonePosition[] };
  allPlants: Plant[];
  onSavePhotoUrl: (url: string) => void;
  onPlacePlant: (plantId: number, x: number, y: number) => void;
  onMovePlant: (positionId: number, x: number, y: number) => void;
  onRemovePlant: (positionId: number) => void;
}) {
  const [ghostPlant, setGhostPlant]       = useState<GhostPlant | null>(null);
  const [taskSheet, setTaskSheet]         = useState<TaskSheetInfo | null>(null);
  const [pendingRemoveId, setPendingRemoveId] = useState<number | null>(null);
  const [isUploading, setIsUploading]     = useState(false);
  const [localDragPos, setLocalDragPos]   = useState<{id: number; x: number; y: number} | null>(null);

  const canvasRef    = useRef<HTMLDivElement>(null);
  const dragRef      = useRef<{ positionId: number; startCX: number; startCY: number; startX: number; startY: number } | null>(null);
  const dragPosRef   = useRef<{id: number; x: number; y: number} | null>(null);
  const lpTimer      = useRef<ReturnType<typeof setTimeout> | undefined>(undefined);
  const ghostStart   = useRef<{ x: number; y: number; plant: Plant; dragging: boolean } | null>(null);
  const fileInputRef = useRef<HTMLInputElement>(null);

  const { mutate: uploadPhoto } = useUploadPlantPhoto();

  const positions = zone.positions as ZonePosition[];

  // Instance count per plant (for instance number badges)
  const instanceCountByPlant = positions.reduce<Record<number, number>>((acc, pos) => {
    acc[pos.plantId] = (acc[pos.plantId] ?? 0) + 1;
    return acc;
  }, {});

  const pct = (px: number, dim: number) => (px / dim) * 100;

  const handleFileChange = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setIsUploading(true);
    try {
      const compressed = await compressImage(file);
      uploadPhoto(
        { data: { imageBase64: compressed.imageBase64, mimeType: compressed.mimeType } },
        {
          onSuccess: (result: { url: string }) => { onSavePhotoUrl(result.url); setIsUploading(false); },
          onError: () => setIsUploading(false),
        },
      );
    } catch { setIsUploading(false); }
  };

  const onPlantDotDown = (e: React.PointerEvent, pos: ZonePosition) => {
    e.stopPropagation();
    dragRef.current = { positionId: pos.id, startCX: e.clientX, startCY: e.clientY, startX: pos.xPercent, startY: pos.yPercent };
    (e.currentTarget as Element).setPointerCapture(e.pointerId);
    lpTimer.current = setTimeout(() => setPendingRemoveId(pos.id), 300);
  };

  const onPlantDotMove = (e: React.PointerEvent) => {
    const dr = dragRef.current;
    if (!dr || !canvasRef.current) return;
    e.stopPropagation();
    clearTimeout(lpTimer.current);
    setPendingRemoveId(null);
    const rect = canvasRef.current.getBoundingClientRect();
    const newX = Math.max(2, Math.min(98, dr.startX + pct(e.clientX - dr.startCX, rect.width)));
    const newY = Math.max(2, Math.min(98, dr.startY + pct(e.clientY - dr.startCY, rect.height)));
    const p = { id: dr.positionId, x: newX, y: newY };
    dragPosRef.current = p;
    setLocalDragPos(p);
  };

  const onPlantDotUp = (e: React.PointerEvent) => {
    e.stopPropagation();
    clearTimeout(lpTimer.current);
    const dr = dragRef.current;
    const finalPos = dragPosRef.current;
    if (dr && finalPos) {
      onMovePlant(dr.positionId, Math.round(finalPos.x), Math.round(finalPos.y));
    }
    dragPosRef.current = null;
    setLocalDragPos(null);
    dragRef.current = null;
  };

  const onPlantDotTap = (pos: ZonePosition) => {
    const plant = allPlants.find(p => p.id === pos.plantId);
    const tasks = plant?.nextTask ? [{ type: plant.nextTask.taskType, title: plant.nextTask.taskTitle }] : [];
    setTaskSheet({ plantId: pos.plantId, name: pos.plant?.nickname ?? pos.plant?.commonName ?? "Plant", photo: pos.plant?.displayPhotoUrl ?? null, tasks });
  };

  const startTrayDrag = (e: React.PointerEvent, plant: Plant) => {
    e.preventDefault();
    (e.currentTarget as Element).setPointerCapture(e.pointerId);
    ghostStart.current = { x: e.clientX, y: e.clientY, plant, dragging: false };
  };

  const onTrayPointerMove = (e: React.PointerEvent) => {
    const gs = ghostStart.current;
    if (!gs) return;
    if (!gs.dragging && (Math.abs(e.clientX - gs.x) > 6 || Math.abs(e.clientY - gs.y) > 6)) {
      gs.dragging = true;
      setGhostPlant({ plantId: gs.plant.id, name: gs.plant.nickname ?? gs.plant.commonName, photo: gs.plant.displayPhotoUrl ?? null, x: e.clientX, y: e.clientY });
    } else if (gs.dragging) {
      setGhostPlant(prev => prev ? { ...prev, x: e.clientX, y: e.clientY } : null);
    }
  };

  const onTrayPointerUp = (e: React.PointerEvent) => {
    const gs = ghostStart.current;
    ghostStart.current = null;
    if (!gs?.dragging) { setGhostPlant(null); return; }
    if (canvasRef.current) {
      const rect = canvasRef.current.getBoundingClientRect();
      if (e.clientX >= rect.left && e.clientX <= rect.right && e.clientY >= rect.top && e.clientY <= rect.bottom) {
        const x = Math.max(2, Math.min(98, Math.round(pct(e.clientX - rect.left, rect.width))));
        const y = Math.max(2, Math.min(98, Math.round(pct(e.clientY - rect.top, rect.height))));
        onPlacePlant(gs.plant.id, x, y);
      }
    }
    setGhostPlant(null);
  };

  const canvasType = zone.canvasType ?? "photo";
  const uploadLabel = canvasType === "plan" ? "Upload your garden plan" : canvasType === "paper_sketch" ? "Upload your paper sketch" : "Add a photo of this area";
  const uploadHint  = canvasType === "plan" ? "A plan, sketch, or satellite view works well" : canvasType === "paper_sketch" ? "Take a photo of your hand-drawn sketch" : "A clear top-down view helps with plant placement";
  const uploadBtnLabel = canvasType === "paper_sketch" ? "Take photo / Choose file" : canvasType === "plan" ? "Choose file" : "Take photo / Choose from library";

  // ── Upload prompt ──────────────────────────────────────────────────────────
  if (!zone.photoUrl) {
    return (
      <div className="flex flex-col">
        <div className="mx-3 my-4 flex flex-col items-center justify-center gap-4 rounded-2xl border-2 border-dashed border-[#c0d0c2] bg-[#f0f4ea] py-10 px-6 text-center">
          <div className="w-14 h-14 rounded-full bg-[#e4ede5] flex items-center justify-center">
            <Camera size={24} className="text-sage" />
          </div>
          <div>
            <p className="font-serif font-semibold text-[17px] text-forest mb-1">{uploadLabel}</p>
            <p className="font-sans text-[12px] text-sage">{uploadHint}</p>
          </div>
          <button
            onClick={() => fileInputRef.current?.click()}
            disabled={isUploading}
            className="px-6 py-3 rounded-2xl bg-terracotta text-cream font-sans text-[14px] font-semibold active:opacity-80"
          >
            {isUploading ? "Uploading…" : uploadBtnLabel}
          </button>
          <input
            ref={fileInputRef}
            type="file"
            accept="image/*"
            onChange={handleFileChange}
            className="hidden"
          />
        </div>

        {/* Plant tray — visible even before photo upload so users know they can place plants */}
        <div className="mx-3 mb-3 rounded-2xl border border-[#e0d8cc] bg-cream overflow-hidden" style={{ minHeight: 110 }}>
          {allPlants.length === 0 ? (
            <div className="h-[110px] flex items-center justify-center px-4 text-center">
              <p className="font-sans text-[12px] text-sage">Add plants to your collection, then upload a photo to place them on the map</p>
            </div>
          ) : (
            <div className="flex flex-col">
              <p className="font-sans text-[10px] text-sage px-3 pt-2 pb-1">Upload a photo above, then drag plants onto it to map your garden</p>
              <div className="flex items-center gap-3 px-3 pb-3 overflow-x-auto scrollbar-hide" style={{ minHeight: 80 }}>
                {(allPlants as Plant[]).map(plant => (
                  <div key={plant.id} className="shrink-0 flex flex-col items-center gap-1 opacity-50">
                    <div className="w-11 h-11 rounded-full overflow-hidden border-2 border-white" style={{ boxShadow:"0 1px 4px rgba(0,0,0,0.10)" }}>
                      {plant.displayPhotoUrl ? <img src={plant.displayPhotoUrl} alt="" className="w-full h-full object-cover" /> : <div className="w-full h-full bg-[#e4ede5] flex items-center justify-center text-[20px]">🌿</div>}
                    </div>
                    <span className="font-sans text-[9px] text-sage text-center" style={{ maxWidth:48, overflow:"hidden", textOverflow:"ellipsis", whiteSpace:"nowrap" }}>
                      {(plant.nickname ?? plant.commonName).slice(0, 10)}
                    </span>
                  </div>
                ))}
              </div>
            </div>
          )}
        </div>
      </div>
    );
  }

  // ── Photo with plant placement ─────────────────────────────────────────────
  return (
    <div className="flex flex-col">
      {/* Replace photo button */}
      <div className="flex justify-between items-center px-3 py-2">
        <button onClick={() => fileInputRef.current?.click()} className="font-sans text-[11px] text-sage underline">
          {isUploading ? "Uploading…" : "Replace photo"}
        </button>
      </div>

      {/* Canvas: photo background + plant icons */}
      <div
        ref={canvasRef}
        className="relative mx-3 rounded-2xl overflow-hidden select-none"
        style={{ height: 340, touchAction: "none" }}
        onClick={() => setPendingRemoveId(null)}
      >
        <img src={zone.photoUrl} alt="" className="absolute inset-0 w-full h-full object-cover" />
        {/* Drop-here hint when dragging a ghost plant */}
        {ghostPlant && (
          <div className="absolute inset-0 flex items-center justify-center pointer-events-none">
            <div className="px-4 py-2 rounded-xl bg-black/50 font-sans text-[12px] text-white">Drop here to place</div>
          </div>
        )}

        {/* Plant dots */}
        {positions.map(pos => {
          const plant  = allPlants.find(p => p.id === pos.plantId);
          const health = plant ? getHealth(plant) : "green";
          const showRemove = pendingRemoveId === pos.id;
          const isDragging = localDragPos?.id === pos.id;
          const displayX = isDragging ? localDragPos!.x : pos.xPercent;
          const displayY = isDragging ? localDragPos!.y : pos.yPercent;
          return (
            <div key={pos.id}
              style={{ position:"absolute", left:`${displayX}%`, top:`${displayY}%`, transform:"translate(-50%,-50%)", touchAction:"none", zIndex: isDragging ? 20 : 10 }}
              onPointerDown={e => onPlantDotDown(e, pos)}
              onPointerMove={onPlantDotMove}
              onPointerUp={onPlantDotUp}
              onClick={() => onPlantDotTap(pos)}
            >
              {showRemove && (
                <button className="absolute -top-2 -left-2 z-20 w-5 h-5 bg-red-500 rounded-full flex items-center justify-center"
                  onClick={e => { e.stopPropagation(); onRemovePlant(pos.id); setPendingRemoveId(null); }}>
                  <X size={10} className="text-white" />
                </button>
              )}
              <div className="relative w-11 h-11 rounded-full overflow-hidden border-[2.5px] border-white" style={{ boxShadow:"0 2px 8px rgba(0,0,0,0.2)" }}>
                {pos.plant?.displayPhotoUrl
                  ? <img src={pos.plant.displayPhotoUrl} alt="" className="w-full h-full object-cover" />
                  : <div className="w-full h-full bg-[#e4ede5] flex items-center justify-center text-[22px]">🌿</div>}
              </div>
              <div className="absolute top-0 right-0 w-[10px] h-[10px] rounded-full border-[1.5px] border-white" style={{ background: HEALTH_COLORS[health] }} />
              {instanceCountByPlant[pos.plantId] > 1 && (
                <div className="absolute bottom-0 left-0 w-4 h-4 rounded-full border-[1.5px] border-white flex items-center justify-center"
                  style={{ background:"#1a3a2a", transform:"translate(-20%, 20%)" }}>
                  <span className="font-sans font-bold text-cream" style={{ fontSize:7 }}>{pos.instanceNumber}</span>
                </div>
              )}
              <div className="absolute top-full left-1/2 -translate-x-1/2 mt-0.5 px-1 py-0.5 rounded font-sans font-medium text-[9px] text-white whitespace-nowrap"
                style={{ background:"rgba(28,58,40,0.75)", maxWidth:72, overflow:"hidden", textOverflow:"ellipsis" }}>
                {(pos.plant?.nickname ?? pos.plant?.commonName ?? "Plant").slice(0, 12)}
              </div>
            </div>
          );
        })}
      </div>

      {/* Plant tray */}
      <div className="mx-3 mt-2 mb-1 rounded-2xl border border-[#e0d8cc] bg-cream overflow-hidden" style={{ minHeight: 110 }}>
        {allPlants.length === 0 ? (
          <div className="h-[110px] flex items-center justify-center px-4 text-center">
            <p className="font-sans text-[12px] text-sage">Add plants to your garden first, then place them on the map</p>
          </div>
        ) : (
          <div className="flex flex-col">
            <p className="font-sans text-[11px] text-sage px-3 pt-2 pb-1">Hold & drag to place in your garden</p>
            <div className="flex items-center gap-3 px-3 pb-3 overflow-x-auto scrollbar-hide" style={{ minHeight: 80 }}>
              {(allPlants as Plant[]).map(plant => (
                <div key={plant.id} className="shrink-0 flex flex-col items-center gap-1" style={{ touchAction:"none" }}
                  onPointerDown={e => startTrayDrag(e, plant)}
                  onPointerMove={onTrayPointerMove}
                  onPointerUp={onTrayPointerUp}
                  onPointerCancel={() => { ghostStart.current = null; setGhostPlant(null); }}
                >
                  <div className="w-11 h-11 rounded-full overflow-hidden border-2 border-white" style={{ boxShadow:"0 1px 4px rgba(0,0,0,0.15)" }}>
                    {plant.displayPhotoUrl ? <img src={plant.displayPhotoUrl} alt="" className="w-full h-full object-cover" draggable={false} /> : <div className="w-full h-full bg-[#e4ede5] flex items-center justify-center text-[20px]">🌿</div>}
                  </div>
                  <span className="font-sans text-[9px] text-sage text-center" style={{ maxWidth:48, overflow:"hidden", textOverflow:"ellipsis", whiteSpace:"nowrap" }}>
                    {(plant.nickname ?? plant.commonName).slice(0, 10)}
                  </span>
                </div>
              ))}
            </div>
          </div>
        )}
      </div>

      {/* Ghost overlay + task sheet + hidden file input */}
      {ghostPlant && (
        <div className="fixed z-50 pointer-events-none" style={{ left: ghostPlant.x - 22, top: ghostPlant.y - 22, width:44, height:44 }}>
          <div className="w-11 h-11 rounded-full overflow-hidden border-[2.5px] border-white opacity-90" style={{ boxShadow:"0 4px 16px rgba(0,0,0,0.3)" }}>
            {ghostPlant.photo ? <img src={ghostPlant.photo} alt="" className="w-full h-full object-cover" /> : <div className="w-full h-full bg-[#e4ede5] flex items-center justify-center text-[22px]">🌿</div>}
          </div>
        </div>
      )}
      {taskSheet && <TaskSheet info={taskSheet} onClose={() => setTaskSheet(null)} />}
      <input ref={fileInputRef} type="file" accept="image/*" onChange={handleFileChange} className="hidden" />
    </div>
  );
}

// ── Assigned Plants List (canvas_type = "none") ────────────────────────────────

function AssignedList({ zone, allPlants }: { zone: GardenZone & { positions: ZonePosition[] }; allPlants: Plant[] }) {
  const [, navigate] = useLocation();
  const positions = zone.positions as ZonePosition[];
  if (positions.length === 0) {
    return <p className="font-sans text-[13px] text-sage text-center py-8">No plants assigned yet. Switch to a canvas type to place plants.</p>;
  }
  return (
    <div className="flex flex-col gap-2 px-3 py-3">
      {positions.map(pos => (
        <div key={pos.plantId}
          className="flex items-center gap-3 bg-white border border-[#e0d8cc] rounded-xl px-3 py-3 cursor-pointer"
          onClick={() => navigate(`/plant/${pos.plantId}`)}>
          <div className="w-12 h-12 rounded-lg overflow-hidden shrink-0">
            {pos.plant?.displayPhotoUrl
              ? <img src={pos.plant.displayPhotoUrl} alt="" className="w-full h-full object-cover" />
              : <div className="w-full h-full bg-[#e4ede5] flex items-center justify-center text-[20px]">🌿</div>}
          </div>
          <div className="flex-1 min-w-0">
            <p className="font-serif font-medium text-[14px] text-forest truncate">{pos.plant?.nickname ?? pos.plant?.commonName ?? "Plant"}</p>
            {(() => { const p = allPlants.find(x => x.id === pos.plantId); return p?.nextTask ? <p className="font-sans text-[11px] text-sage truncate">{p.nextTask.taskTitle}</p> : null; })()}
          </div>
        </div>
      ))}
    </div>
  );
}

// ── Zone Sun Summary Card ─────────────────────────────────────────────────────

function ZoneSunCard({ facing, lat, lon }: { facing?: string | null; lat: number; lon: number }) {
  const facingKey = (facing ?? "mixed").toLowerCase();
  const sunData = (() => {
    try { return getSeasonalSunData(lat, lon, facingKey); } catch { return null; }
  })();
  const daily = (() => {
    try { return getDailyData(lat, lon); } catch { return null; }
  })();
  if (!sunData || !daily) return null;

  const month = new Date().getMonth();
  const currentSeason =
    month >= 2 && month <= 4 ? "spring" :
    month >= 5 && month <= 7 ? "summer" :
    month >= 8 && month <= 10 ? "fall" : "winter";
  const current = sunData.seasonal[currentSeason];
  const hours = current?.estimated_sun_hours ?? 0;
  const category = (current?.sun_category ?? "partial_sun").replace(/_/g, " ");
  const dirEmoji: Record<string, string> = { south: "↑", north: "↓", east: "→", west: "←", mixed: "↕" };
  const dirLabel: Record<string, string> = { south: "South-facing", north: "North-facing", east: "East-facing", west: "West-facing", mixed: "Mixed light" };
  const catColor: Record<string, string> = { "full sun": "#d4a853", "partial sun": "#8aab8c", "full shade": "#6b8faf" };

  return (
    <div className="mx-3 mb-3 px-4 py-3 rounded-2xl border border-border-color bg-parchment flex items-center gap-4">
      <div className="flex flex-col items-center shrink-0">
        <span className="text-[22px]" style={{ color: catColor[category] ?? "#8aab8c" }}>{dirEmoji[facingKey] ?? "↕"}</span>
        <p className="font-sans text-[9px] text-sage mt-0.5">{dirLabel[facingKey] ?? "Mixed"}</p>
      </div>
      <div className="w-px h-8 bg-border-color shrink-0" />
      <div className="flex-1 min-w-0">
        <p className="font-sans font-medium text-[12px] text-forest capitalize">{category}</p>
        <p className="font-sans text-[11px] text-sage">~{hours}h sun · {currentSeason}</p>
      </div>
      <div className="shrink-0 text-right">
        <p className="font-sans text-[10px] text-sage">{daily.sunrise} – {daily.sunset}</p>
        <p className="font-sans text-[10px] text-sage">{daily.day_length_hours}h daylight</p>
      </div>
    </div>
  );
}

// ── Live Sun Arrow Overlay ────────────────────────────────────────────────────

function LiveSunArrowOverlay({ lat, lon }: { lat: number; lon: number }) {
  const [arrow, setArrow] = useState<LiveSunArrow>(() => {
    try { return getLiveSunArrow(lat, lon); } catch { return { visible: false, message: "No data" }; }
  });

  useEffect(() => {
    const refresh = () => {
      try { setArrow(getLiveSunArrow(lat, lon)); } catch { /* ignore */ }
    };
    const id = setInterval(refresh, 10 * 60 * 1000);
    return () => clearInterval(id);
  }, [lat, lon]);

  if (!arrow.visible) return null;

  const { direction_short, rotation_deg, opacity, intensity } = arrow;
  const bg = intensity === "high" ? "rgba(212,168,83,0.92)" : intensity === "medium" ? "rgba(212,168,83,0.75)" : "rgba(212,168,83,0.55)";

  return (
    <div
      className="absolute top-2 right-2 flex flex-col items-center gap-1 px-2 py-1.5 rounded-xl z-20 pointer-events-none select-none"
      style={{ background: bg, opacity }}
    >
      <div style={{ transform: `rotate(${rotation_deg}deg)`, fontSize: 18, lineHeight: 1 }}>☀</div>
      <span className="font-sans font-medium text-[9px] text-white">{direction_short}</span>
    </div>
  );
}

// ── Main GardenMapInline Component ────────────────────────────────────────────

export default function GardenMapInline() {
  const qc = useQueryClient();
  const [showWizard, setShowWizard]   = useState(false);
  const [activeId, setActiveId]       = useState<number | null>(null);
  const [menuZoneId, setMenuZoneId]   = useState<number | null>(null);

  const { data: zones = [] } = useGetGardenZones<Array<GardenZone & { positions: ZonePosition[] }>>({
    query: { queryKey: getGetGardenZonesQueryKey() },
  });
  const { data: allPlants = [] } = useListPlants({});
  const { data: me } = useGetMe({ query: { queryKey: getGetMeQueryKey() } });
  const cp = me?.climateProfile as { lat?: number; lon?: number } | null;
  const lat = cp?.lat;
  const lon = cp?.lon;
  const hasSun = lat !== undefined && lon !== undefined;

  const { mutate: createZone }   = useCreateGardenZone({ mutation: { onSuccess: (z) => { qc.invalidateQueries({ queryKey: getGetGardenZonesQueryKey() }); setActiveId((z as GardenZone & { id: number }).id); } } });
  const { mutate: updateZone }   = useUpdateGardenZone({ mutation: { onSuccess: () => qc.invalidateQueries({ queryKey: getGetGardenZonesQueryKey() }) } });
  const { mutate: deleteZone }   = useDeleteGardenZone({ mutation: { onSuccess: () => { qc.invalidateQueries({ queryKey: getGetGardenZonesQueryKey() }); setActiveId(null); } } });
  const { mutate: placePlant }   = usePlacePlantInZone({ mutation: { onSuccess: () => qc.invalidateQueries({ queryKey: getGetGardenZonesQueryKey() }) } });
  const { mutate: movePlant }    = useUpdatePlantPosition({ mutation: { onSuccess: () => qc.invalidateQueries({ queryKey: getGetGardenZonesQueryKey() }) } });
  const { mutate: removePlant }  = useRemovePlantFromZone({ mutation: { onSuccess: () => qc.invalidateQueries({ queryKey: getGetGardenZonesQueryKey() }) } });

  const activeZone = zones.find(z => z.id === activeId) ?? zones[0] ?? null;
  const menuZone   = menuZoneId ? zones.find(z => z.id === menuZoneId) : null;

  const handleWizardComplete = (name: string, canvasType: string, facing: string) => {
    setShowWizard(false);
    createZone({ data: { name, canvas_type: canvasType, facing_direction: facing } });
  };

  const handlePlace      = (plantId: number, x: number, y: number) => placePlant({ zoneId: activeZone!.id, data: { plant_id: plantId, x_percent: x, y_percent: y } });
  const handleMove       = (positionId: number, x: number, y: number) => movePlant({ zoneId: activeZone!.id, plantId: positionId, data: { x_percent: x, y_percent: y } });
  const handleRemove     = (positionId: number) => removePlant({ zoneId: activeZone!.id, plantId: positionId });
  const handleSaveSketch = (data: string) => { if (activeZone) updateZone({ zoneId: activeZone.id, data: { sketch_data: data } }); };
  const handleSavePhotoUrl = (url: string) => { if (activeZone) updateZone({ zoneId: activeZone.id, data: { photo_url: url } }); };

  return (
    <div className="flex flex-col min-h-0">
      {/* Zone tab row */}
      <div className="flex items-center overflow-x-auto scrollbar-hide border-b border-[#e0d8cc] px-3 bg-cream"
        style={{ minHeight: 44 }}>
        {zones.map(zone => (
          <div key={zone.id} className="flex items-center shrink-0">
            <button
              onClick={() => setActiveId(zone.id)}
              className="font-sans font-medium text-[12px] px-3.5 h-[44px] whitespace-nowrap transition-colors"
              style={activeZone?.id === zone.id
                ? { color:"#1a3a2a", borderBottom:"2px solid #c4622d" }
                : { color:"#8aab8c" }}
            >
              {zone.name}
            </button>
            <button onClick={() => setMenuZoneId(zone.id)} className="shrink-0 px-1 py-1 text-sage">
              <MoreHorizontal size={14} />
            </button>
          </div>
        ))}
        <button
          onClick={() => setShowWizard(true)}
          className="shrink-0 font-sans text-[12px] text-sage px-3 h-[44px] whitespace-nowrap"
        >
          + Add
        </button>
      </div>

      {/* Empty state */}
      {zones.length === 0 && (
        <div className="flex flex-col items-center justify-center gap-4 py-16 px-5 text-center">
          <div className="w-16 h-16 rounded-full bg-[#e4ede5] flex items-center justify-center text-[28px]">🗺️</div>
          <p className="font-serif font-semibold text-[18px] text-forest">Map your garden</p>
          <p className="font-sans text-[13px] text-sage">Create zones to organise your plants by area — backyard, patio, indoors and more.</p>
          <button
            onClick={() => setShowWizard(true)}
            className="px-6 py-3 rounded-2xl bg-terracotta text-cream font-sans text-[14px] font-semibold"
          >
            + Add Zone
          </button>
        </div>
      )}

      {/* Zone sun summary card */}
      {activeZone && hasSun && (
        <ZoneSunCard
          facing={(activeZone as GardenZone & { facingDirection?: string }).facingDirection}
          lat={lat!}
          lon={lon!}
        />
      )}

      {/* Active zone canvas */}
      {activeZone && (() => {
        const ct = activeZone.canvasType ?? "sketch";
        if (ct === "none") return <AssignedList zone={activeZone as any} allPlants={allPlants as Plant[]} />;
        if (ct === "photo" || ct === "plan" || ct === "paper_sketch") return (
          <PhotoCanvas
            key={activeZone.id}
            zone={activeZone as any}
            allPlants={allPlants as Plant[]}
            onSavePhotoUrl={handleSavePhotoUrl}
            onPlacePlant={handlePlace}
            onMovePlant={handleMove}
            onRemovePlant={handleRemove}
          />
        );
        return (
          <SketchCanvas
            key={activeZone.id}
            zone={activeZone as any}
            allPlants={allPlants as Plant[]}
            onSaveSketch={handleSaveSketch}
            onPlacePlant={handlePlace}
            onMovePlant={handleMove}
            onRemovePlant={handleRemove}
            lat={hasSun ? lat : undefined}
            lon={hasSun ? lon : undefined}
          />
        );
      })()}

      {/* Add zone button (when zones exist) */}
      {zones.length > 0 && (
        <div className="flex justify-center py-4">
          <button
            onClick={() => setShowWizard(true)}
            className="flex items-center gap-2 px-5 py-2.5 rounded-full border border-[#8aab8c] font-sans text-[13px] text-sage"
          >
            <Plus size={14} /> Add Zone
          </button>
        </div>
      )}

      {/* Zone creation wizard */}
      {showWizard && <ZoneWizard onComplete={handleWizardComplete} onCancel={() => setShowWizard(false)} />}

      {/* Zone ⋯ menu */}
      {menuZone && (
        <ZoneMenuSheet
          zone={menuZone}
          onClose={() => setMenuZoneId(null)}
          onRename={name => updateZone({ zoneId: menuZone.id, data: { name } })}
          onChangeType={canvas_type => updateZone({ zoneId: menuZone.id, data: { canvas_type } })}
          onChangeFacing={facing_direction => updateZone({ zoneId: menuZone.id, data: { facing_direction } })}
          onDelete={() => { if (confirm(`Delete zone "${menuZone.name}"?`)) { deleteZone({ zoneId: menuZone.id }); setMenuZoneId(null); } }}
        />
      )}
    </div>
  );
}

// ── Standalone /garden/map page wrapper ──────────────────────────────────────

export function GardenMapPage() {
  const [, navigate] = useLocation();
  return (
    <div className="min-h-[100dvh] bg-cream pb-20 max-w-[480px] mx-auto">
      <div className="flex items-center gap-3 px-4 pt-6 pb-3">
        <button onClick={() => navigate("/garden")} className="w-9 h-9 flex items-center justify-center rounded-full bg-[#e4ede5]">
          <ChevronLeft size={20} className="text-forest" />
        </button>
        <h1 className="font-serif font-semibold text-[24px] text-forest">Your Garden</h1>
      </div>
      <GardenMapInline />
      <BottomNav />
    </div>
  );
}
