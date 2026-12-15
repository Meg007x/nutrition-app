import React, { useState, useEffect } from "react";
import { View, TouchableOpacity, ScrollView, Alert, ActivityIndicator, Animated, StyleSheet } from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import { router, useLocalSearchParams } from "expo-router"; 
import { Ionicons } from "@expo/vector-icons";
import { ThemedText } from "@/components/themed-text"; 
import { styles, GREEN, ORANGE } from "@/style/cart.styles";
import AsyncStorage from "@react-native-async-storage/async-storage";
import { API_BASE_URL } from "../constants/config";

const getLocalDateString = () => {
  const date = new Date();
  return `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, "0")}-${String(date.getDate()).padStart(2, "0")}`;
};

const normalizeMealType = (mealType: string) => {
  const normalized = mealType
    .trim()
    .toLowerCase()
    .replace(/[\s_-]+/g, "")
    .replace(/^มื้อ/, "");
  const aliases: Record<string, string> = {
    breakfast: "เช้า",
    lunch: "กลางวัน",
    dinner: "เย็น",
    latenight: "ดึก",
    snack: "ดึก",
  };
  return aliases[normalized] || normalized;
};

const getMealButtonLabel = (mealType: string) =>
  /^มื้อ\s*/.test(mealType) ? mealType : `มื้อ${mealType}`;

export default function MealCartScreen() {
  const [userId, setUserId] = useState<string | null>(null);
  const [cartItems, setCartItems] = useState<any[]>([]);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [submissionError, setSubmissionError] = useState("");
  const params = useLocalSearchParams();

  const [scheduledMeals, setScheduledMeals] = useState<string[]>([]);
  const [selectedMealType, setSelectedMealType] = useState<string>("มื้ออาหาร");
  const [loggedMealTypes, setLoggedMealTypes] = useState<string[]>([]);
  const [cartContextLoaded, setCartContextLoaded] = useState(false);
  const [planLoaded, setPlanLoaded] = useState(false);
  const [manualItems, setManualItems] = useState<any[]>([]);
  const [planMealsMap, setPlanMealsMap] = useState<Record<string, any>>({});
  const availableMeals = [...Object.keys(planMealsMap), ...scheduledMeals].filter(
    (mealType, index, mealTypes) =>
      mealTypes.findIndex(
        (candidate) =>
          normalizeMealType(candidate) === normalizeMealType(mealType)
      ) === index
  );
  const selectedPlanMeal = Object.entries(planMealsMap).find(
    ([mealType]) =>
      normalizeMealType(mealType) === normalizeMealType(selectedMealType)
  )?.[1];
  const isSelectedMealLogged = loggedMealTypes.some(
    (mealType) =>
      normalizeMealType(mealType) === normalizeMealType(selectedMealType)
  );
  const isSelectedMealLocked =
    selectedPlanMeal?.status === "skipped" ||
    selectedPlanMeal?.status === "eaten" ||
    Boolean(selectedPlanMeal?.is_logged) ||
    isSelectedMealLogged;

  // 🟢 State สำหรับควบคุม Custom Alert ด้านบนแอป
  const [showSuccessToast, setShowSuccessToast] = useState(false);
  const [slideAnim] = useState(new Animated.Value(-100)); // เริ่มต้นซ่อนไว้เหนือขอบจอ -100

  useEffect(() => {
    if (params.newFood && cartContextLoaded && planLoaded) {
      if (isSelectedMealLocked) {
        router.setParams({ newFood: undefined });
        return;
      }

      try {
        const parsedFood = JSON.parse(params.newFood as string);
        setCartItems((prev) => [...prev, parsedFood]);
        setManualItems((prev) => [...prev, parsedFood]);
        router.setParams({ newFood: undefined });
      } catch (e) {
        console.error("Error parsing new food:", e);
      }
    }
  }, [params.newFood, cartContextLoaded, planLoaded, isSelectedMealLocked]);

  useEffect(() => {
    const fetchCartContext = async () => {
      if (!userId) return;
      setCartContextLoaded(false);
      try {
        const today = getLocalDateString();
        // ดึงเวลาปัจจุบันแบบ HH:MM
        const now = new Date();
        const currentTime = `${String(now.getHours()).padStart(2, '0')}:${String(now.getMinutes()).padStart(2, '0')}`;

        // ในไฟล์ app/cart.tsx ตรง useEffect
      const res = await fetch(`${API_BASE_URL}/meal-logs/cart?user_id=${userId}&date=${today}&current_time=${currentTime}`);
        const json = await res.json();
        
        if (json.success && json.data) {
          setScheduledMeals(
            Array.isArray(json.data.available_meals)
              ? json.data.available_meals
              : []
          );
          setLoggedMealTypes(
            Array.isArray(json.data.logged_meal_types)
              ? json.data.logged_meal_types
              : []
          );
          setSelectedMealType(json.data.default_meal); // เลือกมื้อให้ตรงตามเวลาปัจจุบันทันที!
        }
      } catch (error) {
        console.error("Failed to fetch cart context", error);
      } finally {
        setCartContextLoaded(true);
      }
    };
    fetchCartContext();
  }, [userId]);

  useEffect(() => {
    const fetchUser = async () => {
      try {
        const storedUserId =
          (await AsyncStorage.getItem("user_id")) ||
          (await AsyncStorage.getItem("userId"));
        const userDataStr = await AsyncStorage.getItem("currentUser");
        let resolvedId = storedUserId;

        if (userDataStr) {
          const userData = JSON.parse(userDataStr);
          resolvedId =
            resolvedId ||
            userData.user_id ||
            userData.userId ||
            userData._id ||
            userData.id;
        }

        console.log("Cart User ID:", resolvedId);
        console.log("Cart Screen - ดึง User ID สำเร็จแล้ว ได้ไอดีเป็น:", resolvedId);

        if (resolvedId) {
          setUserId(String(resolvedId));
        }
      } catch (e) {
        console.error("Error fetching user from storage:", e);
      }
    };
    fetchUser();
  }, []);

  // ====================================================
  // PLAN MEALS MAP: Store original plan meals per slot
  // Key: meal_type (เช้า/กลางวัน/เย็น), Value: cart item
  // ====================================================

  // ====================================================
  // LOAD PLAN: Fetch today's plan and build planMealsMap
  // ====================================================

  useEffect(() => {
    const loadPlan = async () => {
      if (!userId) return;

      setPlanLoaded(false);
      setPlanMealsMap({});
      try {
        const today = getLocalDateString();
        const res = await fetch(
          `${API_BASE_URL}/meal/user/${encodeURIComponent(userId)}`
        );
        const json = await res.json();

        if (
          json.success &&
          json.hasPlan &&
          Array.isArray(json.plans)
        ) {
          const todayPlan = json.plans.find(
            (p: any) => p.date === today
          );

          if (
            todayPlan &&
            Array.isArray(todayPlan.slots)
          ) {
            const map: Record<string, any> = {};

            todayPlan.slots.forEach(
              (slot: any, idx: number) => {
                const mealKey =
                  slot.slot_name ||
                  slot.meal_type ||
                  `มื้อที่ ${idx + 1}`;
                const planFoods = [
                  slot.main_food,
                  ...(Array.isArray(slot.addons) ? slot.addons : []),
                ].filter(Boolean);

                map[mealKey] = {
                  planId: todayPlan.plan_id,
                  slotIndex: idx,
                  mealType: mealKey,
                  status: slot.status || "pending",
                  is_logged: Boolean(slot.is_logged),
                  items: planFoods.map((food: any, foodIndex: number) => {
                    const nutrition = food.nutrition_per_portion || {};
                    return {
                      item_id: `plan_${todayPlan.plan_id}_${idx}_${foodIndex}`,
                      scan_session_id: "",
                      source: "plan",
                      food_id: food.food_id || "",
                      food_name: food.name || slot.slot_name || "",
                      food_name_en: food.name_en || "",
                      category: food.category || slot.meal_type || "",
                      image_uri: food.image_url || food.image || "",
                      selected_portion: {
                        display_text: "1 portion",
                        gram: Number(slot.actual_weight_g || 0),
                        unit: "portion",
                        multiplier: Number(slot.portion_multiplier || 1),
                      },
                      nutrition: {
                        kcal: Number(nutrition.kcal ?? food.kcal ?? 0),
                        protein_g: Number(nutrition.protein_g || 0),
                        carb_g: Number(nutrition.carb_g || 0),
                        fat_g: Number(nutrition.fat_g || 0),
                        fiber_g: Number(nutrition.fiber_g || 0),
                        sodium_mg: Number(nutrition.sodium_mg || 0),
                      },
                      ingredients: [],
                    };
                  }),
                };
              }
            );

            setPlanMealsMap(map);
            const planMealTypes = Object.keys(map);
            if (planMealTypes.length > 0) {
              setSelectedMealType((current) =>
                planMealTypes.find(
                  (mealType) =>
                    normalizeMealType(mealType) ===
                    normalizeMealType(current)
                ) || planMealTypes[0]
              );
            }
            console.log(
              "📋 Plan meals loaded:",
              Object.keys(map).join(", ")
            );
          }
        } else {
          setPlanMealsMap({});
        }
      } catch (e) {
        console.warn("Failed to load plan meals:", e);
      } finally {
        setPlanLoaded(true);
      }
    };

    loadPlan();
  }, [userId]);

  // ====================================================
  // DYNAMIC SLOT SWITCH: When selectedMealType changes,
  // swap cart to show that slot's plan meal
  // (preserves manually-added items across slots)
  // ====================================================

  useEffect(() => {
    if (!selectedMealType || selectedMealType === "มื้ออาหาร") return;

    const newCart = [...(selectedPlanMeal?.items || [])];
    if (!isSelectedMealLocked) newCart.push(...manualItems);

    setCartItems(newCart);
  }, [
    selectedMealType,
    selectedPlanMeal,
    isSelectedMealLocked,
    manualItems,
  ]);

  const totalKcal = cartItems.reduce((sum, item) => sum + (item.nutrition?.kcal || 0), 0);
  const totalProtein = cartItems.reduce((sum, item) => sum + (item.nutrition?.protein_g || 0), 0);
  const totalCarb = cartItems.reduce((sum, item) => sum + (item.nutrition?.carb_g || 0), 0);
  const totalFat = cartItems.reduce((sum, item) => sum + (item.nutrition?.fat_g || 0), 0);
  const totalFiber = cartItems.reduce((sum, item) => sum + (item.nutrition?.fiber_g || 0), 0);
  const totalSodium = cartItems.reduce((sum, item) => sum + (item.nutrition?.sodium_mg || 0), 0);

  const handleRemoveItem = (itemId: string) => {
    if (isSelectedMealLocked) {
      Alert.alert("มื้อนี้ถูกล็อก", "ไม่สามารถแก้ไขรายการอาหารของมื้อนี้ได้");
      return;
    }

    // Only remove from current cart view
    // Plan meals stay in planMealsMap for restoration on slot switch
    setCartItems((prev) =>
      prev.filter((item) => item.item_id !== itemId)
    );
    setManualItems((prev) =>
      prev.filter((item) => item.item_id !== itemId)
    );
  };

  const handleConfirmMeal = async () => {
    setSubmissionError("");

    if (isSelectedMealLocked) {
      const message = "ไม่สามารถบันทึกมื้อนี้ซ้ำได้";
      setSubmissionError(message);
      Alert.alert("มื้อนี้ถูกล็อก", message);
      return;
    }

    if (cartItems.length === 0) {
      const message = "กรุณาเพิ่มอาหารก่อนบันทึก";
      setSubmissionError(message);
      Alert.alert("ตะกร้าว่างเปล่า", message);
      return;
    }

    if (!userId) {
      const message = "กรุณาลองเข้าสู่ระบบใหม่อีกครั้งเพื่อยืนยันตัวตน";
      setSubmissionError(message);
      Alert.alert("ไม่พบข้อมูลผู้ใช้", message);
      return;
    }

    console.log("Submitting meal cart:", {
      mealType: selectedPlanMeal?.mealType || selectedMealType,
      sourcePlanId: selectedPlanMeal?.planId || null,
      slotIndex: selectedPlanMeal?.slotIndex,
      itemCount: cartItems.length,
    });
    setIsSubmitting(true);
    try {
      const today = getLocalDateString();

      const requestBody = {
        userId: userId,
        user_id: userId,
        items: cartItems,
        date: today,             
        meal_type: selectedPlanMeal?.mealType || selectedMealType,
        mealType: selectedPlanMeal?.mealType || selectedMealType,
        source_plan_id: selectedPlanMeal?.planId || null,
        slot_index: selectedPlanMeal?.slotIndex,
        is_from_daily_plan: Boolean(selectedPlanMeal),
        save_to_plan_only: true,
      };

      const response = await fetch(`${API_BASE_URL}/meal-logs/cart`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(requestBody), 
      });

      if (response.ok) {
        // 🟢 สั่งให้แสดงผล Custom Alert ตกลงมาจากด้านบนจอทันทีกระทบฝั่งเว็บ
        setShowSuccessToast(true);
        Animated.timing(slideAnim, {
          toValue: 20, // เลื่อนลงมาห่างจากขอบด้านบน 20px
          duration: 400,
          useNativeDriver: false,
        }).start();

        // เคลียร์ตะกร้าอาหาร
        setCartItems([]);
        setManualItems([]);

        // ให้ผู้ใช้เห็นข้อความยืนยันก่อนเปิดหน้าแผนอาหาร
        setTimeout(() => {
          Animated.timing(slideAnim, {
            toValue: -100, // เลื่อนกล่องกลับขึ้นไปซ่อนเหมือนเดิม
            duration: 300,
            useNativeDriver: false,
          }).start(() => {
            setShowSuccessToast(false);
            router.replace("/(tabs)/plan");
          });
        }, 1500);

      } else {
        const errorData = await response.text();
        console.error("Backend Error Detail:", errorData);
        let errorMessage = errorData;
        try {
          const parsedError = JSON.parse(errorData);
          errorMessage =
            parsedError.error ||
            parsedError.message ||
            errorMessage;
        } catch {
          // Keep the response text when the server does not return JSON.
        }
        const message =
          errorMessage ||
          `ไม่สามารถบันทึกได้ (Status: ${response.status})`;
        setSubmissionError(message);
        Alert.alert("บันทึกไม่สำเร็จ", message);
      }
    } catch (error) {
      console.error(error);
      const message =
        error instanceof Error
          ? error.message
          : "ไม่สามารถเชื่อมต่อเซิร์ฟเวอร์ได้";
      setSubmissionError(message);
      Alert.alert("บันทึกไม่สำเร็จ", message);
    } finally {
      setIsSubmitting(false);
    }
  };

return (
    <SafeAreaView style={styles.container} edges={["top"]}>
      
      {/* 🟢 ส่วน Custom Alert แจ้งเตือนด้านบนจอ (สร้างแบบอนิเมชัน สไลด์ตกจากฟ้า) */}
      {showSuccessToast && (
        <Animated.View style={[localStyles.toastContainer, { top: slideAnim }]}>
          <Ionicons name="checkmark-circle" size={24} color="#ffffff" />
          <ThemedText style={localStyles.toastText}>เพิ่มลงแผนแล้ว กรุณาบันทึกที่หน้าแผนอาหาร</ThemedText>
        </Animated.View>
      )}

{/* แถบหัวข้อด้านบน */}
<View style={[styles.header, { flexDirection: 'row', alignItems: 'center' }]}>
  <TouchableOpacity
    onPress={() => router.replace('/(tabs)/record')}
    style={{ padding: 1, marginLeft: 12, zIndex: 1 }}
  >
    <Ionicons name="arrow-back" size={20} color="#ffffff" />
  </TouchableOpacity>

  <ThemedText
    type="title"
    style={{
      position: 'absolute',
      left: 0,
      right: 0,
      textAlign: 'center',
      fontSize: 24,
    }}
  >
    ตะกร้ามื้ออาหาร
  </ThemedText>
</View>


      <ScrollView contentContainerStyle={styles.scrollContent}>
        
        {/* 🟢 การ์ดใบที่ 1: รายการอาหารในตะกร้า & แคลอรี่รวม */}
        <View style={styles.summaryBox}>
          <View style={styles.summaryTitleWrap}>
            <ThemedText type="subtitle" style={styles.textBlackBold}>รายการและพลังงานรวม</ThemedText>
          </View>

          {/* 🎯 [เพิ่มใหม่] แถบปุ่มเลือกมื้ออาหารสุดสมาร์ทดึงจากหลังบ้าน */}
          <View style={{ marginVertical: 8, paddingHorizontal: 4 }}>
            <ThemedText type="defaultSemiBold" style={{ marginBottom: 8, color: "#555", fontSize: 14 }}>
              เลือกมื้อที่จะบันทึก:
            </ThemedText>
            <View style={{ flexDirection: "row", gap: 8, flexWrap: "wrap" }}>
              {availableMeals.map((meal) => {
                const isSelected =
                  normalizeMealType(selectedMealType) ===
                  normalizeMealType(meal);
                return (
                  <TouchableOpacity
                    key={meal}
                    onPress={() => {
                      setSubmissionError("");
                      setSelectedMealType(meal);
                    }}
                    style={{
                      paddingVertical: 6,
                      paddingHorizontal: 14,
                      borderRadius: 20,
                      borderWidth: 1.5,
                      borderColor: isSelected ? GREEN : "#ccc",
                      backgroundColor: isSelected ? "#e8f5e9" : "#fff",
                    }}
                  >
                    <ThemedText
                      style={{
                        color: isSelected ? GREEN : "#666",
                        fontWeight: isSelected ? "900" : "600",
                        fontSize: 14,
                      }}
                    >
                      {getMealButtonLabel(meal)}
                    </ThemedText>
                  </TouchableOpacity>
                );
              })}
              
              {/* ไม่มีมื้อที่ยังเลือกได้ */}
              {availableMeals.length === 0 && (
                <ThemedText style={{ color: "#FF3B30", fontWeight: "700", fontSize: 13, marginTop: 4 }}>
                  ไม่มีมื้อที่ยังเลือกได้
                </ThemedText>
              )}
            </View>
          </View>

          {isSelectedMealLocked && (
            <ThemedText style={{ color: "#777", fontWeight: "700", fontSize: 13, marginTop: 6 }}>
              {selectedPlanMeal?.status === "skipped"
                ? "มื้อนี้ถูกข้าม ดูรายการจากแผนได้อย่างเดียว"
                : selectedPlanMeal?.status === "eaten"
                  ? "มื้อนี้ทำเครื่องหมายว่ากินแล้ว ดูรายการจากแผนได้อย่างเดียว"
                  : "มื้อนี้บันทึกแล้ว ดูรายการจากแผนได้อย่างเดียว"}
            </ThemedText>
          )}

          <View style={{ alignItems: "center", marginVertical: 14, borderTopWidth: 1, borderTopColor: "#eee", paddingTop: 12 }}>
            <ThemedText type="defaultSemiBold" style={styles.textBlack}>พลังงานที่ได้รับในตะกร้านี้</ThemedText>
            <ThemedText style={styles.calNumberText}>
              ประมาณ {totalKcal} <ThemedText style={{ fontSize: 18, color: ORANGE, fontWeight: "900" }}>kcal</ThemedText>
            </ThemedText>
          </View>

          {cartItems.map((item) => (
            <View key={item.item_id} style={styles.foodCard}>
              <View style={styles.foodInfo}>
                <ThemedText type="defaultSemiBold" style={styles.textBlackBold}>{item.food_name}</ThemedText>
                {item.source === "plan" && (
                  <View style={{ flexDirection: "row", alignItems: "center", marginTop: 4, alignSelf: "flex-start" }}>
                    <View style={{ backgroundColor: "#FFF3E0", borderRadius: 8, paddingHorizontal: 8, paddingVertical: 3, flexDirection: "row", alignItems: "center", gap: 4 }}>
                      <ThemedText style={{ fontSize: 11, color: ORANGE, fontWeight: "700" }}>📌 จากแผนอาหาร</ThemedText>
                    </View>
                  </View>
                )}
                <ThemedText type="default" style={[styles.textBlack, { fontSize: 14, marginTop: 4, fontWeight: "600" }]}>
                  {item.selected_portion?.display_text}
                </ThemedText>
              </View>
              <View style={styles.foodNutrient}>
                <ThemedText type="defaultSemiBold" style={styles.textBlackBold}>ประมาณ {item.nutrition.kcal} kcal</ThemedText>
                {!isSelectedMealLocked && (
                  <TouchableOpacity
                    onPress={() => handleRemoveItem(item.item_id)}
                    style={{ marginTop: 10, padding: 4 }}
                  >
                    <Ionicons name="trash-outline" size={22} color="#FF3B30" />
                  </TouchableOpacity>
                )}
              </View>
            </View>
          ))}

          {cartItems.length === 0 && (
            <View style={{ paddingVertical: 35, alignItems: "center" }}>
              <Ionicons name="fast-food-outline" size={46} color="#000000" />
              <ThemedText type="defaultSemiBold" style={[styles.textBlackBold, { marginTop: 10 }]}>
                {isSelectedMealLocked
                  ? "มื้อนี้ไม่มีรายการอาหารในแผน"
                  : "เพิ่มอาหารลงตรงนี้ได้เลย"}
              </ThemedText>
            </View>
          )}

          <TouchableOpacity 
            style={[
              styles.submitButton,
              { backgroundColor: ORANGE, marginTop: 12 },
              isSelectedMealLocked && styles.disabledButton,
            ]}
            onPress={() => router.push("/(tabs)/scan")}
            disabled={isSelectedMealLocked}
          >
            <View style={{ flexDirection: "row", alignItems: "center", gap: 6 }}>
              <Ionicons name="scan-outline" size={18} color="#ffffff" />
              <ThemedText type="defaultSemiBold" style={styles.textWhite}>
                {isSelectedMealLocked ? "มื้อนี้ถูกล็อก" : "สแกนเพิ่มอาหาร"}
              </ThemedText>
            </View>
          </TouchableOpacity>
        </View>

        {/* 🟢 การ์ดใบที่ 2: รายละเอียดสารอาหาร */}
        <View style={[styles.summaryBox, { marginTop: 20 }]}>
          <View style={styles.summaryTitleWrap}>
            <ThemedText type="subtitle" style={styles.textBlackBold}>สรุปสารอาหาร</ThemedText>
          </View>
          
          <View style={{ gap: 14, paddingVertical: 6 }}>
            <View style={styles.summaryRow}>
              <ThemedText type="defaultSemiBold" style={styles.textBlack}>โปรตีน (Protein):</ThemedText>
              <ThemedText type="defaultSemiBold" style={styles.textBlackBold}>{totalProtein} กรัม</ThemedText>
            </View>
            <View style={styles.summaryRow}>
              <ThemedText type="defaultSemiBold" style={styles.textBlack}>คาร์โบไฮเดรต (Carb):</ThemedText>
              <ThemedText type="defaultSemiBold" style={styles.textBlackBold}>{totalCarb} กรัม</ThemedText>
            </View>
            <View style={styles.summaryRow}>
              <ThemedText type="defaultSemiBold" style={styles.textBlack}>ไขมัน (Fat):</ThemedText>
              <ThemedText type="defaultSemiBold" style={styles.textBlackBold}>{totalFat} กรัม</ThemedText>
            </View>
            <View style={styles.summaryRow}>
              <ThemedText type="defaultSemiBold" style={styles.textBlack}>ใยอาหาร (Fiber):</ThemedText>
              <ThemedText type="defaultSemiBold" style={styles.textBlackBold}>{totalFiber} กรัม</ThemedText>
            </View>
            <View style={styles.summaryRow}>
              <ThemedText type="defaultSemiBold" style={styles.textBlack}>โซเดียม (Sodium):</ThemedText>
              <ThemedText type="defaultSemiBold" style={styles.textBlackBold}>{totalSodium} มิลลิกรัม</ThemedText>
            </View>
          </View>
        </View>

      </ScrollView>

      {/* ปุ่มบันทึกหลักด้านล่าง */}
      <View style={styles.footer}>
        {submissionError ? (
          <ThemedText
            style={{
              color: "#B42318",
              textAlign: "center",
              marginBottom: 8,
              fontSize: 13,
            }}
          >
            {submissionError}
          </ThemedText>
        ) : cartItems.length === 0 && !isSelectedMealLocked ? (
          <ThemedText
            style={{
              color: "#777",
              textAlign: "center",
              marginBottom: 8,
              fontSize: 13,
            }}
          >
            เพิ่มอาหารก่อนจึงจะบันทึกได้
          </ThemedText>
        ) : null}

        <TouchableOpacity 
          style={[
            styles.submitButton,
            (cartItems.length === 0 || isSelectedMealLocked) && styles.disabledButton,
          ]}
          onPress={handleConfirmMeal} 
          disabled={isSubmitting}
        >
          {isSubmitting ? (
            <ActivityIndicator color="#ffffff" />
          ) : (
            <ThemedText type="defaultSemiBold" style={styles.textWhite}>
              {isSubmitting
                ? "กำลังบันทึก..."
                : isSelectedMealLocked
                  ? "มื้อนี้ถูกล็อก"
                  : cartItems.length === 0
                    ? "เพิ่มอาหารก่อนบันทึก"
                    : "บันทึกรายการอาหาร"}
            </ThemedText>
          )}
        </TouchableOpacity>
      </View>
    </SafeAreaView>
  );
}

// 🟢 สไตล์เฉพาะกิจสำหรับ Custom Toast แจ้งเตือนด้านบนจอแอป
const localStyles = StyleSheet.create({
  toastContainer: {
    position: "absolute",
    left: 20,
    right: 20,
    backgroundColor: "#2e7d32", // สีเขียวเข้มสัญลักษณ์ความสำเร็จ
    paddingVertical: 14,
    paddingHorizontal: 16,
    borderRadius: 12,
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: 10,
    zIndex: 9999, // ดึงให้อยู่ชั้นบนสุดของทุกองค์ประกอบ
    boxShadow: "0px 4px 10px rgba(0, 0, 0, 0.15)", // ใส่เงาให้กล่องลอยเด่นขึ้นมาบนระบบเว็บและโมบายล์
    elevation: 5,
  },
  toastText: {
    color: "#ffffff",
    fontSize: 16,
    fontWeight: "600",
  }
});