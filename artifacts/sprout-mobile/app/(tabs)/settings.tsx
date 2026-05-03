import { useAuth, useUser } from "@clerk/clerk-expo";
import { useGetMe } from "@workspace/api-client-react";
import { Feather } from "@expo/vector-icons";
import React from "react";
import {
  Alert,
  Platform,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  View,
} from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";

import { useColors } from "@/hooks/useColors";

function SettingRow({
  icon,
  label,
  value,
  onPress,
  destructive = false,
}: {
  icon: React.ReactNode;
  label: string;
  value?: string;
  onPress?: () => void;
  destructive?: boolean;
}) {
  const colors = useColors();
  return (
    <Pressable
      style={({ pressed }) => [
        styles.row,
        {
          backgroundColor: colors.card,
          borderColor: colors.border,
          opacity: pressed && onPress ? 0.75 : 1,
        },
      ]}
      onPress={onPress}
      disabled={!onPress}
    >
      <View style={[styles.rowIcon, { backgroundColor: colors.sageLight }]}>
        {icon}
      </View>
      <Text
        style={[
          styles.rowLabel,
          { color: destructive ? colors.terracotta : colors.foreground },
        ]}
      >
        {label}
      </Text>
      {value ? (
        <Text style={[styles.rowValue, { color: colors.mutedForeground }]}>
          {value}
        </Text>
      ) : null}
      {onPress && !destructive && (
        <Feather name="chevron-right" size={16} color={colors.border} />
      )}
    </Pressable>
  );
}

export default function SettingsScreen() {
  const colors = useColors();
  const insets = useSafeAreaInsets();
  const { signOut } = useAuth();
  const { user: clerkUser } = useUser();
  const { data: apiUser } = useGetMe();

  const topPad = Platform.OS === "web" ? Math.max(insets.top, 67) : insets.top;
  const bottomPad = Platform.OS === "web" ? Math.max(insets.bottom, 34) : insets.bottom;

  const handleSignOut = () => {
    Alert.alert("Sign out", "Are you sure you want to sign out?", [
      { text: "Cancel", style: "cancel" },
      {
        text: "Sign out",
        style: "destructive",
        onPress: () => signOut(),
      },
    ]);
  };

  const climate = apiUser?.climateProfile;

  return (
    <ScrollView
      style={{ backgroundColor: colors.background }}
      contentContainerStyle={[
        styles.scroll,
        { paddingTop: topPad + 20, paddingBottom: bottomPad + 100 },
      ]}
      showsVerticalScrollIndicator={false}
    >
      <View style={styles.profileCard}>
        <View
          style={[styles.profileAvatar, { backgroundColor: colors.sageLight }]}
        >
          <Text style={[styles.profileInitial, { color: colors.forest }]}>
            {(clerkUser?.firstName?.[0] ?? clerkUser?.emailAddresses?.[0]?.emailAddress?.[0] ?? "?").toUpperCase()}
          </Text>
        </View>
        <View>
          <Text style={[styles.profileName, { color: colors.forest }]}>
            {clerkUser?.firstName
              ? `${clerkUser.firstName}${clerkUser.lastName ? " " + clerkUser.lastName : ""}`
              : "My Account"}
          </Text>
          <Text style={[styles.profileEmail, { color: colors.mutedForeground }]}>
            {clerkUser?.emailAddresses?.[0]?.emailAddress ?? ""}
          </Text>
        </View>
      </View>

      <View style={styles.section}>
        <Text style={[styles.sectionTitle, { color: colors.mutedForeground }]}>
          Account
        </Text>
        <View style={styles.rowGroup}>
          <SettingRow
            icon={<Feather name="award" size={16} color={colors.sage} />}
            label="Plan"
            value={apiUser?.isPremium ? "Premium" : "Free"}
          />
          {apiUser?.locationDisplay ? (
            <SettingRow
              icon={<Feather name="map-pin" size={16} color={colors.sage} />}
              label="Location"
              value={apiUser.locationDisplay}
            />
          ) : null}
          {apiUser?.notificationTime ? (
            <SettingRow
              icon={<Feather name="bell" size={16} color={colors.sage} />}
              label="Reminder time"
              value={apiUser.notificationTime}
            />
          ) : null}
        </View>
      </View>

      {climate ? (
        <View style={styles.section}>
          <Text style={[styles.sectionTitle, { color: colors.mutedForeground }]}>
            Climate Profile
          </Text>
          <View style={[styles.climateCard, { backgroundColor: colors.card, borderColor: colors.border }]}>
            <View style={styles.climateRow}>
              <Text style={[styles.climateLabel, { color: colors.mutedForeground }]}>Zone</Text>
              <Text style={[styles.climateValue, { color: colors.forest }]}>
                {climate.zone}
                {climate.zoneUsda ? ` · USDA ${climate.zoneUsda}` : ""}
              </Text>
            </View>
            <View style={[styles.climateDivider, { backgroundColor: colors.border }]} />
            <View style={styles.climateRow}>
              <Text style={[styles.climateLabel, { color: colors.mutedForeground }]}>Climate</Text>
              <Text style={[styles.climateValue, { color: colors.forest }]}>
                {climate.climateType ?? climate.koppen}
              </Text>
            </View>
            <View style={[styles.climateDivider, { backgroundColor: colors.border }]} />
            <View style={styles.climateRow}>
              <Text style={[styles.climateLabel, { color: colors.mutedForeground }]}>
                Growing season
              </Text>
              <Text style={[styles.climateValue, { color: colors.forest }]}>
                {climate.growingSeasonDays} days
              </Text>
            </View>
            {climate.firstFrost ? (
              <>
                <View style={[styles.climateDivider, { backgroundColor: colors.border }]} />
                <View style={styles.climateRow}>
                  <Text style={[styles.climateLabel, { color: colors.mutedForeground }]}>
                    First frost
                  </Text>
                  <Text style={[styles.climateValue, { color: colors.forest }]}>
                    {climate.firstFrost}
                  </Text>
                </View>
              </>
            ) : null}
            {climate.lastFrost ? (
              <>
                <View style={[styles.climateDivider, { backgroundColor: colors.border }]} />
                <View style={styles.climateRow}>
                  <Text style={[styles.climateLabel, { color: colors.mutedForeground }]}>
                    Last frost
                  </Text>
                  <Text style={[styles.climateValue, { color: colors.forest }]}>
                    {climate.lastFrost}
                  </Text>
                </View>
              </>
            ) : null}
          </View>
        </View>
      ) : null}

      <View style={styles.section}>
        <View style={styles.rowGroup}>
          <SettingRow
            icon={<Feather name="log-out" size={16} color={colors.terracotta} />}
            label="Sign out"
            onPress={handleSignOut}
            destructive
          />
        </View>
      </View>
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  scroll: {
    paddingHorizontal: 20,
    gap: 24,
  },
  profileCard: {
    flexDirection: "row",
    alignItems: "center",
    gap: 14,
    marginBottom: 4,
  },
  profileAvatar: {
    width: 60,
    height: 60,
    borderRadius: 30,
    alignItems: "center",
    justifyContent: "center",
  },
  profileInitial: {
    fontSize: 26,
    fontFamily: "DMSans_700Bold",
  },
  profileName: {
    fontSize: 18,
    fontFamily: "DMSans_700Bold",
  },
  profileEmail: {
    fontSize: 13,
    fontFamily: "DMSans_400Regular",
    marginTop: 2,
  },
  section: {
    gap: 8,
  },
  sectionTitle: {
    fontSize: 11,
    fontFamily: "DMSans_600SemiBold",
    textTransform: "uppercase",
    letterSpacing: 0.8,
    paddingLeft: 4,
  },
  rowGroup: {
    gap: 2,
    borderRadius: 14,
    overflow: "hidden",
  },
  row: {
    flexDirection: "row",
    alignItems: "center",
    gap: 12,
    padding: 14,
    borderBottomWidth: 0,
    borderWidth: 1,
    borderRadius: 12,
  },
  rowIcon: {
    width: 32,
    height: 32,
    borderRadius: 8,
    alignItems: "center",
    justifyContent: "center",
  },
  rowLabel: {
    flex: 1,
    fontSize: 15,
    fontFamily: "DMSans_500Medium",
  },
  rowValue: {
    fontSize: 14,
    fontFamily: "DMSans_400Regular",
  },
  climateCard: {
    borderRadius: 14,
    borderWidth: 1,
    overflow: "hidden",
  },
  climateRow: {
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "center",
    paddingHorizontal: 16,
    paddingVertical: 12,
  },
  climateLabel: {
    fontSize: 14,
    fontFamily: "DMSans_400Regular",
  },
  climateValue: {
    fontSize: 14,
    fontFamily: "DMSans_600SemiBold",
    textAlign: "right",
    flex: 1,
    paddingLeft: 12,
  },
  climateDivider: {
    height: 1,
    marginHorizontal: 16,
  },
});
