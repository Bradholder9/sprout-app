import {
  useCompleteTask,
  useGetDashboardSummary,
  useGetMe,
  useListPlants,
  useListTasks,
} from "@workspace/api-client-react";
import AsyncStorage from "@react-native-async-storage/async-storage";
import { Feather } from "@expo/vector-icons";
import * as Haptics from "expo-haptics";
import { Image } from "expo-image";
import { router } from "expo-router";
import React, { useCallback, useEffect, useRef, useState } from "react";
import {
  ActivityIndicator,
  Platform,
  Pressable,
  RefreshControl,
  ScrollView,
  StyleSheet,
  Text,
  View,
} from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { useQueryClient } from "@tanstack/react-query";

import { useColors } from "@/hooks/useColors";
import { getDailyData } from "@/lib/sunCalc";
import type { Task } from "@workspace/api-client-react";

interface HomeSummary {
  weekly_summary: string;
  seasonal_headline: string;
  seasonal_subtext: string;
  season: string;
}

function getISOWeekKey(): string {
  const d = new Date();
  const tmp = new Date(Date.UTC(d.getFullYear(), d.getMonth(), d.getDate()));
  const day = tmp.getUTCDay() || 7;
  tmp.setUTCDate(tmp.getUTCDate() + 4 - day);
  const yearStart = new Date(Date.UTC(tmp.getUTCFullYear(), 0, 1));
  const week = Math.ceil((((tmp.getTime() - yearStart.getTime()) / 86400000) + 1) / 7);
  return `${tmp.getUTCFullYear()}-W${week}`;
}

const SUMMARY_KEY = () => `sprout_home_summary_${getISOWeekKey()}`;

function todayString() {
  return new Date().toISOString().split("T")[0];
}

function greetingText(firstName?: string | null) {
  const hour = new Date().getHours();
  const name = firstName ?? "there";
  if (hour < 12) return `Good morning, ${name}`;
  if (hour < 18) return `Good afternoon, ${name}`;
  return `Good evening, ${name}`;
}

function dayLabel() {
  return new Date().toLocaleDateString("en-US", {
    weekday: "long", month: "long", day: "numeric",
  }).toUpperCase();
}

function seasonEmoji(season: string) {
  return season === "spring" ? "🌱" : season === "summer" ? "☀️" : season === "fall" ? "🍂" : "❄️";
}

function seasonGradient(season: string): string[] {
  if (season === "spring") return ["#2a5438", "#3d7a52"];
  if (season === "summer") return ["#c0572a", "#d4722e"];
  if (season === "fall") return ["#8a4a1a", "#c97d1a"];
  return ["#2a3a4a", "#1c3a28"];
}

function taskIcon(taskType: string, color: string) {
  const size = 16;
  if (taskType === "watering") return <Feather name="droplet" size={size} color={color} />;
  if (taskType === "fertilizing") return <Feather name="zap" size={size} color={color} />;
  if (taskType === "pruning") return <Feather name="scissors" size={size} color={color} />;
  return <Feather name="sun" size={size} color={color} />;
}

function taskColor(taskType: string, colors: ReturnType<typeof useColors>) {
  if (taskType === "watering") return "#4da6c8";
  if (taskType === "fertilizing") return colors.amber;
  if (taskType === "pruning") return colors.sage;
  return colors.forest;
}

function taskBg(taskType: string, colors: ReturnType<typeof useColors>) {
  if (taskType === "watering") return colors.waterBlue;
  if (taskType === "fertilizing") return colors.amberLight;
  if (taskType === "pruning") return colors.sageLight;
  return "#e8f0eb";
}

function TaskCard({ task, plantName, plantPhoto }: { task: Task; plantName: string; plantPhoto?: string | null }) {
  const colors = useColors();
  const qc = useQueryClient();
  const { mutate: complete, isPending } = useCompleteTask();

  const handleComplete = useCallback(() => {
    Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success);
    complete(
      { taskId: task.id },
      {
        onSettled: () => {
          qc.invalidateQueries({ queryKey: ["/api/tasks"] });
          qc.invalidateQueries({ queryKey: ["/api/dashboard/summary"] });
        },
      }
    );
  }, [complete, task.id, qc]);

  const color = taskColor(task.taskType, colors);
  const bg = taskBg(task.taskType, colors);
  const isOverdue = task.dueDate && new Date(task.dueDate) < new Date(new Date().toISOString().split("T")[0]);

  return (
    <View style={[styles.taskCard, { backgroundColor: colors.parchment, borderColor: colors.border }]}>
      <View style={[styles.taskIconBadge, { backgroundColor: bg }]}>
        {taskIcon(task.taskType, color)}
      </View>
      <View style={styles.taskInfo}>
        <Text style={[styles.taskPlantName, { color: colors.sage }]} numberOfLines={1}>{plantName}</Text>
        <Text style={[styles.taskTitle, { color: isOverdue ? colors.terracotta : colors.forest }]} numberOfLines={1}>
          {(task as unknown as { taskTitle?: string }).taskTitle ?? (task.taskType.charAt(0).toUpperCase() + task.taskType.slice(1))}
        </Text>
      </View>
      {plantPhoto ? (
        <Image source={{ uri: plantPhoto }} style={styles.taskThumb} contentFit="cover" />
      ) : (
        <View style={[styles.taskThumb, { backgroundColor: colors.sageLight, alignItems: "center", justifyContent: "center" }]}>
          <Feather name="feather" size={14} color={colors.sage} />
        </View>
      )}
      <Pressable
        style={({ pressed }) => [
          styles.completeBtn,
          { borderWidth: 1.5, borderColor: "#b8d8ba", backgroundColor: "transparent", opacity: pressed ? 0.7 : 1 },
        ]}
        onPress={task.completedAt ? undefined : handleComplete}
        disabled={!!task.completedAt || isPending}
      >
        {isPending ? (
          <ActivityIndicator size="small" color={colors.forest} />
        ) : (
          <Feather name="check" size={12} color={colors.forest} />
        )}
      </Pressable>
    </View>
  );
}

export default function HomeScreen() {
  const colors = useColors();
  const insets = useSafeAreaInsets();
  const qc = useQueryClient();

  const today = todayString();
  const { data: user } = useGetMe();
  const { data: dashboard } = useGetDashboardSummary();
  const { data: plants } = useListPlants();
  const { data: todayTasks, isLoading } = useListTasks({ date: today });

  const [summary, setSummary] = useState<HomeSummary | null>(null);
  const [summaryLoading, setSummaryLoading] = useState(false);
  const fetchedRef = useRef(false);
  const [refreshing, setRefreshing] = useState(false);

  const cp = user?.climateProfile as { lat?: number; lon?: number; zone?: string; displayName?: string; growingSeasonDays?: number; frostFree?: boolean } | null;
  const sunData = (cp?.lat !== undefined && cp?.lon !== undefined) ? getDailyData(cp.lat, cp.lon) : null;

  useEffect(() => {
    AsyncStorage.getItem(SUMMARY_KEY()).then((raw) => {
      if (raw) {
        try { setSummary(JSON.parse(raw) as HomeSummary); } catch { }
      }
    });
  }, []);

  useEffect(() => {
    if (fetchedRef.current || !user?.climateProfile || summary) return;
    fetchedRef.current = true;
    setSummaryLoading(true);
    fetch(`https://${process.env.EXPO_PUBLIC_DOMAIN}/api/ai/home-summary`, { method: "POST" })
      .then(r => r.ok ? r.json() : null)
      .then((data: HomeSummary | null) => {
        if (data) {
          setSummary(data);
          AsyncStorage.setItem(SUMMARY_KEY(), JSON.stringify(data)).catch(() => {});
        }
      })
      .catch(() => {})
      .finally(() => setSummaryLoading(false));
  }, [user?.climateProfile, summary]);

  const onRefresh = useCallback(async () => {
    setRefreshing(true);
    await qc.invalidateQueries();
    setRefreshing(false);
  }, [qc]);

  const topPad = Platform.OS === "web" ? Math.max(insets.top, 67) : insets.top;
  const bottomPad = Platform.OS === "web" ? Math.max(insets.bottom, 34) : insets.bottom;

  const plantMap = React.useMemo(() => {
    const m: Record<number, { name: string; photo?: string | null }> = {};
    for (const p of plants ?? []) {
      m[p.id] = { name: p.nickname ?? p.commonName, photo: p.displayPhotoUrl };
    }
    return m;
  }, [plants]);

  const allPlants = plants ?? [];
  const activeTasks = (todayTasks ?? []).filter(t => !t.completedAt);
  const overdueTasks = activeTasks.filter(t => t.dueDate && new Date(t.dueDate) < new Date(today));
  const todayOnlyTasks = activeTasks.filter(t => !overdueTasks.includes(t));
  const overdueIds = new Set(overdueTasks.map(t => t.plantId).filter(Boolean) as number[]);
  const todayIds = new Set(todayOnlyTasks.map(t => t.plantId).filter(Boolean) as number[]);

  const snapshotPlants = [...allPlants]
    .sort((a, b) => {
      const au = overdueIds.has(a.id) ? 0 : todayIds.has(a.id) ? 1 : 2;
      const bu = overdueIds.has(b.id) ? 0 : todayIds.has(b.id) ? 1 : 2;
      return au - bu;
    })
    .slice(0, 3);

  const weekActivity = (dashboard as unknown as { weeklyActivity?: { date: string; completedCount: number; taskCount: number }[] } | null)?.weeklyActivity ?? [];
  const weekDays = Array.from({ length: 7 }, (_, i) => {
    const d = new Date();
    d.setHours(0, 0, 0, 0);
    d.setDate(d.getDate() + i - 3);
    const dateStr = d.toISOString().split("T")[0];
    const todayMidnight = new Date(); todayMidnight.setHours(0, 0, 0, 0);
    return {
      date: d,
      dateStr,
      label: d.toLocaleDateString("en-US", { weekday: "short" }).slice(0, 2).toUpperCase(),
      day: d.getDate(),
      isToday: d.getTime() === todayMidnight.getTime(),
      isPast: d < todayMidnight,
      isFuture: d > todayMidnight,
    };
  });

  return (
    <ScrollView
      style={{ backgroundColor: colors.cream }}
      contentContainerStyle={[styles.scroll, { paddingTop: topPad + 20, paddingBottom: bottomPad + 100 }]}
      refreshControl={<RefreshControl refreshing={refreshing} onRefresh={onRefresh} tintColor={colors.sage} />}
      showsVerticalScrollIndicator={false}
    >
      {/* Header */}
      <View style={styles.headerSection}>
        <Text style={[styles.dayLabel, { color: colors.sage }]}>{dayLabel()}</Text>
        <Text style={[styles.greeting, { color: colors.forest }]}>{greetingText(user?.firstName)}</Text>
        {activeTasks.length > 0 && (
          <Text style={[styles.taskCount, { color: colors.sage }]}>
            {activeTasks.length} task{activeTasks.length !== 1 ? "s" : ""} need attention today
          </Text>
        )}
      </View>

      {/* AI weekly summary */}
      {(summaryLoading || summary) && (
        <View style={[styles.summaryCard, { backgroundColor: colors.parchment, borderColor: colors.border }]}>
          {summaryLoading && !summary ? (
            <View style={styles.summaryLoading}>
              <ActivityIndicator size="small" color={colors.sage} />
              <Text style={[styles.summaryLoadingText, { color: colors.sage }]}>Reading your garden…</Text>
            </View>
          ) : summary?.weekly_summary ? (
            <Text style={[styles.summaryText, { color: colors.forest }]}>{summary.weekly_summary}</Text>
          ) : null}
        </View>
      )}

      {/* Climate pill */}
      {cp && (
        <View style={styles.climatePillRow}>
          <View style={[styles.climatePill, { backgroundColor: colors.forest }]}>
            <Text style={[styles.climatePillText, { color: colors.cream }]}>
              {[cp.zone ? `Zone ${cp.zone}` : null, cp.displayName, `${cp.frostFree ? 365 : (cp.growingSeasonDays ?? 0)} growing days`].filter(Boolean).join(" · ")}
            </Text>
          </View>
        </View>
      )}

      {/* Sun strip */}
      {sunData && (
        <View style={styles.sunStrip}>
          {[
            { label: "Sunrise", value: sunData.sunrise, icon: "🌅" },
            { label: "Solar noon", value: sunData.solar_noon, icon: "☀️" },
            { label: "Sunset", value: sunData.sunset, icon: "🌇" },
            { label: "Daylight", value: sunData.day_length_formatted, icon: "⏱" },
          ].map(({ label, value, icon }) => (
            <View key={label} style={[styles.sunCell, { backgroundColor: colors.parchment, borderColor: colors.border }]}>
              <Text style={styles.sunIcon}>{icon}</Text>
              <Text style={[styles.sunValue, { color: colors.forest }]}>{value}</Text>
              <Text style={[styles.sunLabel, { color: colors.sage }]}>{label}</Text>
            </View>
          ))}
        </View>
      )}

      {/* Seasonal card */}
      {summary?.seasonal_headline && (
        <View style={[styles.seasonCard, { backgroundColor: seasonGradient(summary.season)[0] }]}>
          <View style={styles.seasonHeader}>
            <Text style={styles.seasonEmoji}>{seasonEmoji(summary.season)}</Text>
            <Text style={styles.seasonLabel}>{summary.season.toUpperCase()}</Text>
          </View>
          <Text style={styles.seasonHeadline}>{summary.seasonal_headline}</Text>
          {summary.seasonal_subtext && (
            <Text style={styles.seasonSubtext}>{summary.seasonal_subtext}</Text>
          )}
        </View>
      )}

      {/* Garden snapshot */}
      <View style={[styles.snapshotCard, { backgroundColor: colors.parchment, borderColor: colors.border }]}>
        <View style={styles.snapshotHeader}>
          <Text style={[styles.snapshotTitle, { color: colors.forest }]}>Your garden today</Text>
          <Text style={[styles.snapshotCount, { color: colors.sage }]}>{allPlants.length} plant{allPlants.length !== 1 ? "s" : ""}</Text>
        </View>
        {allPlants.length === 0 ? (
          <Text style={[styles.snapshotEmpty, { color: colors.sage }]}>Add your first plant →</Text>
        ) : (
          <View style={styles.snapshotRow}>
            {snapshotPlants.map(plant => {
              const isOv = overdueIds.has(plant.id);
              const isTod = todayIds.has(plant.id);
              const dotColor = isOv ? "#f44336" : isTod ? "#ff9800" : "#4caf50";
              const statusText = isOv ? "Overdue" : isTod ? "Due today" : "All good";
              const statusColor = (isOv || isTod) ? colors.terracotta : colors.sage;
              return (
                <Pressable
                  key={plant.id}
                  style={[styles.snapshotPlant, { backgroundColor: (isOv || isTod) ? "#fdf8f0" : "#f4f9f4", borderColor: (isOv || isTod) ? "#e8d4b0" : "#b8d8ba" }]}
                  onPress={() => router.push(`/plant/${plant.id}`)}
                >
                  <View style={[styles.snapshotDot, { backgroundColor: dotColor }]} />
                  {plant.displayPhotoUrl ? (
                    <Image source={{ uri: plant.displayPhotoUrl }} style={styles.snapshotPlantPhoto} contentFit="cover" />
                  ) : (
                    <View style={[styles.snapshotPlantPhoto, { backgroundColor: colors.sageLight, alignItems: "center", justifyContent: "center" }]}>
                      <Text style={{ fontSize: 16 }}>🌿</Text>
                    </View>
                  )}
                  <Text style={[styles.snapshotPlantName, { color: colors.forest }]} numberOfLines={2}>
                    {plant.nickname ?? plant.commonName}
                  </Text>
                  <Text style={[styles.snapshotPlantStatus, { color: statusColor }]}>{statusText}</Text>
                </Pressable>
              );
            })}
          </View>
        )}
        {allPlants.length > 3 && (
          <Text style={[styles.morePlants, { color: colors.sage }]}>+ {allPlants.length - 3} more plants</Text>
        )}
      </View>

      {/* Today's tasks */}
      <View style={styles.section}>
        <View style={styles.sectionHeader}>
          <Text style={[styles.sectionTitle, { color: colors.forest }]}>Today</Text>
          {activeTasks.length > 3 && (
            <Text style={[styles.sectionCount, { color: colors.sage }]}>{activeTasks.length} tasks</Text>
          )}
        </View>
        {isLoading ? (
          <ActivityIndicator color={colors.sage} style={{ marginTop: 16 }} />
        ) : activeTasks.length === 0 ? (
          <View style={[styles.emptyCard, { backgroundColor: colors.parchment, borderColor: colors.border }]}>
            <Feather name="sun" size={32} color={colors.sage} style={{ opacity: 0.4 }} />
            <Text style={[styles.emptyTitle, { color: colors.forest }]}>All done for today</Text>
            <Text style={[styles.emptySubtitle, { color: colors.sage }]}>Your garden is well looked after.</Text>
          </View>
        ) : (
          <View style={styles.taskList}>
            {activeTasks.slice(0, 3).map(task => (
              <TaskCard
                key={task.id}
                task={task}
                plantName={plantMap[task.plantId]?.name ?? "Plant"}
                plantPhoto={plantMap[task.plantId]?.photo}
              />
            ))}
            {activeTasks.length > 0 && (
              <Pressable onPress={() => router.push("/garden")}>
                <Text style={[styles.seeWeek, { color: colors.sage }]}>See this week's plan →</Text>
              </Pressable>
            )}
          </View>
        )}
      </View>

      {/* Week bar */}
      <View style={styles.weekBar}>
        {weekDays.map(({ dateStr, label, day, isToday, isPast, isFuture }) => {
          const act = weekActivity.find(a => a.date === dateStr);
          const hasCompleted = (act?.completedCount ?? 0) > 0;
          const hasTasks = (act?.taskCount ?? 0) > 0;
          let barColor: string;
          let numColor: string;
          if (isToday) {
            barColor = colors.terracotta;
            numColor = colors.terracotta;
          } else if (isPast && hasCompleted) {
            barColor = colors.forest;
            numColor = colors.forest;
          } else if (isPast) {
            barColor = colors.border;
            numColor = colors.sage;
          } else if (isFuture && hasTasks) {
            barColor = colors.sageLight;
            numColor = colors.sage;
          } else {
            barColor = "transparent";
            numColor = colors.sage;
          }
          return (
            <View key={dateStr} style={styles.weekDay}>
              <Text style={[styles.weekDayLabel, { color: colors.sage }]}>{label}</Text>
              <View style={[styles.weekBar2, { backgroundColor: barColor, borderColor: isToday || (isPast && hasCompleted) ? "transparent" : colors.border }]} />
              <Text style={[styles.weekDayNum, { color: numColor }]}>{day}</Text>
            </View>
          );
        })}
      </View>
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  scroll: { paddingHorizontal: 20 },
  headerSection: { marginBottom: 16 },
  dayLabel: { fontSize: 11, fontFamily: "DMSans_600SemiBold", letterSpacing: 1.2, textTransform: "uppercase", marginBottom: 2 },
  greeting: { fontSize: 30, fontFamily: "DMSans_700Bold", letterSpacing: -0.5 },
  taskCount: { fontSize: 13, fontFamily: "DMSans_400Regular", marginTop: 4 },
  summaryCard: { borderRadius: 16, borderWidth: 1, padding: 16, marginBottom: 12 },
  summaryLoading: { flexDirection: "row", alignItems: "center", gap: 8 },
  summaryLoadingText: { fontSize: 13, fontFamily: "DMSans_400Regular" },
  summaryText: { fontSize: 13, fontFamily: "DMSans_400Regular", lineHeight: 20 },
  climatePillRow: { marginBottom: 12 },
  climatePill: { alignSelf: "flex-start", paddingHorizontal: 12, paddingVertical: 6, borderRadius: 20 },
  climatePillText: { fontSize: 11, fontFamily: "DMSans_500Medium" },
  sunStrip: { flexDirection: "row", gap: 8, marginBottom: 14 },
  sunCell: { flex: 1, borderRadius: 14, borderWidth: 1, paddingVertical: 10, alignItems: "center", gap: 3 },
  sunIcon: { fontSize: 16 },
  sunValue: { fontSize: 11, fontFamily: "DMSans_600SemiBold", textAlign: "center" },
  sunLabel: { fontSize: 9, fontFamily: "DMSans_400Regular", textAlign: "center", textTransform: "uppercase", letterSpacing: 0.5 },
  seasonCard: { borderRadius: 16, padding: 16, marginBottom: 14 },
  seasonHeader: { flexDirection: "row", alignItems: "center", gap: 8, marginBottom: 6 },
  seasonEmoji: { fontSize: 22 },
  seasonLabel: { fontSize: 11, fontFamily: "DMSans_500Medium", color: "rgba(244,237,224,0.7)", letterSpacing: 1.2 },
  seasonHeadline: { fontSize: 18, fontFamily: "DMSans_700Bold", color: "#f4ede0", lineHeight: 24 },
  seasonSubtext: { fontSize: 12, fontFamily: "DMSans_400Regular", color: "rgba(244,237,224,0.8)", marginTop: 6, lineHeight: 18 },
  snapshotCard: { borderRadius: 18, borderWidth: 1, padding: 14, marginBottom: 20 },
  snapshotHeader: { flexDirection: "row", justifyContent: "space-between", alignItems: "center", marginBottom: 10 },
  snapshotTitle: { fontSize: 16, fontFamily: "DMSans_600SemiBold" },
  snapshotCount: { fontSize: 10, fontFamily: "DMSans_400Regular" },
  snapshotRow: { flexDirection: "row", gap: 8 },
  snapshotEmpty: { fontSize: 12, fontFamily: "DMSans_400Regular", paddingVertical: 8 },
  snapshotPlant: { flex: 1, borderRadius: 11, borderWidth: 1, padding: 10, alignItems: "center", position: "relative" },
  snapshotDot: { position: "absolute", top: 6, right: 6, width: 7, height: 7, borderRadius: 4, borderWidth: 1.5, borderColor: "#fff" },
  snapshotPlantPhoto: { width: 40, height: 40, borderRadius: 20, marginBottom: 6 },
  snapshotPlantName: { fontSize: 9, fontFamily: "DMSans_600SemiBold", textAlign: "center", lineHeight: 12 },
  snapshotPlantStatus: { fontSize: 8, fontFamily: "DMSans_400Regular", marginTop: 2 },
  morePlants: { fontSize: 10, fontFamily: "DMSans_400Regular", textAlign: "center", marginTop: 8 },
  section: { marginBottom: 24 },
  sectionHeader: { flexDirection: "row", justifyContent: "space-between", alignItems: "center", marginBottom: 12 },
  sectionTitle: { fontSize: 18, fontFamily: "DMSans_700Bold" },
  sectionCount: { fontSize: 12, fontFamily: "DMSans_400Regular" },
  emptyCard: { padding: 32, borderRadius: 16, borderWidth: 1, alignItems: "center", gap: 8 },
  emptyTitle: { fontSize: 18, fontFamily: "DMSans_600SemiBold" },
  emptySubtitle: { fontSize: 14, fontFamily: "DMSans_400Regular", textAlign: "center" },
  taskList: { gap: 8 },
  taskCard: { flexDirection: "row", alignItems: "center", gap: 12, padding: 12, borderRadius: 14, borderWidth: 1 },
  taskIconBadge: { width: 36, height: 36, borderRadius: 10, alignItems: "center", justifyContent: "center" },
  taskInfo: { flex: 1 },
  taskPlantName: { fontSize: 11, fontFamily: "DMSans_500Medium", marginBottom: 2 },
  taskTitle: { fontSize: 14, fontFamily: "DMSans_600SemiBold" },
  taskThumb: { width: 36, height: 36, borderRadius: 8 },
  completeBtn: { width: 24, height: 24, borderRadius: 12, alignItems: "center", justifyContent: "center" },
  seeWeek: { fontSize: 12, fontFamily: "DMSans_400Regular", textAlign: "center", paddingVertical: 6 },
  weekBar: { flexDirection: "row", justifyContent: "space-between", marginBottom: 8 },
  weekDay: { alignItems: "center", gap: 6 },
  weekDayLabel: { fontSize: 9, fontFamily: "DMSans_400Regular", textTransform: "uppercase" },
  weekBar2: { width: 28, height: 32, borderRadius: 6, borderWidth: 1 },
  weekDayNum: { fontSize: 11, fontFamily: "DMSans_500Medium" },
});
