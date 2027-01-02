import React from "react";
import { Modal, Pressable, StyleSheet, Text, View } from "react-native";
import { Ionicons } from "@expo/vector-icons";

export type SubmissionItemType = "menu" | "ingredient";

export type SubmissionPendingModalProps = {
  visible: boolean;
  itemType: SubmissionItemType;
  itemName?: string;
  onClose: () => void;
};

export default function SubmissionPendingModal({
  visible,
  itemType,
  itemName,
  onClose,
}: SubmissionPendingModalProps) {
  const kindLabel = itemType === "menu" ? "เมนูอาหาร" : "วัตถุดิบ";

  return (
    <Modal
      visible={visible}
      transparent
      animationType="fade"
      onRequestClose={onClose}
      statusBarTranslucent
    >
      <View style={styles.overlay}>
        <Pressable style={styles.backdrop} onPress={onClose} />
        <View style={styles.card}>
          <View style={styles.iconWrap}>
            <Ionicons name="time-outline" size={34} color="#D98B18" />
          </View>
          <Text style={styles.title}>ส่งคำร้องเรียบร้อย (รอตรวจสอบ)</Text>
          <Text style={styles.itemName} numberOfLines={1}>
            {itemName?.trim() ? `${kindLabel}: ${itemName.trim()}` : kindLabel}
          </Text>
          <Text style={styles.message}>
            รายการนี้ยังไม่มีในระบบ ต้องรอแอดมินตรวจสอบก่อนจึงจะเพิ่มลงในระบบได้
            กรุณารอรับการตอบกลับผ่านการแจ้งเตือน
          </Text>
          <Pressable
            accessibilityRole="button"
            onPress={onClose}
            style={({ pressed }) => [styles.button, pressed && styles.buttonPressed]}
          >
            <Text style={styles.buttonText}>ตกลง</Text>
          </Pressable>
        </View>
      </View>
    </Modal>
  );
}

const styles = StyleSheet.create({
  overlay: {
    flex: 1,
    alignItems: "center",
    justifyContent: "center",
    paddingHorizontal: 24,
  },
  backdrop: {
    ...StyleSheet.absoluteFillObject,
    backgroundColor: "rgba(18, 24, 20, 0.48)",
  },
  card: {
    width: "100%",
    maxWidth: 420,
    alignItems: "center",
    paddingHorizontal: 24,
    paddingTop: 26,
    paddingBottom: 22,
    borderRadius: 24,
    backgroundColor: "#fff",
    shadowColor: "#000",
    shadowOffset: { width: 0, height: 12 },
    shadowOpacity: 0.18,
    shadowRadius: 24,
    elevation: 12,
  },
  iconWrap: {
    width: 68,
    height: 68,
    alignItems: "center",
    justifyContent: "center",
    borderRadius: 34,
    backgroundColor: "#FFF4DB",
    marginBottom: 14,
  },
  title: {
    color: "#202820",
    fontSize: 18,
    lineHeight: 26,
    fontWeight: "800",
    textAlign: "center",
  },
  itemName: {
    color: "#D17C10",
    fontSize: 14,
    fontWeight: "700",
    marginTop: 8,
  },
  message: {
    color: "#657067",
    fontSize: 14,
    lineHeight: 22,
    textAlign: "center",
    marginTop: 12,
  },
  button: {
    minWidth: 132,
    alignItems: "center",
    justifyContent: "center",
    paddingHorizontal: 24,
    paddingVertical: 13,
    marginTop: 22,
    borderRadius: 14,
    backgroundColor: "#F5A400",
  },
  buttonPressed: { opacity: 0.82 },
  buttonText: { color: "#fff", fontSize: 15, fontWeight: "800" },
});
