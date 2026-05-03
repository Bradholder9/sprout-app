import { useSSO } from "@clerk/clerk-expo";
import { useRouter } from "expo-router";
import React, { useEffect } from "react";
import { ActivityIndicator, StyleSheet, Text, View } from "react-native";

import { useColors } from "@/hooks/useColors";

export default function SSOCallbackScreen() {
  const colors = useColors();
  const router = useRouter();
  const { handleRedirectCallback } = useSSO();

  useEffect(() => {
    handleRedirectCallback(
      {},
      {
        signInFallbackRedirectUrl: "/",
        signUpFallbackRedirectUrl: "/",
      }
    )
      .then(() => {
        router.replace("/");
      })
      .catch(() => {
        router.replace("/sign-in");
      });
  }, [handleRedirectCallback, router]);

  return (
    <View style={[styles.container, { backgroundColor: colors.background }]}>
      <ActivityIndicator size="large" color={colors.forest} />
      <Text style={[styles.text, { color: colors.mutedForeground }]}>
        Signing you in…
      </Text>
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    alignItems: "center",
    justifyContent: "center",
    gap: 16,
  },
  text: {
    fontSize: 15,
    fontFamily: "DMSans_400Regular",
  },
});
