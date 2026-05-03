import { useListPlants, useListTasks, useCompleteTask } from "@workspace/api-client-react";
import { Feather } from "@expo/vector-icons";
import * as Haptics from "expo-haptics";
import React, { useCallback, useMemo, useState } from "react";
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

const TASK_TYPES = ["watering", "fertilizing", "pruning", "seasonal"] as const;

function toDateStr(d: Date) {
  return d.toISOString().split("T")[0];
}

function getWeekDays(anchorDate: Date): Date[] {
  const d = new Date(anchorDate);
  const dayOfWeek = d.getDay();
  const monday = new Date(d);
  monday.setDate(d.getDate() - ((dayOfWeek + 6) % 7));
  return Array.from({ length: 7 }, (_, i) => {
    const day = new Date(monday);
    day.setDate(monday.getDate() + i);
    return day;
  });
}

function taskIcon(taskType: string, color: string) {
  const size = 15;
  if (taskType === "watering") return <Feather name="droplet" size={size} color={color} />;
  if (taskType === "fertilizing") return <Feather name="zap" size={size} color={color} />;
  if (taskType === "pruning") return <Feather name="scissors" size={size} color={color} />;
  return <Feather name="sun" size={size} color={color} />;
}

function taskAccentColor(taskType: string, colors: ReturnType<typeof useColors>) {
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

function TaskRow({
  task,
  plantName,
  onComplete,
  isCompleting,
}: {
  task: Task;
  plantName: string;
  onComplete: () => void;
  isCompleting: boolean;
}) {
  const colors = useColors();
  const color = taskAccentColor(task.taskType, colors);
  const bg = taskBg(task.taskType, colors);

  return (
    <View
      style={[
        styles.taskRow,
        { backgroundColor: colors.card, borderColor: colors.border },
      ]}
    >
      <View style={[styles.taskRowIcon, { backgroundColor: bg }]}>
        {taskIcon(task.taskType, color)}
      </View>
      <Text
        style={[styles.taskRowName, { color: colors.foreground }]}
        numberOfLines={1}
      >
        {plantName}
      </Text>
      {!task.completed && (
        <Pressable
          style={({ pressed }) => [
            styles.taskRowCheck,
            {
              backgroundColor: colors.forest,
              opacity: pressed ? 0.7 : 1,
            },
          ]}
          onPress={onComplete}
          disabled={isCompleting}
        >
          {isCompleting ? (
            <ActivityIndicator size="small" color={colors.cream} />
          ) : (
            <Feather name="check" size={14} color={colors.cream} />
          )}
        </Pressable>
      )}
      {task.completed && (
        <View style={[styles.taskRowCheck, { backgroundColor: colors.sageLight }]}>
          <Feather name="check" size={14} color={colors.sage} />
        </View>
      )}
    </View>
  );
}

export default function CalendarScreen() {
  const colors = useColors();
  const insets = useSafeAreaInsets();
  const qc = useQueryClient();

  const today = new Date();
  const [selectedDate, setSelectedDate] = useState<Date>(today);
  const [weekAnchor, setWeekAnchor] = useState<Date>(today);

  const weekDays = useMemo(() => getWeekDays(weekAnchor), [weekAnchor]);

  const dateFrom = toDateStr(weekDays[0]);
  const dateTo = toDateStr(weekDays[6]);

  const { data: tasks, isLoading } = useListTasks({ dateFrom, dateTo, limit: 200 });
  const { data: plants } = useListPlants();
  const { mutate: complete, isPending: isCompleting, variables: completingVars } = useCompleteTask();

  const plantMap = useMemo(() => {
    const m: Record<number, string> = {};
    for (const p of plants ?? []) m[p.id] = p.nickname ?? p.commonName;
    return m;
  }, [plants]);

  const selectedStr = toDateStr(selectedDate);
  const dayTasks = useMemo(
    () => (tasks ?? []).filter((t) => t.dueDate === selectedStr),
    [tasks, selectedStr]
  );

  const handleComplete = useCallback(
    (taskId: number) => {
      Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success);
      complete(
        { taskId },
        {
          onSettled: () => {
            qc.invalidateQueries({ queryKey: ["/api/tasks"] });
            qc.invalidateQueries({ queryKey: ["/api/streak"] });
          },
        }
      );
    },
    [complete, qc]
  );

  const tasksByType = useMemo(() => {
    const groups: Record<string, Task[]> = {};
    for (const t of dayTasks) {
      if (!groups[t.taskType]) groups[t.taskType] = [];
      groups[t.taskType].push(t);
    }
    return groups;
  }, [dayTasks]);

  const topPad = Platform.OS === "web" ? Math.max(insets.top, 67) : insets.top;
  const bottomPad = Platform.OS === "web" ? Math.max(insets.bottom, 34) : insets.bottom;
  const todayStr = toDateStr(today);

  const weekTaskCounts = useMemo(() => {
    const counts: Record<string, number> = {};
    for (const t of tasks ?? []) {
      if (!t.completed && t.dueDate) {
        counts[t.dueDate] = (counts[t.dueDate] ?? 0) + 1;
      }
    }
    return counts;
  }, [tasks]);

  return (
    <View style={[styles.container, { backgroundColor: colors.background }]}>
      <View style={[styles.headerBar, { paddingTop: topPad + 16, borderBottomColor: colors.border }]}>
        <Pressable onPress={() => {
          const prev = new Date(weekAnchor);
          prev.setDate(prev.getDate() - 7);
          setWeekAnchor(prev);
          setSelectedDate(prev);
        }}>
          <Feather name="chevron-left" size={22} color={colors.forest} />
        </Pressable>

        <Text style={[styles.monthLabel, { color: colors.forest }]}>
          {weekDays[0].toLocaleDateString("en-US", { month: "long" })}
          {weekDays[0].getMonth() !== weekDays[6].getMonth()
            ? ` – ${weekDays[6].toLocaleDateString("en-US", { month: "long" })}`
            : ""}
        </Text>

        <Pressable onPress={() => {
          const next = new Date(weekAnchor);
          next.setDate(next.getDate() + 7);
          setWeekAnchor(next);
          setSelectedDate(next);
        }}>
          <Feather name="chevron-right" size={22} color={colors.forest} />
        </Pressable>
      </View>

      <View style={[styles.weekStrip, { borderBottomColor: colors.border }]}>
        {weekDays.map((day) => {
          const ds = toDateStr(day);
          const isSelected = ds === selectedStr;
          const isToday = ds === todayStr;
          const count = weekTaskCounts[ds] ?? 0;
          return (
            <Pressable
              key={ds}
              style={[
                styles.dayCell,
                isSelected && { backgroundColor: colors.forest, borderRadius: 12 },
              ]}
              onPress={() => setSelectedDate(day)}
            >
              <Text
                style={[
                  styles.dayLetter,
                  { color: isSelected ? colors.cream : colors.mutedForeground },
                ]}
              >
                {day.toLocaleDateString("en-US", { weekday: "narrow" })}
              </Text>
              <Text
                style={[
                  styles.dayNum,
                  {
                    color: isSelected
                      ? colors.cream
                      : isToday
                      ? colors.terracotta
                      : colors.forest,
                    fontFamily: isToday ? "DMSans_700Bold" : "DMSans_500Medium",
                  },
                ]}
              >
                {day.getDate()}
              </Text>
              {count > 0 && (
                <View
                  style={[
                    styles.dayDot,
                    { backgroundColor: isSelected ? colors.cream : colors.sage },
                  ]}
                />
              )}
            </Pressable>
          );
        })}
      </View>

      <ScrollView
        style={{ flex: 1 }}
        contentContainerStyle={[styles.dayContent, { paddingBottom: bottomPad + 100 }]}
        showsVerticalScrollIndicator={false}
      >
        <Text style={[styles.dayHeading, { color: colors.forest }]}>
          {selectedDate.toLocaleDateString("en-US", {
            weekday: "long",
            month: "long",
            day: "numeric",
          })}
        </Text>

        {isLoading ? (
          <ActivityIndicator color={colors.sage} style={{ marginTop: 24 }} />
        ) : dayTasks.length === 0 ? (
          <View style={[styles.emptyDay, { backgroundColor: colors.card, borderColor: colors.border }]}>
            <Feather name="calendar" size={26} color={colors.sage} />
            <Text style={[styles.emptyDayText, { color: colors.mutedForeground }]}>
              Nothing scheduled
            </Text>
          </View>
        ) : (
          TASK_TYPES.filter((t) => tasksByType[t]?.length).map((type) => (
            <View key={type} style={styles.typeGroup}>
              <Text style={[styles.typeLabel, { color: colors.mutedForeground }]}>
                {type.charAt(0).toUpperCase() + type.slice(1)}
              </Text>
              <View style={styles.typeRows}>
                {tasksByType[type].map((task) => (
                  <TaskRow
                    key={task.id}
                    task={task}
                    plantName={plantMap[task.plantId] ?? "Plant"}
                    onComplete={() => handleComplete(task.id)}
                    isCompleting={isCompleting && completingVars?.taskId === task.id}
                  />
                ))}
              </View>
            </View>
          ))
        )}
      </ScrollView>
    </View>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1 },
  headerBar: {
    flexDirection: "row",
    alignItems: "flex-end",
    justifyContent: "space-between",
    paddingHorizontal: 20,
    paddingBottom: 14,
    borderBottomWidth: 1,
  },
  monthLabel: {
    fontSize: 18,
    fontFamily: "DMSans_700Bold",
  },
  weekStrip: {
    flexDirection: "row",
    paddingHorizontal: 12,
    paddingVertical: 10,
    borderBottomWidth: 1,
    gap: 2,
  },
  dayCell: {
    flex: 1,
    alignItems: "center",
    paddingVertical: 8,
    gap: 2,
  },
  dayLetter: {
    fontSize: 11,
    fontFamily: "DMSans_500Medium",
    textTransform: "uppercase",
  },
  dayNum: {
    fontSize: 17,
  },
  dayDot: {
    width: 5,
    height: 5,
    borderRadius: 3,
  },
  dayContent: {
    paddingHorizontal: 18,
    paddingTop: 16,
    gap: 20,
  },
  dayHeading: {
    fontSize: 20,
    fontFamily: "DMSans_700Bold",
    marginBottom: 4,
  },
  typeGroup: {
    gap: 8,
  },
  typeLabel: {
    fontSize: 12,
    fontFamily: "DMSans_600SemiBold",
    textTransform: "uppercase",
    letterSpacing: 0.6,
  },
  typeRows: {
    gap: 8,
  },
  taskRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: 12,
    padding: 12,
    borderRadius: 12,
    borderWidth: 1,
  },
  taskRowIcon: {
    width: 30,
    height: 30,
    borderRadius: 8,
    alignItems: "center",
    justifyContent: "center",
  },
  taskRowName: {
    flex: 1,
    fontSize: 15,
    fontFamily: "DMSans_500Medium",
  },
  taskRowCheck: {
    width: 30,
    height: 30,
    borderRadius: 8,
    alignItems: "center",
    justifyContent: "center",
  },
  emptyDay: {
    padding: 28,
    borderRadius: 14,
    borderWidth: 1,
    alignItems: "center",
    gap: 8,
  },
  emptyDayText: {
    fontSize: 15,
    fontFamily: "DMSans_400Regular",
  },
});
