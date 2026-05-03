import {
  useGetMe,
  useListPlants,
} from "@workspace/api-client-react";
import { Feather } from "@expo/vector-icons";
import { Image } from "expo-image";
import { router } from "expo-router";
import React, { useMemo } from "react";
import {
  Platform,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  View,
} from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";

import { useColors } from "@/hooks/useColors";
import { getMonthlyDayLengths } from "@/lib/sunCalc";

interface ClimateProfile {
  zone?: string;
  displayName?: string;
  lat?: number;
  lon?: number;
  lastFrost?: string | null;
  lastFrostSafe?: string | null;
  firstFrost?: string | null;
  growingSeasonDays?: number;
  frostFree?: boolean;
}

function currentSeason(): "spring" | "summer" | "fall" | "winter" {
  const m = new Date().getMonth();
  if ([2, 3, 4].includes(m)) return "spring";
  if ([5, 6, 7].includes(m)) return "summer";
  if ([8, 9, 10].includes(m)) return "fall";
  return "winter";
}

function seasonEmoji(s: string) {
  return s === "spring" ? "🌱" : s === "summer" ? "☀️" : s === "fall" ? "🍂" : "❄️";
}

function parseMMDD(mmdd: string | null | undefined, year: number): Date | null {
  if (!mmdd) return null;
  const [mm, dd] = mmdd.split("-").map(Number);
  if (!mm || !dd) return null;
  return new Date(year, mm - 1, dd);
}

function formatShortDate(d: Date) {
  return d.toLocaleDateString("en-US", { month: "short", day: "numeric" });
}

function differenceInDays(a: Date, b: Date) {
  return Math.round((a.getTime() - b.getTime()) / 86400000);
}

function DaylightChart({ lat, lon }: { lat: number; lon: number }) {
  const colors = useColors();
  const data = useMemo(() => getMonthlyDayLengths(lat, lon), [lat, lon]);
  const maxHours = Math.max(...data.map(d => d.hours));
  const minHours = Math.min(...data.map(d => d.hours));
  const currentMonth = new Date().getMonth();

  const seasonColors: Record<string, string> = {
    spring: "#3d7a52",
    summer: "#c0572a",
    fall: "#c97d1a",
    winter: "#4a9ab5",
  };

  return (
    <View style={[styles.card, { backgroundColor: colors.parchment, borderColor: colors.border }]}>
      <Text style={[styles.cardLabel, { color: colors.sage }]}>Daylight through the year</Text>
      <Text style={[styles.cardSub, { color: colors.sage }]}>{maxHours}h peak · {minHours}h low</Text>
      <View style={styles.chartRow}>
        {data.map(({ month, month_index, hours, season }) => {
          const pct = ((hours - minHours) / (maxHours - minHours)) * 100;
          const barHeightPct = 20 + (pct / 100) * 80;
          const isCurrentMonth = month_index === currentMonth;
          const color = seasonColors[season];
          return (
            <View key={month_index} style={[styles.chartBar, { height: 80 }]}>
              <View style={{ flex: 1, justifyContent: "flex-end", width: "100%" }}>
                <View style={{
                  height: `${barHeightPct}%` as unknown as number,
                  backgroundColor: color,
                  opacity: isCurrentMonth ? 1 : 0.45,
                  borderRadius: 2,
                  width: "100%",
                }} />
              </View>
              <Text style={[styles.barLabel, { color: isCurrentMonth ? colors.forest : colors.sage }]}>
                {month}
              </Text>
            </View>
          );
        })}
      </View>
    </View>
  );
}

function SeasonProgress({ cp }: { cp: ClimateProfile }) {
  const colors = useColors();
  const today = new Date();
  const year = today.getFullYear();

  if (cp.frostFree) {
    return (
      <View style={[styles.card, { backgroundColor: colors.parchment, borderColor: colors.border }]}>
        <Text style={[styles.cardLabel, { color: colors.sage }]}>Growing season</Text>
        <Text style={[styles.cardTitle, { color: colors.forest }]}>Year-round growing 🌴</Text>
        <Text style={[styles.cardSub, { color: colors.sage }]}>Frost-free zone — your garden grows all year.</Text>
      </View>
    );
  }

  const safeDate = parseMMDD(cp.lastFrostSafe ?? cp.lastFrost, year);
  const firstFrostDate = parseMMDD(cp.firstFrost, year);
  if (!safeDate || !firstFrostDate) return null;

  const totalDays = differenceInDays(firstFrostDate, safeDate);
  const elapsed = Math.max(0, differenceInDays(today, safeDate));
  const pct = Math.min(100, Math.max(0, Math.round((elapsed / totalDays) * 100)));
  const daysLeft = Math.max(0, differenceInDays(firstFrostDate, today));
  const isActive = today >= safeDate && today <= firstFrostDate;

  return (
    <View style={[styles.card, { backgroundColor: colors.parchment, borderColor: colors.border }]}>
      <View style={styles.cardHeaderRow}>
        <Text style={[styles.cardLabel, { color: colors.sage }]}>Growing season</Text>
        <Text style={[styles.cardSub, { color: colors.sage }]}>{cp.growingSeasonDays ?? totalDays} days total</Text>
      </View>
      <View style={[styles.progressTrack, { backgroundColor: colors.sageLight }]}>
        <View style={[styles.progressFill, { width: `${pct}%` as unknown as number }]} />
      </View>
      <View style={styles.progressLabels}>
        <View>
          <Text style={[styles.progressSubLabel, { color: colors.sage }]}>SAFE TO PLANT</Text>
          <Text style={[styles.progressDate, { color: colors.forest }]}>{formatShortDate(safeDate)}</Text>
        </View>
        {isActive && (
          <View style={{ alignItems: "center" }}>
            <Text style={[styles.daysLeftNum, { color: colors.forest }]}>{daysLeft}</Text>
            <Text style={[styles.progressSubLabel, { color: colors.sage }]}>days left</Text>
          </View>
        )}
        <View style={{ alignItems: "flex-end" }}>
          <Text style={[styles.progressSubLabel, { color: colors.sage }]}>FIRST FROST</Text>
          <Text style={[styles.progressDate, { color: colors.forest }]}>{formatShortDate(firstFrostDate)}</Text>
        </View>
      </View>
    </View>
  );
}

function OnThisDay({ plants }: {
  plants: { id: number; commonName: string; nickname: string | null; displayPhotoUrl?: string | null; createdAt: string }[];
}) {
  const colors = useColors();
  const today = new Date();
  const todayMMDD = `${String(today.getMonth() + 1).padStart(2, "0")}-${String(today.getDate()).padStart(2, "0")}`;
  const thisYear = today.getFullYear();

  const memories = plants.filter(p => {
    if (!p.createdAt) return false;
    const addedYear = new Date(p.createdAt).getFullYear();
    if (addedYear >= thisYear) return false;
    const d = new Date(p.createdAt);
    const addedMMDD = `${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
    return addedMMDD === todayMMDD;
  });

  const oldest = [...plants].sort((a, b) =>
    new Date(a.createdAt ?? 0).getTime() - new Date(b.createdAt ?? 0).getTime()
  ).slice(0, 1)[0];

  const showMemory = memories.length > 0 ? memories[0] : oldest;
  if (!showMemory) return null;

  const yearsAgo = showMemory.createdAt ? thisYear - new Date(showMemory.createdAt).getFullYear() : 0;
  const addedDate = showMemory.createdAt
    ? new Date(showMemory.createdAt).toLocaleDateString("en-US", { month: "long", day: "numeric", year: "numeric" })
    : "";
  const isActualMemory = memories.length > 0 && yearsAgo > 0;
  const photoUrl = showMemory.displayPhotoUrl;

  return (
    <View style={[styles.card, { backgroundColor: colors.parchment, borderColor: colors.border }]}>
      <View style={styles.memoryRow}>
        {photoUrl ? (
          <Image source={{ uri: photoUrl }} style={styles.memoryPhoto} contentFit="cover" />
        ) : (
          <View style={[styles.memoryPhoto, { backgroundColor: colors.sageLight, alignItems: "center", justifyContent: "center" }]}>
            <Text style={{ fontSize: 26 }}>🌿</Text>
          </View>
        )}
        <View style={{ flex: 1 }}>
          <Text style={[styles.cardLabel, { color: colors.sage }]}>
            {isActualMemory ? "On this day" : "Your first plant"}
          </Text>
          <Text style={[styles.cardTitle, { color: colors.forest }]}>
            {showMemory.nickname ?? showMemory.commonName}
          </Text>
          <Text style={[styles.cardSub, { color: colors.sage }]}>
            {isActualMemory
              ? `Added ${yearsAgo} year${yearsAgo !== 1 ? "s" : ""} ago · ${addedDate}`
              : addedDate ? `Added ${addedDate}` : ""}
          </Text>
        </View>
      </View>
    </View>
  );
}

function ComingUp({ plants }: {
  plants: { id: number; commonName: string; nickname: string | null; nextWateringDate?: string | null }[];
}) {
  const colors = useColors();
  const today = new Date(); today.setHours(0, 0, 0, 0);

  const upcoming = plants
    .filter(p => p.nextWateringDate)
    .map(p => ({
      plantId: p.id,
      plantName: p.nickname ?? p.commonName,
      taskTitle: "Water",
      dueDate: p.nextWateringDate!,
    }))
    .sort((a, b) => a.dueDate.localeCompare(b.dueDate))
    .slice(0, 4);

  if (upcoming.length === 0) return null;

  return (
    <View>
      <Text style={[styles.cardLabel, { color: colors.sage, marginBottom: 8 }]}>Coming up</Text>
      <View style={{ gap: 8 }}>
        {upcoming.map((item, i) => {
          const dueDate = new Date(item.dueDate + "T12:00:00");
          const dueDay = new Date(dueDate); dueDay.setHours(0,0,0,0);
          const daysUntil = differenceInDays(dueDay, today);
          const isOverdue = dueDay < today;
          return (
            <Pressable
              key={i}
              style={[styles.comingUpRow, { backgroundColor: colors.parchment, borderColor: colors.border }]}
              onPress={() => router.push(`/plant/${item.plantId}`)}
            >
              <View style={{ flex: 1 }}>
                <Text style={[styles.comingUpTask, { color: colors.forest }]} numberOfLines={1}>{item.taskTitle}</Text>
                <Text style={[styles.comingUpPlant, { color: colors.sage }]} numberOfLines={1}>{item.plantName}</Text>
              </View>
              <Text style={[styles.comingUpDue, { color: isOverdue ? colors.terracotta : colors.sage }]}>
                {isOverdue ? "Overdue" : daysUntil === 0 ? "Today" : daysUntil === 1 ? "Tomorrow" : `In ${daysUntil}d`}
              </Text>
            </Pressable>
          );
        })}
      </View>
    </View>
  );
}

type PlantEntry = {
  id: number;
  commonName: string;
  nickname: string | null;
  displayPhotoUrl?: string | null;
  createdAt: string;
  nextTask?: { dueDate: string; taskType: string; taskTitle: string } | null;
};

export default function MemoryScreen() {
  const colors = useColors();
  const insets = useSafeAreaInsets();
  const { data: me } = useGetMe();
  const { data: plants } = useListPlants();

  const cp = me?.climateProfile as ClimateProfile | null;
  const lat = cp?.lat;
  const lon = cp?.lon;
  const season = currentSeason();
  const hasSunData = lat !== undefined && lon !== undefined;

  const topPad = Platform.OS === "web" ? Math.max(insets.top, 67) : insets.top;
  const bottomPad = Platform.OS === "web" ? Math.max(insets.bottom, 34) : insets.bottom;

  const plantList = (plants ?? []) as unknown as PlantEntry[];
  const monthLabel = new Date().toLocaleDateString("en-US", { month: "long", year: "numeric" }).toUpperCase();

  if (!me?.climateProfile) {
    return (
      <ScrollView
        style={{ backgroundColor: colors.cream }}
        contentContainerStyle={[styles.scroll, { paddingTop: topPad + 20, paddingBottom: bottomPad + 100 }]}
        showsVerticalScrollIndicator={false}
      >
        <Text style={[styles.monthLabel, { color: colors.sage }]}>{monthLabel}</Text>
        <Text style={[styles.pageTitle, { color: colors.forest }]}>Your garden's story</Text>
        <View style={styles.noLocationState}>
          <Text style={{ fontSize: 40 }}>📍</Text>
          <Text style={[styles.noLocTitle, { color: colors.forest }]}>Set your location first</Text>
          <Text style={[styles.noLocSub, { color: colors.sage }]}>
            Add your city in Profile to unlock seasonal tracking and daylight data.
          </Text>
        </View>
      </ScrollView>
    );
  }

  return (
    <ScrollView
      style={{ backgroundColor: colors.cream }}
      contentContainerStyle={[styles.scroll, { paddingTop: topPad + 20, paddingBottom: bottomPad + 100 }]}
      showsVerticalScrollIndicator={false}
    >
      <Text style={[styles.monthLabel, { color: colors.sage }]}>{monthLabel}</Text>
      <Text style={[styles.pageTitle, { color: colors.forest }]}>Your garden's story</Text>
      <View style={styles.seasonPill}>
        <View style={[styles.seasonPillInner, { backgroundColor: colors.forest }]}>
          <Text style={{ fontSize: 12 }}>{seasonEmoji(season)}</Text>
          <Text style={[styles.seasonPillText, { color: colors.cream }]}>
            {season.charAt(0).toUpperCase() + season.slice(1)}{cp?.zone ? ` · Zone ${cp.zone}` : ""}
          </Text>
        </View>
      </View>

      <View style={styles.sections}>
        {plantList.length > 0 && <OnThisDay plants={plantList} />}
        {cp && <SeasonProgress cp={cp} />}
        <ComingUp plants={plantList} />
        {hasSunData && <DaylightChart lat={lat!} lon={lon!} />}
        {plantList.length === 0 && (
          <View style={styles.emptyState}>
            <Text style={{ fontSize: 48 }}>🌱</Text>
            <Text style={[styles.noLocTitle, { color: colors.forest }]}>No plants yet</Text>
            <Text style={[styles.noLocSub, { color: colors.sage }]}>
              Add your first plant and Sprout will start tracking your garden's story.
            </Text>
          </View>
        )}
      </View>
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  scroll: { paddingHorizontal: 20 },
  monthLabel: { fontSize: 11, fontFamily: "DMSans_600SemiBold", letterSpacing: 1.2, textTransform: "uppercase", marginBottom: 2 },
  pageTitle: { fontSize: 28, fontFamily: "DMSans_700Bold", letterSpacing: -0.5, marginBottom: 12 },
  seasonPill: { marginBottom: 20 },
  seasonPillInner: { flexDirection: "row", alignItems: "center", gap: 6, alignSelf: "flex-start", paddingHorizontal: 12, paddingVertical: 6, borderRadius: 20 },
  seasonPillText: { fontSize: 11, fontFamily: "DMSans_500Medium" },
  sections: { gap: 20 },
  card: { borderRadius: 16, borderWidth: 1, padding: 16 },
  cardHeaderRow: { flexDirection: "row", justifyContent: "space-between", marginBottom: 12 },
  cardLabel: { fontSize: 11, fontFamily: "DMSans_600SemiBold", textTransform: "uppercase", letterSpacing: 0.8, marginBottom: 4 },
  cardTitle: { fontSize: 18, fontFamily: "DMSans_700Bold", marginBottom: 4 },
  cardSub: { fontSize: 12, fontFamily: "DMSans_400Regular" },
  progressTrack: { height: 8, borderRadius: 4, overflow: "hidden", marginBottom: 12 },
  progressFill: { height: "100%", borderRadius: 4, backgroundColor: "#3d7a52" },
  progressLabels: { flexDirection: "row", justifyContent: "space-between", alignItems: "flex-end" },
  progressSubLabel: { fontSize: 10, fontFamily: "DMSans_500Medium", textTransform: "uppercase", letterSpacing: 0.5 },
  progressDate: { fontSize: 13, fontFamily: "DMSans_600SemiBold", marginTop: 2 },
  daysLeftNum: { fontSize: 22, fontFamily: "DMSans_700Bold" },
  memoryRow: { flexDirection: "row", gap: 12, alignItems: "center" },
  memoryPhoto: { width: 64, height: 64, borderRadius: 12 },
  comingUpRow: { flexDirection: "row", alignItems: "center", padding: 12, borderRadius: 12, borderWidth: 1 },
  comingUpTask: { fontSize: 14, fontFamily: "DMSans_600SemiBold" },
  comingUpPlant: { fontSize: 11, fontFamily: "DMSans_400Regular", marginTop: 2 },
  comingUpDue: { fontSize: 11, fontFamily: "DMSans_500Medium" },
  chartRow: { flexDirection: "row", alignItems: "flex-end", height: 80, gap: 3, marginTop: 8 },
  chartBar: { flex: 1, alignItems: "center", justifyContent: "flex-end", gap: 2 },
  barLabel: { fontSize: 7, fontFamily: "DMSans_400Regular", textTransform: "uppercase" },
  noLocationState: { alignItems: "center", gap: 12, paddingVertical: 60 },
  noLocTitle: { fontSize: 16, fontFamily: "DMSans_600SemiBold" },
  noLocSub: { fontSize: 14, fontFamily: "DMSans_400Regular", textAlign: "center", lineHeight: 20 },
  emptyState: { alignItems: "center", gap: 12, paddingVertical: 40 },
});
