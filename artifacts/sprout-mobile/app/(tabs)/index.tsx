import {
  useCompleteTask,
  useGetDashboardSummary,
  useGetMe,
  useGetStreak,
  useListPlants,
  useListTasks,
} from "@workspace/api-client-react";
import { Feather } from "@expo/vector-icons";
import * as Haptics from "expo-haptics";
import { Image } from "expo-image";
import { router } from "expo-router";
import React, { useCallback } from "react";
import {
  ActivityIndicator,
  FlatList,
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
import type { Task } from "@workspace/api-client-react";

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
          qc.invalidateQueries({ queryKey: ["/api/streak"] });
          qc.invalidateQueries({ queryKey: ["/api/dashboard/summary"] });
        },
      }
    );
  }, [complete, task.id, qc]);

  const color = taskColor(task.taskType, colors);
  const bg = taskBg(task.taskType, colors);

  return (
    <View
      style={[
        styles.taskCard,
        { backgroundColor: colors.card, borderColor: colors.border },
      ]}
    >
      <View style={[styles.taskIconBadge, { backgroundColor: bg }]}>
        {taskIcon(task.taskType, color)}
      </View>

      <View style={styles.taskInfo}>
        <Text style={[styles.taskPlant, { color: colors.foreground }]} numberOfLines={1}>
          {plantName}
        </Text>
        <Text style={[styles.taskType, { color: colors.mutedForeground }]}>
          {task.taskType.charAt(0).toUpperCase() + task.taskType.slice(1)}
        </Text>
      </View>

      {plantPhoto ? (
        <Image source={{ uri: plantPhoto }} style={styles.taskPlantThumb} contentFit="cover" />
      ) : (
        <View style={[styles.taskPlantThumb, { backgroundColor: colors.sageLight }]}>
          <Feather name="feather" size={14} color={colors.sage} />
        </View>
      )}

      <Pressable
        style={({ pressed }) => [
          styles.completeBtn,
          {
            backgroundColor: task.completed ? colors.sageLight : colors.forest,
            opacity: pressed ? 0.75 : 1,
          },
        ]}
        onPress={task.completed ? undefined : handleComplete}
        disabled={task.completed || isPending}
      >
        {isPending ? (
          <ActivityIndicator size="small" color={colors.cream} />
        ) : (
          <Feather
            name="check"
            size={16}
            color={task.completed ? colors.sage : colors.cream}
          />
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
  const { data: streak } = useGetStreak();
  const { data: summary } = useGetDashboardSummary();
  const { data: plants } = useListPlants();
  const { data: todayTasks, isLoading, refetch } = useListTasks({ date: today });

  const [refreshing, setRefreshing] = React.useState(false);

  const onRefresh = useCallback(async () => {
    setRefreshing(true);
    await qc.invalidateQueries();
    setRefreshing(false);
  }, [qc]);

  const topPad =
    Platform.OS === "web" ? Math.max(insets.top, 67) : insets.top;
  const bottomPad =
    Platform.OS === "web" ? Math.max(insets.bottom, 34) : insets.bottom;

  const plantMap = React.useMemo(() => {
    const m: Record<number, { name: string; photo?: string | null }> = {};
    for (const p of plants ?? []) {
      m[p.id] = { name: p.nickname ?? p.commonName, photo: p.photoUrl };
    }
    return m;
  }, [plants]);

  const incompleteTasks = (todayTasks ?? []).filter((t) => !t.completed);
  const completedTasks = (todayTasks ?? []).filter((t) => t.completed);

  const dateLabel = new Date().toLocaleDateString("en-US", {
    weekday: "long",
    month: "long",
    day: "numeric",
  });

  return (
    <ScrollView
      style={{ backgroundColor: colors.background }}
      contentContainerStyle={[
        styles.scroll,
        { paddingTop: topPad + 20, paddingBottom: bottomPad + 100 },
      ]}
      refreshControl={
        <RefreshControl refreshing={refreshing} onRefresh={onRefresh} tintColor={colors.sage} />
      }
      showsVerticalScrollIndicator={false}
    >
      <View style={styles.header}>
        <View style={styles.headerTop}>
          <View>
            <Text style={[styles.greeting, { color: colors.forest }]}>
              {greetingText(user?.firstName)}
            </Text>
            <Text style={[styles.dateLabel, { color: colors.mutedForeground }]}>
              {dateLabel}
            </Text>
          </View>
          {(streak?.currentStreak ?? 0) > 0 && (
            <View style={[styles.streakBadge, { backgroundColor: colors.amberLight }]}>
              <Feather name="award" size={14} color={colors.amber} />
              <Text style={[styles.streakNum, { color: colors.amber }]}>
                {streak?.currentStreak}
              </Text>
            </View>
          )}
        </View>

        {summary && (
          <View style={styles.statsRow}>
            <View style={[styles.statCard, { backgroundColor: colors.card, borderColor: colors.border }]}>
              <Text style={[styles.statNum, { color: colors.forest }]}>
                {summary.totalPlants}
              </Text>
              <Text style={[styles.statLabel, { color: colors.mutedForeground }]}>Plants</Text>
            </View>
            <View style={[styles.statCard, { backgroundColor: colors.card, borderColor: colors.border }]}>
              <Text style={[styles.statNum, { color: summary.todayTasksCount > 0 ? colors.terracotta : colors.forest }]}>
                {summary.todayTasksCount}
              </Text>
              <Text style={[styles.statLabel, { color: colors.mutedForeground }]}>Due today</Text>
            </View>
            <View style={[styles.statCard, { backgroundColor: colors.card, borderColor: colors.border }]}>
              <Text style={[styles.statNum, { color: colors.forest }]}>
                {summary.completedThisWeek}
              </Text>
              <Text style={[styles.statLabel, { color: colors.mutedForeground }]}>Done this week</Text>
            </View>
          </View>
        )}
      </View>

      <View style={styles.section}>
        <Text style={[styles.sectionTitle, { color: colors.forest }]}>Today</Text>

        {isLoading ? (
          <ActivityIndicator color={colors.sage} style={{ marginTop: 16 }} />
        ) : incompleteTasks.length === 0 ? (
          <View style={[styles.emptyCard, { backgroundColor: colors.card, borderColor: colors.border }]}>
            <Feather name="check-circle" size={28} color={colors.sage} />
            <Text style={[styles.emptyTitle, { color: colors.forest }]}>All done!</Text>
            <Text style={[styles.emptySubtitle, { color: colors.mutedForeground }]}>
              No tasks due today. Great work.
            </Text>
          </View>
        ) : (
          <View style={styles.taskList}>
            {incompleteTasks.map((task) => (
              <TaskCard
                key={task.id}
                task={task}
                plantName={plantMap[task.plantId]?.name ?? "Plant"}
                plantPhoto={plantMap[task.plantId]?.photo}
              />
            ))}
          </View>
        )}
      </View>

      {completedTasks.length > 0 && (
        <View style={styles.section}>
          <Text style={[styles.sectionTitle, { color: colors.mutedForeground }]}>Completed</Text>
          <View style={styles.taskList}>
            {completedTasks.map((task) => (
              <TaskCard
                key={task.id}
                task={task}
                plantName={plantMap[task.plantId]?.name ?? "Plant"}
                plantPhoto={plantMap[task.plantId]?.photo}
              />
            ))}
          </View>
        </View>
      )}
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  scroll: {
    paddingHorizontal: 20,
  },
  header: {
    gap: 16,
    marginBottom: 28,
  },
  headerTop: {
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "flex-start",
  },
  greeting: {
    fontSize: 26,
    fontFamily: "DMSans_700Bold",
    letterSpacing: -0.5,
  },
  dateLabel: {
    fontSize: 14,
    fontFamily: "DMSans_400Regular",
    marginTop: 2,
  },
  streakBadge: {
    flexDirection: "row",
    alignItems: "center",
    gap: 4,
    paddingHorizontal: 10,
    paddingVertical: 6,
    borderRadius: 20,
  },
  streakNum: {
    fontSize: 15,
    fontFamily: "DMSans_700Bold",
  },
  statsRow: {
    flexDirection: "row",
    gap: 10,
  },
  statCard: {
    flex: 1,
    padding: 14,
    borderRadius: 12,
    borderWidth: 1,
    alignItems: "center",
    gap: 2,
  },
  statNum: {
    fontSize: 22,
    fontFamily: "DMSans_700Bold",
  },
  statLabel: {
    fontSize: 11,
    fontFamily: "DMSans_400Regular",
    textAlign: "center",
  },
  section: {
    marginBottom: 28,
  },
  sectionTitle: {
    fontSize: 18,
    fontFamily: "DMSans_700Bold",
    marginBottom: 12,
  },
  taskList: {
    gap: 10,
  },
  taskCard: {
    flexDirection: "row",
    alignItems: "center",
    gap: 12,
    padding: 14,
    borderRadius: 14,
    borderWidth: 1,
  },
  taskIconBadge: {
    width: 36,
    height: 36,
    borderRadius: 10,
    alignItems: "center",
    justifyContent: "center",
  },
  taskInfo: {
    flex: 1,
  },
  taskPlant: {
    fontSize: 15,
    fontFamily: "DMSans_600SemiBold",
  },
  taskType: {
    fontSize: 13,
    fontFamily: "DMSans_400Regular",
    marginTop: 1,
  },
  taskPlantThumb: {
    width: 36,
    height: 36,
    borderRadius: 8,
    alignItems: "center",
    justifyContent: "center",
  },
  completeBtn: {
    width: 36,
    height: 36,
    borderRadius: 10,
    alignItems: "center",
    justifyContent: "center",
  },
  emptyCard: {
    padding: 28,
    borderRadius: 16,
    borderWidth: 1,
    alignItems: "center",
    gap: 8,
  },
  emptyTitle: {
    fontSize: 17,
    fontFamily: "DMSans_600SemiBold",
  },
  emptySubtitle: {
    fontSize: 14,
    fontFamily: "DMSans_400Regular",
    textAlign: "center",
  },
});
