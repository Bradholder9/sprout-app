import { useSSO } from "@clerk/clerk-expo";
import { Feather } from "@expo/vector-icons";
import * as WebBrowser from "expo-web-browser";
import React, { useCallback } from "react";
import {
  ActivityIndicator,
  Image,
  Platform,
  Pressable,
  StyleSheet,
  Text,
  View,
} from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";

import { useColors } from "@/hooks/useColors";

WebBrowser.maybeCompleteAuthSession();

export default function SignInScreen() {
  const colors = useColors();
  const insets = useSafeAreaInsets();
  const [loading, setLoading] = React.useState(false);

  const { startSSOFlow } = useSSO();

  const handleGoogleSignIn = useCallback(async () => {
    setLoading(true);
    try {
      const { createdSessionId, setActive } = await startSSOFlow({
        strategy: "oauth_google",
      });
      if (createdSessionId && setActive) {
        await setActive({ session: createdSessionId });
      }
    } catch {
    } finally {
      setLoading(false);
    }
  }, [startSSOFlow]);

  const topPad =
    Platform.OS === "web" ? Math.max(insets.top, 67) : insets.top;
  const bottomPad =
    Platform.OS === "web" ? Math.max(insets.bottom, 34) : insets.bottom;

  return (
    <View
      style={[
        styles.container,
        {
          backgroundColor: colors.background,
          paddingTop: topPad,
          paddingBottom: bottomPad + 40,
        },
      ]}
    >
      <View style={styles.hero}>
        <View
          style={[styles.iconWrap, { backgroundColor: colors.sageLight }]}
        >
          <Image
            source={require("../assets/images/icon.png")}
            style={styles.iconImg}
          />
        </View>
        <Text style={[styles.appName, { color: colors.forest }]}>Sprout</Text>
        <Text style={[styles.tagline, { color: colors.mutedForeground }]}>
          Thoughtful plant care, every day
        </Text>
      </View>

      <View style={styles.actions}>
        {loading ? (
          <ActivityIndicator color={colors.primary} size="large" />
        ) : (
          <Pressable
            style={({ pressed }) => [
              styles.oauthBtn,
              {
                backgroundColor: colors.forest,
                opacity: pressed ? 0.85 : 1,
              },
            ]}
            onPress={handleGoogleSignIn}
          >
            <Feather name="log-in" size={18} color={colors.cream} />
            <Text style={[styles.oauthBtnText, { color: colors.cream }]}>
              Continue with Google
            </Text>
          </Pressable>
        )}
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    justifyContent: "space-between",
    paddingHorizontal: 28,
  },
  hero: {
    flex: 1,
    alignItems: "center",
    justifyContent: "center",
    gap: 12,
  },
  iconWrap: {
    width: 96,
    height: 96,
    borderRadius: 24,
    alignItems: "center",
    justifyContent: "center",
    marginBottom: 8,
  },
  iconImg: {
    width: 80,
    height: 80,
    borderRadius: 16,
  },
  appName: {
    fontSize: 42,
    fontFamily: "DMSans_700Bold",
    letterSpacing: -1,
  },
  tagline: {
    fontSize: 16,
    fontFamily: "DMSans_400Regular",
    textAlign: "center",
    lineHeight: 22,
  },
  actions: {
    gap: 12,
  },
  oauthBtn: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: 10,
    paddingVertical: 16,
    borderRadius: 14,
  },
  oauthBtnText: {
    fontSize: 16,
    fontFamily: "DMSans_600SemiBold",
  },
});
