
import React, { useState, useEffect } from "react";
import {
  View,
  TextInput,
  TouchableOpacity,
  KeyboardAvoidingView,
  Platform,
  ActivityIndicator,
  ScrollView,
} from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import { router } from "expo-router";
import { Ionicons, FontAwesome5 } from "@expo/vector-icons";
import AsyncStorage from "@react-native-async-storage/async-storage";
import * as WebBrowser from "expo-web-browser";
import { makeRedirectUri, useAuthRequest } from "expo-auth-session";
import { ThemedText } from "../components/themed-text";
import { loginUser } from "../services/auth";
import styles, { ORANGE } from "../style/login.styles";

WebBrowser.maybeCompleteAuthSession();

const API_BASE_URL =
  process.env.EXPO_PUBLIC_API_URL || "https://nutrition-backend-uary.onrender.com";

const googleDiscovery = {
  authorizationEndpoint: "https://accounts.google.com/o/oauth2/v2/auth",
  tokenEndpoint: "https://oauth2.googleapis.com/token",
};

const lineDiscovery = {
  authorizationEndpoint: "https://access.line.me/oauth2/v2.1/authorize",
  tokenEndpoint: "https://api.line.me/oauth2/v2.1/token",
};

const discordDiscovery = {
  authorizationEndpoint: "https://discord.com/api/oauth2/authorize",
  tokenEndpoint: "https://discord.com/api/oauth2/token",
};

const githubDiscovery = {
  authorizationEndpoint: "https://github.com/login/oauth/authorize",
  tokenEndpoint: "https://github.com/login/oauth/access_token",
};

export default function LoginScreen() {
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [showPassword, setShowPassword] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [socialLoading, setSocialLoading] = useState<string | null>(null);
  const [emailError, setEmailError] = useState("");
  const [passwordError, setPasswordError] = useState("");
  const [loginError, setLoginError] = useState("");

  const redirectUri = makeRedirectUri({
    path: "login",
  });

  // 1. Google Auth Request
  const [googleReq, googleRes, promptGoogle] = useAuthRequest(
    {
      clientId: process.env.EXPO_PUBLIC_GOOGLE_CLIENT_ID || "",
      scopes: ["openid", "profile", "email"],
      redirectUri,
    },
    googleDiscovery
  );

  // 2. LINE Auth Request
  const [lineReq, lineRes, promptLine] = useAuthRequest(
    {
      clientId: process.env.EXPO_PUBLIC_LINE_CHANNEL_ID || "",
      scopes: ["profile", "openid", "email"],
      redirectUri,
      usePKCE: false,
    },
    lineDiscovery
  );

  // 3. Discord Auth Request
  const [discordReq, discordRes, promptDiscord] = useAuthRequest(
    {
      clientId: process.env.EXPO_PUBLIC_DISCORD_CLIENT_ID || "",
      scopes: ["identify", "email"],
      redirectUri,
    },
    discordDiscovery
  );

  // 4. GitHub Auth Request
  const [githubReq, githubRes, promptGitHub] = useAuthRequest(
    {
      clientId: process.env.EXPO_PUBLIC_GITHUB_CLIENT_ID || "",
      scopes: ["read:user", "user:email"],
      redirectUri,
      usePKCE: false,
    },
    githubDiscovery
  );

  const handleSocialBackendAuth = async (
    provider: "google" | "line" | "discord" | "github",
    code: string,
    codeVerifier?: string
  ) => {
    try {
      setSocialLoading(provider);
      setLoginError("");

      const response = await fetch(`${API_BASE_URL}/api/auth/social-login`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          provider,
          code,
          redirect_uri: redirectUri,
          code_verifier: codeVerifier || "",
        }),
      });

      const data = await response.json();
      if (!response.ok || !data?.user) {
        throw new Error(data?.message || "เข้าสู่ระบบผ่าน Social ไม่สำเร็จ");
      }

      await AsyncStorage.setItem("currentUser", JSON.stringify(data.user));
      if (data.user?.user_id) {
        await AsyncStorage.setItem("user_id", String(data.user.user_id));
      }

      const isAdmin =
        data.user?.role === "admin" || data.user?.is_admin === true;

      if (isAdmin) {
        router.replace("/admin");
      } else if (!data.user?.onboarding_completed || data.is_new_user) {
        // ส่งข้อมูลพื้นฐานไป Auto-fill ที่หน้าสมัครขั้นตอนที่ 1
        router.replace({
          pathname: "/register/step1",
          params: {
            social_user_id: data.user.user_id || "",
            auth_provider: data.user.auth_provider || provider,
            provider_id: data.user.provider_id || "",
            prefill_username: data.user.username || "",
            prefill_email: data.user.email || "",
            prefill_avatar: data.user.avatar_url || "",
          },
        });
      } else {
        if (data.account_linked === true) {
          const providerNames: Record<typeof provider, string> = {
            google: "Google",
            line: "LINE",
            discord: "Discord",
            github: "GitHub",
          };
          const providerName = providerNames[provider];

          await AsyncStorage.setItem(
            "pendingTopToast",
            JSON.stringify({
              type: "linked",
              title: "พบบัญชีที่ตรงกับอีเมลในระบบ",
              subtitle: `เชื่อมต่อบัญชี ${providerName} เสร็จสิ้นแล้ว`,
              provider: providerName,
            })
          );
        }
        router.replace("/(tabs)/dashboard");
      }
    } catch (error: any) {
      setLoginError(error?.message || "เกิดข้อผิดพลาดในการเข้าสู่ระบบ");
    } finally {
      setSocialLoading(null);
    }
  };

  useEffect(() => {
    if (googleRes?.type === "success" && googleRes.params?.code) {
      handleSocialBackendAuth("google", googleRes.params.code, googleReq?.codeVerifier);
    }
  }, [googleRes]);

  useEffect(() => {
    if (lineRes?.type === "success" && lineRes.params?.code) {
      handleSocialBackendAuth("line", lineRes.params.code, lineReq?.codeVerifier);
    }
  }, [lineRes]);

  useEffect(() => {
    if (discordRes?.type === "success" && discordRes.params?.code) {
      handleSocialBackendAuth("discord", discordRes.params.code, discordReq?.codeVerifier);
    }
  }, [discordRes]);

  useEffect(() => {
    if (githubRes?.type === "success" && githubRes.params?.code) {
      handleSocialBackendAuth("github", githubRes.params.code);
    }
  }, [githubRes]);

  // ดักรับ ?code= กรณีเปิดบนเว็บแบบ Redirect แท็บเดิม (เลี่ยงปัญหา Popup / COOP)
  useEffect(() => {
    if (Platform.OS === "web" && typeof window !== "undefined") {
      const params = new URLSearchParams(window.location.search);
      const code = params.get("code");
      const error = params.get("error");
      const provider = window.sessionStorage.getItem("social_provider") as
        | "google"
        | "line"
        | "discord"
        | "github"
        | null;
      const codeVerifier = window.sessionStorage.getItem("social_code_verifier") || "";

      if (error) {
        setLoginError(`เข้าสู่ระบบไม่สำเร็จ: ${error}`);
        window.history.replaceState({}, document.title, window.location.pathname);
        window.sessionStorage.removeItem("social_provider");
        return;
      }

      if (code && provider) {
        window.history.replaceState({}, document.title, window.location.pathname);
        window.sessionStorage.removeItem("social_provider");
        window.sessionStorage.removeItem("social_code_verifier");
        handleSocialBackendAuth(provider, code, codeVerifier);
      }
    }
  }, []);

  const clearErrors = () => {
    setEmailError("");
    setPasswordError("");
    setLoginError("");
  };

  const handleLogin = async () => {
    clearErrors();
    const trimmedEmail = email.trim().toLowerCase();
    const trimmedPassword = password.trim();

    let hasError = false;

    if (!trimmedEmail) {
      setEmailError("กรุณากรอกอีเมล");
      hasError = true;
    } else {
      const emailRegex = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
      if (!emailRegex.test(trimmedEmail)) {
        setEmailError("รูปแบบอีเมลไม่ถูกต้อง");
        hasError = true;
      }
    }

    if (!trimmedPassword) {
      setPasswordError("กรุณากรอกรหัสผ่าน");
      hasError = true;
    }

    if (hasError) return;

    try {
      setSubmitting(true);
      const res = await loginUser(trimmedEmail, trimmedPassword);

      if (!res?.user) {
        throw new Error("ไม่พบข้อมูลผู้ใช้จากระบบ");
      }

      await AsyncStorage.setItem("currentUser", JSON.stringify(res.user));
      if (res.user?.user_id) {
        await AsyncStorage.setItem("user_id", String(res.user.user_id));
      }

      const isAdmin =
        res.user?.role === "admin" || res.user?.is_admin === true;

      if (isAdmin) {
        router.replace("/admin");
      } else {
        router.replace("/(tabs)/dashboard");
      }
    } catch (error: any) {
      const msg = error?.message || "กรุณาลองใหม่";
      if (msg.includes("ไม่พบบัญชี")) {
        setLoginError("ไม่พบบัญชีผู้ใช้นี้ในระบบ");
      } else if (msg.includes("รหัสผ่านไม่ถูกต้อง")) {
        setLoginError("รหัสผ่านไม่ถูกต้อง กรุณาลองใหม่");
      } else {
        setLoginError(msg);
      }
    } finally {
      setSubmitting(false);
    }
  };

  const isBusy = submitting || socialLoading !== null;

  return (
    <SafeAreaView style={styles.container}>
      <KeyboardAvoidingView
        style={{ flex: 1 }}
        behavior={Platform.OS === "ios" ? "padding" : undefined}
      >
        <ScrollView
          contentContainerStyle={{ flexGrow: 1 }}
          keyboardShouldPersistTaps="handled"
          showsVerticalScrollIndicator={false}
        >
          {/* --- Hero Section --- */}
          <View style={styles.heroSection}>
            <View style={styles.brandRow}>
              <View style={styles.brandIcon}>
                <Ionicons name="nutrition" size={22} color="#fff" />
              </View>
              <ThemedText style={styles.brandName}>NutriPlan</ThemedText>
            </View>
            <ThemedText style={styles.heroTitle}>
              ดูแลสุขภาพ{"\n"}เริ่มต้นที่มื้ออาหาร
            </ThemedText>
            <ThemedText style={styles.heroSubtitle}>
              วางแผนมื้ออาหาร ติดตามสารอาหาร{"\n"}และดูแลสุขภาพของคุณอย่างง่ายดาย
            </ThemedText>
          </View>

          {/* --- Login Card --- */}
          <View style={styles.content}>
            <View style={styles.card}>
              {loginError ? (
                <View style={styles.errorBanner}>
                  <Ionicons name="alert-circle" size={20} color="#E53935" />
                  <ThemedText style={styles.errorBannerText}>{loginError}</ThemedText>
                </View>
              ) : null}

              <ThemedText style={styles.label}>อีเมล</ThemedText>
              <TextInput
                style={[styles.input, emailError ? styles.inputError : null]}
                value={email}
                onChangeText={(t) => { setEmail(t); setEmailError(""); setLoginError(""); }}
                placeholder="กรอกอีเมล"
                placeholderTextColor="#999"
                keyboardType="email-address"
                autoCapitalize="none"
                autoCorrect={false}
              />
              {emailError ? <ThemedText style={styles.errorText}>{emailError}</ThemedText> : null}

              <ThemedText style={styles.label}>รหัสผ่าน</ThemedText>
              <View style={[styles.passwordWrap, passwordError ? styles.passwordWrapError : null]}>
                <TextInput
                  style={styles.passwordInput}
                  value={password}
                  onChangeText={(t) => { setPassword(t); setPasswordError(""); setLoginError(""); }}
                  placeholder="กรอกรหัสผ่าน"
                  placeholderTextColor="#999"
                  secureTextEntry={!showPassword}
                  autoCapitalize="none"
                  autoCorrect={false}
                />
                <TouchableOpacity style={styles.eyeButton} onPress={() => setShowPassword(!showPassword)}>
                  <Ionicons name={showPassword ? "eye-outline" : "eye-off-outline"} size={22} color="#999" />
                </TouchableOpacity>
              </View>
              {passwordError ? <ThemedText style={styles.errorText}>{passwordError}</ThemedText> : null}

              <TouchableOpacity style={styles.forgotLink} onPress={() => router.push("/profile/forgotPassword")}>
                <ThemedText style={styles.forgotLinkText}>ลืมรหัสผ่าน?</ThemedText>
              </TouchableOpacity>

              <TouchableOpacity style={styles.loginButton} onPress={handleLogin} disabled={isBusy} activeOpacity={0.85}>
                {submitting ? (
                  <ActivityIndicator color="#fff" />
                ) : (
                  <ThemedText style={styles.loginButtonText}>เข้าสู่ระบบ</ThemedText>
                )}
              </TouchableOpacity>

              {/* --- Social Login (Google, LINE, Discord, GitHub) --- */}
              <View style={styles.dividerRow}>
                <View style={styles.dividerLine} />
                <ThemedText style={styles.dividerText}>หรือเข้าสู่ระบบด้วย</ThemedText>
                <View style={styles.dividerLine} />
              </View>

              <View style={styles.socialRow}>
                {/* Google */}
                <TouchableOpacity
                  style={styles.socialBtn}
                  activeOpacity={0.7}
                  disabled={!googleReq || isBusy}
                  onPress={() => {
                    clearErrors();
                    if (Platform.OS === "web" && googleReq?.url) {
                      window.sessionStorage.setItem("social_provider", "google");
                      window.sessionStorage.setItem("social_code_verifier", googleReq.codeVerifier || "");
                      window.location.href = googleReq.url;
                    } else {
                      promptGoogle();
                    }
                  }}
                >
                  {socialLoading === "google" ? (
                    <ActivityIndicator size="small" color={ORANGE} />
                  ) : (
                    <Ionicons name="logo-google" size={24} color={ORANGE} />
                  )}
                </TouchableOpacity>

                {/* LINE */}
                <TouchableOpacity
                  style={styles.socialBtn}
                  activeOpacity={0.7}
                  disabled={!lineReq || isBusy}
                  onPress={() => {
                    clearErrors();
                    if (Platform.OS === "web" && lineReq?.url) {
                      window.sessionStorage.setItem("social_provider", "line");
                      window.sessionStorage.setItem("social_code_verifier", lineReq.codeVerifier || "");
                      window.location.href = lineReq.url;
                    } else {
                      promptLine();
                    }
                  }}
                >
                  {socialLoading === "line" ? (
                    <ActivityIndicator size="small" color="#06C755" />
                  ) : (
                    <FontAwesome5 name="line" size={24} color="#06C755" />
                  )}
                </TouchableOpacity>

                {/* Discord */}
                <TouchableOpacity
                  style={styles.socialBtn}
                  activeOpacity={0.7}
                  disabled={!discordReq || isBusy}
                  onPress={() => {
                    clearErrors();
                    if (Platform.OS === "web" && discordReq?.url) {
                      window.sessionStorage.setItem("social_provider", "discord");
                      window.sessionStorage.setItem("social_code_verifier", discordReq.codeVerifier || "");
                      window.location.href = discordReq.url;
                    } else {
                      promptDiscord();
                    }
                  }}
                >
                  {socialLoading === "discord" ? (
                    <ActivityIndicator size="small" color="#5865F2" />
                  ) : (
                    <Ionicons name="logo-discord" size={24} color="#5865F2" />
                  )}
                </TouchableOpacity>

                {/* GitHub */}
                <TouchableOpacity
                  style={styles.socialBtn}
                  activeOpacity={0.7}
                  disabled={!githubReq || isBusy}
                  onPress={() => {
                    clearErrors();
                    if (Platform.OS === "web" && githubReq?.url) {
                      window.sessionStorage.setItem("social_provider", "github");
                      window.location.href = githubReq.url;
                    } else {
                      promptGitHub();
                    }
                  }}
                >
                  {socialLoading === "github" ? (
                    <ActivityIndicator size="small" color="#24292F" />
                  ) : (
                    <Ionicons name="logo-github" size={24} color="#24292F" />
                  )}
                </TouchableOpacity>
              </View>

              <TouchableOpacity style={styles.registerLink} onPress={() => router.push("/register/step1")}>
                <ThemedText style={styles.registerLinkText}>ยังไม่มีบัญชี? สมัครสมาชิก</ThemedText>
              </TouchableOpacity>
            </View>
          </View>
        </ScrollView>
      </KeyboardAvoidingView>
    </SafeAreaView>
  );
}
