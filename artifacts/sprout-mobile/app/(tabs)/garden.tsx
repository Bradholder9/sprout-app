import {
  useListPlants,
  useListTasks,
  useDeletePlant,
  useGetMe,
  useGetShoppingList,
  useToggleShoppingItem,
  getListPlantsQueryKey,
  getListTasksQueryKey,
  getGetShoppingListQueryKey,
} from "@workspace/api-client-react";
import GardenMapScreen from "@/components/GardenMap";
import type { Plant, Task } from "@workspace/api-client-react";
import { Feather } from "@expo/vector-icons";
import { Image } from "expo-image";
import { router } from "expo-router";
import React, { useState } from "react";
import {
  ActivityIndicator,
  Alert,
  Platform,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  View,
} from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { useQueryClient } from "@tanstack/react-query";

import { useColors } from "@/hooks/useColors";

// ── Types ──────────────────────────────────────────────────────────────────────

const GARDEN_TABS = ["Map", "List", "Calendar", "Shopping"] as const;
type GardenTab = (typeof GARDEN_TABS)[number];
const PLANT_FILTERS = ["All", "Indoor", "Outdoor", "Needs attention"] as const;
type PlantFilter = (typeof PLANT_FILTERS)[number];

interface ClimateProfile {
  zone?: string;
  lastFrost?: string | null;
  lastFrostSafe?: string | null;
  firstFrost?: string | null;
  growingSeasonDays?: number;
  frostFree?: boolean;
}

// ── Helpers ────────────────────────────────────────────────────────────────────

function todayStr() {
  return new Date().toISOString().split("T")[0];
}

function fmtDate(d: Date, opts: Intl.DateTimeFormatOptions) {
  return d.toLocaleDateString("en-US", opts);
}

function addDays(d: Date, n: number): Date {
  const r = new Date(d);
  r.setDate(r.getDate() + n);
  return r;
}

function getWeekBounds(offset = 0) {
  const today = new Date();
  const dow = today.getDay();
  const monday = new Date(today);
  monday.setDate(today.getDate() - (dow === 0 ? 6 : dow - 1) + offset * 7);
  monday.setHours(0, 0, 0, 0);
  const sunday = addDays(monday, 6);
  return { start: monday, end: sunday };
}

function dateKey(d: Date) {
  return d.toISOString().split("T")[0];
}

function diffDays(a: Date, b: Date) {
  return Math.round((a.getTime() - b.getTime()) / 86400000);
}

function taskEmoji(type: string) {
  if (type === "watering") return "💧";
  if (type === "fertilizing") return "🌿";
  if (type === "pruning") return "✂️";
  return "🌱";
}

function formatMMDD(mmdd: string | null | undefined): string | null {
  if (!mmdd) return null;
  const m = mmdd.match(/^(\d{1,2})-(\d{2})$/);
  if (!m) return mmdd;
  const d = new Date(new Date().getFullYear(), parseInt(m[1]) - 1, parseInt(m[2]));
  return fmtDate(d, { month: "short", day: "numeric" });
}

function buildWateringSummary(rows: { name: string; days: Set<string> }[]): string {
  if (rows.length === 0) return "";
  const dayLabel = (s: Set<string>) =>
    Array.from(s).sort().map(d =>
      new Date(d + "T12:00:00").toLocaleDateString("en-US", { weekday: "short" }).slice(0, 3)
    ).join(", ");
  if (rows.length === 1) return `${rows[0].name}: ${dayLabel(rows[0].days)}`;
  const first = dayLabel(rows[0].days);
  const same = rows.filter(r => dayLabel(r.days) === first);
  const diff = rows.filter(r => dayLabel(r.days) !== first);
  if (same.length >= rows.length - 1) {
    const base = `Most plants: ${first}`;
    return diff.length > 0 ? base + ` · ${diff.map(r => `${r.name}: ${dayLabel(r.days)}`).join(" · ")}` : base;
  }
  return rows.map(r => `${r.name}: ${dayLabel(r.days)}`).join(" · ");
}

// ── Shared UI pieces ───────────────────────────────────────────────────────────

function SectionLabel({ children, colors }: { children: string; colors: ReturnType<typeof useColors> }) {
  return (
    <Text style={{ fontSize: 10, fontFamily: "DMSans_600SemiBold", color: colors.sage, textTransform: "uppercase", letterSpacing: 0.8, marginBottom: 6 }}>
      {children}
    </Text>
  );
}

// ── List tab ───────────────────────────────────────────────────────────────────

function PlantCard({ plant, onDelete }: { plant: Plant; onDelete: (id: number) => void }) {
  const colors = useColors();
  const [confirmDelete, setConfirmDelete] = useState(false);

  if (confirmDelete) {
    return (
      <View style={[styles.gridCard, { backgroundColor: colors.card, borderColor: colors.border, justifyContent: "center", alignItems: "center", gap: 10, padding: 14 }]}>
        <Text style={[styles.cardName, { color: colors.forest, textAlign: "center", fontSize: 12 }]} numberOfLines={2}>
          Remove {plant.nickname ?? plant.commonName}?
        </Text>
        <Text style={{ fontSize: 10, color: colors.mutedForeground, textAlign: "center", fontFamily: "DMSans_400Regular" }}>
          Deletes all tasks and schedule data.
        </Text>
        <View style={{ flexDirection: "row", gap: 6, width: "100%" }}>
          <Pressable
            style={[styles.confirmBtn, { borderWidth: 1, borderColor: colors.border, flex: 1 }]}
            onPress={() => setConfirmDelete(false)}
          >
            <Text style={{ fontSize: 12, fontFamily: "DMSans_400Regular", color: colors.sage }}>Cancel</Text>
          </Pressable>
          <Pressable
            style={[styles.confirmBtn, { backgroundColor: "#c4622d", flex: 1 }]}
            onPress={() => { setConfirmDelete(false); onDelete(plant.id); }}
          >
            <Text style={{ fontSize: 12, fontFamily: "DMSans_400Regular", color: "#f4ede0" }}>Delete</Text>
          </Pressable>
        </View>
      </View>
    );
  }

  return (
    <Pressable
      style={({ pressed }) => [styles.gridCard, { backgroundColor: colors.card, borderColor: colors.border, opacity: pressed ? 0.88 : 1 }]}
      onPress={() => router.push(`/plant/${plant.id}`)}
    >
      <View style={{ position: "relative" }}>
        {plant.displayPhotoUrl ? (
          <Image source={{ uri: plant.displayPhotoUrl }} style={styles.gridPhoto} contentFit="cover" />
        ) : (
          <View style={[styles.gridPhoto, { backgroundColor: colors.sageLight, alignItems: "center", justifyContent: "center" }]}>
            <Feather name="feather" size={28} color={colors.sage} />
          </View>
        )}
        {plant.locationType ? (
          <View style={[styles.locationBadge, { backgroundColor: colors.forest }]}>
            <Text style={{ fontSize: 9, fontFamily: "DMSans_500Medium", color: "#f4ede0", textTransform: "capitalize" }}>
              {plant.locationType}
            </Text>
          </View>
        ) : null}
        <Pressable
          style={styles.deleteIcon}
          onPress={() => setConfirmDelete(true)}
          hitSlop={8}
        >
          <Feather name="trash-2" size={12} color="#c4622d" />
        </Pressable>
      </View>
      <View style={{ padding: 10 }}>
        <Text style={[styles.cardName, { color: colors.forest }]} numberOfLines={1}>
          {plant.nickname ?? plant.commonName}
        </Text>
        {plant.scientificName ? (
          <Text style={[styles.cardSci, { color: colors.mutedForeground }]} numberOfLines={1}>
            {plant.scientificName}
          </Text>
        ) : null}
        {plant.nextTask ? (
          <View style={{ flexDirection: "row", alignItems: "center", gap: 4, marginTop: 6 }}>
            <Text style={{ fontSize: 11 }}>{taskEmoji(plant.nextTask.taskType)}</Text>
            <Text style={{ fontSize: 10, color: colors.sage, fontFamily: "DMSans_400Regular", flexShrink: 1 }} numberOfLines={1}>
              {plant.nextTask.taskTitle}
            </Text>
          </View>
        ) : null}
      </View>
    </Pressable>
  );
}

function AddPlantCard() {
  const colors = useColors();
  return (
    <Pressable
      style={({ pressed }) => [styles.gridCard, { borderStyle: "dashed", borderColor: colors.sage, backgroundColor: colors.cream, opacity: pressed ? 0.7 : 1, alignItems: "center", justifyContent: "center", minHeight: 185 }]}
      onPress={() => router.push("/add-plant")}
    >
      <Text style={{ fontSize: 28, color: colors.sage, fontFamily: "DMSans_700Bold" }}>+</Text>
      <Text style={{ fontSize: 13, color: colors.sage, fontFamily: "DMSans_400Regular", marginTop: 4 }}>Add a plant</Text>
    </Pressable>
  );
}

function ListTab() {
  const colors = useColors();
  const qc = useQueryClient();
  const [filter, setFilter] = useState<PlantFilter>("All");
  const [refreshing, setRefreshing] = useState(false);

  const params = (() => {
    if (filter === "Indoor") return { locationType: "indoor" };
    if (filter === "Outdoor") return { locationType: "outdoor" };
    if (filter === "Needs attention") return { needsAttention: true };
    return {};
  })();
  const { data: plants, isLoading } = useListPlants(params, {
    query: { queryKey: getListPlantsQueryKey(params) },
  });
  const { mutate: deletePlant } = useDeletePlant();

  const handleDelete = (plantId: number) => {
    deletePlant({ plantId }, {
      onSuccess: () => {
        qc.invalidateQueries({ queryKey: getListPlantsQueryKey({}) });
        qc.invalidateQueries({ queryKey: getListPlantsQueryKey(params) });
      },
    });
  };

  const rows: (Plant | "add")[] = [...(plants ?? []), "add"];
  const pairs: (Plant | "add")[][] = [];
  for (let i = 0; i < rows.length; i += 2) pairs.push(rows.slice(i, i + 2));

  return (
    <ScrollView
      showsVerticalScrollIndicator={false}
      contentContainerStyle={{ paddingBottom: 120 }}
    >
      {/* Filter chips */}
      <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ paddingHorizontal: 16, paddingVertical: 12, gap: 8 }}>
        {PLANT_FILTERS.map(f => (
          <Pressable
            key={f}
            onPress={() => setFilter(f)}
            style={[styles.filterChip, filter === f ? { backgroundColor: colors.forest } : { borderWidth: 1, borderColor: colors.border }]}
          >
            <Text style={{ fontSize: 13, fontFamily: "DMSans_400Regular", color: filter === f ? "#f4ede0" : colors.sage }}>
              {f}
            </Text>
          </Pressable>
        ))}
      </ScrollView>

      {isLoading ? (
        <ActivityIndicator color={colors.sage} style={{ marginTop: 40 }} />
      ) : (
        <View style={{ paddingHorizontal: 16, gap: 10 }}>
          {pairs.map((pair, i) => (
            <View key={i} style={{ flexDirection: "row", gap: 10 }}>
              {pair.map((item, j) =>
                item === "add"
                  ? <View key="add" style={{ flex: 1 }}><AddPlantCard /></View>
                  : <View key={item.id} style={{ flex: 1 }}><PlantCard plant={item} onDelete={handleDelete} /></View>
              )}
              {pair.length === 1 && <View style={{ flex: 1 }} />}
            </View>
          ))}
          {(!plants || plants.length === 0) && (
            <Text style={{ fontSize: 13, color: colors.sage, fontFamily: "DMSans_400Regular", textAlign: "center", paddingTop: 8 }}>
              No plants yet — add one above to get started.
            </Text>
          )}
        </View>
      )}
    </ScrollView>
  );
}

// ── Calendar tab — week view ───────────────────────────────────────────────────

function NextUpRow({ emoji, label, task, colors }: {
  emoji: string;
  label: string;
  task?: { plantName?: string | null; taskTitle: string; dueDate: string } | null;
  colors: ReturnType<typeof useColors>;
}) {
  return (
    <View style={[styles.card, { backgroundColor: "#faf6ef", borderColor: "#e0d8cc" }]}>
      <Text style={{ fontSize: 10, fontFamily: "DMSans_600SemiBold", color: colors.sage, textTransform: "uppercase", letterSpacing: 0.7, marginBottom: 4 }}>
        {emoji} {label} — nothing this week
      </Text>
      {task ? (
        <Text style={{ fontSize: 12, fontFamily: "DMSans_400Regular", color: colors.forest }}>
          Next: {task.plantName ? `${task.plantName} · ` : ""}{task.taskTitle} · {new Date(task.dueDate + "T12:00:00").toLocaleDateString("en-US", { month: "short", day: "numeric" })}
        </Text>
      ) : (
        <Text style={{ fontSize: 11, fontFamily: "DMSans_400Regular", color: colors.sage, fontStyle: "italic" }}>
          Nothing scheduled — schedule will update as the season progresses
        </Text>
      )}
    </View>
  );
}

function WateringGrid({ rows, days, colors }: {
  rows: { name: string; days: Set<string> }[];
  days: Date[];
  colors: ReturnType<typeof useColors>;
}) {
  const today = todayStr();
  return (
    <View style={{ borderRadius: 12, borderWidth: 1, borderColor: colors.border, overflow: "hidden", marginTop: 10 }}>
      {/* Header row */}
      <View style={{ flexDirection: "row", borderBottomWidth: 1, borderBottomColor: colors.border }}>
        <View style={{ flex: 2, padding: 8 }} />
        {days.map(d => {
          const ds = dateKey(d);
          return (
            <View key={ds} style={[{ flex: 1, alignItems: "center", paddingVertical: 8 }, ds === today ? { backgroundColor: "#ddf0f7" } : {}]}>
              <Text style={{ fontSize: 9, fontFamily: "DMSans_500Medium", color: colors.sage, textTransform: "uppercase" }}>
                {d.toLocaleDateString("en-US", { weekday: "short" }).slice(0, 2)}
              </Text>
            </View>
          );
        })}
      </View>
      {rows.map((row, i) => (
        <View key={i} style={[{ flexDirection: "row" }, i < rows.length - 1 ? { borderBottomWidth: 1, borderBottomColor: colors.border } : {}]}>
          <View style={{ flex: 2, paddingHorizontal: 10, paddingVertical: 8, justifyContent: "center" }}>
            <Text style={{ fontSize: 11, color: colors.sage, fontFamily: "DMSans_400Regular" }} numberOfLines={1}>{row.name}</Text>
          </View>
          {days.map(d => {
            const ds = dateKey(d);
            return (
              <View key={ds} style={[{ flex: 1, alignItems: "center", paddingVertical: 8 }, ds === today ? { backgroundColor: "#ddf0f7" } : {}]}>
                {row.days.has(ds) ? <Text style={{ fontSize: 12 }}>💧</Text> : null}
              </View>
            );
          })}
        </View>
      ))}
    </View>
  );
}

function ThisWeekView({ colors }: { colors: ReturnType<typeof useColors> }) {
  const today = new Date();
  const todayISO = todayStr();
  const { start: weekStart, end: weekEnd } = getWeekBounds(0);
  const { start: nextStart, end: nextEnd } = getWeekBounds(1);

  const weekStartStr = dateKey(weekStart);
  const weekEndStr = dateKey(weekEnd);
  const nextStartStr = dateKey(nextStart);
  const nextEndStr = dateKey(nextEnd);
  const farOutStr = dateKey(addDays(today, 90));

  const [showNext, setShowNext] = useState(false);
  const [showWaterGrid, setShowWaterGrid] = useState(false);
  const [showNextWaterGrid, setShowNextWaterGrid] = useState(false);

  const { data: weekTasks = [] } = useListTasks(
    { dateFrom: weekStartStr, dateTo: weekEndStr, limit: 200 },
    { query: { queryKey: getListTasksQueryKey({ dateFrom: weekStartStr, dateTo: weekEndStr, limit: 200 }) } }
  );
  const { data: nextTasks = [] } = useListTasks(
    { dateFrom: nextStartStr, dateTo: nextEndStr, limit: 100 },
    { query: { queryKey: getListTasksQueryKey({ dateFrom: nextStartStr, dateTo: nextEndStr, limit: 100 }), enabled: showNext } }
  );
  const { data: futureTasks = [] } = useListTasks(
    { dateFrom: weekEndStr, dateTo: farOutStr, limit: 40 },
    { query: { queryKey: getListTasksQueryKey({ dateFrom: weekEndStr, dateTo: farOutStr, limit: 40 }) } }
  );
  const { data: me } = useGetMe();

  const weekDays = Array.from({ length: 7 }, (_, i) => addDays(weekStart, i));
  const nextWeekDays = Array.from({ length: 7 }, (_, i) => addDays(nextStart, i));

  const wateringTasks = weekTasks.filter(t => t.taskType === "watering");
  const feedingTasks = weekTasks.filter(t => t.taskType === "fertilizing");
  const pruningTasks = weekTasks.filter(t => t.taskType === "pruning");
  const milestoneTasks = weekTasks.filter(t => t.isMilestone === 1);
  const seasonalTasks = weekTasks.filter(
    t => t.taskType !== "watering" && t.taskType !== "fertilizing" && t.taskType !== "pruning" && !t.isMilestone
  );

  const nextUpFeeding = futureTasks.find(t => t.taskType === "fertilizing" && t.dueDate > weekEndStr) ?? null;
  const nextUpPruning = futureTasks.find(t => t.taskType === "pruning" && t.dueDate > weekEndStr) ?? null;
  const nextWaterTasks = nextTasks.filter(t => t.taskType === "watering");
  const nextUpFeedingNext = futureTasks.find(t => t.taskType === "fertilizing" && t.dueDate > nextEndStr) ?? null;
  const nextUpPruningNext = futureTasks.find(t => t.taskType === "pruning" && t.dueDate > nextEndStr) ?? null;

  function buildWateringGrid(tasks: Task[]) {
    const byPlant: Record<number, { name: string; days: Set<string> }> = {};
    tasks.forEach(t => {
      if (!t.plantId) return;
      if (!byPlant[t.plantId]) byPlant[t.plantId] = { name: t.plantName ?? "Plant", days: new Set() };
      byPlant[t.plantId].days.add(t.dueDate);
    });
    return Object.values(byPlant);
  }

  const wateringRows = buildWateringGrid(wateringTasks);
  const nextWateringRows = buildWateringGrid(nextWaterTasks);
  const cp = me?.climateProfile as ClimateProfile | undefined;

  function seasonalIcon(type: string) {
    const m: Record<string, string> = { protect: "🛡️", plant: "🌱", inspect: "🔍", harvest: "🌾", photo: "📸" };
    return m[type] ?? "📅";
  }

  return (
    <ScrollView showsVerticalScrollIndicator={false} contentContainerStyle={{ paddingHorizontal: 16, paddingTop: 16, paddingBottom: 120, gap: 24 }}>

      {/* Week header */}
      <Text style={{ fontSize: 18, fontFamily: "DMSans_600SemiBold", color: colors.forest }}>
        {fmtDate(weekStart, { month: "short", day: "numeric" })} – {fmtDate(weekEnd, { month: "short", day: "numeric" })}
      </Text>

      {/* Watering */}
      <View style={{ gap: 6 }}>
        <View style={{ flexDirection: "row", alignItems: "center", justifyContent: "space-between" }}>
          <View style={{ flexDirection: "row", alignItems: "center", gap: 6 }}>
            <Text style={{ fontSize: 15 }}>💧</Text>
            <Text style={{ fontSize: 10, fontFamily: "DMSans_600SemiBold", color: colors.sage, textTransform: "uppercase", letterSpacing: 0.8 }}>Watering</Text>
          </View>
          <Text style={{ fontSize: 10, color: colors.sage, fontFamily: "DMSans_400Regular" }}>
            {wateringRows.length} plant{wateringRows.length !== 1 ? "s" : ""} this week
          </Text>
        </View>
        {wateringRows.length > 0 ? (
          <>
            <Text style={{ fontSize: 12, color: colors.sage, fontFamily: "DMSans_400Regular", lineHeight: 18 }}>
              {buildWateringSummary(wateringRows)}
            </Text>
            <Text style={{ fontSize: 11, color: colors.sage, fontFamily: "DMSans_400Regular", fontStyle: "italic" }}>
              Check soil first — skip if still moist 5 cm down.
            </Text>
            <Pressable onPress={() => setShowWaterGrid(v => !v)}>
              <Text style={{ fontSize: 12, color: colors.sage, fontFamily: "DMSans_400Regular", marginTop: 4 }}>
                {showWaterGrid ? "Hide schedule ↑" : "Show watering schedule →"}
              </Text>
            </Pressable>
            {showWaterGrid && <WateringGrid rows={wateringRows} days={weekDays} colors={colors} />}
          </>
        ) : (
          <Text style={{ fontSize: 12, color: colors.sage, fontFamily: "DMSans_400Regular", fontStyle: "italic" }}>
            No watering scheduled this week.
          </Text>
        )}
      </View>

      {/* Milestones */}
      {milestoneTasks.length > 0 && (
        <View style={{ gap: 6 }}>
          <View style={{ flexDirection: "row", alignItems: "center", gap: 6 }}>
            <Text style={{ fontSize: 15 }}>🌱</Text>
            <Text style={{ fontSize: 10, fontFamily: "DMSans_600SemiBold", color: colors.sage, textTransform: "uppercase", letterSpacing: 0.8 }}>This week in your garden</Text>
          </View>
          {milestoneTasks.map((t, i) => (
            <View key={i} style={[{ flexDirection: "row", alignItems: "flex-start", gap: 10, paddingVertical: 8 }, i < milestoneTasks.length - 1 ? { borderBottomWidth: 1, borderBottomColor: colors.border } : {}]}>
              <Text style={{ fontSize: 18 }}>🌿</Text>
              <Text style={{ flex: 1, fontSize: 13, color: colors.forest, fontFamily: "DMSans_400Regular", lineHeight: 19 }}>
                {t.weekSummaryText ?? t.taskTitle}
              </Text>
              <Text style={{ fontSize: 10, color: colors.sage, fontFamily: "DMSans_400Regular", marginTop: 2 }}>
                {t.dueDate === todayISO ? "Today" : fmtDate(new Date(t.dueDate + "T12:00:00"), { month: "short", day: "numeric" })}
              </Text>
            </View>
          ))}
        </View>
      )}

      {/* Feeding */}
      {feedingTasks.length > 0 ? (
        <View style={{ gap: 8 }}>
          <View style={{ flexDirection: "row", alignItems: "center", justifyContent: "space-between" }}>
            <View style={{ flexDirection: "row", alignItems: "center", gap: 6 }}>
              <Text style={{ fontSize: 15 }}>🌿</Text>
              <Text style={{ fontSize: 10, fontFamily: "DMSans_600SemiBold", color: colors.sage, textTransform: "uppercase", letterSpacing: 0.8 }}>Feeding</Text>
            </View>
            <Text style={{ fontSize: 10, color: colors.sage, fontFamily: "DMSans_400Regular" }}>
              {feedingTasks.length} plant{feedingTasks.length !== 1 ? "s" : ""} this week
            </Text>
          </View>
          {feedingTasks.map((t, i) => (
            <View key={i} style={[styles.card, { borderColor: "#e0d8cc", backgroundColor: "#fff" }]}>
              <View style={{ flexDirection: "row", alignItems: "center", justifyContent: "space-between", marginBottom: 2 }}>
                <Text style={{ fontSize: 13, fontFamily: "DMSans_600SemiBold", color: colors.forest, flex: 1 }} numberOfLines={1}>{t.plantName}</Text>
                <Text style={{ fontSize: 11, color: colors.sage, fontFamily: "DMSans_400Regular" }}>
                  {fmtDate(new Date(t.dueDate + "T12:00:00"), { weekday: "long" })}
                </Text>
              </View>
              <View style={{ flexDirection: "row", alignItems: "center", justifyContent: "space-between" }}>
                <Text style={{ fontSize: 13, fontFamily: "DMSans_500Medium", color: colors.forest }} numberOfLines={1}>{t.taskTitle}</Text>
                {t.npkNote ? (
                  <View style={{ backgroundColor: "#fdf2dc", borderRadius: 20, paddingHorizontal: 8, paddingVertical: 2 }}>
                    <Text style={{ fontSize: 9, fontFamily: "DMSans_600SemiBold", color: "#c97d1a" }}>
                      {t.npkNote.replace(/NPK:\s?/, "")}
                    </Text>
                  </View>
                ) : null}
              </View>
              {t.taskDetail ? (
                <Text style={{ fontSize: 11, color: colors.sage, fontFamily: "DMSans_400Regular", marginTop: 4, lineHeight: 16 }} numberOfLines={2}>{t.taskDetail}</Text>
              ) : null}
            </View>
          ))}
        </View>
      ) : (
        <NextUpRow emoji="🌿" label="Feeding" task={nextUpFeeding} colors={colors} />
      )}

      {/* Pruning */}
      {pruningTasks.length > 0 ? (
        <View style={{ gap: 8 }}>
          <View style={{ flexDirection: "row", alignItems: "center", justifyContent: "space-between" }}>
            <View style={{ flexDirection: "row", alignItems: "center", gap: 6 }}>
              <Text style={{ fontSize: 15 }}>✂️</Text>
              <Text style={{ fontSize: 10, fontFamily: "DMSans_600SemiBold", color: colors.sage, textTransform: "uppercase", letterSpacing: 0.8 }}>Pruning & care</Text>
            </View>
            <Text style={{ fontSize: 10, color: colors.sage, fontFamily: "DMSans_400Regular" }}>
              {pruningTasks.length} plant{pruningTasks.length !== 1 ? "s" : ""} this week
            </Text>
          </View>
          {pruningTasks.map((t, i) => (
            <View key={i} style={[styles.card, { borderColor: "#e0d8cc", backgroundColor: "#fff" }]}>
              <View style={{ flexDirection: "row", alignItems: "center", justifyContent: "space-between", marginBottom: 2 }}>
                <Text style={{ fontSize: 13, fontFamily: "DMSans_600SemiBold", color: colors.forest }} numberOfLines={1}>{t.plantName}</Text>
                <Text style={{ fontSize: 10, color: colors.sage, fontFamily: "DMSans_400Regular" }}>
                  {fmtDate(new Date(t.dueDate + "T12:00:00"), { weekday: "short", day: "numeric" })}
                </Text>
              </View>
              <Text style={{ fontSize: 13, fontFamily: "DMSans_500Medium", color: colors.forest }}>{t.taskTitle}</Text>
              {t.taskDetail ? (
                <Text style={{ fontSize: 11, color: colors.sage, fontFamily: "DMSans_400Regular", marginTop: 4 }} numberOfLines={2}>{t.taskDetail}</Text>
              ) : null}
            </View>
          ))}
        </View>
      ) : (
        <NextUpRow emoji="✂️" label="Pruning & care" task={nextUpPruning} colors={colors} />
      )}

      {/* Seasonal tasks */}
      {seasonalTasks.length > 0 && (
        <View style={{ gap: 6 }}>
          <View style={{ flexDirection: "row", alignItems: "center", gap: 6 }}>
            <Text style={{ fontSize: 15 }}>📅</Text>
            <Text style={{ fontSize: 10, fontFamily: "DMSans_600SemiBold", color: colors.sage, textTransform: "uppercase", letterSpacing: 0.8 }}>Seasonal tasks</Text>
          </View>
          {seasonalTasks.map((t, i) => (
            <View key={i} style={[{ flexDirection: "row", alignItems: "center", gap: 10, paddingVertical: 8 }, i < seasonalTasks.length - 1 ? { borderBottomWidth: 1, borderBottomColor: colors.border } : {}]}>
              <Text style={{ fontSize: 18 }}>{seasonalIcon(t.taskType)}</Text>
              <View style={{ flex: 1 }}>
                <Text style={{ fontSize: 13, color: colors.forest, fontFamily: "DMSans_400Regular" }}>{t.taskTitle}</Text>
                {t.plantName ? <Text style={{ fontSize: 11, color: colors.sage, fontFamily: "DMSans_400Regular", marginTop: 1 }}>{t.plantName}</Text> : null}
              </View>
              <Text style={{ fontSize: 10, color: colors.sage, fontFamily: "DMSans_400Regular" }}>
                {fmtDate(new Date(t.dueDate + "T12:00:00"), { weekday: "short", day: "numeric" })}
              </Text>
            </View>
          ))}
        </View>
      )}

      {/* Empty — season at a glance */}
      {weekTasks.length === 0 && cp && (
        <View style={[styles.card, { borderColor: colors.border }]}>
          <Text style={{ fontSize: 15, fontFamily: "DMSans_600SemiBold", color: colors.forest, marginBottom: 10 }}>
            Your growing season at a glance
          </Text>
          {formatMMDD(cp.lastFrostSafe ?? cp.lastFrost) ? (
            <View style={{ flexDirection: "row", justifyContent: "space-between", paddingVertical: 3 }}>
              <Text style={{ fontSize: 12, color: colors.sage, fontFamily: "DMSans_400Regular" }}>Safe to plant outdoors</Text>
              <Text style={{ fontSize: 12, color: colors.forest, fontFamily: "DMSans_500Medium" }}>{formatMMDD(cp.lastFrostSafe ?? cp.lastFrost)}</Text>
            </View>
          ) : null}
          {formatMMDD(cp.firstFrost) ? (
            <View style={{ flexDirection: "row", justifyContent: "space-between", paddingVertical: 3 }}>
              <Text style={{ fontSize: 12, color: colors.sage, fontFamily: "DMSans_400Regular" }}>First fall frost</Text>
              <Text style={{ fontSize: 12, color: colors.forest, fontFamily: "DMSans_500Medium" }}>{formatMMDD(cp.firstFrost)}</Text>
            </View>
          ) : null}
          {(cp.growingSeasonDays ?? 0) > 0 ? (
            <View style={{ flexDirection: "row", justifyContent: "space-between", paddingVertical: 3 }}>
              <Text style={{ fontSize: 12, color: colors.sage, fontFamily: "DMSans_400Regular" }}>Growing season</Text>
              <Text style={{ fontSize: 12, color: colors.forest, fontFamily: "DMSans_500Medium" }}>{cp.growingSeasonDays} days</Text>
            </View>
          ) : null}
          <Text style={{ fontSize: 11, color: colors.sage, fontFamily: "DMSans_400Regular", fontStyle: "italic", marginTop: 10 }}>
            Your plants are all caught up this week 🌱
          </Text>
        </View>
      )}

      {/* Show next week */}
      <View style={{ gap: 16 }}>
        <Pressable onPress={() => setShowNext(v => !v)}>
          <Text style={{ fontSize: 12, color: colors.sage, fontFamily: "DMSans_400Regular" }}>
            {showNext ? "Hide next week ↑" : "Show next week →"}
          </Text>
        </Pressable>
        {showNext && (
          <View style={{ gap: 16 }}>
            <Text style={{ fontSize: 11, fontFamily: "DMSans_600SemiBold", color: colors.sage, textTransform: "uppercase", letterSpacing: 0.7 }}>
              {fmtDate(nextStart, { month: "short", day: "numeric" })} – {fmtDate(nextEnd, { month: "short", day: "numeric" })}
            </Text>

            {/* Watering next week */}
            <View style={{ gap: 6 }}>
              <View style={{ flexDirection: "row", alignItems: "center", gap: 6 }}>
                <Text style={{ fontSize: 14 }}>💧</Text>
                <Text style={{ fontSize: 10, fontFamily: "DMSans_600SemiBold", color: colors.sage, textTransform: "uppercase", letterSpacing: 0.8 }}>Watering</Text>
                <Text style={{ fontSize: 10, color: colors.sage, fontFamily: "DMSans_400Regular" }}>· {nextWateringRows.length} plant{nextWateringRows.length !== 1 ? "s" : ""}</Text>
              </View>
              {nextWateringRows.length > 0 ? (
                <>
                  <Text style={{ fontSize: 12, color: colors.sage, fontFamily: "DMSans_400Regular" }}>
                    {buildWateringSummary(nextWateringRows)}
                  </Text>
                  <Pressable onPress={() => setShowNextWaterGrid(v => !v)}>
                    <Text style={{ fontSize: 12, color: colors.sage, fontFamily: "DMSans_400Regular", marginTop: 2 }}>
                      {showNextWaterGrid ? "Hide schedule ↑" : "Show watering schedule →"}
                    </Text>
                  </Pressable>
                  {showNextWaterGrid && <WateringGrid rows={nextWateringRows} days={nextWeekDays} colors={colors} />}
                </>
              ) : (
                <Text style={{ fontSize: 12, color: colors.sage, fontFamily: "DMSans_400Regular", fontStyle: "italic" }}>No watering next week.</Text>
              )}
            </View>

            {/* Other next-week tasks */}
            {nextTasks.filter(t => t.taskType !== "watering").length > 0 ? (
              <View style={{ gap: 6 }}>
                {nextTasks.filter(t => t.taskType !== "watering").slice(0, 8).map((t, i) => (
                  <View key={i} style={[styles.card, { borderColor: colors.border, flexDirection: "row", alignItems: "center", gap: 10 }]}>
                    <Text style={{ fontSize: 14 }}>{taskEmoji(t.taskType)}</Text>
                    <Text style={{ flex: 1, fontSize: 12, color: colors.forest, fontFamily: "DMSans_400Regular" }} numberOfLines={1}>
                      {t.plantName} — {t.taskTitle}
                    </Text>
                    <Text style={{ fontSize: 10, color: colors.sage, fontFamily: "DMSans_400Regular" }}>
                      {fmtDate(new Date(t.dueDate + "T12:00:00"), { weekday: "short", day: "numeric" })}
                    </Text>
                  </View>
                ))}
              </View>
            ) : (
              <View style={{ gap: 8 }}>
                <NextUpRow emoji="🌿" label="Feeding" task={nextUpFeedingNext} colors={colors} />
                <NextUpRow emoji="✂️" label="Pruning & care" task={nextUpPruningNext} colors={colors} />
              </View>
            )}
          </View>
        )}
      </View>
    </ScrollView>
  );
}

// ── Calendar tab — month view ──────────────────────────────────────────────────

function MonthView({ colors }: { colors: ReturnType<typeof useColors> }) {
  const { data: plants = [] } = useListPlants({}, { query: { queryKey: getListPlantsQueryKey({}) } });
  const today = todayStr();

  type Entry = { plantId: number; plantName: string; photo: string | null; taskTitle: string; taskType: string; dueDate: string };
  const entries: Entry[] = (plants as Plant[])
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

  const groups = entries.reduce<Record<string, Entry[]>>((acc, e) => {
    const key = e.dueDate === today ? "Today" : e.dueDate > today ? e.dueDate : "Overdue";
    if (!acc[key]) acc[key] = [];
    acc[key].push(e);
    return acc;
  }, {});

  if (entries.length === 0) {
    return (
      <View style={{ flex: 1, alignItems: "center", justifyContent: "center", paddingVertical: 60, gap: 12 }}>
        <View style={{ width: 56, height: 56, borderRadius: 28, backgroundColor: "#e4ede5", alignItems: "center", justifyContent: "center" }}>
          <Text style={{ fontSize: 26 }}>📅</Text>
        </View>
        <Text style={{ fontSize: 13, color: colors.sage, fontFamily: "DMSans_400Regular", textAlign: "center", paddingHorizontal: 40 }}>
          Add plants and generate care schedules to see upcoming tasks here.
        </Text>
      </View>
    );
  }

  return (
    <ScrollView showsVerticalScrollIndicator={false} contentContainerStyle={{ paddingHorizontal: 16, paddingTop: 12, paddingBottom: 120, gap: 16 }}>
      {Object.entries(groups).map(([date, tasks]) => (
        <View key={date} style={{ gap: 8 }}>
          <Text style={{ fontSize: 10, fontFamily: "DMSans_600SemiBold", color: colors.sage, textTransform: "uppercase", letterSpacing: 0.8 }}>
            {date === "Today" ? "Today" : date === "Overdue" ? "⚠ Overdue" : fmtDate(new Date(date + "T12:00:00"), { weekday: "short", day: "numeric", month: "short" })}
          </Text>
          {tasks.map((t, i) => (
            <Pressable
              key={i}
              style={({ pressed }) => [styles.card, { borderColor: "#e0d8cc", backgroundColor: "#fff", flexDirection: "row", alignItems: "center", gap: 10, opacity: pressed ? 0.8 : 1 }]}
              onPress={() => router.push(`/plant/${t.plantId}`)}
            >
              <View style={{ width: 36, height: 36, borderRadius: 8, overflow: "hidden", backgroundColor: "#e4ede5", alignItems: "center", justifyContent: "center" }}>
                {t.photo ? <Image source={{ uri: t.photo }} style={{ width: 36, height: 36 }} contentFit="cover" /> : <Text style={{ fontSize: 18 }}>🌿</Text>}
              </View>
              <View style={{ flex: 1 }}>
                <Text style={{ fontSize: 13, fontFamily: "DMSans_600SemiBold", color: colors.forest }} numberOfLines={1}>{t.plantName}</Text>
                <View style={{ flexDirection: "row", alignItems: "center", gap: 4 }}>
                  <Text style={{ fontSize: 11 }}>{taskEmoji(t.taskType)}</Text>
                  <Text style={{ fontSize: 11, color: colors.sage, fontFamily: "DMSans_400Regular" }} numberOfLines={1}>{t.taskTitle}</Text>
                </View>
              </View>
            </Pressable>
          ))}
        </View>
      ))}
    </ScrollView>
  );
}

// ── Calendar outer (week/month toggle) ────────────────────────────────────────

function CalendarTab({ colors }: { colors: ReturnType<typeof useColors> }) {
  const [calView, setCalView] = useState<"week" | "month">("week");
  return (
    <View style={{ flex: 1 }}>
      <View style={{ flexDirection: "row", gap: 8, paddingHorizontal: 16, paddingTop: 12, paddingBottom: 4 }}>
        {(["week", "month"] as const).map(v => (
          <Pressable
            key={v}
            onPress={() => setCalView(v)}
            style={[styles.filterChip, calView === v ? { backgroundColor: colors.forest } : { borderWidth: 1, borderColor: colors.border }]}
          >
            <Text style={{ fontSize: 13, fontFamily: "DMSans_400Regular", color: calView === v ? "#f4ede0" : colors.sage }}>
              {v === "week" ? "This week" : "Month"}
            </Text>
          </Pressable>
        ))}
      </View>
      {calView === "week" ? <ThisWeekView colors={colors} /> : <MonthView colors={colors} />}
    </View>
  );
}

// ── Map tab ────────────────────────────────────────────────────────────────────

function MapTab() {
  return <GardenMapScreen />;
}

// ── Shopping tab ───────────────────────────────────────────────────────────────

interface ShoppingPlantRef {
  plant_id: number;
  plant_name: string;
  use_for?: string;
  frequency?: string | null;
  amount_per_plant?: string | null;
}

interface ShoppingItemData {
  id: string;
  category: string;
  product_type: string;
  npk: string | null;
  urgency: "now" | "soon" | "later";
  season: string;
  application_method: string | null;
  rationale: string | null;
  organic_alternatives: string[];
  data_source: string;
  plants: ShoppingPlantRef[];
  checked: boolean;
}

interface ShoppingListData {
  current_season: string;
  next_season: string;
  sections: {
    buy_now?: ShoppingItemData[];
    buy_soon?: ShoppingItemData[];
    plan_ahead?: ShoppingItemData[];
  };
  total_items: number;
  generated_at: string;
}

const URGENCY_CONFIG = {
  now:   { label: "Buy Now",     color: "#c4622d", bg: "#fdf0e8", border: "#f0c0a0" },
  soon:  { label: "Buy Soon",    color: "#8a5e1a", bg: "#fef9ec", border: "#f0dca0" },
  later: { label: "Plan Ahead",  color: "#1a3a2a", bg: "#e8f0e8", border: "#c0d8c0" },
};

function ShoppingItemCard({
  item, onToggle,
}: {
  item: ShoppingItemData;
  onToggle: (id: string, checked: boolean) => void;
}) {
  const colors = useColors();
  const [expanded, setExpanded] = useState(false);

  return (
    <View style={{
      borderRadius: 16,
      borderWidth: 1,
      borderColor: "#e2ddd6",
      backgroundColor: "#fafaf7",
      opacity: item.checked ? 0.55 : 1,
      overflow: "hidden",
      marginBottom: 8,
    }}>
      <View style={{ flexDirection: "row", alignItems: "flex-start", gap: 12, padding: 14 }}>
        {/* Checkbox */}
        <Pressable
          onPress={() => onToggle(item.id, !item.checked)}
          style={{
            width: 22, height: 22, borderRadius: 11,
            borderWidth: 2,
            borderColor: item.checked ? "#8aab8c" : "#c4d4c4",
            backgroundColor: item.checked ? "#8aab8c" : "transparent",
            alignItems: "center", justifyContent: "center",
            marginTop: 1, flexShrink: 0,
          }}
        >
          {item.checked && <Text style={{ color: "#fff", fontSize: 11, fontFamily: "DMSans_700Bold" }}>✓</Text>}
        </Pressable>

        {/* Content */}
        <View style={{ flex: 1 }}>
          <View style={{ flexDirection: "row", alignItems: "flex-start", justifyContent: "space-between", gap: 8 }}>
            <View style={{ flex: 1 }}>
              <Text style={{
                fontSize: 14, fontFamily: "DMSans_600SemiBold",
                color: item.checked ? colors.sage : colors.forest,
                textDecorationLine: item.checked ? "line-through" : "none",
              }} numberOfLines={2}>
                {item.product_type}
              </Text>
              {item.npk && (
                <View style={{ alignSelf: "flex-start", marginTop: 4, paddingHorizontal: 8, paddingVertical: 2,
                  borderRadius: 12, backgroundColor: "#f5e6c0" }}>
                  <Text style={{ fontSize: 10, fontFamily: "DMSans_600SemiBold", color: "#8a5e1a" }}>
                    NPK {item.npk}
                  </Text>
                </View>
              )}
            </View>
            <Pressable onPress={() => setExpanded(v => !v)} style={{ padding: 2 }}>
              <Feather name={expanded ? "chevron-down" : "chevron-right"} size={16} color={colors.sage} />
            </Pressable>
          </View>

          {/* Plant pills — grouped by plant that needs this product */}
          <ScrollView horizontal showsHorizontalScrollIndicator={false}
            style={{ marginTop: 8 }}
            contentContainerStyle={{ gap: 4 }}>
            {item.plants.slice(0, 6).map(p => (
              <View key={p.plant_id} style={{
                flexDirection: "row", alignItems: "center", gap: 4,
                paddingHorizontal: 8, paddingVertical: 3,
                borderRadius: 20, backgroundColor: "#e8f0e8",
              }}>
                <Text style={{ fontSize: 9 }}>🌿</Text>
                <Text style={{ fontSize: 10, fontFamily: "DMSans_500Medium", color: colors.forest }}>
                  {p.plant_name}
                </Text>
              </View>
            ))}
            {item.plants.length > 6 && (
              <View style={{ paddingHorizontal: 8, paddingVertical: 3, borderRadius: 20, backgroundColor: "#e8f0e8" }}>
                <Text style={{ fontSize: 10, fontFamily: "DMSans_400Regular", color: colors.sage }}>
                  +{item.plants.length - 6} more
                </Text>
              </View>
            )}
          </ScrollView>
        </View>
      </View>

      {/* Expanded details */}
      {expanded && (
        <View style={{ borderTopWidth: 1, borderTopColor: "#e2ddd6", padding: 14, gap: 12 }}>
          {item.application_method ? (
            <View>
              <Text style={{ fontSize: 10, fontFamily: "DMSans_600SemiBold", color: colors.sage,
                textTransform: "uppercase", letterSpacing: 0.8, marginBottom: 3 }}>How to apply</Text>
              <Text style={{ fontSize: 12, fontFamily: "DMSans_400Regular", color: colors.forest, lineHeight: 18 }}>
                {item.application_method}
              </Text>
            </View>
          ) : null}
          {item.rationale ? (
            <View>
              <Text style={{ fontSize: 10, fontFamily: "DMSans_600SemiBold", color: colors.sage,
                textTransform: "uppercase", letterSpacing: 0.8, marginBottom: 3 }}>Why</Text>
              <Text style={{ fontSize: 12, fontFamily: "DMSans_400Regular", color: colors.sage,
                fontStyle: "italic", lineHeight: 18 }}>
                {item.rationale}
              </Text>
            </View>
          ) : null}
          {item.organic_alternatives?.length > 0 && (
            <View>
              <Text style={{ fontSize: 10, fontFamily: "DMSans_600SemiBold", color: colors.sage,
                textTransform: "uppercase", letterSpacing: 0.8, marginBottom: 6 }}>Organic options</Text>
              <View style={{ flexDirection: "row", flexWrap: "wrap", gap: 4 }}>
                {item.organic_alternatives.map((alt, i) => (
                  <View key={i} style={{ paddingHorizontal: 8, paddingVertical: 3, borderRadius: 12, backgroundColor: "#d4e6d5" }}>
                    <Text style={{ fontSize: 10, fontFamily: "DMSans_400Regular", color: colors.forest }}>{alt}</Text>
                  </View>
                ))}
              </View>
            </View>
          )}
          {/* Per-plant amounts */}
          {item.plants.filter(p => p.amount_per_plant).map(p => (
            <Text key={p.plant_id} style={{ fontSize: 11, fontFamily: "DMSans_400Regular", color: colors.sage }}>
              {p.plant_name}: {p.amount_per_plant}{p.frequency ? ` · ${p.frequency}` : ""}
            </Text>
          ))}
        </View>
      )}
    </View>
  );
}

function ShoppingSection({
  urgency, items, onToggle,
}: {
  urgency: "now" | "soon" | "later";
  items: ShoppingItemData[];
  onToggle: (id: string, checked: boolean) => void;
}) {
  const [collapsed, setCollapsed] = useState(false);
  const cfg = URGENCY_CONFIG[urgency];
  if (!items.length) return null;
  const unchecked = items.filter(i => !i.checked).length;

  return (
    <View style={{ marginBottom: 8 }}>
      <Pressable onPress={() => setCollapsed(v => !v)}
        style={{ flexDirection: "row", alignItems: "center", justifyContent: "space-between", marginBottom: 10 }}>
        <View style={{ flexDirection: "row", alignItems: "center", gap: 8 }}>
          <View style={{ paddingHorizontal: 12, paddingVertical: 4, borderRadius: 20,
            backgroundColor: cfg.bg, borderWidth: 1, borderColor: cfg.border }}>
            <Text style={{ fontSize: 12, fontFamily: "DMSans_600SemiBold", color: cfg.color }}>{cfg.label}</Text>
          </View>
          <Text style={{ fontSize: 12, fontFamily: "DMSans_400Regular", color: "#8aab8c" }}>
            {unchecked} item{unchecked !== 1 ? "s" : ""}
          </Text>
        </View>
        <Feather name={collapsed ? "chevron-right" : "chevron-down"} size={16} color="#8aab8c" />
      </Pressable>

      {!collapsed && items.map(item => (
        <ShoppingItemCard key={item.id} item={item} onToggle={onToggle} />
      ))}
    </View>
  );
}

function ShoppingTab({ colors }: { colors: ReturnType<typeof useColors> }) {
  const qc = useQueryClient();
  const { data, isLoading } = useGetShoppingList({
    query: { queryKey: getGetShoppingListQueryKey() },
  });
  const { mutate: toggleItem } = useToggleShoppingItem();

  const list = data?.shopping_list as ShoppingListData | null | undefined;

  const handleToggle = (itemId: string, checked: boolean) => {
    toggleItem(
      { data: { item_id: itemId, checked } },
      { onSuccess: () => qc.invalidateQueries({ queryKey: getGetShoppingListQueryKey() }) }
    );
  };

  if (isLoading) {
    return (
      <View style={{ flex: 1, gap: 12, padding: 16 }}>
        {[1, 2, 3].map(i => (
          <View key={i} style={{ height: 80, borderRadius: 16, backgroundColor: "#f0ece5" }} />
        ))}
      </View>
    );
  }

  if (!list) {
    return (
      <View style={{ flex: 1, alignItems: "center", justifyContent: "center", padding: 32, gap: 16 }}>
        <View style={{ width: 64, height: 64, borderRadius: 32, backgroundColor: "#e8f0e8",
          alignItems: "center", justifyContent: "center" }}>
          <Feather name="shopping-cart" size={28} color="#8aab8c" />
        </View>
        <View style={{ alignItems: "center", gap: 6 }}>
          <Text style={{ fontSize: 18, fontFamily: "DMSans_600SemiBold", color: colors.forest }}>No shopping needed yet</Text>
          <Text style={{ fontSize: 13, fontFamily: "DMSans_400Regular", color: colors.sage, textAlign: "center", lineHeight: 20 }}>
            Add plants and generate care schedules to see what supplies to buy.
          </Text>
        </View>
      </View>
    );
  }

  if (list.total_items === 0) {
    return (
      <View style={{ flex: 1, alignItems: "center", justifyContent: "center", padding: 32, gap: 8 }}>
        <Text style={{ fontSize: 32 }}>✅</Text>
        <Text style={{ fontSize: 18, fontFamily: "DMSans_600SemiBold", color: colors.forest }}>You're all stocked up!</Text>
        <Text style={{ fontSize: 13, fontFamily: "DMSans_400Regular", color: colors.sage }}>No purchases needed right now.</Text>
      </View>
    );
  }

  return (
    <ScrollView showsVerticalScrollIndicator={false}
      contentContainerStyle={{ padding: 16, paddingBottom: 120 }}>
      {/* Summary */}
      <View style={{ flexDirection: "row", alignItems: "center", justifyContent: "space-between", marginBottom: 16 }}>
        <Text style={{ fontSize: 13, fontFamily: "DMSans_400Regular", color: colors.sage }}>
          {list.total_items} item{list.total_items !== 1 ? "s" : ""} · {list.current_season} season
        </Text>
        <Feather name="shopping-cart" size={18} color="#c4622d" />
      </View>

      <ShoppingSection urgency="now"   items={list.sections.buy_now   ?? []} onToggle={handleToggle} />
      <ShoppingSection urgency="soon"  items={list.sections.buy_soon  ?? []} onToggle={handleToggle} />
      <ShoppingSection urgency="later" items={list.sections.plan_ahead ?? []} onToggle={handleToggle} />
    </ScrollView>
  );
}

// ── Main screen ────────────────────────────────────────────────────────────────

export default function GardenScreen() {
  const colors = useColors();
  const insets = useSafeAreaInsets();
  const [activeTab, setActiveTab] = useState<GardenTab>("Map");

  const topPad = Platform.OS === "web" ? Math.max(insets.top, 67) : insets.top;
  const bottomPad = Platform.OS === "web" ? Math.max(insets.bottom, 34) : insets.bottom;

  return (
    <View style={[styles.container, { backgroundColor: colors.background }]}>
      {/* Header */}
      <View style={[styles.header, { paddingTop: topPad + 16, borderBottomColor: colors.border }]}>
        <Text style={[styles.headerTitle, { color: colors.forest }]}>Your Garden</Text>
      </View>

      {/* Sub-tabs */}
      <ScrollView
        horizontal
        showsHorizontalScrollIndicator={false}
        style={[styles.tabBar, { borderBottomColor: colors.border }]}
        contentContainerStyle={{ paddingHorizontal: 4 }}
      >
        {GARDEN_TABS.map(tab => (
          <Pressable
            key={tab}
            onPress={() => setActiveTab(tab)}
            style={[styles.tabBtn, activeTab === tab ? { borderBottomWidth: 2, borderBottomColor: "#c4622d" } : {}]}
          >
            <Text style={[styles.tabBtnText, { color: activeTab === tab ? colors.forest : colors.sage, fontFamily: activeTab === tab ? "DMSans_600SemiBold" : "DMSans_400Regular" }]}>
              {tab}
            </Text>
          </Pressable>
        ))}
      </ScrollView>

      {/* Tab content */}
      <View style={[styles.content, { paddingBottom: bottomPad + 80 }]}>
        {activeTab === "Map"      && <MapTab />}
        {activeTab === "List"     && <ListTab />}
        {activeTab === "Calendar" && <CalendarTab colors={colors} />}
        {activeTab === "Shopping" && <ShoppingTab colors={colors} />}
      </View>
    </View>
  );
}

// ── Styles ─────────────────────────────────────────────────────────────────────

const styles = StyleSheet.create({
  container: { flex: 1 },
  header: {
    paddingHorizontal: 20,
    paddingBottom: 14,
    borderBottomWidth: 1,
  },
  headerTitle: {
    fontSize: 28,
    fontFamily: "DMSans_700Bold",
    letterSpacing: -0.5,
  },
  tabBar: {
    borderBottomWidth: 1,
    flexGrow: 0,
  },
  tabBtn: {
    paddingHorizontal: 16,
    paddingVertical: 10,
  },
  tabBtnText: {
    fontSize: 13,
  },
  content: {
    flex: 1,
  },
  // Grid card
  gridCard: {
    borderRadius: 16,
    borderWidth: 1,
    overflow: "hidden",
    minHeight: 185,
  },
  gridPhoto: {
    width: "100%",
    height: 120,
  },
  locationBadge: {
    position: "absolute",
    top: 6,
    right: 6,
    paddingHorizontal: 8,
    paddingVertical: 2,
    borderRadius: 20,
  },
  deleteIcon: {
    position: "absolute",
    top: 6,
    left: 6,
    width: 28,
    height: 28,
    borderRadius: 14,
    backgroundColor: "rgba(255,255,255,0.85)",
    alignItems: "center",
    justifyContent: "center",
  },
  cardName: {
    fontSize: 13,
    fontFamily: "DMSans_600SemiBold",
  },
  cardSci: {
    fontSize: 11,
    fontFamily: "DMSans_400Regular",
    fontStyle: "italic",
    marginTop: 2,
  },
  confirmBtn: {
    paddingVertical: 8,
    borderRadius: 12,
    alignItems: "center",
  },
  // Filter chip
  filterChip: {
    paddingHorizontal: 14,
    paddingVertical: 6,
    borderRadius: 20,
  },
  // Info card
  card: {
    borderRadius: 12,
    borderWidth: 1,
    padding: 12,
    backgroundColor: "#faf6ef",
  },
});
