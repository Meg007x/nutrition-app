import React, { useMemo, useState, useEffect } from "react";
import {
  View,
  TextInput,
  TouchableOpacity,
  ScrollView,
  Modal,
  Pressable,
  Platform,
  ActivityIndicator,
} from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import { useRouter, useLocalSearchParams } from "expo-router";
import { Ionicons, FontAwesome5 } from "@expo/vector-icons";
import AsyncStorage from "@react-native-async-storage/async-storage";
import * as WebBrowser from "expo-web-browser";
import { makeRedirectUri, useAuthRequest } from "expo-auth-session";
import { ThemedText } from "../../components/themed-text";
import DateTimePicker, {
  DateTimePickerEvent,
} from "@react-native-community/datetimepicker";
import { useRegister } from "../../context/register-context";
import type { Gender } from "../../types/register-types";
import styles, { ORANGE } from "./step1.styles";

WebBrowser.maybeCompleteAuthSession();

const API_BASE_URL =
  process.env.EXPO_PUBLIC_API_URL ||
  process.env.EXPO_PUBLIC_API_BASE_URL ||
  "https://nutrition-backend-uary.onrender.com";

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

type SocialAccountInfo = {
  user_id: string;
  auth_provider: string;
  provider_id: string;
  avatar_url: string;
};

export default function RegisterStep1Screen() {
  const router = useRouter();
  const params = useLocalSearchParams<{
    social_user_id?: string;
    user_id?: string;
    auth_provider?: string;
    provider?: string;
    provider_id?: string;
    prefill_username?: string;
    username?: string;
    prefill_email?: string;
    email?: string;
    prefill_avatar?: string;
    avatar_url?: string;
  }>();
  const { form, updateForm } = useRegister();

  const initialSocialId = params.social_user_id || params.user_id || "";
  const initialProvider = params.auth_provider || params.provider || "";

  const [socialAccount, setSocialAccount] = useState<SocialAccountInfo | null>(
    initialSocialId && initialProvider && initialProvider !== "local"
      ? {
          user_id: String(initialSocialId),
          auth_provider: String(initialProvider),
          provider_id: String(params.provider_id || ""),
          avatar_url: String(params.prefill_avatar || params.avatar_url || ""),
        }
      : null
  );
  const [socialLoading, setSocialLoading] = useState<string | null>(null);

  const [username, setUsername] = useState(
    String(
      params.prefill_username ||
        params.username ||
        form.username ||
        form.name ||
        ""
    )
  );
  const [email, setEmail] = useState(
    String(params.prefill_email || params.email || form.email || "")
  );

  const [birthDate, setBirthDate] = useState<Date | null>(
    form.dateOfBirth ? new Date(form.dateOfBirth) : null
  );

  const [tempBirthDate, setTempBirthDate] = useState<Date>(
    form.dateOfBirth
      ? new Date(form.dateOfBirth)
      : new Date(2004, 4, 14)
  );

  const [gender, setGender] = useState<Gender>(form.gender || "");
  const [password, setPassword] = useState(form.password || "");
  const [confirmPassword, setConfirmPassword] = useState(
    form.confirmPassword || ""
  );

  const [showPassword, setShowPassword] = useState(false);
  const [showConfirmPassword, setShowConfirmPassword] = useState(false);

  const [showDateModal, setShowDateModal] = useState(false);
  const [showDatePickerIOS, setShowDatePickerIOS] = useState(false);
  const [showGenderModal, setShowGenderModal] = useState(false);

  const [errorMessage, setErrorMessage] = useState("");
  const [debugMessage, setDebugMessage] = useState("");

  const redirectUri = makeRedirectUri();

  const [googleReq, googleRes, promptGoogle] = useAuthRequest(
    {
      clientId: process.env.EXPO_PUBLIC_GOOGLE_CLIENT_ID || "",
      scopes: ["openid", "profile", "email"],
      redirectUri,
    },
    googleDiscovery
  );

  const [lineReq, lineRes, promptLine] = useAuthRequest(
    {
      clientId: process.env.EXPO_PUBLIC_LINE_CHANNEL_ID || "",
      scopes: ["profile", "openid", "email"],
      redirectUri,
    },
    lineDiscovery
  );

  const [discordReq, discordRes, promptDiscord] = useAuthRequest(
    {
      clientId: process.env.EXPO_PUBLIC_DISCORD_CLIENT_ID || "",
      scopes: ["identify", "email"],
      redirectUri,
    },
    discordDiscovery
  );

  const [githubReq, githubRes, promptGitHub] = useAuthRequest(
    {
      clientId: process.env.EXPO_PUBLIC_GITHUB_CLIENT_ID || "",
      scopes: ["read:user", "user:email"],
      redirectUri,
      usePKCE: false,
    },
    githubDiscovery
  );

  // =========================================================
  // ดึงข้อมูล Auto-fill กรณีเด้งมาจากหน้า Login
  // =========================================================
  useEffect(() => {
    const loadSocialPrefill = async () => {
      const paramId = params.social_user_id || params.user_id;
      const paramProvider = params.auth_provider || params.provider;

      if (paramId && paramProvider && paramProvider !== "local") {
        setSocialAccount({
          user_id: String(paramId),
          auth_provider: String(paramProvider),
          provider_id: String(params.provider_id || ""),
          avatar_url: String(params.prefill_avatar || params.avatar_url || ""),
        });
        const pName = params.prefill_username || params.username;
        const pEmail = params.prefill_email || params.email;
        if (pName) setUsername(String(pName));
        if (pEmail) setEmail(String(pEmail));
        return;
      }

      try {
        const rawUser = await AsyncStorage.getItem("currentUser");
        if (!rawUser) return;
        const parsed = JSON.parse(rawUser);
        if (
          parsed?.user_id &&
          parsed?.auth_provider &&
          parsed.auth_provider !== "local" &&
          !parsed.onboarding_completed
        ) {
          setSocialAccount({
            user_id: String(parsed.user_id),
            auth_provider: String(parsed.auth_provider),
            provider_id: String(parsed.provider_id || ""),
            avatar_url: String(parsed.avatar_url || ""),
          });
          if (parsed.username) setUsername((prev) => prev || String(parsed.username));
          if (parsed.email) setEmail((prev) => prev || String(parsed.email));
        }
      } catch (e) {
        console.error("loadSocialPrefill error:", e);
      }
    };

    loadSocialPrefill();
  }, [
    params.social_user_id,
    params.user_id,
    params.auth_provider,
    params.provider,
    params.provider_id,
    params.prefill_username,
    params.username,
    params.prefill_email,
    params.email,
    params.prefill_avatar,
    params.avatar_url,
  ]);

  // =========================================================
  // เชื่อมต่อสมัครด่วนจากปุ่ม Social ในหน้า Step 1
  // =========================================================
  const handleSocialQuickRegister = async (
    provider: "google" | "line" | "discord" | "github",
    code: string,
    codeVerifier?: string
  ) => {
    try {
      setSocialLoading(provider);
      setErrorMessage("");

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
        throw new Error(data?.message || "เชื่อมต่อบัญชีไม่สำเร็จ");
      }

      await AsyncStorage.setItem("currentUser", JSON.stringify(data.user));
      if (data.user?.user_id) {
        await AsyncStorage.setItem("user_id", String(data.user.user_id));
      }
      if (data.token || data.auth_token) {
        await AsyncStorage.setItem(
          "authToken",
          String(data.token || data.auth_token)
        );
      }

      // ถ้าเคยสมัครและกรอกข้อมูลครบแล้ว พาเข้าแอปทันที
      if (data.user?.onboarding_completed && !data.is_new_user) {
        router.replace("/(tabs)/dashboard");
        return;
      }

      // ผู้ใช้ใหม่: Auto-fill ชื่อและอีเมล และซ่อนช่องรหัสผ่าน
      setSocialAccount({
        user_id: String(data.user.user_id || ""),
        auth_provider: String(data.user.auth_provider || provider),
        provider_id: String(data.user.provider_id || ""),
        avatar_url: String(data.user.avatar_url || ""),
      });
      if (data.user.username) setUsername(String(data.user.username));
      if (data.user.email) setEmail(String(data.user.email));
      setPassword("");
      setConfirmPassword("");
    } catch (error: any) {
      setErrorMessage(error?.message || "เกิดข้อผิดพลาดในการเชื่อมต่อบัญชี");
    } finally {
      setSocialLoading(null);
    }
  };

  useEffect(() => {
    if (googleRes?.type === "success" && googleRes.params?.code) {
      handleSocialQuickRegister(
        "google",
        googleRes.params.code,
        googleReq?.codeVerifier
      );
    }
  }, [googleRes]);

  useEffect(() => {
    if (lineRes?.type === "success" && lineRes.params?.code) {
      handleSocialQuickRegister(
        "line",
        lineRes.params.code,
        lineReq?.codeVerifier
      );
    }
  }, [lineRes]);

  useEffect(() => {
    if (discordRes?.type === "success" && discordRes.params?.code) {
      handleSocialQuickRegister(
        "discord",
        discordRes.params.code,
        discordReq?.codeVerifier
      );
    }
  }, [discordRes]);

  useEffect(() => {
    if (githubRes?.type === "success" && githubRes.params?.code) {
      handleSocialQuickRegister("github", githubRes.params.code);
    }
  }, [githubRes]);

  const handleClearSocialAccount = async () => {
    setSocialAccount(null);
    setUsername("");
    setEmail("");
    setPassword("");
    setConfirmPassword("");
    await AsyncStorage.removeItem("currentUser");
  };

  // =========================================================
  // แสดงวันเกิดในรูปแบบภาษาไทย
  // =========================================================
  const formattedBirthDate = useMemo(() => {
    if (!birthDate) return "";

    const day = birthDate.getDate();
    const month = birthDate.toLocaleString("th-TH", {
      month: "long",
    });
    const year = birthDate.getFullYear();

    return `${day} ${month} ${year}`;
  }, [birthDate]);

  // =========================================================
  // แปลง Date -> YYYY-MM-DD สำหรับ Web input type="date"
  // =========================================================
  const formatDateForWeb = (date: Date) => {
    const year = date.getFullYear();
    const month = String(date.getMonth() + 1).padStart(2, "0");
    const day = String(date.getDate()).padStart(2, "0");

    return `${year}-${month}-${day}`;
  };

  // =========================================================
  // แปลง YYYY-MM-DD -> Date
  // ใช้สำหรับ Web
  // =========================================================
  const parseWebDate = (value: string): Date => {
    const [year, month, day] = value.split("-").map(Number);

    return new Date(year, month - 1, day);
  };

  // =========================================================
  // เปิดปฏิทิน
  // =========================================================
  const openDateModal = () => {
    const currentDate = birthDate || new Date(2004, 4, 14);

    setTempBirthDate(currentDate);

    if (Platform.OS === "web") {
      return;
    }

    if (Platform.OS === "ios") {
      setShowDateModal(true);
      setShowDatePickerIOS(true);
    } else {
      setShowDateModal(true);
    }
  };

  // =========================================================
  // เปลี่ยนวันที่ของ Android / iOS
  // =========================================================
  const handleDateChange = (
    event: DateTimePickerEvent,
    selectedDate?: Date
  ) => {
    if (Platform.OS === "android") {
      if (event.type === "set" && selectedDate) {
        setTempBirthDate(selectedDate);
      }
    } else {
      if (selectedDate) {
        setTempBirthDate(selectedDate);
      }
    }
  };

  // =========================================================
  // เปลี่ยนวันที่บน Web
  // =========================================================
  const handleWebDateChange = (value: string) => {
    if (!value) return;

    const selectedDate = parseWebDate(value);
    setBirthDate(selectedDate);
    setTempBirthDate(selectedDate);
  };

  // =========================================================
  // ยืนยันวันเกิด
  // =========================================================
  const handleConfirmDate = () => {
    setBirthDate(tempBirthDate);
    setShowDateModal(false);
    setShowDatePickerIOS(false);
  };

  // =========================================================
  // ยกเลิกเลือกวันเกิด
  // =========================================================
  const handleCancelDate = () => {
    setShowDateModal(false);
    setShowDatePickerIOS(false);
  };

  // =========================================================
  // คำนวณอายุจากวันเกิด
  // =========================================================
  const calculateAgeFromBirthDate = (date: Date) => {
    const today = new Date();

    let age = today.getFullYear() - date.getFullYear();

    const monthDiff = today.getMonth() - date.getMonth();

    if (
      monthDiff < 0 ||
      (monthDiff === 0 && today.getDate() < date.getDate())
    ) {
      age--;
    }

    return String(age);
  };

  // =========================================================
  // กดถัดไป
  // =========================================================
  const handleNext = async () => {
    setErrorMessage("");
    setDebugMessage("กดปุ่มแล้ว");

    const isSocial = Boolean(socialAccount);

    if (
      !username.trim() ||
      !email.trim() ||
      !birthDate ||
      !gender ||
      (!isSocial && (!password || !confirmPassword))
    ) {
      setErrorMessage("กรุณากรอกข้อมูลให้ครบทุกช่อง");
      setDebugMessage("ไม่ผ่าน: ข้อมูลไม่ครบ");
      return;
    }

    const trimmedEmail = email.trim().toLowerCase();

    const emailRegex = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

    if (!emailRegex.test(trimmedEmail)) {
      setErrorMessage("กรุณากรอกอีเมลให้ถูกต้อง");
      setDebugMessage("ไม่ผ่าน: อีเมลไม่ถูกต้อง");
      return;
    }

    if (!isSocial) {
      if (password.length < 6) {
        setErrorMessage("รหัสผ่านควรมีอย่างน้อย 6 ตัวอักษร");
        setDebugMessage("ไม่ผ่าน: รหัสผ่านสั้น");
        return;
      }

      if (password !== confirmPassword) {
        setErrorMessage("กรุณาตรวจสอบรหัสผ่านอีกครั้ง");
        setDebugMessage("ไม่ผ่าน: รหัสผ่านไม่ตรงกัน");
        return;
      }
    }

    try {
      updateForm({
        username: username.trim(),
        name: username.trim(),
        email: trimmedEmail,
        password: isSocial ? "" : password,
        confirmPassword: isSocial ? "" : confirmPassword,
        dateOfBirth: birthDate.toISOString(),
        age: calculateAgeFromBirthDate(birthDate),
        gender,
      });

      if (isSocial && socialAccount) {
        const storedRaw = await AsyncStorage.getItem("currentUser");
        const storedObj = storedRaw ? JSON.parse(storedRaw) : {};
        await AsyncStorage.setItem(
          "currentUser",
          JSON.stringify({
            ...storedObj,
            user_id: socialAccount.user_id,
            auth_provider: socialAccount.auth_provider,
            provider_id: socialAccount.provider_id,
            avatar_url: socialAccount.avatar_url,
            username: username.trim(),
            email: trimmedEmail,
            onboarding_completed: false,
          })
        );
      }

      setDebugMessage("ผ่าน validation แล้ว กำลังไป step2");

      router.replace("/register/step2");
    } catch (error) {
      console.error("step1 handleNext error:", error);

      setErrorMessage("เกิดข้อผิดพลาดระหว่างบันทึกข้อมูล");
      setDebugMessage(`error: ${String(error)}`);
    }
  };

  return (
    <SafeAreaView style={styles.container}>
      {/* =====================================================
          HEADER
      ===================================================== */}
      <View style={styles.headerBar}>
        <TouchableOpacity
          style={styles.homeBackButton}
          onPress={async () => {
            if (socialAccount) {
              await AsyncStorage.removeItem("currentUser");
            }
            router.replace("/");
          }}
        >
          <Ionicons name="arrow-back" size={16} color="#fff" />

          <ThemedText style={styles.homeBackThemedThemedText}>
            หน้าแรก
          </ThemedText>
        </TouchableOpacity>

        <ThemedText style={styles.headerBarThemedThemedText}>
          ลงทะเบียนผู้ใช้งาน
        </ThemedText>
      </View>

      <ScrollView
        contentContainerStyle={styles.scrollContent}
        showsVerticalScrollIndicator={false}
      >
        {/* =====================================================
            STEP TITLE
        ===================================================== */}
        <ThemedText style={styles.stepTitle}>
          1.ข้อมูลพื้นฐาน
        </ThemedText>

        <View style={styles.progressTrack}>
          <View style={styles.progressFill} />
        </View>

        <ThemedText style={styles.debugText}>
          {debugMessage}
        </ThemedText>

        {!!errorMessage && (
          <View style={styles.errorBox}>
            <ThemedText style={styles.errorText}>
              {errorMessage}
            </ThemedText>
          </View>
        )}

        {/* =====================================================
            SOCIAL QUICK REGISTER
        ===================================================== */}
        {socialAccount ? (
          <View style={styles.socialConnectedBanner}>
            <View style={styles.socialConnectedLeft}>
              <Ionicons name="checkmark-circle" size={20} color="#1E8E3E" />
              <ThemedText style={styles.socialConnectedText}>
                เชื่อมต่อกับ {socialAccount.auth_provider.toUpperCase()} แล้ว
              </ThemedText>
            </View>
            <TouchableOpacity onPress={handleClearSocialAccount}>
              <ThemedText style={styles.socialDisconnectText}>
                ยกเลิก
              </ThemedText>
            </TouchableOpacity>
          </View>
        ) : (
          <View style={styles.quickSocialCard}>
            <ThemedText style={styles.quickSocialTitle}>
              สมัครด่วนด้วยบัญชีอื่น
            </ThemedText>
            <View style={styles.quickSocialRow}>
              <TouchableOpacity
                style={styles.quickSocialButton}
                disabled={!googleReq || socialLoading !== null}
                onPress={() => {
                  setErrorMessage("");
                  promptGoogle();
                }}
              >
                {socialLoading === "google" ? (
                  <ActivityIndicator size="small" color={ORANGE} />
                ) : (
                  <Ionicons name="logo-google" size={20} color="#F28C1B" />
                )}
              </TouchableOpacity>

              <TouchableOpacity
                style={styles.quickSocialButton}
                disabled={!lineReq || socialLoading !== null}
                onPress={() => {
                  setErrorMessage("");
                  promptLine();
                }}
              >
                {socialLoading === "line" ? (
                  <ActivityIndicator size="small" color="#06C755" />
                ) : (
                  <FontAwesome5 name="line" size={20} color="#06C755" />
                )}
              </TouchableOpacity>

              <TouchableOpacity
                style={styles.quickSocialButton}
                disabled={!discordReq || socialLoading !== null}
                onPress={() => {
                  setErrorMessage("");
                  promptDiscord();
                }}
              >
                {socialLoading === "discord" ? (
                  <ActivityIndicator size="small" color="#5865F2" />
                ) : (
                  <Ionicons name="logo-discord" size={20} color="#5865F2" />
                )}
              </TouchableOpacity>

              <TouchableOpacity
                style={styles.quickSocialButton}
                disabled={!githubReq || socialLoading !== null}
                onPress={() => {
                  setErrorMessage("");
                  promptGitHub();
                }}
              >
                {socialLoading === "github" ? (
                  <ActivityIndicator size="small" color="#24292F" />
                ) : (
                  <Ionicons name="logo-github" size={20} color="#24292F" />
                )}
              </TouchableOpacity>
            </View>
          </View>
        )}

        {/* =====================================================
            FORM
        ===================================================== */}
        <View style={styles.formCard}>
          {/* ชื่อผู้ใช้ */}
          <ThemedText style={styles.label}>
            ชื่อผู้ใช้
          </ThemedText>

          <TextInput
            style={styles.fullInput}
            value={username}
            onChangeText={setUsername}
            placeholder="กรอกชื่อผู้ใช้"
            placeholderTextColor="#8A8A8A"
          />

          {/* อีเมล */}
          <ThemedText style={styles.label}>
            อีเมล
          </ThemedText>

          <TextInput
            style={styles.fullInput}
            value={email}
            onChangeText={setEmail}
            placeholder="กรอกอีเมล"
            placeholderTextColor="#8A8A8A"
            keyboardType="email-address"
            autoCapitalize="none"
          />

          {/* =================================================
              วันเกิด
          ================================================= */}
          <ThemedText style={styles.label}>
            วันเกิด
          </ThemedText>

          {Platform.OS === "web" ? (
            // =================================================
            // WEB DATE PICKER
            // =================================================
            <View style={styles.birthRow}>
              <View style={styles.birthInputButton}>
                <input
                  type="date"
                  value={
                    birthDate
                      ? formatDateForWeb(birthDate)
                      : ""
                  }
                  onChange={(event) =>
                    handleWebDateChange(event.target.value)
                  }
                  max={formatDateForWeb(new Date())}
                  style={{
                    width: "100%",
                    height: 44,
                    border: "none",
                    outline: "none",
                    backgroundColor: "transparent",
                    fontSize: 16,
                    color: "#333",
                    fontFamily: "NotoSansThai",
                    cursor: "pointer",
                  }}
                />
              </View>
            </View>
          ) : (
            // =================================================
            // ANDROID / IOS
            // =================================================
            <View style={styles.birthRow}>
              <Pressable
                style={styles.birthInputButton}
                onPress={openDateModal}
              >
                <ThemedText
                  style={[
                    styles.birthInputThemedThemedText,
                    !formattedBirthDate &&
                      styles.placeholderThemedThemedText,
                  ]}
                >
                  {formattedBirthDate ||
                    "เลือกวัน / เดือน / ปี"}
                </ThemedText>
              </Pressable>
            </View>
          )}

          {/* เพศ */}
          <ThemedText style={styles.label}>
            เพศ
          </ThemedText>

          <TouchableOpacity
            style={styles.genderBox}
            onPress={() => setShowGenderModal(true)}
          >
            <ThemedText
              style={[
                styles.genderThemedThemedText,
                !gender &&
                  styles.placeholderThemedThemedText,
              ]}
            >
              {gender || "เลือกเพศ"}
            </ThemedText>

            <Ionicons
              name="chevron-down"
              size={20}
              color="#777"
            />
          </TouchableOpacity>

          {!socialAccount && (
            <>
              <View style={styles.spacer} />

              {/* รหัสผ่าน */}
              <ThemedText style={styles.label}>
                รหัสผ่าน
              </ThemedText>

              <View style={styles.passwordWrap}>
                <TextInput
                  style={styles.passwordInput}
                  value={password}
                  onChangeText={setPassword}
                  placeholder="กรอกรหัสผ่าน"
                  placeholderTextColor="#8A8A8A"
                  secureTextEntry={!showPassword}
                />

                <TouchableOpacity
                  style={styles.eyeButton}
                  onPress={() =>
                    setShowPassword(!showPassword)
                  }
                >
                  <Ionicons
                    name={
                      showPassword
                        ? "eye-outline"
                        : "eye-off-outline"
                    }
                    size={22}
                    color="#444"
                  />
                </TouchableOpacity>
              </View>

              {/* ยืนยันรหัสผ่าน */}
              <ThemedText style={styles.label}>
                ยืนยันรหัสผ่าน
              </ThemedText>

              <View style={styles.passwordWrap}>
                <TextInput
                  style={styles.passwordInput}
                  value={confirmPassword}
                  onChangeText={setConfirmPassword}
                  placeholder="กรอกรหัสผ่านอีกครั้ง"
                  placeholderTextColor="#8A8A8A"
                  secureTextEntry={!showConfirmPassword}
                />

                <TouchableOpacity
                  style={styles.eyeButton}
                  onPress={() =>
                    setShowConfirmPassword(
                      !showConfirmPassword
                    )
                  }
                >
                  <Ionicons
                    name={
                      showConfirmPassword
                        ? "eye-outline"
                        : "eye-off-outline"
                    }
                    size={22}
                    color="#444"
                  />
                </TouchableOpacity>
              </View>
            </>
          )}
        </View>

        {/* =====================================================
            NEXT BUTTON
        ===================================================== */}
        <TouchableOpacity
          style={styles.nextButton}
          onPress={handleNext}
        >
          <ThemedText
            style={styles.nextButtonThemedThemedText}
          >
            ถัดไป
          </ThemedText>
        </TouchableOpacity>
      </ScrollView>

      {/* =======================================================
          DATE MODAL
          ใช้เฉพาะ Android / iOS
      ======================================================= */}
      {Platform.OS !== "web" && (
        <Modal
          visible={showDateModal}
          transparent
          animationType="slide"
        >
          <View style={styles.modalOverlay}>
            <View style={styles.dateModalCard}>
              <View style={styles.dateModalHeader}>
                <ThemedText style={styles.dateModalTitle}>
                  เลือกวันเกิด
                </ThemedText>
              </View>

              <View style={styles.datePickerWrap}>
                {Platform.OS === "ios" ? (
                  showDatePickerIOS && (
                    <DateTimePicker
                      value={tempBirthDate}
                      mode="date"
                      display="spinner"
                      themeVariant="light"
                      onChange={handleDateChange}
                      maximumDate={new Date()}
                    />
                  )
                ) : (
                  <DateTimePicker
                    value={tempBirthDate}
                    mode="date"
                    display="spinner"
                    themeVariant="light"
                    onChange={handleDateChange}
                    maximumDate={new Date()}
                    style={{
                      backgroundColor: "#fff",
                    }}
                  />
                )}
              </View>

              <View style={styles.dateActionRow}>
                <TouchableOpacity
                  style={[
                    styles.dateActionButton,
                    styles.dateCancelButton,
                  ]}
                  onPress={handleCancelDate}
                >
                  <ThemedText
                    style={
                      styles.dateCancelThemedThemedText
                    }
                  >
                    ยกเลิก
                  </ThemedText>
                </TouchableOpacity>

                <TouchableOpacity
                  style={[
                    styles.dateActionButton,
                    styles.dateConfirmButton,
                  ]}
                  onPress={handleConfirmDate}
                >
                  <ThemedText
                    style={
                      styles.dateConfirmThemedThemedText
                    }
                  >
                    ตกลง
                  </ThemedText>
                </TouchableOpacity>
              </View>
            </View>
          </View>
        </Modal>
      )}

      {/* =======================================================
          GENDER MODAL
      ======================================================= */}
      <Modal
        visible={showGenderModal}
        transparent
        animationType="fade"
      >
        <Pressable
          style={styles.modalOverlay}
          onPress={() => setShowGenderModal(false)}
        >
          <Pressable
            style={styles.genderModalCard}
            onPress={() => {}}
          >
            <ThemedText style={styles.genderModalTitle}>
              เลือกเพศ
            </ThemedText>

            <TouchableOpacity
              style={styles.genderOption}
              onPress={() => {
                setGender("ชาย");
                setShowGenderModal(false);
              }}
            >
              <ThemedText
                style={
                  styles.genderOptionThemedThemedText
                }
              >
                ชาย
              </ThemedText>
            </TouchableOpacity>

            <TouchableOpacity
              style={styles.genderOption}
              onPress={() => {
                setGender("หญิง");
                setShowGenderModal(false);
              }}
            >
              <ThemedText
                style={
                  styles.genderOptionThemedThemedText
                }
              >
                หญิง
              </ThemedText>
            </TouchableOpacity>

            <TouchableOpacity
              style={styles.genderCancelButton}
              onPress={() => setShowGenderModal(false)}
            >
              <ThemedText
                style={
                  styles.genderCancelThemedThemedText
                }
              >
                ยกเลิก
              </ThemedText>
            </TouchableOpacity>
          </Pressable>
        </Pressable>
      </Modal>
    </SafeAreaView>
  );
}