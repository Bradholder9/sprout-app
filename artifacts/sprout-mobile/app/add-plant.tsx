import {
  useExtractTag,
  useUploadTagPhoto,
  useUploadPlantPhoto,
  useCreatePlant,
  useGenerateSchedule,
} from "@workspace/api-client-react";
import { Feather } from "@expo/vector-icons";
import * as ImagePicker from "expo-image-picker";
import { router } from "expo-router";
import React, { useState } from "react";
import {
  ActivityIndicator,
  Alert,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View,
} from "react-native";
import { Image } from "expo-image";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { useQueryClient } from "@tanstack/react-query";

import { useColors } from "@/hooks/useColors";

type Step = "A" | "B" | "C";

const LOCATION_TYPES = [
  { value: "indoor", label: "Indoor", icon: "🏠" },
  { value: "outdoor", label: "Outdoor", icon: "🌳" },
  { value: "balcony", label: "Balcony", icon: "🏙️" },
  { value: "greenhouse", label: "Greenhouse", icon: "🌡️" },
  { value: "container", label: "Container", icon: "🫙" },
] as const;

type LocationType = "indoor" | "outdoor" | "balcony" | "greenhouse" | "container";

export default function AddPlantScreen() {
  const colors = useColors();
  const insets = useSafeAreaInsets();
  const qc = useQueryClient();

  const [step, setStep] = useState<Step>("A");
  const [tagPhotoBase64, setTagPhotoBase64] = useState<string | null>(null);
  const [tagPhotoUri, setTagPhotoUri] = useState<string | null>(null);
  const [searchText, setSearchText] = useState("");
  const [commonName, setCommonName] = useState("");
  const [scientificName, setScientificName] = useState("");
  const [locationType, setLocationType] = useState<LocationType | null>(null);
  const [nickname, setNickname] = useState("");
  const [isWorking, setIsWorking] = useState(false);
  const [statusText, setStatusText] = useState("");

  const { mutate: extractTag, isPending: extracting } = useExtractTag();
  const { mutate: uploadTag } = useUploadTagPhoto();
  const { mutate: uploadPlantPhoto } = useUploadPlantPhoto();
  const { mutate: createPlant } = useCreatePlant();
  const { mutate: generateSchedule } = useGenerateSchedule();

  const handlePickImage = async () => {
    const result = await ImagePicker.launchImageLibraryAsync({
      mediaTypes: ImagePicker.MediaTypeOptions.Images,
      base64: true,
      quality: 0.8,
      allowsEditing: true,
      aspect: [4, 3],
    });
    if (!result.canceled && result.assets[0]) {
      const asset = result.assets[0];
      setTagPhotoUri(asset.uri);
      setTagPhotoBase64(asset.base64 ?? null);
      if (asset.base64) {
        extractTag(
          { data: { imageBase64: `data:image/jpeg;base64,${asset.base64}` } },
          {
            onSuccess: (data) => {
              setCommonName(data.commonName ?? "");
              setScientificName(data.scientificName ?? "");
              setStep("B");
            },
            onError: () => {
              setStep("B");
            },
          }
        );
      }
    }
  };

  const handleCameraImage = async () => {
    const perm = await ImagePicker.requestCameraPermissionsAsync();
    if (!perm.granted) {
      Alert.alert("Permission needed", "Camera access is required to take a photo.");
      return;
    }
    const result = await ImagePicker.launchCameraAsync({
      mediaTypes: ImagePicker.MediaTypeOptions.Images,
      base64: true,
      quality: 0.8,
      allowsEditing: true,
      aspect: [4, 3],
    });
    if (!result.canceled && result.assets[0]) {
      const asset = result.assets[0];
      setTagPhotoUri(asset.uri);
      setTagPhotoBase64(asset.base64 ?? null);
      if (asset.base64) {
        extractTag(
          { data: { imageBase64: `data:image/jpeg;base64,${asset.base64}` } },
          {
            onSuccess: (data) => {
              setCommonName(data.commonName ?? "");
              setScientificName(data.scientificName ?? "");
              setStep("B");
            },
            onError: () => {
              setStep("B");
            },
          }
        );
      }
    }
  };

  const handleManualSearch = () => {
    if (!searchText.trim()) return;
    setCommonName(searchText.trim());
    setScientificName("");
    setStep("B");
  };

  const handleConfirm = async () => {
    if (!commonName.trim() || !locationType || isWorking) return;
    setIsWorking(true);
    try {
      setStatusText("Creating your plant…");
      const plantData = await new Promise<{ id: number }>((resolve, reject) => {
        createPlant(
          {
            data: {
              commonName: commonName.trim(),
              scientificName: scientificName.trim() || undefined,
              locationType,
              nickname: nickname.trim() || undefined,
            },
          },
          {
            onSuccess: (plant) => resolve(plant as { id: number }),
            onError: reject,
          }
        );
      });
      const plantId = plantData.id;

      if (tagPhotoBase64) {
        setStatusText("Uploading photo…");
        await new Promise<void>((resolve) => {
          uploadTag(
            { data: { imageBase64: `data:image/jpeg;base64,${tagPhotoBase64}` } },
            { onSuccess: () => resolve(), onError: () => resolve() }
          );
        });
      }

      setStatusText("Building your care schedule…");
      await new Promise<void>((resolve) => {
        generateSchedule(
          { plantId },
          { onSuccess: () => resolve(), onError: () => resolve() }
        );
      });

      await qc.invalidateQueries({ queryKey: ["/api/plants"] });
      await qc.invalidateQueries({ queryKey: ["/api/tasks"] });

      router.replace(`/plant/${plantId}`);
    } catch {
      setIsWorking(false);
      setStatusText("");
      Alert.alert("Error", "Something went wrong — please try again.");
    }
  };

  const topPad = insets.top;
  const bottomPad = insets.bottom;

  return (
    <View style={[styles.container, { backgroundColor: colors.cream }]}>
      {/* Header */}
      <View style={[styles.header, { paddingTop: topPad + 16, borderBottomColor: colors.border }]}>
        <Pressable onPress={() => (step === "A" ? router.back() : setStep(step === "C" ? "B" : "A"))} style={styles.backBtn}>
          <Feather name="x" size={22} color={colors.forest} />
        </Pressable>
        <Text style={[styles.headerTitle, { color: colors.forest }]}>Add a plant</Text>
        <View style={{ width: 36 }} />
      </View>

      {/* Working overlay */}
      {isWorking && (
        <View style={styles.workingOverlay}>
          <View style={[styles.workingCard, { backgroundColor: colors.parchment }]}>
            <ActivityIndicator size="large" color={colors.forest} />
            <Text style={[styles.workingText, { color: colors.forest }]}>{statusText}</Text>
          </View>
        </View>
      )}

      <ScrollView
        contentContainerStyle={[styles.scroll, { paddingBottom: bottomPad + 40 }]}
        keyboardShouldPersistTaps="handled"
        showsVerticalScrollIndicator={false}
      >
        {/* Step A: Photo or search */}
        {step === "A" && (
          <View style={styles.stepContainer}>
            <Text style={[styles.stepTitle, { color: colors.forest }]}>Add a plant tag photo or search by name</Text>

            {/* Photo upload area */}
            {tagPhotoUri ? (
              <View style={styles.photoPreviewContainer}>
                <Image source={{ uri: tagPhotoUri }} style={styles.photoPreview} contentFit="cover" />
                {extracting && (
                  <View style={styles.extractingOverlay}>
                    <ActivityIndicator color="#fff" />
                    <Text style={styles.extractingText}>Reading tag…</Text>
                  </View>
                )}
                <Pressable
                  style={styles.photoRemoveBtn}
                  onPress={() => { setTagPhotoUri(null); setTagPhotoBase64(null); }}
                >
                  <Feather name="x" size={14} color="#fff" />
                </Pressable>
              </View>
            ) : (
              <View style={styles.photoUploadArea}>
                <Text style={{ fontSize: 32 }}>📷</Text>
                <Text style={[styles.photoUploadLabel, { color: colors.sage }]}>Photograph a plant tag</Text>
                <View style={styles.photoButtons}>
                  <Pressable
                    style={[styles.photoBtn, { backgroundColor: colors.forest }]}
                    onPress={handleCameraImage}
                  >
                    <Feather name="camera" size={16} color={colors.cream} />
                    <Text style={[styles.photoBtnText, { color: colors.cream }]}>Camera</Text>
                  </Pressable>
                  <Pressable
                    style={[styles.photoBtn, { backgroundColor: colors.parchment, borderColor: colors.border, borderWidth: 1 }]}
                    onPress={handlePickImage}
                  >
                    <Feather name="image" size={16} color={colors.forest} />
                    <Text style={[styles.photoBtnText, { color: colors.forest }]}>Photo library</Text>
                  </Pressable>
                </View>
              </View>
            )}

            <View style={styles.dividerRow}>
              <View style={[styles.dividerLine, { backgroundColor: colors.border }]} />
              <Text style={[styles.dividerText, { color: colors.sage }]}>or search by name</Text>
              <View style={[styles.dividerLine, { backgroundColor: colors.border }]} />
            </View>

            <View style={styles.searchRow}>
              <TextInput
                style={[styles.searchInput, { borderColor: colors.border, backgroundColor: colors.parchment, color: colors.forest }]}
                value={searchText}
                onChangeText={setSearchText}
                placeholder="e.g. Monstera, Basil, Rose"
                placeholderTextColor={colors.sage}
                returnKeyType="search"
                onSubmitEditing={handleManualSearch}
              />
              <Pressable
                style={[styles.searchBtn, { backgroundColor: colors.terracotta, opacity: searchText.trim() ? 1 : 0.5 }]}
                onPress={handleManualSearch}
                disabled={!searchText.trim()}
              >
                <Feather name="arrow-right" size={18} color="#fff" />
              </Pressable>
            </View>
          </View>
        )}

        {/* Step B: Confirm details */}
        {step === "B" && (
          <View style={styles.stepContainer}>
            <Text style={[styles.stepTitle, { color: colors.forest }]}>Does this look right?</Text>

            <View style={styles.fieldGroup}>
              <Text style={[styles.fieldLabel, { color: colors.sage }]}>Common name</Text>
              <TextInput
                style={[styles.fieldInput, { borderColor: colors.border, backgroundColor: colors.parchment, color: colors.forest }]}
                value={commonName}
                onChangeText={setCommonName}
                placeholder="e.g. Monstera"
                placeholderTextColor={colors.sage}
              />
            </View>

            <View style={styles.fieldGroup}>
              <Text style={[styles.fieldLabel, { color: colors.sage }]}>Scientific name (optional)</Text>
              <TextInput
                style={[styles.fieldInput, { borderColor: colors.border, backgroundColor: colors.parchment, color: colors.forest }]}
                value={scientificName}
                onChangeText={setScientificName}
                placeholder="e.g. Monstera deliciosa"
                placeholderTextColor={colors.sage}
              />
            </View>

            <Pressable
              style={[styles.primaryBtn, { backgroundColor: colors.terracotta, opacity: commonName.trim() ? 1 : 0.5 }]}
              onPress={() => setStep("C")}
              disabled={!commonName.trim()}
            >
              <Text style={styles.primaryBtnText}>Looks right →</Text>
            </Pressable>
          </View>
        )}

        {/* Step C: Location */}
        {step === "C" && (
          <View style={styles.stepContainer}>
            <Text style={[styles.stepTitle, { color: colors.forest }]}>Where does this plant live?</Text>

            <View style={styles.locationGrid}>
              {LOCATION_TYPES.slice(0, 4).map(({ value, label, icon }) => (
                <Pressable
                  key={value}
                  style={[
                    styles.locationBtn,
                    locationType === value
                      ? { backgroundColor: colors.forest }
                      : { backgroundColor: colors.parchment, borderColor: colors.border, borderWidth: 1 },
                  ]}
                  onPress={() => setLocationType(value)}
                >
                  <Text style={{ fontSize: 22 }}>{icon}</Text>
                  <Text style={[styles.locationBtnText, { color: locationType === value ? colors.cream : colors.forest }]}>
                    {label}
                  </Text>
                </Pressable>
              ))}
            </View>

            {/* Container — full width */}
            <Pressable
              style={[
                styles.locationBtnWide,
                locationType === "container"
                  ? { backgroundColor: colors.forest }
                  : { backgroundColor: colors.parchment, borderColor: colors.border, borderWidth: 1 },
              ]}
              onPress={() => setLocationType("container")}
            >
              <Text style={{ fontSize: 22 }}>🫙</Text>
              <Text style={[styles.locationBtnText, { color: locationType === "container" ? colors.cream : colors.forest }]}>
                Container
              </Text>
            </Pressable>

            <View style={styles.fieldGroup}>
              <Text style={[styles.fieldLabel, { color: colors.sage }]}>Nickname (optional)</Text>
              <TextInput
                style={[styles.fieldInput, { borderColor: colors.border, backgroundColor: colors.parchment, color: colors.forest }]}
                value={nickname}
                onChangeText={setNickname}
                placeholder="e.g. Kitchen Basil"
                placeholderTextColor={colors.sage}
              />
            </View>

            <Pressable
              style={[
                styles.primaryBtn,
                { backgroundColor: colors.terracotta, opacity: locationType && commonName && !isWorking ? 1 : 0.5 },
              ]}
              onPress={handleConfirm}
              disabled={!locationType || !commonName || isWorking}
            >
              <Text style={styles.primaryBtnText}>Build my schedule →</Text>
            </Pressable>
          </View>
        )}
      </ScrollView>
    </View>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1 },
  header: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    paddingHorizontal: 20,
    paddingBottom: 14,
    borderBottomWidth: 1,
  },
  backBtn: { width: 36, height: 36, alignItems: "center", justifyContent: "center" },
  headerTitle: { fontSize: 17, fontFamily: "DMSans_600SemiBold" },
  workingOverlay: {
    ...StyleSheet.absoluteFillObject,
    zIndex: 100,
    backgroundColor: "rgba(0,0,0,0.5)",
    alignItems: "center",
    justifyContent: "center",
  },
  workingCard: { borderRadius: 20, padding: 28, alignItems: "center", gap: 14, width: 240 },
  workingText: { fontSize: 14, fontFamily: "DMSans_400Regular", textAlign: "center", lineHeight: 20 },
  scroll: { padding: 20 },
  stepContainer: { gap: 18 },
  stepTitle: { fontSize: 22, fontFamily: "DMSans_700Bold", letterSpacing: -0.3 },
  photoUploadArea: {
    borderRadius: 16,
    borderWidth: 1.5,
    borderStyle: "dashed",
    borderColor: "#c0b5a4",
    backgroundColor: "#faf6ef",
    padding: 32,
    alignItems: "center",
    gap: 12,
  },
  photoUploadLabel: { fontSize: 14, fontFamily: "DMSans_400Regular" },
  photoButtons: { flexDirection: "row", gap: 10, marginTop: 4 },
  photoBtn: { flexDirection: "row", alignItems: "center", gap: 8, paddingHorizontal: 16, paddingVertical: 10, borderRadius: 12 },
  photoBtnText: { fontSize: 13, fontFamily: "DMSans_500Medium" },
  photoPreviewContainer: { position: "relative" },
  photoPreview: { width: "100%", height: 200, borderRadius: 16 },
  extractingOverlay: {
    ...StyleSheet.absoluteFillObject,
    backgroundColor: "rgba(0,0,0,0.5)",
    borderRadius: 16,
    alignItems: "center",
    justifyContent: "center",
    gap: 8,
  },
  extractingText: { color: "#fff", fontSize: 13, fontFamily: "DMSans_400Regular" },
  photoRemoveBtn: {
    position: "absolute",
    top: 10,
    right: 10,
    width: 28,
    height: 28,
    borderRadius: 14,
    backgroundColor: "rgba(0,0,0,0.5)",
    alignItems: "center",
    justifyContent: "center",
  },
  dividerRow: { flexDirection: "row", alignItems: "center", gap: 10 },
  dividerLine: { flex: 1, height: 1 },
  dividerText: { fontSize: 12, fontFamily: "DMSans_400Regular" },
  searchRow: { flexDirection: "row", gap: 10 },
  searchInput: { flex: 1, paddingHorizontal: 14, paddingVertical: 12, borderRadius: 12, borderWidth: 1, fontSize: 14, fontFamily: "DMSans_400Regular" },
  searchBtn: { width: 48, height: 48, borderRadius: 12, alignItems: "center", justifyContent: "center" },
  fieldGroup: { gap: 6 },
  fieldLabel: { fontSize: 11, fontFamily: "DMSans_600SemiBold", textTransform: "uppercase", letterSpacing: 0.8 },
  fieldInput: { paddingHorizontal: 14, paddingVertical: 13, borderRadius: 12, borderWidth: 1, fontSize: 15, fontFamily: "DMSans_400Regular" },
  primaryBtn: { height: 52, borderRadius: 14, alignItems: "center", justifyContent: "center" },
  primaryBtnText: { fontSize: 16, fontFamily: "DMSans_500Medium", color: "#fff" },
  locationGrid: { flexDirection: "row", flexWrap: "wrap", gap: 10 },
  locationBtn: { width: "47%", height: 72, borderRadius: 14, alignItems: "center", justifyContent: "center", gap: 4 },
  locationBtnWide: { flexDirection: "row", height: 72, borderRadius: 14, alignItems: "center", justifyContent: "center", gap: 10 },
  locationBtnText: { fontSize: 13, fontFamily: "DMSans_500Medium" },
});
