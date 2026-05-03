import {
  useGetPlant,
  useListTasks,
  useCompleteTask,
} from "@workspace/api-client-react";
import { Feather } from "@expo/vector-icons";
import * as Haptics from "expo-haptics";
import { Image } from "expo-image";
import { router, useLocalSearchParams } from "expo-router";
import React, { useCallback } from "react";
import {
  ActivityIndicator,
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

function InfoRow({ label, value }: { label: string; value: string }) {
  const colors = useColors();
  return (
    <View style={styles.infoRow}>
      <Text style={[styles.infoLabel, { color: colors.mutedForeground }]}>{label}</Text>
      <Text style={[styles.infoValue, { color: colors.foreground }]}>{value}</Text>
    </View>
  );
}

export default function PlantDetailScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const plantId = Number(id);
  const colors = useColors();
  const insets = useSafeAreaInsets();
  const qc = useQueryClient();

  const { data: plant, isLoading } = useGetPlant(plantId);
  const { data: upcomingTasks } = useListTasks({ plantId, limit: 10 });
  const { mutate: complete, isPending: isCompleting, variables: completingVars } = useCompleteTask();

  const handleComplete = useCallback(
    (taskId: number) => {
      Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success);
      complete(
        { taskId },
        {
          onSettled: () => {
            qc.invalidateQueries({ queryKey: ["/api/tasks"] });
          },
        }
      );
    },
    [complete, qc]
  );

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
  const futureTasks = (upcomingTasks ?? [])
    .filter((t) => !t.completed)
    .slice(0, 8);

  return (
    <ScrollView
      style={{ backgroundColor: colors.background }}
      contentContainerStyle={{ paddingBottom: bottomPad + 100 }}
      showsVerticalScrollIndicator={false}
    >
      <View style={{ position: "relative" }}>
        {plant.photoUrl ? (
          <Image
            source={{ uri: plant.photoUrl }}
            style={[styles.photo, { height: 280 + topPad }]}
            contentFit="cover"
          />
        ) : (
          <View
            style={[
              styles.photo,
              { height: 280 + topPad, backgroundColor: colors.sageLight },
            ]}
          >
            <Feather name="feather" size={60} color={colors.sage} />
          </View>
        )}

        <Pressable
          style={[
            styles.backBtn,
            { top: topPad + 12, backgroundColor: "rgba(28,58,40,0.55)" },
          ]}
          onPress={() => router.back()}
        >
          <Feather name="arrow-left" size={20} color="#fff" />
        </Pressable>
      </View>

      <View style={[styles.content, { paddingHorizontal: 20 }]}>
        <View style={styles.titleRow}>
          <View style={{ flex: 1 }}>
            <Text style={[styles.plantName, { color: colors.forest }]}>
              {displayName}
            </Text>
            {plant.scientificName ? (
              <Text style={[styles.plantSci, { color: colors.mutedForeground }]}>
                {plant.scientificName}
              </Text>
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

        <View style={[styles.infoCard, { backgroundColor: colors.card, borderColor: colors.border }]}>
          {plant.plantType ? <InfoRow label="Type" value={plant.plantType} /> : null}
          {plant.wateringFrequencyDays ? (
            <>
              <View style={[styles.infoDivider, { backgroundColor: colors.border }]} />
              <InfoRow
                label="Watering"
                value={`Every ${plant.wateringFrequencyDays} day${plant.wateringFrequencyDays !== 1 ? "s" : ""}`}
              />
            </>
          ) : null}
          {plant.nextWateringDate ? (
            <>
              <View style={[styles.infoDivider, { backgroundColor: colors.border }]} />
              <InfoRow
                label="Next watering"
                value={new Date(plant.nextWateringDate).toLocaleDateString("en-US", {
                  month: "short",
                  day: "numeric",
                })}
              />
            </>
          ) : null}
          {plant.sunlight ? (
            <>
              <View style={[styles.infoDivider, { backgroundColor: colors.border }]} />
              <InfoRow label="Sunlight" value={plant.sunlight} />
            </>
          ) : null}
          {plant.soil ? (
            <>
              <View style={[styles.infoDivider, { backgroundColor: colors.border }]} />
              <InfoRow label="Soil" value={plant.soil} />
            </>
          ) : null}
          {plant.potSize ? (
            <>
              <View style={[styles.infoDivider, { backgroundColor: colors.border }]} />
              <InfoRow label="Pot size" value={plant.potSize} />
            </>
          ) : null}
          {plant.acquiredDate ? (
            <>
              <View style={[styles.infoDivider, { backgroundColor: colors.border }]} />
              <InfoRow
                label="Acquired"
                value={new Date(plant.acquiredDate).toLocaleDateString("en-US", {
                  month: "short",
                  day: "numeric",
                  year: "numeric",
                })}
              />
            </>
          ) : null}
        </View>

        {plant.notes ? (
          <View style={[styles.notesCard, { backgroundColor: colors.card, borderColor: colors.border }]}>
            <Text style={[styles.notesLabel, { color: colors.mutedForeground }]}>Notes</Text>
            <Text style={[styles.notesText, { color: colors.foreground }]}>{plant.notes}</Text>
          </View>
        ) : null}

        {futureTasks.length > 0 && (
          <View>
            <Text style={[styles.sectionTitle, { color: colors.forest }]}>
              Upcoming Tasks
            </Text>
            <View style={styles.taskList}>
              {futureTasks.map((task) => {
                const color = taskAccent(task.taskType, colors);
                const bg = taskBg(task.taskType, colors);
                const due = task.dueDate
                  ? new Date(task.dueDate).toLocaleDateString("en-US", {
                      month: "short",
                      day: "numeric",
                    })
                  : "";
                return (
                  <View
                    key={task.id}
                    style={[
                      styles.taskRow,
                      { backgroundColor: colors.card, borderColor: colors.border },
                    ]}
                  >
                    <View style={[styles.taskIcon, { backgroundColor: bg }]}>
                      {taskIcon(task.taskType, color)}
                    </View>
                    <View style={{ flex: 1 }}>
                      <Text style={[styles.taskLabel, { color: colors.foreground }]}>
                        {taskTypeLabel(task.taskType)}
                      </Text>
                      {due ? (
                        <Text style={[styles.taskDue, { color: colors.mutedForeground }]}>
                          {due}
                        </Text>
                      ) : null}
                    </View>
                    <Pressable
                      style={({ pressed }) => [
                        styles.completeBtn,
                        {
                          backgroundColor: colors.forest,
                          opacity: pressed ? 0.7 : 1,
                        },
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
        )}
      </View>
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  center: { flex: 1, alignItems: "center", justifyContent: "center" },
  photo: {
    width: "100%",
    alignItems: "center",
    justifyContent: "center",
  },
  backBtn: {
    position: "absolute",
    left: 16,
    width: 40,
    height: 40,
    borderRadius: 20,
    alignItems: "center",
    justifyContent: "center",
  },
  content: {
    paddingTop: 20,
    gap: 16,
  },
  titleRow: {
    flexDirection: "row",
    alignItems: "flex-start",
    gap: 10,
  },
  plantName: {
    fontSize: 28,
    fontFamily: "DMSans_700Bold",
    letterSpacing: -0.5,
  },
  plantSci: {
    fontSize: 15,
    fontFamily: "DMSans_400Regular",
    fontStyle: "italic",
    marginTop: 2,
  },
  locationBadge: {
    flexDirection: "row",
    alignItems: "center",
    gap: 4,
    paddingHorizontal: 10,
    paddingVertical: 5,
    borderRadius: 20,
    marginTop: 6,
  },
  locationText: {
    fontSize: 12,
    fontFamily: "DMSans_500Medium",
  },
  infoCard: {
    borderRadius: 14,
    borderWidth: 1,
    overflow: "hidden",
  },
  infoRow: {
    flexDirection: "row",
    justifyContent: "space-between",
    paddingHorizontal: 16,
    paddingVertical: 12,
  },
  infoLabel: {
    fontSize: 14,
    fontFamily: "DMSans_400Regular",
  },
  infoValue: {
    fontSize: 14,
    fontFamily: "DMSans_600SemiBold",
    textAlign: "right",
    flex: 1,
    paddingLeft: 12,
  },
  infoDivider: {
    height: 1,
    marginHorizontal: 16,
  },
  notesCard: {
    borderRadius: 14,
    borderWidth: 1,
    padding: 16,
    gap: 6,
  },
  notesLabel: {
    fontSize: 11,
    fontFamily: "DMSans_600SemiBold",
    textTransform: "uppercase",
    letterSpacing: 0.6,
  },
  notesText: {
    fontSize: 14,
    fontFamily: "DMSans_400Regular",
    lineHeight: 20,
  },
  sectionTitle: {
    fontSize: 18,
    fontFamily: "DMSans_700Bold",
    marginBottom: 4,
  },
  taskList: { gap: 8 },
  taskRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: 12,
    padding: 12,
    borderRadius: 12,
    borderWidth: 1,
  },
  taskIcon: {
    width: 30,
    height: 30,
    borderRadius: 8,
    alignItems: "center",
    justifyContent: "center",
  },
  taskLabel: {
    fontSize: 14,
    fontFamily: "DMSans_500Medium",
  },
  taskDue: {
    fontSize: 12,
    fontFamily: "DMSans_400Regular",
    marginTop: 1,
  },
  completeBtn: {
    width: 30,
    height: 30,
    borderRadius: 8,
    alignItems: "center",
    justifyContent: "center",
  },
});
