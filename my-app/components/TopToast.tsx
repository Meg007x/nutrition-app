import React, { useCallback, useEffect, useMemo, useRef } from "react";
import {
  Animated,
  PanResponder,
  Pressable,
  StyleSheet,
  Text,
  View,
} from "react-native";
import { Ionicons } from "@expo/vector-icons";
import { useSafeAreaInsets } from "react-native-safe-area-context";

export type TopToastType =
  | "linked"
  | "login_success"
  | "register_success"
  | "error";

export type TopToastProps = {
  visible: boolean;
  type: TopToastType;
  title: string;
  subtitle: string;
  provider?: string;
  onHide: () => void;
};

const AUTO_DISMISS_MS = 3800;

const providerLabels: Record<string, string> = {
  google: "Google",
  line: "LINE",
  discord: "Discord",
  github: "GitHub",
};

export default function TopToast({
  visible,
  type,
  title,
  subtitle,
  provider,
  onHide,
}: TopToastProps) {
  const insets = useSafeAreaInsets();
  const translateY = useRef(new Animated.Value(-180)).current;
  const opacity = useRef(new Animated.Value(0)).current;
  const dismissStarted = useRef(false);
  const onHideRef = useRef(onHide);
  onHideRef.current = onHide;

  const dismiss = useCallback(() => {
    if (dismissStarted.current) return;
    dismissStarted.current = true;

    Animated.parallel([
      Animated.timing(translateY, {
        toValue: -180,
        duration: 220,
        useNativeDriver: true,
      }),
      Animated.timing(opacity, {
        toValue: 0,
        duration: 200,
        useNativeDriver: true,
      }),
    ]).start(({ finished }) => {
      if (finished) onHideRef.current();
    });
  }, [opacity, translateY]);

  useEffect(() => {
    if (!visible) return;

    dismissStarted.current = false;
    translateY.setValue(-180);
    opacity.setValue(0);
    Animated.parallel([
      Animated.spring(translateY, {
        toValue: 0,
        damping: 18,
        stiffness: 150,
        mass: 0.8,
        useNativeDriver: true,
      }),
      Animated.timing(opacity, {
        toValue: 1,
        duration: 220,
        useNativeDriver: true,
      }),
    ]).start();

    const timer = setTimeout(dismiss, AUTO_DISMISS_MS);
    return () => clearTimeout(timer);
  }, [dismiss, opacity, translateY, visible]);

  const panResponder = useMemo(
    () =>
      PanResponder.create({
        onStartShouldSetPanResponder: () => false,
        onMoveShouldSetPanResponder: (_event, gesture) =>
          gesture.dy < -8 && Math.abs(gesture.dy) > Math.abs(gesture.dx),
        onPanResponderMove: (_event, gesture) => {
          translateY.setValue(Math.min(0, gesture.dy));
        },
        onPanResponderRelease: (_event, gesture) => {
          if (gesture.dy < -40) {
            dismiss();
          } else {
            Animated.spring(translateY, {
              toValue: 0,
              useNativeDriver: true,
            }).start();
          }
        },
      }),
    [dismiss, translateY]
  );

  const iconName =
    type === "error"
      ? "alert-circle"
      : type === "register_success"
        ? "checkmark-done-circle"
        : "checkmark-circle";
  const iconColor = type === "error" ? "#c24135" : "#16834a";
  const providerLabel = provider
    ? providerLabels[provider.toLowerCase()] || provider
    : null;

  const palette = {
    linked: { background: "#edf9f0", border: "#c8ead1" },
    login_success: { background: "#f0faf2", border: "#d2edda" },
    register_success: { background: "#edf9f0", border: "#c8ead1" },
    error: { background: "#fff3ef", border: "#f4d0c7" },
  }[type];

  return (
    <Animated.View
      {...panResponder.panHandlers}
      pointerEvents={visible ? "auto" : "none"}
      style={[
        styles.positioner,
        {
          top: insets.top + 10,
          opacity,
          transform: [{ translateY }],
        },
      ]}
    >
      <View
        style={[
          styles.card,
          { backgroundColor: palette.background, borderColor: palette.border },
        ]}
      >
        <View style={styles.iconWrap}>
          <Ionicons name={iconName} size={34} color={iconColor} />
        </View>

        <View style={styles.messageWrap}>
          <Text style={styles.title} numberOfLines={2}>
            {title}
          </Text>
          <Text style={styles.subtitle} numberOfLines={2}>
            {subtitle}
          </Text>
          {type === "linked" && providerLabel ? (
            <Text style={styles.provider}>{providerLabel}</Text>
          ) : null}
        </View>

        <Pressable
          accessibilityRole="button"
          accessibilityLabel="ปิดการแจ้งเตือน"
          hitSlop={10}
          onPress={dismiss}
          style={styles.closeButton}
        >
          <Text style={styles.closeText}>×</Text>
        </Pressable>
      </View>
    </Animated.View>
  );
}

const styles = StyleSheet.create({
  positioner: {
    position: "absolute",
    left: 16,
    right: 16,
    zIndex: 9999,
    elevation: 20,
  },
  card: {
    minHeight: 88,
    flexDirection: "row",
    alignItems: "center",
    paddingVertical: 13,
    paddingLeft: 14,
    paddingRight: 10,
    borderWidth: 1,
    borderRadius: 18,
    shadowColor: "#17251b",
    shadowOffset: { width: 0, height: 7 },
    shadowOpacity: 0.16,
    shadowRadius: 16,
    elevation: 8,
  },
  iconWrap: {
    width: 44,
    alignItems: "center",
    justifyContent: "center",
    marginRight: 10,
  },
  messageWrap: {
    flex: 1,
    paddingRight: 8,
  },
  title: {
    color: "#25352b",
    fontSize: 14,
    fontWeight: "700",
    lineHeight: 20,
  },
  subtitle: {
    color: "#526257",
    fontSize: 12,
    lineHeight: 18,
    marginTop: 2,
  },
  provider: {
    alignSelf: "flex-start",
    overflow: "hidden",
    color: "#277144",
    backgroundColor: "#dff2e4",
    fontSize: 10,
    fontWeight: "700",
    marginTop: 5,
    paddingHorizontal: 8,
    paddingVertical: 2,
    borderRadius: 10,
  },
  closeButton: {
    width: 28,
    height: 34,
    alignItems: "center",
    justifyContent: "center",
    alignSelf: "flex-start",
  },
  closeText: {
    color: "#647067",
    fontSize: 25,
    lineHeight: 28,
    fontWeight: "400",
  },
});
