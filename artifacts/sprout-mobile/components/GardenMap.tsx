import React, { useState, useRef, useEffect, useCallback } from "react";
import {
  View,
  Text,
  ScrollView,
  Pressable,
  Modal,
  TextInput,
  TouchableOpacity,
  Alert,
  PanResponder,
  ActivityIndicator,
  StyleSheet,
  LayoutChangeEvent,
} from "react-native";
import { Image as ExpoImage } from "expo-image";
import { Svg, Rect, Ellipse, Path as SvgPath } from "react-native-svg";
import * as ImagePicker from "expo-image-picker";
import { useQueryClient } from "@tanstack/react-query";
import {
  useGetGardenZones,
  useCreateGardenZone,
  useUpdateGardenZone,
  useDeleteGardenZone,
  usePlacePlantInZone,
  useUpdatePlantPosition,
  useRemovePlantFromZone,
  useListPlants,
  useUploadPlantPhoto,
  getGetGardenZonesQueryKey,
} from "@workspace/api-client-react";
import type { Plant, GardenZone } from "@workspace/api-client-react";
import { useColors } from "@/hooks/useColors";
import { router } from "expo-router";
import { Feather } from "@expo/vector-icons";

// ── Types ─────────────────────────────────────────────────────────────────────

interface BedShape {
  id: string;
  type: "rect" | "oval" | "thin_rect" | "corner";
  x: number; y: number; w: number; h: number;
  label: string;
  color: "sage" | "terracotta" | "amber" | "forest";
}
interface SketchData { shapes: BedShape[] }
interface ZonePosition {
  id: number;
  plantId: number;
  instanceNumber: number;
  xPercent: number;
  yPercent: number;
  plant: { id: number; commonName: string; nickname: string | null; displayPhotoUrl: string | null } | null;
}
type RawZone = GardenZone & { positions?: ZonePosition[] };

// ── Constants ─────────────────────────────────────────────────────────────────

const PRESET_NAMES = ["Backyard", "Patio", "Front garden", "Back garden", "Veggie plot", "Raised bed", "Herb garden", "Indoors"];
const FACING_OPTIONS = [
  { value: "north", label: "↑ North" },
  { value: "south", label: "↓ South" },
  { value: "east",  label: "← East"  },
  { value: "west",  label: "→ West"  },
  { value: "mixed", label: "Mixed / Not sure" },
];
const BED_FILLS: Record<string, { fill: string; border: string }> = {
  sage:       { fill: "rgba(138,171,140,0.2)", border: "rgba(138,171,140,0.7)" },
  terracotta: { fill: "rgba(196,98,45,0.15)",  border: "rgba(196,98,45,0.6)"  },
  amber:      { fill: "rgba(212,168,83,0.2)",  border: "rgba(212,168,83,0.7)" },
  forest:     { fill: "rgba(26,58,42,0.12)",   border: "rgba(26,58,42,0.5)"   },
};
const HEALTH_COLORS = { green: "#4caf50", amber: "#ff9800", red: "#f44336" };
const DOT_R = 22;

// ── Utilities ─────────────────────────────────────────────────────────────────

const uid = () => Math.random().toString(36).slice(2, 8);

function parseSketch(raw: string | null | undefined): { shapes: BedShape[] } {
  try {
    const d = (raw ? JSON.parse(raw) : {}) as SketchData;
    return { shapes: d.shapes ?? [] };
  } catch { return { shapes: [] }; }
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

// ── Zone Wizard ───────────────────────────────────────────────────────────────

function ZoneWizard({ onComplete, onCancel }: {
  onComplete: (name: string, canvasType: string, facing: string) => void;
  onCancel: () => void;
}) {
  const colors = useColors();
  const [step, setStep]     = useState<"1" | "2" | "paper" | "3">("1");
  const [name, setName]     = useState("");
  const [canvas, setCanvas] = useState("sketch");
  const [facing, setFacing] = useState("mixed");

  return (
    <Modal transparent animationType="slide" onRequestClose={onCancel}>
      <Pressable style={styles.overlay} onPress={onCancel}>
        <Pressable
          style={[styles.sheet, { backgroundColor: "#faf6ef" }]}
          onPress={(e) => e.stopPropagation()}
        >
          <View style={styles.sheetHandle} />

          {step === "1" && (
            <>
              <Text style={[styles.sheetTitle, { color: colors.forest }]}>What do you call this area?</Text>
              <Text style={[styles.sheetSub, { color: colors.sage }]}>You can have multiple zones — one per bed, area, or space.</Text>
              <TextInput
                autoFocus
                value={name}
                onChangeText={setName}
                placeholder="e.g. Backyard, Patio, Veggie plot"
                placeholderTextColor={colors.sage}
                style={[styles.input, { borderColor: colors.border, color: colors.forest }]}
              />
              <ScrollView horizontal showsHorizontalScrollIndicator={false} style={{ marginBottom: 16 }}>
                <View style={{ flexDirection: "row", gap: 8, paddingHorizontal: 2 }}>
                  {PRESET_NAMES.map(p => (
                    <TouchableOpacity key={p} onPress={() => setName(p)}
                      style={[styles.chip, { borderColor: colors.forest }]}>
                      <Text style={{ fontSize: 12, fontFamily: "DMSans_500Medium", color: colors.forest }}>{p}</Text>
                    </TouchableOpacity>
                  ))}
                </View>
              </ScrollView>
              <TouchableOpacity
                disabled={!name.trim()}
                onPress={() => setStep("2")}
                style={[styles.primaryBtn, { backgroundColor: name.trim() ? "#c4622d" : colors.border }]}
              >
                <Text style={styles.primaryBtnText}>Next →</Text>
              </TouchableOpacity>
            </>
          )}

          {step === "2" && (
            <>
              <Text style={[styles.sheetTitle, { color: colors.forest }]}>How should we map your {name}?</Text>
              <Text style={[styles.sheetSub, { color: colors.sage }]}>Pick what works best — you can change this later</Text>

              <TouchableOpacity onPress={() => { setCanvas("sketch"); setStep("3"); }}
                style={[styles.canvasTypeCard, { backgroundColor: "#e4ede5", borderColor: colors.forest, borderWidth: 1.5, marginBottom: 8 }]}>
                <Text style={{ fontSize: 20 }}>✏️</Text>
                <View style={{ flex: 1 }}>
                  <Text style={{ fontSize: 13, fontFamily: "DMSans_600SemiBold", color: colors.forest }}>Draw a simple map</Text>
                  <Text style={{ fontSize: 11, fontFamily: "DMSans_400Regular", color: colors.sage, lineHeight: 16 }}>Place bed shapes. Works for any garden layout.</Text>
                </View>
                <View style={{ paddingHorizontal: 6, paddingVertical: 2, borderRadius: 10, backgroundColor: colors.forest }}>
                  <Text style={{ fontSize: 9, fontFamily: "DMSans_600SemiBold", color: "#f5f0e8" }}>Recommended</Text>
                </View>
              </TouchableOpacity>

              <TouchableOpacity onPress={() => { setCanvas("photo"); setStep("3"); }}
                style={[styles.canvasTypeCard, { borderColor: colors.border, borderWidth: 1, backgroundColor: "#fff", marginBottom: 6 }]}>
                <Text style={{ fontSize: 17 }}>📷</Text>
                <View style={{ flex: 1 }}>
                  <Text style={{ fontSize: 13, fontFamily: "DMSans_500Medium", color: colors.forest }}>Take a photo of this area</Text>
                  <Text style={{ fontSize: 11, fontFamily: "DMSans_400Regular", color: colors.sage }}>Good for raised beds, patios and containers.</Text>
                </View>
              </TouchableOpacity>

              <TouchableOpacity onPress={() => { setCanvas("paper_sketch"); setStep("paper"); }}
                style={[styles.canvasTypeCard, { borderColor: colors.border, borderWidth: 1, backgroundColor: "#fff", marginBottom: 6 }]}>
                <Text style={{ fontSize: 17 }}>📄</Text>
                <View style={{ flex: 1 }}>
                  <Text style={{ fontSize: 13, fontFamily: "DMSans_500Medium", color: colors.forest }}>Draw on paper & photograph it</Text>
                  <Text style={{ fontSize: 11, fontFamily: "DMSans_400Regular", color: colors.sage }}>Sketch your garden on paper, then photograph it.</Text>
                </View>
              </TouchableOpacity>

              <TouchableOpacity onPress={() => { setCanvas("plan"); setStep("3"); }}
                style={[styles.canvasTypeCard, { borderColor: colors.border, borderWidth: 1, backgroundColor: "#fff", marginBottom: 10 }]}>
                <Text style={{ fontSize: 17 }}>🗺️</Text>
                <View style={{ flex: 1 }}>
                  <Text style={{ fontSize: 13, fontFamily: "DMSans_500Medium", color: colors.forest }}>Upload a plan or sketch</Text>
                  <Text style={{ fontSize: 11, fontFamily: "DMSans_400Regular", color: colors.sage }}>Have a garden layout already? Upload it.</Text>
                </View>
              </TouchableOpacity>

              <TouchableOpacity onPress={() => { setCanvas("none"); setStep("3"); }}>
                <Text style={{ fontSize: 12, fontFamily: "DMSans_400Regular", color: colors.sage, textAlign: "center" }}>
                  Skip the map — just assign plants to this zone →
                </Text>
              </TouchableOpacity>
            </>
          )}

          {step === "paper" && (
            <>
              <Text style={[styles.sheetTitle, { color: colors.forest }]}>Sketch your garden first</Text>
              <Text style={[styles.sheetSub, { color: colors.sage, lineHeight: 22 }]}>
                Draw your garden on any paper — rough is fine. Mark where your beds are, paths, the house edge, any structures. Then come back and photograph it.
              </Text>
              <View style={{ alignItems: "center", paddingVertical: 28, marginBottom: 16,
                backgroundColor: "#f0ece5", borderRadius: 20, borderWidth: 1, borderColor: colors.border }}>
                <Text style={{ fontSize: 44 }}>📝</Text>
                <Text style={{ fontSize: 11, fontFamily: "DMSans_400Regular", color: colors.sage, fontStyle: "italic", marginTop: 8 }}>
                  Any paper works — the rougher the better
                </Text>
              </View>
              <TouchableOpacity onPress={() => setStep("3")}
                style={[styles.primaryBtn, { backgroundColor: "#c4622d", marginBottom: 10 }]}>
                <Text style={styles.primaryBtnText}>I've drawn it — take a photo →</Text>
              </TouchableOpacity>
              <TouchableOpacity onPress={() => setStep("3")}>
                <Text style={{ fontSize: 12, fontFamily: "DMSans_400Regular", color: colors.sage, textAlign: "center" }}>Take photo later →</Text>
              </TouchableOpacity>
            </>
          )}

          {step === "3" && (
            <>
              <Text style={[styles.sheetTitle, { color: colors.forest }]}>Which direction does {name} face?</Text>
              <Text style={[styles.sheetSub, { color: colors.sage }]}>Helps us give better planting advice</Text>
              <View style={{ flexDirection: "row", flexWrap: "wrap", gap: 8, marginBottom: 24 }}>
                {FACING_OPTIONS.map(o => (
                  <TouchableOpacity key={o.value} onPress={() => setFacing(o.value)}
                    style={[styles.chip, facing === o.value
                      ? { backgroundColor: "#1a3a2a", borderColor: "#1a3a2a" }
                      : { backgroundColor: "#f5f0e8", borderColor: colors.border }]}>
                    <Text style={{ fontSize: 12, fontFamily: "DMSans_500Medium",
                      color: facing === o.value ? "#f5f0e8" : colors.sage }}>
                      {o.label}
                    </Text>
                  </TouchableOpacity>
                ))}
              </View>
              <TouchableOpacity onPress={() => onComplete(name.trim(), canvas, facing)}
                style={[styles.primaryBtn, { backgroundColor: "#c4622d" }]}>
                <Text style={styles.primaryBtnText}>Create zone →</Text>
              </TouchableOpacity>
            </>
          )}
        </Pressable>
      </Pressable>
    </Modal>
  );
}

// ── Zone Menu Sheet ────────────────────────────────────────────────────────────

function ZoneMenuSheet({ zone, onClose, onRename, onChangeType, onChangeFacing, onDelete }: {
  zone: RawZone;
  onClose: () => void;
  onRename: (name: string) => void;
  onChangeType: (type: string) => void;
  onChangeFacing: (dir: string) => void;
  onDelete: () => void;
}) {
  const colors = useColors();
  const [sub, setSub]       = useState<"rename" | "type" | "facing" | null>(null);
  const [renameVal, setRenameVal] = useState(zone.name);

  return (
    <Modal transparent animationType="slide" onRequestClose={onClose}>
      <Pressable style={styles.overlay} onPress={onClose}>
        <Pressable style={[styles.sheet, { backgroundColor: "#faf6ef" }]} onPress={(e) => e.stopPropagation()}>
          <View style={styles.sheetHandle} />
          <Text style={[styles.sheetTitle, { color: colors.forest, textAlign: "center", fontSize: 17 }]}>{zone.name}</Text>

          {!sub && (
            <View style={{ gap: 8 }}>
              {[
                { icon: "edit-2" as const, label: "Rename", action: () => setSub("rename") },
                { icon: "layout" as const, label: "Change canvas type", action: () => setSub("type") },
                { icon: "compass" as const, label: "Change facing direction", action: () => setSub("facing") },
              ].map(item => (
                <TouchableOpacity key={item.label} onPress={item.action}
                  style={{ flexDirection: "row", alignItems: "center", gap: 14, paddingVertical: 14,
                    paddingHorizontal: 16, borderRadius: 14, backgroundColor: "#fff",
                    borderWidth: 1, borderColor: colors.border }}>
                  <Feather name={item.icon} size={16} color={colors.forest} />
                  <Text style={{ fontSize: 14, fontFamily: "DMSans_500Medium", color: colors.forest }}>{item.label}</Text>
                </TouchableOpacity>
              ))}
              <TouchableOpacity onPress={onDelete}
                style={{ flexDirection: "row", alignItems: "center", gap: 14, paddingVertical: 14,
                  paddingHorizontal: 16, borderRadius: 14, backgroundColor: "#fff3f0",
                  borderWidth: 1, borderColor: "#f44336" }}>
                <Feather name="trash-2" size={16} color="#f44336" />
                <Text style={{ fontSize: 14, fontFamily: "DMSans_500Medium", color: "#f44336" }}>Delete zone</Text>
              </TouchableOpacity>
            </View>
          )}

          {sub === "rename" && (
            <>
              <Text style={{ fontSize: 13, fontFamily: "DMSans_500Medium", color: colors.sage, marginBottom: 8 }}>New name</Text>
              <TextInput
                autoFocus
                value={renameVal}
                onChangeText={setRenameVal}
                style={[styles.input, { borderColor: colors.border, color: colors.forest }]}
              />
              <TouchableOpacity onPress={() => { onRename(renameVal.trim()); onClose(); }}
                disabled={!renameVal.trim()}
                style={[styles.primaryBtn, { backgroundColor: renameVal.trim() ? "#1a3a2a" : colors.border }]}>
                <Text style={styles.primaryBtnText}>Save</Text>
              </TouchableOpacity>
            </>
          )}

          {sub === "type" && (
            <View style={{ gap: 8 }}>
              {[
                { value: "sketch",       label: "✏️ Draw a simple map" },
                { value: "photo",        label: "📷 Photo of the area" },
                { value: "paper_sketch", label: "📄 Paper sketch photo" },
                { value: "plan",         label: "🗺️ Uploaded plan" },
                { value: "none",         label: "— Just assign plants" },
              ].map(o => (
                <TouchableOpacity key={o.value} onPress={() => { onChangeType(o.value); onClose(); }}
                  style={{ paddingVertical: 14, paddingHorizontal: 16, borderRadius: 14,
                    backgroundColor: zone.canvasType === o.value ? "#e4ede5" : "#fff",
                    borderWidth: 1, borderColor: zone.canvasType === o.value ? colors.forest : colors.border }}>
                  <Text style={{ fontSize: 13, fontFamily: "DMSans_500Medium", color: colors.forest }}>{o.label}</Text>
                </TouchableOpacity>
              ))}
            </View>
          )}

          {sub === "facing" && (
            <View style={{ flexDirection: "row", flexWrap: "wrap", gap: 8 }}>
              {FACING_OPTIONS.map(o => (
                <TouchableOpacity key={o.value} onPress={() => { onChangeFacing(o.value); onClose(); }}
                  style={[styles.chip, zone.facingDirection === o.value
                    ? { backgroundColor: "#1a3a2a", borderColor: "#1a3a2a" }
                    : { backgroundColor: "#f5f0e8", borderColor: colors.border }]}>
                  <Text style={{ fontSize: 12, fontFamily: "DMSans_500Medium",
                    color: zone.facingDirection === o.value ? "#f5f0e8" : colors.sage }}>
                    {o.label}
                  </Text>
                </TouchableOpacity>
              ))}
            </View>
          )}
        </Pressable>
      </Pressable>
    </Modal>
  );
}

// ── Plant Info Sheet (tap on placed plant) ────────────────────────────────────

function PlantInfoSheet({ pos, allPlants, onClose, onRemove }: {
  pos: ZonePosition;
  allPlants: Plant[];
  onClose: () => void;
  onRemove: () => void;
}) {
  const colors = useColors();
  const plant = allPlants.find(p => p.id === pos.plantId);
  const name = pos.plant?.nickname ?? pos.plant?.commonName ?? "Plant";
  const photo = pos.plant?.displayPhotoUrl ?? null;
  const tasks = plant?.nextTask ? [{ type: plant.nextTask.taskType, title: plant.nextTask.taskTitle }] : [];

  return (
    <Modal transparent animationType="slide" onRequestClose={onClose}>
      <Pressable style={styles.overlay} onPress={onClose}>
        <Pressable style={[styles.sheet, { backgroundColor: "#faf6ef" }]} onPress={(e) => e.stopPropagation()}>
          <View style={styles.sheetHandle} />
          <View style={{ flexDirection: "row", alignItems: "center", gap: 12, marginBottom: 12 }}>
            <View style={{ width: 48, height: 48, borderRadius: 24, overflow: "hidden",
              borderWidth: 2, borderColor: "#fff", backgroundColor: "#e4ede5" }}>
              {photo
                ? <ExpoImage source={{ uri: photo }} style={{ width: "100%", height: "100%" }} contentFit="cover" />
                : <View style={{ flex: 1, alignItems: "center", justifyContent: "center" }}><Text style={{ fontSize: 20 }}>🌿</Text></View>}
            </View>
            <Text style={{ fontSize: 19, fontFamily: "DMSans_600SemiBold", color: colors.forest }}>{name}</Text>
          </View>

          {tasks.length === 0 ? (
            <Text style={{ fontSize: 13, fontFamily: "DMSans_400Regular", color: colors.sage, fontStyle: "italic", textAlign: "center", paddingVertical: 12 }}>
              Nothing due today — all good ✓
            </Text>
          ) : (
            <View style={{ gap: 8, marginBottom: 8 }}>
              {tasks.map((t, i) => (
                <View key={i} style={{ flexDirection: "row", alignItems: "center", gap: 12, paddingVertical: 8 }}>
                  <View style={{ width: 32, height: 32, borderRadius: 10, backgroundColor: "#e4ede5",
                    alignItems: "center", justifyContent: "center" }}>
                    <Text style={{ fontSize: 16 }}>{taskIcon(t.type)}</Text>
                  </View>
                  <Text style={{ fontSize: 13, fontFamily: "DMSans_500Medium", color: colors.forest }}>{t.title}</Text>
                </View>
              ))}
            </View>
          )}

          <TouchableOpacity onPress={() => { onClose(); router.push(`/plant/${pos.plantId}` as never); }}
            style={[styles.primaryBtn, { backgroundColor: "#c4622d", marginTop: 8, marginBottom: 10 }]}>
            <Text style={styles.primaryBtnText}>View full profile →</Text>
          </TouchableOpacity>

          <TouchableOpacity onPress={() => { onRemove(); onClose(); }}
            style={{ paddingVertical: 10, alignItems: "center" }}>
            <Text style={{ fontSize: 13, fontFamily: "DMSans_500Medium", color: "#f44336" }}>Remove from zone</Text>
          </TouchableOpacity>
        </Pressable>
      </Pressable>
    </Modal>
  );
}

// ── Shapes SVG overlay ────────────────────────────────────────────────────────

function ShapesOverlay({ shapes, canvasW, canvasH }: {
  shapes: BedShape[];
  canvasW: number;
  canvasH: number;
}) {
  if (canvasW === 0 || canvasH === 0) return null;
  return (
    <Svg width={canvasW} height={canvasH} style={{ position: "absolute", top: 0, left: 0 }} pointerEvents="none">
      {shapes.map(s => {
        const x = (s.x / 100) * canvasW;
        const y = (s.y / 100) * canvasH;
        const w = (s.w / 100) * canvasW;
        const h = (s.h / 100) * canvasH;
        const cf = BED_FILLS[s.color] ?? BED_FILLS.sage;
        if (s.type === "oval") return (
          <Ellipse key={s.id} cx={x + w / 2} cy={y + h / 2} rx={w / 2} ry={h / 2}
            fill={cf.fill} stroke={cf.border} strokeWidth={1.5} />
        );
        if (s.type === "corner") return (
          <SvgPath key={s.id}
            d={`M${x} ${y} L${x + w * 0.6} ${y} L${x + w * 0.6} ${y + h * 0.45} L${x + w} ${y + h * 0.45} L${x + w} ${y + h} L${x} ${y + h} Z`}
            fill={cf.fill} stroke={cf.border} strokeWidth={1.5} />
        );
        const rx = s.type === "thin_rect" ? 4 : 8;
        const ry = s.type === "thin_rect" ? 4 : 8;
        return (
          <Rect key={s.id} x={x} y={s.type === "thin_rect" ? y + h * 0.3 : y}
            width={w} height={s.type === "thin_rect" ? h * 0.4 : h}
            rx={rx} ry={ry} fill={cf.fill} stroke={cf.border} strokeWidth={1.5} />
        );
      })}
    </Svg>
  );
}

// ── Canvas (handles both sketch and photo types) ───────────────────────────────

function ZoneCanvas({ zone, allPlants, onSaveSketch, onSavePhotoUrl, onPlace, onMove, onRemove }: {
  zone: RawZone;
  allPlants: Plant[];
  onSaveSketch: (data: string) => void;
  onSavePhotoUrl: (url: string) => void;
  onPlace: (plantId: number, x: number, y: number) => void;
  onMove: (positionId: number, x: number, y: number) => void;
  onRemove: (positionId: number) => void;
}) {
  const colors = useColors();
  const isSketch = (zone.canvasType ?? "sketch") === "sketch";
  const isPhoto  = ["photo", "plan", "paper_sketch"].includes(zone.canvasType ?? "sketch");

  const [canvasW, setCanvasW] = useState(0);
  const [canvasH, setCanvasH] = useState(0);
  const [selectedPlantId, setSelectedPlantId] = useState<number | null>(null);
  const [tapSheet, setTapSheet] = useState<ZonePosition | null>(null);
  const [canvasMode, setCanvasMode] = useState<"place" | "draw">("place");
  const [isUploading, setIsUploading] = useState(false);
  const [shapes, setShapes] = useState<BedShape[]>(() => parseSketch(zone.sketchData).shapes);
  const [dragState, setDragState] = useState<{ positionId: number; x: number; y: number } | null>(null);

  const positions: ZonePosition[] = (zone.positions ?? []) as ZonePosition[];

  const canvasWRef    = useRef(0);
  const canvasHRef    = useRef(0);
  const positionsRef  = useRef(positions);
  const selectedRef   = useRef<number | null>(null);
  const dragStateRef  = useRef<{
    type: "plant" | "canvas";
    positionId?: number;
    startPercent?: { x: number; y: number };
    tapLoc?: { x: number; y: number };
    isDragging: boolean;
  } | null>(null);
  const { mutate: uploadPhoto } = useUploadPlantPhoto();
  const saveTimer = useRef<ReturnType<typeof setTimeout> | undefined>(undefined);

  useEffect(() => { positionsRef.current = positions; }, [positions]);
  useEffect(() => { canvasWRef.current = canvasW; canvasHRef.current = canvasH; }, [canvasW, canvasH]);
  useEffect(() => { selectedRef.current = selectedPlantId; }, [selectedPlantId]);

  const handleLayout = useCallback((e: LayoutChangeEvent) => {
    const { width, height } = e.nativeEvent.layout;
    setCanvasW(width);
    setCanvasH(height);
    canvasWRef.current = width;
    canvasHRef.current = height;
  }, []);

  const debouncedSaveSketch = useCallback((s: BedShape[]) => {
    clearTimeout(saveTimer.current);
    saveTimer.current = setTimeout(() => {
      onSaveSketch(JSON.stringify({ shapes: s }));
    }, 800);
  }, [onSaveSketch]);

  const addShape = useCallback((type: BedShape["type"]) => {
    const next: BedShape = {
      id: uid(),
      type,
      x: 10 + Math.random() * 20,
      y: 10 + Math.random() * 20,
      w: type === "thin_rect" ? 50 : 35,
      h: type === "thin_rect" ? 12 : 28,
      label: "",
      color: ["sage", "terracotta", "amber", "forest"][Math.floor(Math.random() * 4)] as BedShape["color"],
    };
    setShapes(prev => {
      const updated = [...prev, next];
      debouncedSaveSketch(updated);
      return updated;
    });
  }, [debouncedSaveSketch]);

  const panResponder = useRef(
    PanResponder.create({
      onStartShouldSetPanResponder: () => true,
      onMoveShouldSetPanResponder: (_, g) => Math.abs(g.dx) > 3 || Math.abs(g.dy) > 3,

      onPanResponderGrant: (e) => {
        const { locationX, locationY } = e.nativeEvent;
        const w = canvasWRef.current;
        const h = canvasHRef.current;
        if (w === 0 || h === 0) return;

        const hitPlant = positionsRef.current.find(pos => {
          const px = (pos.xPercent / 100) * w;
          const py = (pos.yPercent / 100) * h;
          return Math.hypot(locationX - px, locationY - py) < DOT_R + 8;
        });

        if (hitPlant) {
          dragStateRef.current = {
            type: "plant",
            positionId: hitPlant.id,
            startPercent: { x: hitPlant.xPercent, y: hitPlant.yPercent },
            tapLoc: { x: locationX, y: locationY },
            isDragging: false,
          };
        } else {
          dragStateRef.current = {
            type: "canvas",
            tapLoc: { x: locationX, y: locationY },
            isDragging: false,
          };
        }
      },

      onPanResponderMove: (_, g) => {
        const state = dragStateRef.current;
        if (!state) return;
        if (!state.isDragging && (Math.abs(g.dx) > 6 || Math.abs(g.dy) > 6)) {
          state.isDragging = true;
        }
        if (state.isDragging && state.type === "plant" && state.startPercent) {
          const w = canvasWRef.current;
          const h = canvasHRef.current;
          if (w > 0 && h > 0) {
            const newX = Math.max(2, Math.min(98, state.startPercent.x + (g.dx / w) * 100));
            const newY = Math.max(2, Math.min(98, state.startPercent.y + (g.dy / h) * 100));
            setDragState({ positionId: state.positionId!, x: newX, y: newY });
          }
        }
      },

      onPanResponderRelease: (_, g) => {
        const state = dragStateRef.current;
        dragStateRef.current = null;

        if (!state) return;

        if (state.type === "plant") {
          if (!state.isDragging) {
            const pos = positionsRef.current.find(p => p.id === state.positionId);
            if (pos) setTapSheet(pos);
          } else {
            const w = canvasWRef.current;
            const h = canvasHRef.current;
            if (w > 0 && h > 0 && state.startPercent) {
              const newX = Math.max(2, Math.min(98, state.startPercent.x + (g.dx / w) * 100));
              const newY = Math.max(2, Math.min(98, state.startPercent.y + (g.dy / h) * 100));
              onMove(state.positionId!, Math.round(newX), Math.round(newY));
            }
          }
          setDragState(null);
        } else if (state.type === "canvas" && !state.isDragging) {
          const sel = selectedRef.current;
          if (sel && state.tapLoc) {
            const w = canvasWRef.current;
            const h = canvasHRef.current;
            if (w > 0 && h > 0) {
              const x = Math.max(2, Math.min(98, Math.round((state.tapLoc.x / w) * 100)));
              const y = Math.max(2, Math.min(98, Math.round((state.tapLoc.y / h) * 100)));
              onPlace(sel, x, y);
              setSelectedPlantId(null);
            }
          } else {
            setSelectedPlantId(null);
          }
        }
      },

      onPanResponderTerminate: () => {
        setDragState(null);
        dragStateRef.current = null;
      },
    })
  ).current;

  const pickPhoto = async () => {
    const perm = await ImagePicker.requestMediaLibraryPermissionsAsync();
    if (!perm.granted) { Alert.alert("Permission needed", "Please allow photo access in Settings."); return; }
    const result = await ImagePicker.launchImageLibraryAsync({
      mediaTypes: "images",
      allowsEditing: true,
      quality: 0.8,
      base64: true,
    });
    if (result.canceled || !result.assets[0]) return;
    const asset = result.assets[0];
    const base64 = asset.base64;
    const mimeType = asset.mimeType ?? "image/jpeg";
    if (!base64) return;
    setIsUploading(true);
    uploadPhoto(
      { data: { imageBase64: base64, mimeType } },
      {
        onSuccess: (res: { url: string }) => { onSavePhotoUrl(res.url); setIsUploading(false); },
        onError: () => { Alert.alert("Upload failed", "Please try again."); setIsUploading(false); },
      }
    );
  };

  const renderPlantDots = () => {
    return positions.map(pos => {
      const isDraggingThis = dragState?.positionId === pos.id;
      const displayX = isDraggingThis ? dragState!.x : pos.xPercent;
      const displayY = isDraggingThis ? dragState!.y : pos.yPercent;
      const plant = allPlants.find(p => p.id === pos.plantId);
      const health = plant ? getHealth(plant) : "green";
      const pixelX = (displayX / 100) * canvasW;
      const pixelY = (displayY / 100) * canvasH;

      return (
        <View key={pos.id} style={{
          position: "absolute",
          left: pixelX - DOT_R,
          top: pixelY - DOT_R,
          width: DOT_R * 2,
          height: DOT_R * 2,
          zIndex: isDraggingThis ? 20 : 10,
        }} pointerEvents="none">
          <View style={{
            width: DOT_R * 2, height: DOT_R * 2,
            borderRadius: DOT_R,
            overflow: "hidden",
            borderWidth: 2.5,
            borderColor: HEALTH_COLORS[health],
            backgroundColor: "#e4ede5",
          }}>
            {pos.plant?.displayPhotoUrl ? (
              <ExpoImage source={{ uri: pos.plant.displayPhotoUrl }}
                style={{ width: "100%", height: "100%" }} contentFit="cover" />
            ) : (
              <View style={{ flex: 1, alignItems: "center", justifyContent: "center" }}>
                <Text style={{ fontSize: 16 }}>🌿</Text>
              </View>
            )}
          </View>
        </View>
      );
    });
  };

  const CANVAS_H = 280;

  return (
    <View style={{ flex: 1 }}>
      {isSketch && (
        <View style={{ flexDirection: "row", alignItems: "center", paddingHorizontal: 12, paddingVertical: 8,
          borderBottomWidth: 1, borderBottomColor: "#e0d8cc", gap: 8 }}>
          <TouchableOpacity onPress={() => setCanvasMode(canvasMode === "place" ? "draw" : "place")}
            style={{ paddingHorizontal: 12, paddingVertical: 5, borderRadius: 20,
              backgroundColor: canvasMode === "draw" ? "#1a3a2a" : "#f0ece5",
              borderWidth: 1, borderColor: canvasMode === "draw" ? "#1a3a2a" : "#e0d8cc" }}>
            <Text style={{ fontSize: 11, fontFamily: "DMSans_500Medium",
              color: canvasMode === "draw" ? "#f5f0e8" : "#8aab8c" }}>
              ✏️ Draw shapes
            </Text>
          </TouchableOpacity>
          {canvasMode === "draw" && (
            <ScrollView horizontal showsHorizontalScrollIndicator={false} style={{ flex: 1 }}>
              <View style={{ flexDirection: "row", gap: 6 }}>
                {[
                  { type: "rect" as const, label: "▭ Rect" },
                  { type: "oval" as const, label: "⬮ Oval" },
                  { type: "thin_rect" as const, label: "━ Row" },
                  { type: "corner" as const, label: "⌐ Corner" },
                ].map(s => (
                  <TouchableOpacity key={s.type} onPress={() => addShape(s.type)}
                    style={{ paddingHorizontal: 10, paddingVertical: 5, borderRadius: 16,
                      backgroundColor: "#e4ede5", borderWidth: 1, borderColor: "#8aab8c" }}>
                    <Text style={{ fontSize: 11, fontFamily: "DMSans_500Medium", color: "#1a3a2a" }}>{s.label}</Text>
                  </TouchableOpacity>
                ))}
              </View>
            </ScrollView>
          )}
        </View>
      )}

      <View style={{ height: CANVAS_H, overflow: "hidden" }} onLayout={handleLayout}
        {...panResponder.panHandlers}>
        {isSketch && (
          <View style={{ position: "absolute", inset: 0, backgroundColor: "#f0f4ea" }}>
            <View style={{ flex: 1, opacity: 0.15 }}>
              {/* Grid lines via repeating Views */}
              {Array.from({ length: 8 }).map((_, i) => (
                <View key={`v${i}`} style={{ position: "absolute", top: 0, bottom: 0,
                  left: `${(i + 1) * 12.5}%`, width: 1, backgroundColor: "#1c3a28" }} />
              ))}
              {Array.from({ length: 6 }).map((_, i) => (
                <View key={`h${i}`} style={{ position: "absolute", left: 0, right: 0,
                  top: `${(i + 1) * 16.67}%`, height: 1, backgroundColor: "#1c3a28" }} />
              ))}
            </View>
          </View>
        )}

        {isPhoto && (
          <>
            {zone.photoUrl ? (
              <ExpoImage source={{ uri: zone.photoUrl }}
                style={{ position: "absolute", inset: 0, width: "100%", height: "100%" }}
                contentFit="cover" />
            ) : (
              <View style={{ position: "absolute", inset: 0, backgroundColor: "#f0ece5",
                alignItems: "center", justifyContent: "center", gap: 12 }}>
                {isUploading ? (
                  <ActivityIndicator size="large" color="#8aab8c" />
                ) : (
                  <TouchableOpacity onPress={pickPhoto}
                    style={{ alignItems: "center", gap: 10 }}>
                    <View style={{ width: 64, height: 64, borderRadius: 32, backgroundColor: "#e4ede5",
                      alignItems: "center", justifyContent: "center" }}>
                      <Feather name="camera" size={26} color="#8aab8c" />
                    </View>
                    <Text style={{ fontSize: 14, fontFamily: "DMSans_600SemiBold", color: "#1a3a2a" }}>
                      Add a photo
                    </Text>
                    <Text style={{ fontSize: 12, fontFamily: "DMSans_400Regular", color: "#8aab8c", textAlign: "center", paddingHorizontal: 24 }}>
                      Tap to upload a photo or plan of this garden area
                    </Text>
                  </TouchableOpacity>
                )}
              </View>
            )}
          </>
        )}

        {isSketch && canvasW > 0 && <ShapesOverlay shapes={shapes} canvasW={canvasW} canvasH={canvasH} />}

        {renderPlantDots()}

        {selectedPlantId && (
          <View style={{ position: "absolute", inset: 0, backgroundColor: "rgba(26,58,42,0.06)",
            alignItems: "center", justifyContent: "center" }} pointerEvents="none">
            <View style={{ paddingHorizontal: 14, paddingVertical: 6, borderRadius: 20,
              backgroundColor: "rgba(26,58,42,0.85)" }}>
              <Text style={{ fontSize: 12, fontFamily: "DMSans_500Medium", color: "#f5f0e8" }}>
                Tap to place plant
              </Text>
            </View>
          </View>
        )}

        {isPhoto && zone.photoUrl && (
          <TouchableOpacity onPress={pickPhoto}
            style={{ position: "absolute", bottom: 8, right: 8, paddingHorizontal: 10, paddingVertical: 5,
              borderRadius: 14, backgroundColor: "rgba(0,0,0,0.45)", flexDirection: "row",
              alignItems: "center", gap: 5 }}>
            <Feather name="camera" size={12} color="#fff" />
            <Text style={{ fontSize: 11, color: "#fff", fontFamily: "DMSans_500Medium" }}>Change photo</Text>
          </TouchableOpacity>
        )}
      </View>

      {tapSheet && (
        <PlantInfoSheet
          pos={tapSheet}
          allPlants={allPlants}
          onClose={() => setTapSheet(null)}
          onRemove={() => onRemove(tapSheet.id)}
        />
      )}

      <PlantTray
        allPlants={allPlants}
        positions={positions}
        selectedPlantId={selectedPlantId}
        onSelect={id => setSelectedPlantId(prev => prev === id ? null : id)}
        colors={useColors()}
      />
    </View>
  );
}

// ── Plant Tray ─────────────────────────────────────────────────────────────────

function PlantTray({ allPlants, positions, selectedPlantId, onSelect, colors }: {
  allPlants: Plant[];
  positions: ZonePosition[];
  selectedPlantId: number | null;
  onSelect: (id: number) => void;
  colors: ReturnType<typeof useColors>;
}) {
  const placedIds = new Set(positions.map(p => p.plantId));

  return (
    <View style={{ borderTopWidth: 1, borderTopColor: "#e0d8cc", backgroundColor: "#faf6ef", paddingBottom: 4 }}>
      <View style={{ flexDirection: "row", alignItems: "center", paddingHorizontal: 12, paddingTop: 8 }}>
        <Text style={{ fontSize: 10, fontFamily: "DMSans_600SemiBold", color: colors.sage,
          textTransform: "uppercase", letterSpacing: 0.8, flex: 1 }}>
          {selectedPlantId ? "Tap canvas to place" : "Plant tray — tap to select"}
        </Text>
        {selectedPlantId && (
          <TouchableOpacity onPress={() => onSelect(selectedPlantId)}>
            <Text style={{ fontSize: 11, fontFamily: "DMSans_500Medium", color: "#c4622d" }}>Cancel</Text>
          </TouchableOpacity>
        )}
      </View>
      <ScrollView horizontal showsHorizontalScrollIndicator={false}
        contentContainerStyle={{ paddingHorizontal: 12, paddingVertical: 8, gap: 10 }}>
        {allPlants.map(plant => {
          const isSelected = selectedPlantId === plant.id;
          const isPlaced   = placedIds.has(plant.id);
          return (
            <TouchableOpacity key={plant.id} onPress={() => onSelect(plant.id)}
              style={{ alignItems: "center", gap: 4, opacity: 1 }}>
              <View style={{
                width: 48, height: 48, borderRadius: 24, overflow: "hidden",
                borderWidth: isSelected ? 2.5 : 1.5,
                borderColor: isSelected ? "#c4622d" : isPlaced ? "#8aab8c" : "#e0d8cc",
                backgroundColor: "#e4ede5",
              }}>
                {plant.displayPhotoUrl ? (
                  <ExpoImage source={{ uri: plant.displayPhotoUrl }}
                    style={{ width: "100%", height: "100%" }} contentFit="cover" />
                ) : (
                  <View style={{ flex: 1, alignItems: "center", justifyContent: "center" }}>
                    <Text style={{ fontSize: 18 }}>🌿</Text>
                  </View>
                )}
                {isPlaced && !isSelected && (
                  <View style={{ position: "absolute", bottom: 0, right: 0, width: 16, height: 16,
                    borderRadius: 8, backgroundColor: "#8aab8c", alignItems: "center", justifyContent: "center" }}>
                    <Text style={{ fontSize: 8, color: "#fff" }}>✓</Text>
                  </View>
                )}
              </View>
              <Text style={{ fontSize: 9, fontFamily: "DMSans_500Medium", color: isSelected ? "#c4622d" : colors.forest,
                maxWidth: 52, textAlign: "center" }} numberOfLines={1}>
                {plant.nickname ?? plant.commonName}
              </Text>
            </TouchableOpacity>
          );
        })}
        {allPlants.length === 0 && (
          <Text style={{ fontSize: 12, fontFamily: "DMSans_400Regular", color: colors.sage, paddingVertical: 12 }}>
            Add plants to your collection first
          </Text>
        )}
      </ScrollView>
    </View>
  );
}

// ── Assigned List (no-canvas zone) ────────────────────────────────────────────

function AssignedList({ zone, allPlants }: { zone: RawZone; allPlants: Plant[] }) {
  const colors = useColors();
  const positions: ZonePosition[] = (zone.positions ?? []) as ZonePosition[];

  if (positions.length === 0) {
    return (
      <View style={{ flex: 1, alignItems: "center", justifyContent: "center", padding: 32, gap: 8 }}>
        <Text style={{ fontSize: 32 }}>🌱</Text>
        <Text style={{ fontSize: 14, fontFamily: "DMSans_400Regular", color: colors.sage, textAlign: "center" }}>
          No plants assigned yet. Use the Map tab to place plants here.
        </Text>
      </View>
    );
  }

  return (
    <ScrollView contentContainerStyle={{ padding: 12, gap: 10 }}>
      {positions.map(pos => (
        <TouchableOpacity key={pos.id} onPress={() => router.push(`/plant/${pos.plantId}` as never)}
          style={{ flexDirection: "row", alignItems: "center", gap: 12, padding: 12,
            borderRadius: 14, borderWidth: 1, borderColor: colors.border, backgroundColor: colors.card }}>
          <View style={{ width: 48, height: 48, borderRadius: 10, overflow: "hidden", backgroundColor: "#e4ede5" }}>
            {pos.plant?.displayPhotoUrl ? (
              <ExpoImage source={{ uri: pos.plant.displayPhotoUrl }}
                style={{ width: "100%", height: "100%" }} contentFit="cover" />
            ) : (
              <View style={{ flex: 1, alignItems: "center", justifyContent: "center" }}>
                <Text style={{ fontSize: 20 }}>🌿</Text>
              </View>
            )}
          </View>
          <View style={{ flex: 1 }}>
            <Text style={{ fontSize: 14, fontFamily: "DMSans_600SemiBold", color: colors.forest }} numberOfLines={1}>
              {pos.plant?.nickname ?? pos.plant?.commonName ?? "Plant"}
            </Text>
            {(() => {
              const p = allPlants.find(x => x.id === pos.plantId);
              return p?.nextTask ? (
                <Text style={{ fontSize: 11, fontFamily: "DMSans_400Regular", color: colors.sage }} numberOfLines={1}>
                  {p.nextTask.taskTitle}
                </Text>
              ) : null;
            })()}
          </View>
          <Feather name="chevron-right" size={16} color={colors.sage} />
        </TouchableOpacity>
      ))}
    </ScrollView>
  );
}

// ── Main GardenMapScreen ───────────────────────────────────────────────────────

export default function GardenMapScreen() {
  const colors = useColors();
  const qc = useQueryClient();
  const [showWizard,  setShowWizard]  = useState(false);
  const [activeId,    setActiveId]    = useState<number | null>(null);
  const [menuZoneId,  setMenuZoneId]  = useState<number | null>(null);

  const { data: zonesRaw = [] } = useGetGardenZones<RawZone[]>({
    query: { queryKey: getGetGardenZonesQueryKey() },
  });
  const { data: allPlants = [] } = useListPlants({});

  const zones = zonesRaw as RawZone[];

  const { mutate: createZone }  = useCreateGardenZone({
    mutation: { onSuccess: (z) => {
      qc.invalidateQueries({ queryKey: getGetGardenZonesQueryKey() });
      setActiveId((z as RawZone).id ?? null);
    }},
  });
  const { mutate: updateZone }  = useUpdateGardenZone({
    mutation: { onSuccess: () => qc.invalidateQueries({ queryKey: getGetGardenZonesQueryKey() }) },
  });
  const { mutate: deleteZone }  = useDeleteGardenZone({
    mutation: { onSuccess: () => {
      qc.invalidateQueries({ queryKey: getGetGardenZonesQueryKey() });
      setActiveId(null);
      setMenuZoneId(null);
    }},
  });
  const { mutate: placePlant }  = usePlacePlantInZone({
    mutation: { onSuccess: () => qc.invalidateQueries({ queryKey: getGetGardenZonesQueryKey() }) },
  });
  const { mutate: movePlant }   = useUpdatePlantPosition({
    mutation: { onSuccess: () => qc.invalidateQueries({ queryKey: getGetGardenZonesQueryKey() }) },
  });
  const { mutate: removePlant } = useRemovePlantFromZone({
    mutation: { onSuccess: () => qc.invalidateQueries({ queryKey: getGetGardenZonesQueryKey() }) },
  });

  const activeZone = zones.find(z => z.id === activeId) ?? zones[0] ?? null;
  const menuZone   = menuZoneId ? zones.find(z => z.id === menuZoneId) : null;

  const handleWizardComplete = (name: string, canvasType: string, facing: string) => {
    setShowWizard(false);
    createZone({ data: { name, canvas_type: canvasType, facing_direction: facing } });
  };

  const handlePlace  = (plantId: number, x: number, y: number) =>
    activeZone && placePlant({ zoneId: activeZone.id, data: { plant_id: plantId, x_percent: x, y_percent: y } });
  const handleMove   = (posId: number, x: number, y: number) =>
    activeZone && movePlant({ zoneId: activeZone.id, plantId: posId, data: { x_percent: x, y_percent: y } });
  const handleRemove = (posId: number) =>
    activeZone && removePlant({ zoneId: activeZone.id, plantId: posId });
  const handleSaveSketch = (data: string) =>
    activeZone && updateZone({ zoneId: activeZone.id, data: { sketch_data: data } });
  const handleSavePhoto  = (url: string) =>
    activeZone && updateZone({ zoneId: activeZone.id, data: { photo_url: url } });

  const handleDelete = (zone: RawZone) => {
    Alert.alert(
      `Delete "${zone.name}"?`,
      "This will remove the zone and all plant positions in it.",
      [
        { text: "Cancel", style: "cancel" },
        { text: "Delete", style: "destructive", onPress: () => deleteZone({ zoneId: zone.id }) },
      ]
    );
  };

  return (
    <View style={{ flex: 1 }}>
      {/* Zone tabs row */}
      <ScrollView horizontal showsHorizontalScrollIndicator={false}
        style={{ flexGrow: 0, borderBottomWidth: 1, borderBottomColor: "#e0d8cc", backgroundColor: "#faf6ef" }}
        contentContainerStyle={{ alignItems: "center", paddingHorizontal: 4 }}>
        {zones.map(zone => (
          <View key={zone.id} style={{ flexDirection: "row", alignItems: "center" }}>
            <TouchableOpacity onPress={() => setActiveId(zone.id)}
              style={{ paddingHorizontal: 14, height: 44, justifyContent: "center",
                borderBottomWidth: activeZone?.id === zone.id ? 2 : 0,
                borderBottomColor: "#c4622d" }}>
              <Text style={{ fontSize: 12, fontFamily: "DMSans_600SemiBold",
                color: activeZone?.id === zone.id ? "#1a3a2a" : "#8aab8c" }}>
                {zone.name}
              </Text>
            </TouchableOpacity>
            <TouchableOpacity onPress={() => setMenuZoneId(zone.id)}
              style={{ paddingHorizontal: 4, paddingVertical: 4, marginRight: 2 }}>
              <Feather name="more-horizontal" size={14} color="#8aab8c" />
            </TouchableOpacity>
          </View>
        ))}
        <TouchableOpacity onPress={() => setShowWizard(true)}
          style={{ paddingHorizontal: 12, height: 44, justifyContent: "center" }}>
          <Text style={{ fontSize: 12, fontFamily: "DMSans_500Medium", color: "#8aab8c" }}>+ Add</Text>
        </TouchableOpacity>
      </ScrollView>

      {/* Empty state */}
      {zones.length === 0 && (
        <View style={{ flex: 1, alignItems: "center", justifyContent: "center", padding: 32, gap: 16 }}>
          <View style={{ width: 72, height: 72, borderRadius: 36, backgroundColor: "#e4ede5",
            alignItems: "center", justifyContent: "center" }}>
            <Text style={{ fontSize: 30 }}>🗺️</Text>
          </View>
          <Text style={{ fontSize: 20, fontFamily: "DMSans_700Bold", color: colors.forest }}>Map your garden</Text>
          <Text style={{ fontSize: 14, fontFamily: "DMSans_400Regular", color: colors.sage, textAlign: "center", lineHeight: 21 }}>
            Create zones to organise your plants by area — backyard, patio, indoors and more.
          </Text>
          <TouchableOpacity onPress={() => setShowWizard(true)}
            style={[styles.primaryBtn, { backgroundColor: "#c4622d", paddingHorizontal: 28 }]}>
            <Text style={styles.primaryBtnText}>+ Add Zone</Text>
          </TouchableOpacity>
        </View>
      )}

      {/* Active zone canvas */}
      {activeZone && (
        <View style={{ flex: 1 }}>
          {activeZone.canvasType === "none" ? (
            <AssignedList zone={activeZone} allPlants={allPlants as Plant[]} />
          ) : (
            <ZoneCanvas
              key={activeZone.id}
              zone={activeZone}
              allPlants={allPlants as Plant[]}
              onSaveSketch={handleSaveSketch}
              onSavePhotoUrl={handleSavePhoto}
              onPlace={handlePlace}
              onMove={handleMove}
              onRemove={handleRemove}
            />
          )}
        </View>
      )}

      {showWizard && (
        <ZoneWizard onComplete={handleWizardComplete} onCancel={() => setShowWizard(false)} />
      )}

      {menuZone && (
        <ZoneMenuSheet
          zone={menuZone}
          onClose={() => setMenuZoneId(null)}
          onRename={name => updateZone({ zoneId: menuZone.id, data: { name } })}
          onChangeType={canvas_type => updateZone({ zoneId: menuZone.id, data: { canvas_type } })}
          onChangeFacing={facing_direction => updateZone({ zoneId: menuZone.id, data: { facing_direction } })}
          onDelete={() => handleDelete(menuZone)}
        />
      )}
    </View>
  );
}

// ── Styles ─────────────────────────────────────────────────────────────────────

const styles = StyleSheet.create({
  overlay: {
    flex: 1,
    backgroundColor: "rgba(0,0,0,0.4)",
    justifyContent: "flex-end",
  },
  sheet: {
    borderTopLeftRadius: 24,
    borderTopRightRadius: 24,
    padding: 20,
    paddingBottom: 36,
    maxHeight: "88%",
  },
  sheetHandle: {
    width: 36, height: 4,
    borderRadius: 2,
    backgroundColor: "#e0d8cc",
    alignSelf: "center",
    marginBottom: 16,
  },
  sheetTitle: {
    fontSize: 20,
    fontFamily: "DMSans_700Bold",
    marginBottom: 4,
  },
  sheetSub: {
    fontSize: 13,
    fontFamily: "DMSans_400Regular",
    marginBottom: 16,
    lineHeight: 19,
  },
  input: {
    borderWidth: 1,
    borderRadius: 14,
    paddingHorizontal: 16,
    paddingVertical: 12,
    fontSize: 14,
    fontFamily: "DMSans_400Regular",
    marginBottom: 14,
    backgroundColor: "#f5f0e8",
  },
  chip: {
    paddingHorizontal: 14,
    paddingVertical: 7,
    borderRadius: 20,
    borderWidth: 1,
    backgroundColor: "#faf6ef",
  },
  primaryBtn: {
    paddingVertical: 14,
    borderRadius: 20,
    alignItems: "center",
  },
  primaryBtnText: {
    fontSize: 15,
    fontFamily: "DMSans_600SemiBold",
    color: "#fff",
  },
  canvasTypeCard: {
    flexDirection: "row",
    alignItems: "center",
    gap: 12,
    padding: 14,
    borderRadius: 14,
  },
});
