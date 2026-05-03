import { useListPlants } from "@workspace/api-client-react";
import { Feather } from "@expo/vector-icons";
import { Image } from "expo-image";
import { router } from "expo-router";
import React from "react";
import {
  ActivityIndicator,
  FlatList,
  Platform,
  Pressable,
  RefreshControl,
  StyleSheet,
  Text,
  View,
} from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { useQueryClient } from "@tanstack/react-query";

import { useColors } from "@/hooks/useColors";
import type { Plant } from "@workspace/api-client-react";

function PlantCard({ plant }: { plant: Plant }) {
  const colors = useColors();

  const displayName = plant.nickname ?? plant.commonName;
  const subName = plant.nickname ? plant.commonName : plant.scientificName;

  const nextTask = plant.nextTask?.dueDate
    ? (() => {
        const d = new Date(plant.nextTask!.dueDate + "T12:00:00");
        const today = new Date();
        today.setHours(0, 0, 0, 0);
        d.setHours(0, 0, 0, 0);
        const diff = Math.round((d.getTime() - today.getTime()) / 86400000);
        const label = plant.nextTask!.taskType.charAt(0).toUpperCase() + plant.nextTask!.taskType.slice(1);
        if (diff < 0) return { label: `${label} overdue`, urgent: true };
        if (diff === 0) return { label: `${label} today`, urgent: true };
        if (diff === 1) return { label: `${label} tomorrow`, urgent: false };
        return { label: `${label} in ${diff}d`, urgent: false };
      })()
    : null;

  return (
    <Pressable
      style={({ pressed }) => [
        styles.plantCard,
        {
          backgroundColor: colors.card,
          borderColor: colors.border,
          opacity: pressed ? 0.88 : 1,
        },
      ]}
      onPress={() => router.push(`/plant/${plant.id}`)}
    >
      {plant.displayPhotoUrl ? (
        <Image
          source={{ uri: plant.displayPhotoUrl }}
          style={styles.plantPhoto}
          contentFit="cover"
        />
      ) : (
        <View style={[styles.plantPhoto, { backgroundColor: colors.sageLight }]}>
          <Feather name="feather" size={26} color={colors.sage} />
        </View>
      )}

      <View style={styles.plantInfo}>
        <Text style={[styles.plantName, { color: colors.forest }]} numberOfLines={1}>
          {displayName}
        </Text>
        {subName ? (
          <Text style={[styles.plantSub, { color: colors.mutedForeground }]} numberOfLines={1}>
            {subName}
          </Text>
        ) : null}

        <View style={styles.plantMeta}>
          {plant.locationType ? (
            <View style={[styles.metaBadge, { backgroundColor: colors.sageLight }]}>
              <Feather
                name={plant.locationType === "indoor" ? "home" : "sun"}
                size={11}
                color={colors.sage}
              />
              <Text style={[styles.metaBadgeText, { color: colors.sage }]}>
                {plant.locationType.charAt(0).toUpperCase() + plant.locationType.slice(1)}
              </Text>
            </View>
          ) : null}

          {nextTask ? (
            <View
              style={[
                styles.metaBadge,
                {
                  backgroundColor: nextTask.urgent ? "#fdeaea" : colors.waterBlue,
                },
              ]}
            >
              <Feather
                name="droplet"
                size={11}
                color={nextTask.urgent ? "#c0572a" : "#4da6c8"}
              />
              <Text
                style={[
                  styles.metaBadgeText,
                  { color: nextTask.urgent ? "#c0572a" : "#4da6c8" },
                ]}
              >
                {nextTask.label}
              </Text>
            </View>
          ) : null}
        </View>
      </View>

      <Feather name="chevron-right" size={18} color={colors.border} />
    </Pressable>
  );
}

export default function GardenScreen() {
  const colors = useColors();
  const insets = useSafeAreaInsets();
  const qc = useQueryClient();
  const [refreshing, setRefreshing] = React.useState(false);

  const { data: plants, isLoading } = useListPlants();

  const onRefresh = async () => {
    setRefreshing(true);
    await qc.invalidateQueries({ queryKey: ["/api/plants"] });
    setRefreshing(false);
  };

  const topPad =
    Platform.OS === "web" ? Math.max(insets.top, 67) : insets.top;
  const bottomPad =
    Platform.OS === "web" ? Math.max(insets.bottom, 34) : insets.bottom;

  return (
    <View style={[styles.container, { backgroundColor: colors.background }]}>
      <View
        style={[
          styles.headerBar,
          { paddingTop: topPad + 16, borderBottomColor: colors.border },
        ]}
      >
        <Text style={[styles.headerTitle, { color: colors.forest }]}>Garden</Text>
        <Text style={[styles.headerCount, { color: colors.mutedForeground }]}>
          {plants?.length ?? 0} plants
        </Text>
      </View>

      {isLoading ? (
        <ActivityIndicator color={colors.sage} style={{ marginTop: 40 }} />
      ) : (plants?.length ?? 0) === 0 ? (
        <View style={styles.emptyState}>
          <Feather name="feather" size={40} color={colors.sage} />
          <Text style={[styles.emptyTitle, { color: colors.forest }]}>
            No plants yet
          </Text>
          <Text style={[styles.emptyText, { color: colors.mutedForeground }]}>
            Add plants via the web app to get started.
          </Text>
        </View>
      ) : (
        <FlatList
          data={plants}
          keyExtractor={(p) => String(p.id)}
          renderItem={({ item }) => <PlantCard plant={item} />}
          contentContainerStyle={[
            styles.listContent,
            { paddingBottom: bottomPad + 100 },
          ]}
          showsVerticalScrollIndicator={false}
          refreshControl={
            <RefreshControl
              refreshing={refreshing}
              onRefresh={onRefresh}
              tintColor={colors.sage}
            />
          }
          scrollEnabled={!!plants?.length}
        />
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
  },
  headerBar: {
    paddingHorizontal: 20,
    paddingBottom: 16,
    flexDirection: "row",
    alignItems: "flex-end",
    justifyContent: "space-between",
    borderBottomWidth: 1,
  },
  headerTitle: {
    fontSize: 32,
    fontFamily: "DMSans_700Bold",
    letterSpacing: -1,
  },
  headerCount: {
    fontSize: 14,
    fontFamily: "DMSans_400Regular",
    marginBottom: 4,
  },
  listContent: {
    paddingHorizontal: 16,
    paddingTop: 12,
    gap: 10,
  },
  plantCard: {
    flexDirection: "row",
    alignItems: "center",
    gap: 14,
    padding: 14,
    borderRadius: 16,
    borderWidth: 1,
  },
  plantPhoto: {
    width: 60,
    height: 60,
    borderRadius: 12,
    alignItems: "center",
    justifyContent: "center",
  },
  plantInfo: {
    flex: 1,
    gap: 4,
  },
  plantName: {
    fontSize: 16,
    fontFamily: "DMSans_600SemiBold",
  },
  plantSub: {
    fontSize: 13,
    fontFamily: "DMSans_400Regular",
    fontStyle: "italic",
  },
  plantMeta: {
    flexDirection: "row",
    flexWrap: "wrap",
    gap: 6,
    marginTop: 4,
  },
  metaBadge: {
    flexDirection: "row",
    alignItems: "center",
    gap: 4,
    paddingHorizontal: 8,
    paddingVertical: 3,
    borderRadius: 20,
  },
  metaBadgeText: {
    fontSize: 11,
    fontFamily: "DMSans_500Medium",
  },
  emptyState: {
    flex: 1,
    alignItems: "center",
    justifyContent: "center",
    gap: 10,
    paddingHorizontal: 40,
  },
  emptyTitle: {
    fontSize: 20,
    fontFamily: "DMSans_600SemiBold",
  },
  emptyText: {
    fontSize: 15,
    fontFamily: "DMSans_400Regular",
    textAlign: "center",
    lineHeight: 22,
  },
});
