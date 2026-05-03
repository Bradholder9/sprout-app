import {
  useGetPlant,
  useListTasks,
  useCompleteTask,
  useDeletePlant,
} from "@workspace/api-client-react";
import { Feather } from "@expo/vector-icons";
import * as Haptics from "expo-haptics";
import { Image } from "expo-image";
import { router, useLocalSearchParams } from "expo-router";
import React, { useCallback, useState } from "react";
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
import type { Task } from "@workspace/api-client-react";

function taskTypeLabel(t: string) {
  return t.charAt(0).toUpperCase() + t.slice(1);
}

function taskIcon(taskType: string, color: string) {
  const size = 15;
  if (taskType === "watering") return <Feather name="droplet" size={size} color={color} />;
  if (taskType === "fertilizing") return <Feather name="zap" size={size} color={color} />;
  if (taskType === "pruning") return <Feather name="scissors" size={size} color={color} />;
  return <Feather name="sun" size={size} color={color} />;
}

function taskAccent(taskType: string, colors: ReturnType<typeof useColors>) {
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

function InfoRow({ label, value, divider = true }: { label: string; value: string; divider?: boolean }) {
  const colors = useColors();
  return (
    <>
      {divider && <View style={[styles.infoDivider, { backgroundColor: colors.border }]} />}
      <View style={styles.infoRow}>
        <Text style={[styles.infoLabel, { color: colors.mutedForeground }]}>{label}</Text>
        <Text style={[styles.infoValue, { color: colors.foreground }]}>{value}</Text>
      </View>
    </>
  );
}

export default function PlantDetailScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const plantId = Number(id);
  const colors = useColors();
  const insets = useSafeAreaInsets();
  const qc = useQueryClient();

  const [showAll, setShowAll] = useState(false);

  const { data: plant, isLoading } = useGetPlant(plantId);
  const { data: upcomingTasks } = useListTasks({ plantId, limit: 30 });
  const { mutate: complete, isPending: isCompleting, variables: completingVars } = useCompleteTask();
  const { mutate: deletePlant, isPending: isDeleting } = useDeletePlant();

  const handleComplete = useCallback(
    (taskId: number) => {
      Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success);
      complete(
        { taskId },
        {
          onSettled: () => {
            qc.invalidateQueries({ queryKey: ["/api/tasks"] });
            qc.invalidateQueries({ queryKey: [`/api/plants/${plantId}`] });
          },
        }
      );
    },
    [complete, qc, plantId]
  );

  const handleDelete = () => {
    Alert.alert(
      "Delete plant",
      `Are you sure you want to remove ${plant?.nickname ?? plant?.commonName ?? "this plant"}? This will delete all its tasks and history.`,
      [
        { text: "Cancel", style: "cancel" },
        {
          text: "Delete",
          style: "destructive",
          onPress: () => {
            deletePlant(
              { plantId },
              {
                onSuccess: () => {
                  qc.invalidateQueries({ queryKey: ["/api/plants"] });
                  router.back();
                },
                onError: () => Alert.alert("Error", "Could not delete plant."),
              }
            );
          },
        },
      ]
    );
  };

  const topPad = Platform.OS === "web" ? Math.max(insets.top, 67) : insets.top;
  const bottomPad = Platform.OS === "web" ? Math.max(insets.bottom, 34) : insets.bottom;

  if (isLoading) {
    return (
      <View style={[styles.center, { backgroundColor: colors.background }]}>
        <ActivityIndicator color={colors.sage} />
      </View>
    );
  }

  if (!plant) {
    return (
      <View style={[styles.center, { backgroundColor: colors.background }]}>
        <Text style={{ color: colors.mutedForeground, fontFamily: "DMSans_400Regular" }}>
          Plant not found.
        </Text>
      </View>
    );
  }

  const displayName = plant.nickname ?? plant.commonName;
  const today = new Date();
  today.setHours(0, 0, 0, 0);

  const pending = (upcomingTasks ?? []).filter(t => !t.completedAt);
  const displayTasks = showAll ? pending : pending.slice(0, 6);

  // Group tasks by month
  const groupedTasks = React.useMemo(() => {
    const groups: { month: string; tasks: Task[] }[] = [];
    for (const task of pending) {
      if (!task.dueDate) continue;
      const d = new Date(task.dueDate + "T12:00:00");
      const month = d.toLocaleDateString("en-US", { month: "long", year: "numeric" });
      let group = groups.find(g => g.month === month);
      if (!group) { group = { month, tasks: [] }; groups.push(group); }
      group.tasks.push(task);
    }
    return groups;
  }, [pending]);

  const showGroups = showAll ? groupedTasks : groupedTasks.slice(0, 2).map(g => ({ ...g, tasks: g.tasks.slice(0, 3) }));

  return (
    <ScrollView
      style={{ backgroundColor: colors.background }}
      contentContainerStyle={{ paddingBottom: bottomPad + 100 }}
      showsVerticalScrollIndicator={false}
    >
      {/* Hero image */}
      <View style={{ position: "relative" }}>
        {plant.displayPhotoUrl ? (
          <Image
            source={{ uri: plant.displayPhotoUrl }}
            style={[styles.photo, { height: 280 + topPad }]}
            contentFit="cover"
          />
        ) : (
          <View style={[styles.photo, { height: 280 + topPad, backgroundColor: colors.sageLight, alignItems: "center", justifyContent: "center" }]}>
            <Feather name="feather" size={60} color={colors.sage} />
          </View>
        )}
        <Pressable
          style={[styles.backBtn, { top: topPad + 12, backgroundColor: "rgba(28,58,40,0.55)" }]}
          onPress={() => router.back()}
        >
          <Feather name="arrow-left" size={20} color="#fff" />
        </Pressable>
        <Pressable
          style={[styles.deleteBtn, { top: topPad + 12, backgroundColor: "rgba(28,58,40,0.55)" }]}
          onPress={handleDelete}
          disabled={isDeleting}
        >
          {isDeleting ? (
            <ActivityIndicator size="small" color="#fff" />
          ) : (
            <Feather name="trash-2" size={18} color="#fff" />
          )}
        </Pressable>
      </View>

      <View style={[styles.content, { paddingHorizontal: 20 }]}>
        {/* Title */}
        <View style={styles.titleRow}>
          <View style={{ flex: 1 }}>
            <Text style={[styles.plantName, { color: colors.forest }]}>{displayName}</Text>
            {plant.scientificName ? (
              <Text style={[styles.plantSci, { color: colors.mutedForeground }]}>{plant.scientificName}</Text>
            ) : null}
          </View>
          {plant.locationType ? (
            <View style={[styles.locationBadge, { backgroundColor: colors.sageLight }]}>
              <Feather
                name={plant.locationType === "indoor" ? "home" : "sun"}
                size={13}
                color={colors.sage}
              />
              <Text style={[styles.locationText, { color: colors.sage }]}>
                {plant.locationType.charAt(0).toUpperCase() + plant.locationType.slice(1)}
              </Text>
            </View>
          ) : null}
        </View>

        {/* Info card */}
        <View style={[styles.infoCard, { backgroundColor: colors.card, borderColor: colors.border }]}>
          {plant.plantType ? (
            <View style={styles.infoRow}>
              <Text style={[styles.infoLabel, { color: colors.mutedForeground }]}>Type</Text>
              <Text style={[styles.infoValue, { color: colors.foreground }]}>{plant.plantType}</Text>
            </View>
          ) : null}
          {plant.nextTask?.dueDate ? (
            <InfoRow
              label="Next task"
              value={`${plant.nextTask.taskTitle} · ${new Date(plant.nextTask.dueDate + "T12:00:00").toLocaleDateString("en-US", { month: "short", day: "numeric" })}`}
            />
          ) : null}
          {plant.sunRequirements ? <InfoRow label="Sunlight" value={plant.sunRequirements} /> : null}
          {plant.waterNeeds ? <InfoRow label="Water needs" value={plant.waterNeeds} /> : null}
          {plant.soilNotes ? <InfoRow label="Soil" value={plant.soilNotes} /> : null}
          {plant.addedAt ? (
            <InfoRow
              label="Added"
              value={new Date(plant.addedAt).toLocaleDateString("en-US", { month: "short", day: "numeric", year: "numeric" })}
            />
          ) : null}
        </View>

        {/* Notes */}
        {(plant.careNotes ?? plant.growerNotes) ? (
          <View style={[styles.notesCard, { backgroundColor: colors.card, borderColor: colors.border }]}>
            <Text style={[styles.notesLabel, { color: colors.mutedForeground }]}>Notes</Text>
            <Text style={[styles.notesText, { color: colors.foreground }]}>{plant.careNotes ?? plant.growerNotes}</Text>
          </View>
        ) : null}

        {/* Care schedule */}
        {pending.length > 0 && (
          <View>
            <View style={styles.scheduleHeader}>
              <Text style={[styles.sectionTitle, { color: colors.forest }]}>Care Schedule</Text>
              <Text style={[styles.taskCount, { color: colors.sage }]}>{pending.length} upcoming</Text>
            </View>
            <View style={{ gap: 16 }}>
              {showGroups.map(group => (
                <View key={group.month}>
                  <Text style={[styles.monthLabel, { color: colors.sage }]}>{group.month.toUpperCase()}</Text>
                  <View style={{ gap: 8, marginTop: 6 }}>
                    {group.tasks.map(task => {
                      const color = taskAccent(task.taskType, colors);
                      const bg = taskBg(task.taskType, colors);
                      const due = task.dueDate
                        ? new Date(task.dueDate + "T12:00:00").toLocaleDateString("en-US", { month: "short", day: "numeric" })
                        : "";
                      const taskDueDate = task.dueDate ? new Date(task.dueDate + "T00:00:00") : null;
                      const isOverdue = taskDueDate ? taskDueDate < today : false;
                      return (
                        <View
                          key={task.id}
                          style={[styles.taskRow, { backgroundColor: colors.card, borderColor: isOverdue ? colors.terracotta : colors.border }]}
                        >
                          <View style={[styles.taskIcon, { backgroundColor: bg }]}>
                            {taskIcon(task.taskType, color)}
                          </View>
                          <View style={{ flex: 1 }}>
                            <Text style={[styles.taskLabel, { color: colors.foreground }]}>
                              {(task as unknown as { taskTitle?: string }).taskTitle ?? taskTypeLabel(task.taskType)}
                            </Text>
                            {due ? (
                              <Text style={[styles.taskDue, { color: isOverdue ? colors.terracotta : colors.mutedForeground }]}>
                                {isOverdue ? `Overdue · ${due}` : due}
                              </Text>
                            ) : null}
                          </View>
                          <Pressable
                            style={({ pressed }) => [
                              styles.completeBtn,
                              { backgroundColor: colors.forest, opacity: pressed ? 0.7 : 1 },
                            ]}
                            onPress={() => handleComplete(task.id)}
                            disabled={isCompleting && completingVars?.taskId === task.id}
                          >
                            {isCompleting && completingVars?.taskId === task.id ? (
                              <ActivityIndicator size="small" color={colors.cream} />
                            ) : (
                              <Feather name="check" size={14} color={colors.cream} />
                            )}
                          </Pressable>
                        </View>
                      );
                    })}
                  </View>
                </View>
              ))}
            </View>

            {pending.length > 6 && (
              <Pressable
                style={[styles.showMoreBtn, { borderColor: colors.border }]}
                onPress={() => setShowAll(!showAll)}
              >
                <Text style={[styles.showMoreText, { color: colors.forest }]}>
                  {showAll ? "Show less" : `Show all ${pending.length} tasks`}
                </Text>
                <Feather name={showAll ? "chevron-up" : "chevron-down"} size={16} color={colors.forest} />
              </Pressable>
            )}
          </View>
        )}

        {pending.length === 0 && (
          <View style={[styles.emptySchedule, { backgroundColor: colors.card, borderColor: colors.border }]}>
            <Feather name="check-circle" size={28} color={colors.sage} />
            <Text style={[styles.emptyScheduleText, { color: colors.mutedForeground }]}>No upcoming tasks</Text>
          </View>
        )}
      </View>
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  center: { flex: 1, alignItems: "center", justifyContent: "center" },
  photo: { width: "100%", alignItems: "center", justifyContent: "center" },
  backBtn: { position: "absolute", left: 16, width: 40, height: 40, borderRadius: 20, alignItems: "center", justifyContent: "center" },
  deleteBtn: { position: "absolute", right: 16, width: 40, height: 40, borderRadius: 20, alignItems: "center", justifyContent: "center" },
  content: { paddingTop: 20, gap: 16 },
  titleRow: { flexDirection: "row", alignItems: "flex-start", gap: 10 },
  plantName: { fontSize: 28, fontFamily: "DMSans_700Bold", letterSpacing: -0.5 },
  plantSci: { fontSize: 15, fontFamily: "DMSans_400Regular", fontStyle: "italic", marginTop: 2 },
  locationBadge: { flexDirection: "row", alignItems: "center", gap: 4, paddingHorizontal: 10, paddingVertical: 5, borderRadius: 20, marginTop: 6 },
  locationText: { fontSize: 12, fontFamily: "DMSans_500Medium" },
  infoCard: { borderRadius: 14, borderWidth: 1, overflow: "hidden" },
  infoRow: { flexDirection: "row", justifyContent: "space-between", paddingHorizontal: 16, paddingVertical: 12 },
  infoLabel: { fontSize: 14, fontFamily: "DMSans_400Regular" },
  infoValue: { fontSize: 14, fontFamily: "DMSans_600SemiBold", textAlign: "right", flex: 1, paddingLeft: 12 },
  infoDivider: { height: 1, marginHorizontal: 16 },
  notesCard: { borderRadius: 14, borderWidth: 1, padding: 16, gap: 6 },
  notesLabel: { fontSize: 11, fontFamily: "DMSans_600SemiBold", textTransform: "uppercase", letterSpacing: 0.6 },
  notesText: { fontSize: 14, fontFamily: "DMSans_400Regular", lineHeight: 20 },
  scheduleHeader: { flexDirection: "row", justifyContent: "space-between", alignItems: "center", marginBottom: 12 },
  sectionTitle: { fontSize: 18, fontFamily: "DMSans_700Bold" },
  taskCount: { fontSize: 12, fontFamily: "DMSans_400Regular" },
  monthLabel: { fontSize: 10, fontFamily: "DMSans_600SemiBold", textTransform: "uppercase", letterSpacing: 0.8 },
  taskRow: { flexDirection: "row", alignItems: "center", gap: 12, padding: 12, borderRadius: 12, borderWidth: 1 },
  taskIcon: { width: 30, height: 30, borderRadius: 8, alignItems: "center", justifyContent: "center" },
  taskLabel: { fontSize: 14, fontFamily: "DMSans_500Medium" },
  taskDue: { fontSize: 12, fontFamily: "DMSans_400Regular", marginTop: 1 },
  completeBtn: { width: 30, height: 30, borderRadius: 8, alignItems: "center", justifyContent: "center" },
  showMoreBtn: { flexDirection: "row", alignItems: "center", justifyContent: "center", gap: 6, paddingVertical: 12, borderRadius: 12, borderWidth: 1, marginTop: 8 },
  showMoreText: { fontSize: 14, fontFamily: "DMSans_500Medium" },
  emptySchedule: { padding: 24, borderRadius: 14, borderWidth: 1, alignItems: "center", gap: 8 },
  emptyScheduleText: { fontSize: 14, fontFamily: "DMSans_400Regular" },
});
