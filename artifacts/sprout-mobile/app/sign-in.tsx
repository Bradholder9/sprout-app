import { useSignIn, useSignUp, useSSO } from "@clerk/clerk-expo";
import { Feather } from "@expo/vector-icons";
import * as Linking from "expo-linking";
import * as WebBrowser from "expo-web-browser";
import React, { useCallback, useState } from "react";
import {
  ActivityIndicator,
  Image,
  KeyboardAvoidingView,
  Platform,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View,
} from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";

import { useColors } from "@/hooks/useColors";

WebBrowser.maybeCompleteAuthSession();

type Mode = "signIn" | "signUp" | "verify";

export default function SignInScreen() {
  const colors = useColors();
  const insets = useSafeAreaInsets();

  const { startSSOFlow } = useSSO();
  const { signIn, setActive: setActiveSignIn, isLoaded: signInLoaded } = useSignIn();
  const { signUp, setActive: setActiveSignUp, isLoaded: signUpLoaded } = useSignUp();

  const [mode, setMode] = useState<Mode>("signIn");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [code, setCode] = useState("");
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");

  const topPad = Platform.OS === "web" ? Math.max(insets.top, 67) : insets.top;
  const bottomPad = Platform.OS === "web" ? Math.max(insets.bottom, 34) : insets.bottom;

  const handleGoogleSignIn = useCallback(async () => {
    if (!signInLoaded) return;
    setLoading(true);
    setError("");
    try {
      if (Platform.OS === "web") {
        const callbackUrl =
          typeof window !== "undefined"
            ? `${window.location.origin}/sso-callback`
            : "/sso-callback";
        await signIn.authenticateWithRedirect({
          strategy: "oauth_google",
          redirectUrl: callbackUrl,
          redirectUrlComplete: "/",
        });
      } else {
        const redirectUrl = Linking.createURL("/");
        const { createdSessionId, setActive } = await startSSOFlow({
          strategy: "oauth_google",
          redirectUrl,
        });
        if (createdSessionId && setActive) {
          await setActive({ session: createdSessionId });
        }
      }
    } catch (e: unknown) {
      const clerkError = e as { errors?: { message: string }[] };
      const msg =
        clerkError?.errors?.[0]?.message ??
        (e instanceof Error ? e.message : "Google sign-in failed. Please try again.");
      setError(msg);
      setLoading(false);
    }
  }, [signIn, signInLoaded, startSSOFlow]);

  const handleEmailSubmit = useCallback(async () => {
    if (!signInLoaded || !signUpLoaded) return;
    setLoading(true);
    setError("");
    try {
      if (mode === "signIn") {
        const result = await signIn.create({ identifier: email, password });
        if (result.status === "complete") {
          await setActiveSignIn({ session: result.createdSessionId });
        } else {
          setError("Sign-in incomplete. Please check your credentials.");
        }
      } else {
        await signUp.create({ emailAddress: email, password });
        await signUp.prepareEmailAddressVerification({ strategy: "email_code" });
        setMode("verify");
      }
    } catch (e: unknown) {
      const clerkError = e as { errors?: { message: string }[] };
      const msg =
        clerkError?.errors?.[0]?.message ??
        (e instanceof Error ? e.message : "Something went wrong. Please try again.");
      setError(msg);
    } finally {
      setLoading(false);
    }
  }, [mode, email, password, signIn, signUp, signInLoaded, signUpLoaded, setActiveSignIn]);

  const handleVerify = useCallback(async () => {
    if (!signUpLoaded) return;
    setLoading(true);
    setError("");
    try {
      const result = await signUp.attemptEmailAddressVerification({ code });
      if (result.status === "complete") {
        await setActiveSignUp({ session: result.createdSessionId });
      } else {
        setError("Verification incomplete. Please try again.");
      }
    } catch (e: unknown) {
      const clerkError = e as { errors?: { message: string }[] };
      const msg =
        clerkError?.errors?.[0]?.message ??
        (e instanceof Error ? e.message : "Invalid code. Please try again.");
      setError(msg);
    } finally {
      setLoading(false);
    }
  }, [code, signUp, signUpLoaded, setActiveSignUp]);

  const inputStyle = [
    styles.input,
    {
      backgroundColor: colors.parchment,
      borderColor: colors.border,
      color: colors.forest,
      fontFamily: "DMSans_400Regular",
    },
  ];

  return (
    <KeyboardAvoidingView
      style={{ flex: 1, backgroundColor: colors.background }}
      behavior={Platform.OS === "ios" ? "padding" : "height"}
    >
      <ScrollView
        contentContainerStyle={[
          styles.container,
          { paddingTop: topPad + 20, paddingBottom: bottomPad + 40 },
        ]}
        keyboardShouldPersistTaps="handled"
        showsVerticalScrollIndicator={false}
      >
        <View style={styles.hero}>
          <View style={[styles.iconWrap, { backgroundColor: colors.sageLight }]}>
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

        <View style={styles.formSection}>
          {mode === "verify" ? (
            <>
              <Text style={[styles.sectionTitle, { color: colors.forest }]}>
                Check your email
              </Text>
              <Text style={[styles.sectionSub, { color: colors.mutedForeground }]}>
                We sent a 6-digit code to {email}
              </Text>
              <TextInput
                style={inputStyle}
                placeholder="Verification code"
                placeholderTextColor={colors.mutedForeground}
                value={code}
                onChangeText={setCode}
                keyboardType="number-pad"
                autoFocus
                returnKeyType="done"
                onSubmitEditing={handleVerify}
              />
              {error ? (
                <Text style={[styles.errorText, { color: colors.terracotta }]}>{error}</Text>
              ) : null}
              <Pressable
                style={({ pressed }) => [
                  styles.primaryBtn,
                  { backgroundColor: colors.forest, opacity: pressed ? 0.85 : 1 },
                ]}
                onPress={handleVerify}
                disabled={loading}
              >
                {loading ? (
                  <ActivityIndicator color={colors.cream} />
                ) : (
                  <Text style={[styles.primaryBtnText, { color: colors.cream }]}>
                    Verify email
                  </Text>
                )}
              </Pressable>
              <Pressable onPress={() => setMode("signUp")}>
                <Text style={[styles.linkText, { color: colors.sage }]}>
                  Back to sign up
                </Text>
              </Pressable>
            </>
          ) : (
            <>
              <Pressable
                style={({ pressed }) => [
                  styles.googleBtn,
                  { backgroundColor: colors.forest, opacity: pressed ? 0.85 : 1 },
                ]}
                onPress={handleGoogleSignIn}
                disabled={loading}
              >
                {loading ? (
                  <ActivityIndicator color={colors.cream} />
                ) : (
                  <>
                    <Feather name="log-in" size={18} color={colors.cream} />
                    <Text style={[styles.googleBtnText, { color: colors.cream }]}>
                      Continue with Google
                    </Text>
                  </>
                )}
              </Pressable>

              <View style={styles.dividerRow}>
                <View style={[styles.dividerLine, { backgroundColor: colors.border }]} />
                <Text style={[styles.dividerText, { color: colors.mutedForeground }]}>or</Text>
                <View style={[styles.dividerLine, { backgroundColor: colors.border }]} />
              </View>

              <TextInput
                style={inputStyle}
                placeholder="Email address"
                placeholderTextColor={colors.mutedForeground}
                value={email}
                onChangeText={setEmail}
                keyboardType="email-address"
                autoCapitalize="none"
                autoCorrect={false}
                returnKeyType="next"
              />
              <TextInput
                style={[inputStyle, { marginTop: 10 }]}
                placeholder="Password"
                placeholderTextColor={colors.mutedForeground}
                value={password}
                onChangeText={setPassword}
                secureTextEntry
                returnKeyType="done"
                onSubmitEditing={handleEmailSubmit}
              />

              {error ? (
                <Text style={[styles.errorText, { color: colors.terracotta }]}>{error}</Text>
              ) : null}

              <Pressable
                style={({ pressed }) => [
                  styles.primaryBtn,
                  { backgroundColor: colors.terracotta, opacity: pressed ? 0.85 : 1 },
                ]}
                onPress={handleEmailSubmit}
                disabled={loading}
              >
                {loading ? (
                  <ActivityIndicator color={colors.cream} />
                ) : (
                  <Text style={[styles.primaryBtnText, { color: colors.cream }]}>
                    {mode === "signIn" ? "Sign in" : "Create account"}
                  </Text>
                )}
              </Pressable>

              <Pressable
                onPress={() => {
                  setMode(mode === "signIn" ? "signUp" : "signIn");
                  setError("");
                }}
              >
                <Text style={[styles.linkText, { color: colors.sage }]}>
                  {mode === "signIn"
                    ? "Don't have an account? Sign up"
                    : "Already have an account? Sign in"}
                </Text>
              </Pressable>
            </>
          )}
        </View>
      </ScrollView>
    </KeyboardAvoidingView>
  );
}

const styles = StyleSheet.create({
  container: {
    flexGrow: 1,
    paddingHorizontal: 28,
    gap: 40,
  },
  hero: {
    alignItems: "center",
    gap: 12,
    paddingTop: 20,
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
  formSection: {
    gap: 14,
  },
  sectionTitle: {
    fontSize: 22,
    fontFamily: "DMSans_700Bold",
    textAlign: "center",
    letterSpacing: -0.5,
  },
  sectionSub: {
    fontSize: 14,
    fontFamily: "DMSans_400Regular",
    textAlign: "center",
    lineHeight: 20,
  },
  googleBtn: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: 10,
    paddingVertical: 16,
    borderRadius: 14,
  },
  googleBtnText: {
    fontSize: 16,
    fontFamily: "DMSans_600SemiBold",
  },
  dividerRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: 12,
    marginVertical: 2,
  },
  dividerLine: {
    flex: 1,
    height: 1,
  },
  dividerText: {
    fontSize: 13,
    fontFamily: "DMSans_400Regular",
  },
  input: {
    borderWidth: 1,
    borderRadius: 12,
    paddingHorizontal: 16,
    paddingVertical: 14,
    fontSize: 15,
  },
  errorText: {
    fontSize: 13,
    fontFamily: "DMSans_400Regular",
    textAlign: "center",
    lineHeight: 18,
  },
  primaryBtn: {
    alignItems: "center",
    justifyContent: "center",
    paddingVertical: 16,
    borderRadius: 14,
    minHeight: 54,
  },
  primaryBtnText: {
    fontSize: 16,
    fontFamily: "DMSans_600SemiBold",
  },
  linkText: {
    fontSize: 14,
    fontFamily: "DMSans_400Regular",
    textAlign: "center",
  },
});
