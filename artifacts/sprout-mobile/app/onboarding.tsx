import { useGenerateClimateProfile } from "@workspace/api-client-react";
import { Feather } from "@expo/vector-icons";
import { router } from "expo-router";
import React, { useState } from "react";
import {
  ActivityIndicator,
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

export default function OnboardingScreen() {
  const colors = useColors();
  const insets = useSafeAreaInsets();
  const qc = useQueryClient();

  const [step, setStep] = useState<"welcome" | "location" | "done">("welcome");
  const [country, setCountry] = useState<"Canada" | "United States">("Canada");
  const [city, setCity] = useState("");
  const [province, setProvince] = useState("");
  const [locationError, setLocationError] = useState<string | null>(null);

  const { mutate: generateClimate, isPending } = useGenerateClimateProfile();

  const regions = country === "Canada" ? CANADIAN_PROVINCES : US_STATES;
  const selectedRegion = regions.find(r => r.code === province);
  const canSubmit = city.trim().length >= 2 && province !== "";

  const handleSaveLocation = () => {
    if (!canSubmit || isPending) return;
    setLocationError(null);
    generateClimate(
      { data: { city: city.trim(), provinceOrState: selectedRegion?.name ?? province, country } },
      {
        onSuccess: () => {
          qc.invalidateQueries({ queryKey: ["/api/users/me"] });
          setStep("done");
        },
        onError: (err: unknown) => {
          const msg = (err as { data?: { error?: string } })?.data?.error ?? "We couldn't find that location — check spelling and try again.";
          setLocationError(msg);
        },
      }
    );
  };

  return (
    <View style={[styles.container, { backgroundColor: colors.cream }]}>
      {/* Step: Welcome */}
      {step === "welcome" && (
        <View style={[styles.welcomeContainer, { paddingTop: insets.top + 60, paddingBottom: insets.bottom + 40 }]}>
          <View style={styles.welcomeIcon}>
            <Text style={styles.welcomeEmoji}>🌿</Text>
          </View>
          <Text style={[styles.welcomeTitle, { color: colors.forest }]}>Welcome to Sprout</Text>
          <Text style={[styles.welcomeSub, { color: colors.sage }]}>
            Your personal AI garden companion. Tell us where you grow and we'll build a personalized care plan for every plant.
          </Text>
          <View style={styles.featureList}>
            {[
              { icon: "📍", text: "Climate-aware care schedules" },
              { icon: "🌡️", text: "Frost dates and growing seasons" },
              { icon: "🤖", text: "AI-generated watering & feeding plans" },
              { icon: "☀️", text: "Daylight tracking for your location" },
            ].map(({ icon, text }) => (
              <View key={text} style={styles.featureRow}>
                <Text style={styles.featureIcon}>{icon}</Text>
                <Text style={[styles.featureText, { color: colors.forest }]}>{text}</Text>
              </View>
            ))}
          </View>
          <Pressable
            style={[styles.primaryBtn, { backgroundColor: colors.terracotta }]}
            onPress={() => setStep("location")}
          >
            <Text style={styles.primaryBtnText}>Set my location →</Text>
          </Pressable>
        </View>
      )}

      {/* Step: Location */}
      {step === "location" && (
        <ScrollView
          contentContainerStyle={[styles.locationScroll, { paddingTop: insets.top + 24, paddingBottom: insets.bottom + 40 }]}
          showsVerticalScrollIndicator={false}
          keyboardShouldPersistTaps="handled"
        >
          <Text style={[styles.stepLabel, { color: colors.sage }]}>STEP 1 OF 1</Text>
          <Text style={[styles.stepTitle, { color: colors.forest }]}>Where do you grow?</Text>
          <Text style={[styles.stepSub, { color: colors.sage }]}>
            We'll calculate your frost dates, growing season, and daylight hours for accurate plant care.
          </Text>

          {isPending ? (
            <View style={styles.pendingContainer}>
              <ActivityIndicator size="large" color={colors.forest} />
              <Text style={[styles.pendingText, { color: colors.sage }]}>
                Building your climate profile for {city}, {selectedRegion?.code ?? province}…
              </Text>
            </View>
          ) : (
            <>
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

              {/* City */}
              <View style={styles.fieldGroup}>
                <Text style={[styles.fieldLabel, { color: colors.sage }]}>Your city</Text>
                <TextInput
                  style={[styles.textInput, { borderColor: colors.forest, backgroundColor: colors.cream, color: colors.forest }]}
                  value={city}
                  onChangeText={setCity}
                  placeholder="e.g. Vancouver"
                  placeholderTextColor={colors.sage}
                  autoCapitalize="words"
                  returnKeyType="next"
                  autoFocus
                />
              </View>

              {/* Province/State */}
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
                style={[styles.primaryBtn, { backgroundColor: canSubmit ? colors.terracotta : colors.border }]}
                onPress={handleSaveLocation}
                disabled={!canSubmit}
              >
                <Text style={[styles.primaryBtnText, { color: canSubmit ? "#fff" : colors.sage }]}>Build my climate profile →</Text>
              </Pressable>
            </>
          )}
        </ScrollView>
      )}

      {/* Step: Done */}
      {step === "done" && (
        <View style={[styles.doneContainer, { paddingTop: insets.top + 80, paddingBottom: insets.bottom + 40 }]}>
          <Text style={styles.doneEmoji}>🎉</Text>
          <Text style={[styles.doneTitle, { color: colors.forest }]}>Your garden is ready</Text>
          <Text style={[styles.doneSub, { color: colors.sage }]}>
            Your climate profile has been set up. Sprout now knows your zone, growing season, and frost dates.
          </Text>
          <Pressable
            style={[styles.primaryBtn, { backgroundColor: colors.forest }]}
            onPress={() => router.replace("/(tabs)")}
          >
            <Text style={styles.primaryBtnText}>Go to my garden →</Text>
          </Pressable>
        </View>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1 },
  welcomeContainer: { flex: 1, paddingHorizontal: 28, alignItems: "center", justifyContent: "center", gap: 20 },
  welcomeIcon: { width: 80, height: 80, borderRadius: 24, backgroundColor: "#e8f0eb", alignItems: "center", justifyContent: "center" },
  welcomeEmoji: { fontSize: 40 },
  welcomeTitle: { fontSize: 32, fontFamily: "DMSans_700Bold", letterSpacing: -1, textAlign: "center" },
  welcomeSub: { fontSize: 15, fontFamily: "DMSans_400Regular", textAlign: "center", lineHeight: 22 },
  featureList: { gap: 12, width: "100%" },
  featureRow: { flexDirection: "row", alignItems: "center", gap: 12 },
  featureIcon: { fontSize: 20, width: 28 },
  featureText: { fontSize: 15, fontFamily: "DMSans_400Regular", flex: 1 },
  primaryBtn: { height: 54, borderRadius: 16, alignItems: "center", justifyContent: "center", width: "100%", marginTop: 8 },
  primaryBtnText: { fontSize: 16, fontFamily: "DMSans_500Medium", color: "#fff" },
  locationScroll: { paddingHorizontal: 24, gap: 20 },
  stepLabel: { fontSize: 11, fontFamily: "DMSans_600SemiBold", textTransform: "uppercase", letterSpacing: 1 },
  stepTitle: { fontSize: 28, fontFamily: "DMSans_700Bold", letterSpacing: -0.5 },
  stepSub: { fontSize: 14, fontFamily: "DMSans_400Regular", lineHeight: 20 },
  pendingContainer: { paddingVertical: 60, alignItems: "center", gap: 16 },
  pendingText: { fontSize: 14, fontFamily: "DMSans_400Regular", textAlign: "center", lineHeight: 20 },
  countryRow: { flexDirection: "row", gap: 10 },
  countryBtn: { flex: 1, height: 48, borderRadius: 24, alignItems: "center", justifyContent: "center" },
  countryBtnText: { fontSize: 14, fontFamily: "DMSans_500Medium" },
  fieldGroup: { gap: 6 },
  fieldLabel: { fontSize: 11, fontFamily: "DMSans_600SemiBold", textTransform: "uppercase", letterSpacing: 0.8 },
  textInput: { paddingHorizontal: 16, paddingVertical: 14, borderRadius: 12, borderWidth: 1.5, fontSize: 15, fontFamily: "DMSans_400Regular" },
  regionGrid: { flexDirection: "row", flexWrap: "wrap", gap: 8 },
  regionBtn: { paddingHorizontal: 14, paddingVertical: 8, borderRadius: 20 },
  regionBtnText: { fontSize: 12, fontFamily: "DMSans_500Medium" },
  regionName: { fontSize: 12, fontFamily: "DMSans_400Regular" },
  errorText: { fontSize: 14, fontFamily: "DMSans_400Regular" },
  doneContainer: { flex: 1, paddingHorizontal: 28, alignItems: "center", justifyContent: "center", gap: 20 },
  doneEmoji: { fontSize: 60 },
  doneTitle: { fontSize: 28, fontFamily: "DMSans_700Bold", textAlign: "center" },
  doneSub: { fontSize: 15, fontFamily: "DMSans_400Regular", textAlign: "center", lineHeight: 22 },
});
