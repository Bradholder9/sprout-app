import { useAuth, useUser } from "@clerk/clerk-expo";
import {
  useGetMe,
  useUpdateMe,
  useGenerateClimateProfile,
  useJoinWaitlist,
  useListPlants,
} from "@workspace/api-client-react";
import { Feather } from "@expo/vector-icons";
import React, { useState } from "react";
import {
  ActivityIndicator,
  Alert,
  FlatList,
  Modal,
  Platform,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View,
} from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { useQueryClient } from "@tanstack/react-query";

import { useColors } from "@/hooks/useColors";
import { CANADIAN_PROVINCES, US_STATES } from "@/data/locations";

function fmtDate(mmdd: string | null | undefined): string {
  if (!mmdd) return "–";
  const [mm, dd] = mmdd.split("-").map(Number);
  const months = ["Jan","Feb","Mar","Apr","May","Jun","Jul","Aug","Sep","Oct","Nov","Dec"];
  return `${months[mm - 1]} ${dd}`;
}

type ClimateProfile = {
  zone?: string;
  growingSeasonDays?: number;
  lastFrost?: string | null;
  lastFrostPublished?: string | null;
  lastFrostSafe?: string | null;
  lastFrostEarliest?: string | null;
  lastFrostLatest?: string | null;
  lastFrostRangeDays?: number | null;
  firstFrost?: string | null;
  firstFrostPublished?: string | null;
  firstFrostSafe?: string | null;
  firstFrostEarliest?: string | null;
  firstFrostLatest?: string | null;
  firstFrostRangeDays?: number | null;
  yearsAnalyzed?: number;
  climateDescription?: string;
  climateDataVerified?: boolean;
  frostFree?: boolean;
  zoneDataVerified?: boolean;
  country?: string;
  city?: string;
  province?: string;
};

function LocationSheet({ visible, onClose }: { visible: boolean; onClose: () => void }) {
  const colors = useColors();
  const insets = useSafeAreaInsets();
  const qc = useQueryClient();
  const [country, setCountry] = useState<"Canada" | "United States">("Canada");
  const [city, setCity] = useState("");
  const [province, setProvince] = useState("");
  const [locationError, setLocationError] = useState<string | null>(null);
  const { mutate: generateClimate, isPending } = useGenerateClimateProfile();

  const regions = country === "Canada" ? CANADIAN_PROVINCES : US_STATES;
  const selectedRegion = regions.find(r => r.code === province);
  const canSubmit = city.trim().length >= 2 && province !== "";

  const handleSave = () => {
    if (!canSubmit || isPending) return;
    setLocationError(null);
    generateClimate(
      { data: { city: city.trim(), provinceOrState: selectedRegion?.name ?? province, country } },
      {
        onSuccess: () => {
          qc.invalidateQueries({ queryKey: ["/api/users/me"] });
          onClose();
        },
        onError: (err: unknown) => {
          const msg = (err as { data?: { error?: string } })?.data?.error ?? "We couldn't find that location — check spelling and try again.";
          setLocationError(msg);
        },
      }
    );
  };

  return (
    <Modal visible={visible} animationType="slide" presentationStyle="pageSheet" onRequestClose={onClose}>
      <View style={[styles.sheetContainer, { backgroundColor: colors.cream, paddingBottom: insets.bottom + 24 }]}>
        <View style={styles.sheetHandle} />
        <View style={styles.sheetHeader}>
          <Text style={[styles.sheetTitle, { color: colors.forest }]}>Update your location</Text>
          <Pressable onPress={onClose} style={{ padding: 4 }}>
            <Feather name="x" size={20} color={colors.sage} />
          </Pressable>
        </View>

        {isPending ? (
          <View style={styles.sheetPending}>
            <ActivityIndicator color={colors.forest} size="large" />
            <Text style={[styles.sheetPendingText, { color: colors.sage }]}>
              Updating your garden for {city}, {selectedRegion?.code ?? province}…
            </Text>
          </View>
        ) : (
          <ScrollView showsVerticalScrollIndicator={false} style={{ flex: 1 }}>
            <View style={styles.sheetContent}>
              {/* Country toggle */}
              <View style={styles.countryRow}>
                {(["Canada", "United States"] as const).map(c => (
                  <Pressable
                    key={c}
                    style={[
                      styles.countryBtn,
                      c === country
                        ? { backgroundColor: colors.forest }
                        : { backgroundColor: colors.parchment, borderColor: colors.forest, borderWidth: 1.5 },
                    ]}
                    onPress={() => { setCountry(c); setProvince(""); }}
                  >
                    <Text style={[styles.countryBtnText, { color: c === country ? colors.cream : colors.forest }]}>
                      {c === "Canada" ? "🍁 Canada" : "🇺🇸 United States"}
                    </Text>
                  </Pressable>
                ))}
              </View>

              {/* City input */}
              <View style={styles.fieldGroup}>
                <Text style={[styles.fieldLabel, { color: colors.sage }]}>Your city</Text>
                <TextInput
                  style={[styles.textInput, { borderColor: colors.forest, backgroundColor: colors.cream, color: colors.forest }]}
                  value={city}
                  onChangeText={setCity}
                  placeholder="e.g. Paris"
                  placeholderTextColor={colors.sage}
                  autoCapitalize="words"
                  returnKeyType="next"
                />
              </View>

              {/* Province/State grid */}
              <View style={styles.fieldGroup}>
                <Text style={[styles.fieldLabel, { color: colors.sage }]}>
                  {country === "Canada" ? "Province" : "State"}
                </Text>
                <View style={styles.regionGrid}>
                  {regions.map(r => (
                    <Pressable
                      key={r.code}
                      style={[
                        styles.regionBtn,
                        r.code === province
                          ? { backgroundColor: colors.forest }
                          : { backgroundColor: colors.parchment, borderColor: colors.border, borderWidth: 1 },
                      ]}
                      onPress={() => setProvince(r.code)}
                    >
                      <Text style={[styles.regionBtnText, { color: r.code === province ? colors.cream : colors.sage }]}>
                        {r.code}
                      </Text>
                    </Pressable>
                  ))}
                </View>
                {selectedRegion && (
                  <Text style={[styles.regionName, { color: colors.sage }]}>{selectedRegion.name}</Text>
                )}
              </View>

              {locationError && (
                <Text style={[styles.errorText, { color: colors.terracotta }]}>{locationError}</Text>
              )}

              <Pressable
                style={[
                  styles.saveBtn,
                  { backgroundColor: canSubmit ? colors.terracotta : colors.border },
                ]}
                onPress={handleSave}
                disabled={!canSubmit}
              >
                <Text style={[styles.saveBtnText, { color: canSubmit ? "#fff" : colors.sage }]}>Save location</Text>
              </Pressable>
            </View>
          </ScrollView>
        )}
      </View>
    </Modal>
  );
}

function StatPill({ value, label }: { value: number; label: string }) {
  const colors = useColors();
  return (
    <View style={styles.statPill}>
      <Text style={[styles.statValue, { color: colors.forest }]}>{value}</Text>
      <Text style={[styles.statLabel, { color: colors.sage }]}>{label}</Text>
    </View>
  );
}

export default function SettingsScreen() {
  const colors = useColors();
  const insets = useSafeAreaInsets();
  const { signOut } = useAuth();
  const { user: clerkUser } = useUser();
  const qc = useQueryClient();
  const { data: me } = useGetMe();
  const { data: plants } = useListPlants();
  const { mutate: updateMe, isPending: updatingNotif } = useUpdateMe();
  const { mutate: joinWaitlist, isPending: joiningWaitlist } = useJoinWaitlist();

  const [showLocation, setShowLocation] = useState(false);
  const [notificationTime, setNotificationTime] = useState(me?.notificationTime ?? "08:00");
  const [waitlistEmail, setWaitlistEmail] = useState("");
  const [waitlistJoined, setWaitlistJoined] = useState(false);

  const topPad = Platform.OS === "web" ? Math.max(insets.top, 67) : insets.top;
  const bottomPad = Platform.OS === "web" ? Math.max(insets.bottom, 34) : insets.bottom;

  const cp = me?.climateProfile as ClimateProfile | null;
  const locationLabel = me?.locationDisplay
    ? `${me.locationDisplay}, ${me.country ?? "Canada"}`
    : "Not set";

  const plantCount = plants?.length ?? 0;

  type PlantWithCreatedAt = { createdAt?: string | null };
  const earliestPlant = (plants ?? [] as unknown[]).reduce<string | null>((earliest, p) => {
    const ca = (p as PlantWithCreatedAt).createdAt;
    if (!ca) return earliest;
    if (!earliest) return ca;
    return new Date(ca) < new Date(earliest) ? ca : earliest;
  }, null);
  const daysGrowing = earliestPlant
    ? Math.floor((Date.now() - new Date(earliestPlant).getTime()) / 86400000)
    : 0;
  const growingDays = cp?.growingSeasonDays ?? 0;

  const handleSignOut = () => {
    Alert.alert("Sign out", "Are you sure you want to sign out?", [
      { text: "Cancel", style: "cancel" },
      { text: "Sign out", style: "destructive", onPress: () => signOut() },
    ]);
  };

  const handleSaveNotification = () => {
    updateMe(
      { data: { notificationTime } },
      {
        onSuccess: () => {
          qc.invalidateQueries({ queryKey: ["/api/users/me"] });
          Alert.alert("Saved", "Notification time updated.");
        },
        onError: () => Alert.alert("Error", "Something went wrong — please try again."),
      }
    );
  };

  const handleWaitlist = () => {
    if (!waitlistEmail) return;
    joinWaitlist(
      { data: { email: waitlistEmail } },
      {
        onSuccess: () => setWaitlistJoined(true),
        onError: () => Alert.alert("Error", "Something went wrong — please try again."),
      }
    );
  };

  const displayName = clerkUser?.firstName
    ? `${clerkUser.firstName}${clerkUser.lastName ? " " + clerkUser.lastName : ""}`
    : "My Account";
  const displayEmail = clerkUser?.emailAddresses?.[0]?.emailAddress ?? me?.email ?? "";
  const initial = (clerkUser?.firstName?.[0] ?? displayEmail?.[0] ?? "?").toUpperCase();

  return (
    <>
      <LocationSheet visible={showLocation} onClose={() => setShowLocation(false)} />
      <ScrollView
        style={{ backgroundColor: colors.cream }}
        contentContainerStyle={[styles.scroll, { paddingTop: topPad + 16, paddingBottom: bottomPad + 100 }]}
        showsVerticalScrollIndicator={false}
      >
        {/* Header */}
        <Text style={[styles.pageTitle, { color: colors.forest }]}>Settings</Text>

        {/* Profile card */}
        <View style={styles.profileCard}>
          <View style={[styles.profileAvatar, { backgroundColor: colors.sageLight }]}>
            <Text style={[styles.profileInitial, { color: colors.forest }]}>{initial}</Text>
          </View>
          <View style={{ flex: 1 }}>
            <Text style={[styles.profileName, { color: colors.forest }]}>{displayName}</Text>
            {displayEmail ? (
              <Text style={[styles.profileEmail, { color: colors.mutedForeground }]}>{displayEmail}</Text>
            ) : null}
          </View>
        </View>

        {/* Stats row */}
        <View style={styles.statsRow}>
          <StatPill value={plantCount} label="plants" />
          <View style={[styles.statDivider, { backgroundColor: colors.border }]} />
          <StatPill value={daysGrowing} label="days growing" />
          <View style={[styles.statDivider, { backgroundColor: colors.border }]} />
          <StatPill value={growingDays} label="growing days" />
        </View>

        {/* Your Garden / Location */}
        <View style={styles.section}>
          <Text style={[styles.sectionLabel, { color: colors.sage }]}>Your Garden</Text>
          <View style={[styles.card, { backgroundColor: colors.parchment, borderColor: colors.border }]}>
            <View style={styles.cardRow}>
              <View style={{ flex: 1 }}>
                <Text style={[styles.cardRowLabel, { color: colors.sage }]}>Your Location</Text>
                <Text style={[styles.cardRowValue, { color: colors.forest }]}>{locationLabel}</Text>
              </View>
              <Pressable onPress={() => setShowLocation(true)} style={styles.editBtn}>
                <Text style={[styles.editBtnText, { color: colors.terracotta }]}>Edit →</Text>
              </Pressable>
            </View>

            {cp && (
              <View style={[styles.climateSection, { borderTopColor: colors.border }]}>
                <View style={styles.zonePillRow}>
                  <View style={[styles.zonePill, { backgroundColor: colors.forest }]}>
                    <Text style={[styles.zonePillText, { color: colors.cream }]}>Zone {cp.zone}</Text>
                  </View>
                  <Text style={[styles.growingDaysText, { color: colors.sage }]}>{cp.growingSeasonDays} growing days</Text>
                </View>

                {cp.frostFree ? (
                  <Text style={[styles.frostFreeText, { color: colors.sage }]}>Frost-free growing zone 🌴</Text>
                ) : (
                  <View style={{ gap: 10, marginTop: 10 }}>
                    {/* Spring frost */}
                    <View style={[styles.frostCard, { backgroundColor: "#eef2f0", borderColor: "#d0dcd2" }]}>
                      <Text style={[styles.frostCardTitle, { color: colors.sage }]}>❄️ Spring frost (last freezing date)</Text>
                      <View style={styles.frostGrid}>
                        {[
                          { label: "Almanac", risk: "30% risk", date: cp.lastFrostPublished },
                          { label: "Average", risk: "50% risk", date: cp.lastFrost },
                          { label: "Safe to plant", risk: "10% risk", date: cp.lastFrostSafe },
                        ].map(({ label, risk, date }) => (
                          <View key={label} style={styles.frostCell}>
                            <Text style={[styles.frostDate, { color: colors.forest }]}>{fmtDate(date)}</Text>
                            <Text style={[styles.frostLabel, { color: colors.sage }]}>{label}</Text>
                            <Text style={[styles.frostRisk, { color: colors.sage }]}>{risk}</Text>
                          </View>
                        ))}
                      </View>
                      {cp.lastFrostEarliest && cp.lastFrostLatest && (
                        <Text style={[styles.frostRange, { color: colors.sage }]}>
                          30-year range: {fmtDate(cp.lastFrostEarliest)} – {fmtDate(cp.lastFrostLatest)}
                          {cp.lastFrostRangeDays ? ` (${cp.lastFrostRangeDays}-day spread)` : ""}
                        </Text>
                      )}
                    </View>

                    {/* Fall frost */}
                    <View style={[styles.frostCard, { backgroundColor: "#eef2f0", borderColor: "#d0dcd2" }]}>
                      <Text style={[styles.frostCardTitle, { color: colors.sage }]}>🍂 Fall frost (first freezing date)</Text>
                      <View style={styles.frostGrid}>
                        {[
                          { label: "Protect by", risk: "90% confident", date: cp.firstFrostSafe },
                          { label: "Average", risk: "50% risk", date: cp.firstFrost },
                          { label: "Almanac", risk: "70% risk", date: cp.firstFrostPublished },
                        ].map(({ label, risk, date }) => (
                          <View key={label} style={styles.frostCell}>
                            <Text style={[styles.frostDate, { color: colors.forest }]}>{fmtDate(date)}</Text>
                            <Text style={[styles.frostLabel, { color: colors.sage }]}>{label}</Text>
                            <Text style={[styles.frostRisk, { color: colors.sage }]}>{risk}</Text>
                          </View>
                        ))}
                      </View>
                      {cp.firstFrostEarliest && cp.firstFrostLatest && (
                        <Text style={[styles.frostRange, { color: colors.sage }]}>
                          30-year range: {fmtDate(cp.firstFrostEarliest)} – {fmtDate(cp.firstFrostLatest)}
                          {cp.firstFrostRangeDays ? ` (${cp.firstFrostRangeDays}-day spread)` : ""}
                        </Text>
                      )}
                    </View>
                  </View>
                )}

                {cp.climateDescription && (
                  <Text style={[styles.climateDesc, { color: colors.sage }]}>{cp.climateDescription}</Text>
                )}

                {cp.climateDataVerified ? (
                  <Text style={[styles.verifiedNote, { color: colors.sage }]}>
                    Based on {cp.yearsAnalyzed ?? 30} years of ERA5 temperature data (1991–2020) at your exact coordinates.
                    Frost is still possible after the safe date — always check the current forecast.
                  </Text>
                ) : (
                  <Text style={[styles.verifiedNote, { color: "#c97d1a" }]}>⚠ Frost dates are estimates — verify locally</Text>
                )}
              </View>
            )}
          </View>
        </View>

        {/* Notifications */}
        <View style={styles.section}>
          <Text style={[styles.sectionLabel, { color: colors.sage }]}>Notifications</Text>
          <View style={[styles.card, { backgroundColor: colors.parchment, borderColor: colors.border }]}>
            <Text style={[styles.cardRowLabel, { color: colors.sage }]}>Daily reminder time</Text>
            <View style={styles.notifRow}>
              <TextInput
                style={[styles.timeInput, { borderColor: colors.border, backgroundColor: colors.cream, color: colors.forest }]}
                value={notificationTime}
                onChangeText={setNotificationTime}
                keyboardType="numbers-and-punctuation"
                placeholder="HH:MM"
                placeholderTextColor={colors.sage}
              />
              <Pressable
                style={[styles.saveNotifBtn, { backgroundColor: colors.forest, opacity: updatingNotif ? 0.6 : 1 }]}
                onPress={handleSaveNotification}
                disabled={updatingNotif}
              >
                <Text style={[styles.saveNotifBtnText, { color: colors.cream }]}>
                  {updatingNotif ? "…" : "Save"}
                </Text>
              </Pressable>
            </View>
          </View>
        </View>

        {/* Account */}
        <View style={styles.section}>
          <Text style={[styles.sectionLabel, { color: colors.sage }]}>Account</Text>
          <View style={[styles.card, { backgroundColor: colors.parchment, borderColor: colors.border }]}>
            <View style={styles.cardRow}>
              <View style={{ flex: 1 }}>
                <Text style={[styles.cardRowLabel, { color: colors.sage }]}>Plan</Text>
                <Text style={[styles.cardRowValue, { color: colors.forest }]}>
                  {me?.isPremium ? "Premium" : "Free"}
                </Text>
              </View>
            </View>
          </View>
          <Pressable onPress={handleSignOut} style={styles.signOutBtn}>
            <Text style={[styles.signOutText, { color: colors.terracotta }]}>Sign out</Text>
          </Pressable>
        </View>

        {/* Upgrade */}
        {!me?.isPremium && (
          <View style={styles.section}>
            <View style={[styles.upgradeCard, { backgroundColor: colors.parchment, borderColor: colors.terracotta }]}>
              <Text style={[styles.upgradeTitle, { color: colors.forest }]}>Unlock the full garden</Text>
              <Text style={[styles.upgradeSub, { color: colors.sage }]}>
                Get unlimited plants, detailed feeding schedules, pruning guides, and seasonal care tips with Sprout Premium.
              </Text>
              {waitlistJoined ? (
                <Text style={[styles.waitlistDone, { color: colors.forest }]}>You're on the waitlist! We'll be in touch soon.</Text>
              ) : (
                <View style={{ gap: 8, marginTop: 4 }}>
                  <TextInput
                    style={[styles.emailInput, { borderColor: colors.border, backgroundColor: colors.cream, color: colors.forest }]}
                    value={waitlistEmail}
                    onChangeText={setWaitlistEmail}
                    placeholder="your@email.com"
                    placeholderTextColor={colors.sage}
                    keyboardType="email-address"
                    autoCapitalize="none"
                  />
                  <Pressable
                    style={[styles.upgradeBtn, { backgroundColor: colors.terracotta, opacity: joiningWaitlist || !waitlistEmail ? 0.6 : 1 }]}
                    onPress={handleWaitlist}
                    disabled={joiningWaitlist || !waitlistEmail}
                  >
                    <Text style={[styles.upgradeBtnText, { color: "#fff" }]}>
                      {joiningWaitlist ? "Joining…" : "Join the waitlist"}
                    </Text>
                  </Pressable>
                </View>
              )}
            </View>
          </View>
        )}
      </ScrollView>
    </>
  );
}

const styles = StyleSheet.create({
  scroll: { paddingHorizontal: 20, gap: 20 },
  pageTitle: { fontSize: 26, fontFamily: "DMSans_700Bold", letterSpacing: -0.5 },
  profileCard: { flexDirection: "row", alignItems: "center", gap: 14, paddingVertical: 4 },
  profileAvatar: { width: 56, height: 56, borderRadius: 28, alignItems: "center", justifyContent: "center" },
  profileInitial: { fontSize: 24, fontFamily: "DMSans_700Bold" },
  profileName: { fontSize: 17, fontFamily: "DMSans_700Bold" },
  profileEmail: { fontSize: 13, fontFamily: "DMSans_400Regular", marginTop: 2 },
  statsRow: { flexDirection: "row", alignItems: "center", paddingVertical: 8 },
  statPill: { flex: 1, alignItems: "center", gap: 3 },
  statValue: { fontSize: 22, fontFamily: "DMSans_700Bold" },
  statLabel: { fontSize: 11, fontFamily: "DMSans_400Regular" },
  statDivider: { width: 1, height: 32 },
  section: { gap: 8 },
  sectionLabel: { fontSize: 11, fontFamily: "DMSans_600SemiBold", textTransform: "uppercase", letterSpacing: 0.8, paddingLeft: 2 },
  card: { borderRadius: 16, borderWidth: 1, padding: 14, gap: 10 },
  cardRow: { flexDirection: "row", alignItems: "center" },
  cardRowLabel: { fontSize: 11, fontFamily: "DMSans_500Medium", textTransform: "uppercase", letterSpacing: 0.5, marginBottom: 3 },
  cardRowValue: { fontSize: 14, fontFamily: "DMSans_500Medium" },
  editBtn: { padding: 4 },
  editBtnText: { fontSize: 13, fontFamily: "DMSans_500Medium" },
  climateSection: { borderTopWidth: 1, paddingTop: 12, gap: 8 },
  zonePillRow: { flexDirection: "row", alignItems: "center", gap: 10 },
  zonePill: { paddingHorizontal: 10, paddingVertical: 3, borderRadius: 20 },
  zonePillText: { fontSize: 11, fontFamily: "DMSans_600SemiBold" },
  growingDaysText: { fontSize: 11, fontFamily: "DMSans_400Regular" },
  frostFreeText: { fontSize: 13, fontFamily: "DMSans_400Regular", marginTop: 6 },
  frostCard: { borderRadius: 12, borderWidth: 1, padding: 12, gap: 8 },
  frostCardTitle: { fontSize: 10, fontFamily: "DMSans_600SemiBold", textTransform: "uppercase", letterSpacing: 0.5 },
  frostGrid: { flexDirection: "row", justifyContent: "space-around" },
  frostCell: { alignItems: "center" },
  frostDate: { fontSize: 16, fontFamily: "DMSans_700Bold" },
  frostLabel: { fontSize: 9, fontFamily: "DMSans_500Medium", marginTop: 2 },
  frostRisk: { fontSize: 9, fontFamily: "DMSans_400Regular", opacity: 0.7 },
  frostRange: { fontSize: 10, fontFamily: "DMSans_400Regular", textAlign: "center", opacity: 0.8 },
  climateDesc: { fontSize: 13, fontFamily: "DMSans_400Regular", fontStyle: "italic", lineHeight: 20 },
  verifiedNote: { fontSize: 10, fontFamily: "DMSans_400Regular", lineHeight: 16 },
  notifRow: { flexDirection: "row", gap: 10, marginTop: 4 },
  timeInput: { flex: 1, paddingHorizontal: 12, paddingVertical: 10, borderRadius: 10, borderWidth: 1, fontSize: 14, fontFamily: "DMSans_400Regular" },
  saveNotifBtn: { paddingHorizontal: 18, paddingVertical: 10, borderRadius: 10, justifyContent: "center" },
  saveNotifBtnText: { fontSize: 14, fontFamily: "DMSans_500Medium" },
  signOutBtn: { paddingVertical: 14 },
  signOutText: { fontSize: 15, fontFamily: "DMSans_500Medium" },
  upgradeCard: { borderRadius: 16, borderWidth: 2, padding: 18, gap: 8 },
  upgradeTitle: { fontSize: 16, fontFamily: "DMSans_700Bold" },
  upgradeSub: { fontSize: 14, fontFamily: "DMSans_400Regular", lineHeight: 20 },
  waitlistDone: { fontSize: 14, fontFamily: "DMSans_500Medium" },
  emailInput: { paddingHorizontal: 14, paddingVertical: 12, borderRadius: 12, borderWidth: 1, fontSize: 14, fontFamily: "DMSans_400Regular" },
  upgradeBtn: { height: 48, borderRadius: 14, alignItems: "center", justifyContent: "center" },
  upgradeBtnText: { fontSize: 14, fontFamily: "DMSans_500Medium" },
  // Location sheet
  sheetContainer: { flex: 1, paddingTop: 16 },
  sheetHandle: { width: 36, height: 4, borderRadius: 2, backgroundColor: "#ccc", alignSelf: "center", marginBottom: 16 },
  sheetHeader: { flexDirection: "row", alignItems: "center", justifyContent: "space-between", paddingHorizontal: 20, marginBottom: 20 },
  sheetTitle: { fontSize: 18, fontFamily: "DMSans_700Bold" },
  sheetPending: { flex: 1, alignItems: "center", justifyContent: "center", gap: 16 },
  sheetPendingText: { fontSize: 14, fontFamily: "DMSans_400Regular" },
  sheetContent: { paddingHorizontal: 20, gap: 20 },
  countryRow: { flexDirection: "row", gap: 10 },
  countryBtn: { flex: 1, height: 48, borderRadius: 24, alignItems: "center", justifyContent: "center" },
  countryBtnText: { fontSize: 14, fontFamily: "DMSans_500Medium" },
  fieldGroup: { gap: 6 },
  fieldLabel: { fontSize: 11, fontFamily: "DMSans_600SemiBold", textTransform: "uppercase", letterSpacing: 0.8 },
  textInput: { paddingHorizontal: 16, paddingVertical: 14, borderRadius: 12, borderWidth: 1.5, fontSize: 15, fontFamily: "DMSans_400Regular" },
  regionGrid: { flexDirection: "row", flexWrap: "wrap", gap: 8 },
  regionBtn: { paddingHorizontal: 12, paddingVertical: 8, borderRadius: 20 },
  regionBtnText: { fontSize: 12, fontFamily: "DMSans_500Medium" },
  regionName: { fontSize: 12, fontFamily: "DMSans_400Regular" },
  errorText: { fontSize: 14, fontFamily: "DMSans_400Regular" },
  saveBtn: { height: 52, borderRadius: 14, alignItems: "center", justifyContent: "center", marginTop: 4 },
  saveBtnText: { fontSize: 16, fontFamily: "DMSans_500Medium" },
});
