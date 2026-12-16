
import React, {
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
} from "react";
import {
  View,
  Text,
  StyleSheet,
  Pressable,
  ScrollView,
  StatusBar,
  ActivityIndicator,
} from "react-native";
import AsyncStorage from "@react-native-async-storage/async-storage";
import { SafeAreaView } from "react-native-safe-area-context";
import { useLocalSearchParams, useFocusEffect, router } from "expo-router";
import { API_BASE_URL } from "../constants/config";

type WeeklySummary = {
  startDate: string;
  endDate: string;
  target: {
    calories: number;
    protein_g: number;
    carb_g: number;
    fat_g: number;
    water_ml: number;
  };
  days: {
    date: string;
    calories: number;
    protein_g: number;
    carb_g: number;
    fat_g: number;
    water_ml: number;
    meals_count: number;
  }[];
  averageCalories: number;
  averageMacros: { protein_g: number; carb_g: number; fat_g: number };
  averageWater: number;
  successfulDays: number;
  elapsedDays: number;
  loggedDays: number;
  popularFood: string;
  popularFoodCount: number;
};

type PlanPeriod = {
  planId: string;
  startDate: string;
  endDate: string;
};

const THAI_MONTHS = [
  "ม.ค.",
  "ก.พ.",
  "มี.ค.",
  "เม.ย.",
  "พ.ค.",
  "มิ.ย.",
  "ก.ค.",
  "ส.ค.",
  "ก.ย.",
  "ต.ค.",
  "พ.ย.",
  "ธ.ค.",
];
const THAI_WEEKDAYS = ["อา.", "จ.", "อ.", "พ.", "พฤ.", "ศ.", "ส."];

function formatLocalDate(date: Date) {
  const year = date.getFullYear();
  const month = String(date.getMonth() + 1).padStart(2, "0");
  const day = String(date.getDate()).padStart(2, "0");
  return `${year}-${month}-${day}`;
}

function addDays(date: Date, amount: number) {
  const result = new Date(date);
  result.setDate(result.getDate() + amount);
  return result;
}

function getWeekStart(date: Date) {
  const result = new Date(date);
  result.setHours(0, 0, 0, 0);
  const daysSinceMonday = (result.getDay() + 6) % 7;
  result.setDate(result.getDate() - daysSinceMonday);
  return result;
}

function formatWeekRange(startDate: Date, endDate: Date) {
  const start = `${startDate.getDate()} ${THAI_MONTHS[startDate.getMonth()]}`;
  const end = `${endDate.getDate()} ${THAI_MONTHS[endDate.getMonth()]} ${
    endDate.getFullYear() + 543
  }`;
  return `${start} - ${end}`;
}

function getPlanPeriods(
  plans: { plan_id?: string; date?: string }[]
): PlanPeriod[] {
  const periods = new Map<string, PlanPeriod>();

  plans.forEach((plan) => {
    if (!plan.plan_id || !plan.date) return;
    const period = periods.get(plan.plan_id);
    if (!period) {
      periods.set(plan.plan_id, {
        planId: plan.plan_id,
        startDate: plan.date,
        endDate: plan.date,
      });
      return;
    }

    if (plan.date < period.startDate) period.startDate = plan.date;
    if (plan.date > period.endDate) period.endDate = plan.date;
  });

  return [...periods.values()].sort((a, b) =>
    a.startDate.localeCompare(b.startDate)
  );
}

function getCurrentPlanPeriodIndex(periods: PlanPeriod[], today: string) {
  let selectedIndex = -1;

  periods.forEach((period, index) => {
    if (period.startDate <= today && period.endDate >= today) {
      selectedIndex = index;
    }
  });

  if (selectedIndex >= 0) return selectedIndex;

  for (let index = periods.length - 1; index >= 0; index -= 1) {
    if (periods[index].startDate <= today) return index;
  }

  return 0;
}

// ===============================
// สีหลัก
// ===============================

const COLORS = {
  orange: "#F5A400",
  red: "#E00000",
  blue: "#2459B8",
  yellow: "#F9C84E",
  green: "#00D936",
  text: "#222222",
  gray: "#888888",
  lightGray: "#EEEEEE",
  background: "#FFFFFF",
};

// ===============================
// หน้าจอหลัก
// ===============================

export default function WeeklyScreen() {
  const { userId } = useLocalSearchParams<{ userId?: string }>();
  const routeUserId = Array.isArray(userId) ? userId[0] : userId;
  const [weekStart, setWeekStart] = useState(() => getWeekStart(new Date()));
  const [resolvedUserId, setResolvedUserId] = useState("");
  const [planPeriods, setPlanPeriods] = useState<PlanPeriod[]>([]);
  const [selectedPeriodIndex, setSelectedPeriodIndex] = useState(0);
  const [plansLoaded, setPlansLoaded] = useState(false);
  const [planLoadError, setPlanLoadError] = useState("");
  const [weeklyData, setWeeklyData] = useState<WeeklySummary | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [refreshKey, setRefreshKey] = useState(0);
  const hasFocused = useRef(false);

  useFocusEffect(
    useCallback(() => {
      if (hasFocused.current) {
        setRefreshKey((current) => current + 1);
      }
      hasFocused.current = true;
    }, [])
  );

  const calendarPeriod = {
    startDate: formatLocalDate(weekStart),
    endDate: formatLocalDate(addDays(weekStart, 6)),
  };
  const activePlanPeriod = planPeriods[selectedPeriodIndex];
  const activePeriod = activePlanPeriod || calendarPeriod;
  const startDate = activePeriod.startDate;
  const endDate = activePeriod.endDate;
  const dateRange = formatWeekRange(
    new Date(`${startDate}T00:00:00`),
    new Date(`${endDate}T00:00:00`)
  );
  const isNextDisabled = activePlanPeriod
    ? selectedPeriodIndex >= planPeriods.length - 1
    : startDate >= formatLocalDate(getWeekStart(new Date()));

  useEffect(() => {
    let active = true;

    const loadPlanPeriods = async () => {
      setLoading(true);
      setError("");
      setPlansLoaded(false);
      setPlanLoadError("");

      try {
        const storedUser = await AsyncStorage.getItem("currentUser");
        const user = storedUser ? JSON.parse(storedUser) : null;
        const userId =
          routeUserId || user?.user_id || user?.email || user?.username;

        if (!userId) {
          throw new Error("ไม่พบข้อมูลผู้ใช้ กรุณาเข้าสู่ระบบอีกครั้ง");
        }

        const response = await fetch(
          `${API_BASE_URL}/meal/user/${encodeURIComponent(userId)}`
        );
        const result = await response.json();

        if (!response.ok) {
          throw new Error(result?.message || "โหลดช่วงแผนอาหารไม่สำเร็จ");
        }

        if (active) {
          const periods = getPlanPeriods(
            Array.isArray(result?.plans) ? result.plans : []
          );
          setResolvedUserId(userId);
          setPlanPeriods(periods);
          setSelectedPeriodIndex(
            getCurrentPlanPeriodIndex(periods, formatLocalDate(new Date()))
          );
        }
      } catch (loadError) {
        if (active) {
          const message =
            loadError instanceof Error
              ? loadError.message
              : "โหลดช่วงแผนอาหารไม่สำเร็จ";
          setPlanPeriods([]);
          setPlanLoadError(message);
          setError(message);
        }
      } finally {
        if (active) setPlansLoaded(true);
      }
    };

    loadPlanPeriods();
    return () => {
      active = false;
    };
  }, [routeUserId, refreshKey]);

  useEffect(() => {
    if (!plansLoaded || !resolvedUserId) return;
    if (planLoadError) {
      setLoading(false);
      return;
    }

    let active = true;
    const loadWeeklySummary = async () => {
      setLoading(true);
      setError("");

      try {
        const url =
          `${API_BASE_URL}/dashboard/${encodeURIComponent(resolvedUserId)}` +
          `/weekly?startDate=${startDate}&endDate=${endDate}`;
        const response = await fetch(url);
        const result = await response.json();

        if (!response.ok) {
          throw new Error(result?.message || "โหลดสรุปรายสัปดาห์ไม่สำเร็จ");
        }

        if (active) setWeeklyData(result as WeeklySummary);
      } catch (loadError) {
        if (active) {
          setWeeklyData(null);
          setError(
            loadError instanceof Error
              ? loadError.message
              : "โหลดสรุปรายสัปดาห์ไม่สำเร็จ"
          );
        }
      } finally {
        if (active) setLoading(false);
      }
    };

    loadWeeklySummary();
    return () => {
      active = false;
    };
  }, [
    plansLoaded,
    resolvedUserId,
    planLoadError,
    startDate,
    endDate,
    refreshKey,
  ]);

  const chartMax = Math.max(
    weeklyData?.target.calories || 0,
    ...(weeklyData?.days.map((day) => day.calories) || [0]),
    1
  );
  const bestDay = useMemo(() => {
    if (!weeklyData) return null;
    return weeklyData.days
      .filter((day) => day.meals_count > 0)
      .sort((a, b) => {
        const target = weeklyData.target.calories;
        if (!target) return b.calories - a.calories;
        return Math.abs(target - a.calories) - Math.abs(target - b.calories);
      })[0];
  }, [weeklyData]);
  const macroItems = weeklyData
    ? [
        {
          name: "โปรตีน (Protein)",
          current: weeklyData.averageMacros.protein_g,
          target: weeklyData.target.protein_g,
          unit: "g",
          color: "#E00000",
        },
        {
          name: "คาร์บ (Carbs)",
          current: weeklyData.averageMacros.carb_g,
          target: weeklyData.target.carb_g,
          unit: "g",
          color: "#2459B8",
        },
        {
          name: "ไขมัน (Fat)",
          current: weeklyData.averageMacros.fat_g,
          target: weeklyData.target.fat_g,
          unit: "g",
          color: "#F9C84E",
        },
      ]
    : [];

  return (
    <SafeAreaView style={styles.safe} edges={["top"]}>
      <StatusBar
        backgroundColor={COLORS.orange}
        barStyle="light-content"
      />

      {/* HEADER */}
      <View style={styles.header}>
        <Pressable
          onPress={() => router.back()}
          style={styles.backButton}
          hitSlop={10}
        >
          <Text style={styles.back}>‹</Text>
        </Pressable>

        <View style={styles.weekNav}>
          <Pressable
            accessibilityLabel="ช่วงก่อนหน้า"
            onPress={() => {
              if (activePlanPeriod) {
                setSelectedPeriodIndex((current) => Math.max(0, current - 1));
              } else {
                setWeekStart((current) => addDays(current, -7));
              }
            }}
            style={styles.weekNavButton}
          >
            <Text style={styles.weekNavArrow}>‹</Text>
          </Pressable>
          <Text style={styles.headerTitle} numberOfLines={1}>
            สรุปผล {dateRange}
          </Text>
          <Pressable
            accessibilityLabel="ช่วงถัดไป"
            disabled={isNextDisabled}
            onPress={() => {
              if (activePlanPeriod) {
                setSelectedPeriodIndex((current) =>
                  Math.min(planPeriods.length - 1, current + 1)
                );
              } else {
                setWeekStart((current) => addDays(current, 7));
              }
            }}
            style={styles.weekNavButton}
          >
            <Text
              style={[
                styles.weekNavArrow,
                isNextDisabled && styles.disabledWeekNavArrow,
              ]}
            >
              ›
            </Text>
          </Pressable>
        </View>
      </View>

      <ScrollView
        showsVerticalScrollIndicator={false}
        contentContainerStyle={styles.scrollContent}
      >
        {loading ? (
          <View style={styles.stateCard}>
            <ActivityIndicator size="large" color={COLORS.orange} />
            <Text style={styles.stateText}>กำลังโหลดสรุปรายสัปดาห์...</Text>
          </View>
        ) : error || !weeklyData ? (
          <View style={styles.stateCard}>
            <Text style={styles.stateText}>
              {error || "ไม่พบข้อมูลสรุปรายสัปดาห์"}
            </Text>
            <Pressable
              onPress={() => setRefreshKey((current) => current + 1)}
              style={styles.retryButton}
            >
              <Text style={styles.retryText}>ลองอีกครั้ง</Text>
            </Pressable>
          </View>
        ) : (
          <>

        {/* =========================
            1. คะแนนวินัยการกิน
        ========================== */}

        <View style={styles.scoreCard}>
          <Text style={styles.scoreTitle}>
            ภาพรวมการกิน
          </Text>

          <Text style={styles.scoreDescription}>
            {weeklyData.loggedDays > 0
              ? `มีบันทึกอาหารแล้ว ${weeklyData.loggedDays} วันในสัปดาห์นี้`
              : "สัปดาห์นี้ยังไม่มีรายการอาหารที่บันทึก"}
          </Text>

          <View style={styles.scoreRow}>
            <View style={styles.scoreItem}>
              <Text style={styles.scoreLabel}>
                เฉลี่ยแคลฯ
              </Text>

              <Text style={styles.scoreValue}>
                {weeklyData.averageCalories.toLocaleString()}
              </Text>
            </View>

            <View style={styles.scoreItem}>
              <Text style={styles.scoreLabel}>
                เป้าหมาย
              </Text>

              <Text style={styles.scoreValue}>
                {weeklyData.target.calories.toLocaleString()}
              </Text>
            </View>

            <View style={styles.scoreItem}>
              <Text style={styles.scoreLabel}>
                วินัย (วัน)
              </Text>

              <Text style={styles.successValue}>
                {weeklyData.successfulDays}/{weeklyData.days.length}
              </Text>
            </View>
          </View>

          {/* กราฟแคลอรี */}

          <View style={styles.chartHeader}>
            <Text style={styles.chartTitle}>
              📅 เส้นทางแคลอรี่ของคุณ
            </Text>
          </View>

          <View style={styles.chartContainer}>
            {/* เส้นเป้าหมาย */}
            {weeklyData.target.calories > 0 && (
              <View
                style={[
                  styles.goalLine,
                  {
                    bottom: `${
                      (weeklyData.target.calories / chartMax) * 100
                    }%`,
                  },
                ]}
              >
                <Text style={styles.goalText}>Goal</Text>
              </View>
            )}

            {/* แท่งกราฟ */}
            {weeklyData.days.map((item, index) => {
              const isOver =
                weeklyData.target.calories > 0 &&
                item.calories > weeklyData.target.calories;

              return (
                <View
                  key={item.date}
                  style={styles.chartColumn}
                >
                  <View style={styles.barArea}>
                    <View
                      style={[
                        styles.bar,
                        {
                          height: `${
                            (item.calories / chartMax) * 100
                          }%`,
                          backgroundColor: isOver
                            ? COLORS.red
                            : COLORS.green,
                        },
                      ]}
                    />
                  </View>

                  <Text
                    style={[
                      styles.chartDay,
                      isOver && styles.overDay,
                    ]}
                  >
                    {THAI_WEEKDAYS[new Date(`${item.date}T00:00:00`).getDay()]}
                  </Text>
                </View>
              );
            })}
          </View>
        </View>

        {/* =========================
            2. เจาะลึกสารอาหาร
        ========================== */}

        <View style={styles.macroCard}>
          <View style={styles.sectionHeader}>
            <Text style={styles.sectionTitle}>
              🥩 สารอาหาร
            </Text>

            <Text style={styles.sectionSubtitle}>
              เฉลี่ยต่อวัน
            </Text>
          </View>

          {macroItems.map((item, index) => {
            const percentage = Math.min(
              item.target > 0 ? (item.current / item.target) * 100 : 0,
              100
            );

            const isOver = item.target > 0 && item.current > item.target;
            const message =
              weeklyData.loggedDays === 0
                ? "ยังไม่มีข้อมูล"
                : item.target <= 0
                  ? "ยังไม่ได้ตั้งเป้าหมาย"
                  : isOver
                    ? "เกินเป้าหมาย"
                    : "อยู่ในเป้าหมาย";
            const messageColor =
              weeklyData.loggedDays === 0 || item.target <= 0
                ? COLORS.gray
                : isOver
                  ? COLORS.red
                  : COLORS.green;

            return (
              <View
                key={item.name}
                style={[
                  styles.macroItem,
                  index === 2 && styles.lastMacro,
                ]}
              >
                <View style={styles.macroTop}>
                  <View style={styles.macroNameContainer}>
                    <View
                      style={[
                        styles.macroDot,
                        { backgroundColor: item.color },
                      ]}
                    />

                    <Text
                      style={[
                        styles.macroName,
                        { color: item.color },
                      ]}
                    >
                      {item.name}
                    </Text>
                  </View>

                  <Text style={styles.macroValue}>
                    <Text
                      style={[
                        styles.macroCurrent,
                        { color: isOver ? "#E58B22" : item.color },
                      ]}
                    >
                      {item.current}
                    </Text>
                    /{item.target.toLocaleString()}{item.unit}
                  </Text>
                </View>

                {/* Progress bar */}
                <View style={styles.progressBackground}>
                  <View
                    style={[
                      styles.progressFill,
                      {
                        width: `${percentage}%`,
                        backgroundColor: item.color,
                      },
                    ]}
                  />
                </View>

                <Text
                  style={[
                    styles.macroMessage,
                    { color: messageColor },
                  ]}
                >
                  {message}
                </Text>
              </View>
            );
          })}
        </View>

        {/* =========================
            3. การดื่มน้ำรายสัปดาห์
        ========================== */}

        <View style={styles.waterCard}>
          <View style={styles.sectionHeader}>
            <Text style={styles.sectionTitle}>
              💧 การดื่มน้ำรายสัปดาห์
            </Text>

            <View style={styles.waterGoalBox}>
              <Text style={styles.waterGoalText}>
                เป้าหมาย:
              </Text>

              <Text style={styles.waterGoalText}>
                {(weeklyData.target.water_ml / 1000).toFixed(1)}L/วัน
              </Text>
            </View>
          </View>

          <View style={styles.waterDays}>
            {weeklyData.days.map((item) => {
              const reached =
                weeklyData.target.water_ml > 0 &&
                item.water_ml >= weeklyData.target.water_ml;

              return (
                <View
                  key={item.date}
                  style={styles.waterDay}
                >
                  <Text
                    style={[
                      styles.waterDrop,
                      { opacity: reached ? 1 : 0.55 },
                    ]}
                  >
                    💧
                  </Text>

                  <Text style={styles.waterDayText}>
                    {THAI_WEEKDAYS[new Date(`${item.date}T00:00:00`).getDay()]}
                  </Text>

                  <Text style={styles.waterAmount}>
                    {item.water_ml.toLocaleString()}
                  </Text>
                </View>
              );
            })}
          </View>

          <Text style={styles.waterAverage}>
            สัปดาห์นี้ดื่มน้ำเฉลี่ย{" "}
            {weeklyData.averageWater.toLocaleString()} มล./วัน
          </Text>
        </View>

        {/* =========================
            4. สถิติประจำสัปดาห์
        ========================== */}

        <View style={styles.insightRow}>
          <View style={styles.insightCard}>
            <Text style={styles.insightIcon}>
              🏆
            </Text>

            <Text style={styles.insightLabel}>
              วันที่ทำได้ดีที่สุด
            </Text>

            <Text style={styles.insightTitle}>
              {bestDay
                ? `${THAI_WEEKDAYS[new Date(`${bestDay.date}T00:00:00`).getDay()]} ${new Date(`${bestDay.date}T00:00:00`).getDate()} ${THAI_MONTHS[new Date(`${bestDay.date}T00:00:00`).getMonth()]}`
                : "ยังไม่มีข้อมูล"}
            </Text>

            <Text style={styles.insightDescription}>
              {bestDay
                ? `${bestDay.calories.toLocaleString()} kcal`
                : "บันทึกอาหารเพื่อดูสถิติ"}
            </Text>
          </View>

          <View style={styles.insightCard}>
            <Text style={styles.insightIcon}>
              🔥
            </Text>

            <Text style={styles.insightLabel}>
              เมนูที่บันทึกบ่อย
            </Text>

            <Text style={styles.insightTitle}>
              {weeklyData.popularFood || "ยังไม่มีข้อมูล"}
            </Text>

            <Text style={styles.insightDescription}>
              {weeklyData.popularFoodCount > 0
                ? `บันทึก ${weeklyData.popularFoodCount} ครั้ง`
                : "บันทึกอาหารเพื่อดูสถิติ"}
            </Text>
          </View>
        </View>

        <View style={{ height: 25 }} />

          </>
        )}
      </ScrollView>
    </SafeAreaView>
  );
}

// ===============================
// STYLES
// ===============================

const styles = StyleSheet.create({
  safe: {
    flex: 1,
    backgroundColor: "#FFFFFF",
  },

  header: {
    height: 56,
    flexDirection: "row",
    alignItems: "center",
    paddingHorizontal: 14,
    backgroundColor: "#FFFFFF",
  },

  backButton: {
    width: 35,
    alignItems: "flex-start",
  },

  back: {
    fontSize: 34,
    color: "#222222",
    lineHeight: 38,
  },

  weekNav: {
    flex: 1,
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
  },

  weekNavButton: {
    width: 32,
    alignItems: "center",
  },

  weekNavArrow: {
    fontSize: 30,
    color: "#222222",
    lineHeight: 34,
  },

  disabledWeekNavArrow: {
    color: "#CCCCCC",
  },

  headerTitle: {
    flex: 1,
    fontSize: 17,
    fontWeight: "900",
    color: "#111111",
    textAlign: "center",
  },

  stateCard: {
    alignItems: "center",
    justifyContent: "center",
    marginTop: 48,
    padding: 24,
    borderRadius: 16,
    backgroundColor: "#FFFFFF",
  },

  stateText: {
    marginTop: 12,
    fontSize: 16,
    color: "#555555",
    textAlign: "center",
  },

  retryButton: {
    marginTop: 16,
    paddingHorizontal: 20,
    paddingVertical: 10,
    borderRadius: 8,
    backgroundColor: "#F5A400",
  },

  retryText: {
    color: "#FFFFFF",
    fontSize: 15,
    fontWeight: "800",
  },

  scrollContent: {
    paddingHorizontal: 12,
    paddingTop: 4,
    paddingBottom: 20,
  },

  // SCORE CARD

  scoreCard: {
    borderWidth: 1,
    borderColor: "#222222",
    borderRadius: 20,
    padding: 18,
    paddingBottom: 22,
    backgroundColor: "#FFFFFF",
    marginBottom: 32,
    elevation: 3,
    shadowColor: "#000",
    shadowOpacity: 0.13,
    shadowRadius: 3,
    shadowOffset: { width: 0, height: 3 },
  },

  scoreTitle: {
    fontSize: 22,
    fontWeight: "900",
    color: "#222222",
  },

  scoreDescription: {
    fontSize: 15,
    color: "#333333",
    marginTop: 2,
  },

  scoreRow: {
    flexDirection: "row",
    justifyContent: "space-around",
    marginTop: 24,
    marginBottom: 35,
  },

  scoreItem: {
    alignItems: "center",
  },

  scoreLabel: {
    fontSize: 16,
    fontWeight: "800",
    color: "#333333",
  },

  scoreValue: {
    fontSize: 21,
    fontWeight: "900",
    color: "#222222",
    marginTop: 2,
  },

  successValue: {
    fontSize: 21,
    fontWeight: "900",
    color: "#C90000",
    marginTop: 2,
  },

  chartHeader: {
    marginBottom: 16,
  },

  chartTitle: {
    fontSize: 22,
    fontWeight: "900",
    color: "#222222",
  },

  chartContainer: {
    height: 200,
    flexDirection: "row",
    justifyContent: "space-around",
    alignItems: "stretch",
    position: "relative",
    paddingTop: 12,
  },

  goalLine: {
    position: "absolute",
    left: 0,
    right: 0,
    borderTopWidth: 1,
    borderStyle: "dashed",
    borderColor: "#777777",
    zIndex: 1,
  },

  goalText: {
    position: "absolute",
    right: 0,
    top: -22,
    fontSize: 15,
    fontWeight: "700",
    color: "#777777",
  },

  chartColumn: {
    flex: 1,
    alignItems: "center",
    zIndex: 2,
  },

  barArea: {
    flex: 1,
    width: "100%",
    justifyContent: "flex-end",
    alignItems: "center",
  },

  bar: {
    width: 12,
    maxHeight: "100%",
  },

  chartDay: {
    marginTop: 3,
    fontSize: 15,
    fontWeight: "800",
    color: "#333333",
  },

  overDay: {
    color: "#C90000",
  },

  // MACRO CARD

  macroCard: {
    borderWidth: 1,
    borderColor: "#222222",
    borderRadius: 20,
    padding: 18,
    backgroundColor: "#FFFFFF",
    marginBottom: 20,
    elevation: 3,
    shadowColor: "#000",
    shadowOpacity: 0.12,
    shadowRadius: 3,
    shadowOffset: { width: 0, height: 3 },
  },

  sectionHeader: {
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "center",
    marginBottom: 20,
  },

  sectionTitle: {
    fontSize: 21,
    fontWeight: "900",
    color: "#222222",
  },

  sectionSubtitle: {
    fontSize: 14,
    color: "#777777",
    fontWeight: "700",
  },

  macroItem: {
    marginBottom: 25,
  },

  lastMacro: {
    marginBottom: 0,
  },

  macroTop: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    marginBottom: 10,
  },

  macroNameContainer: {
    flexDirection: "row",
    alignItems: "center",
    flex: 1,
  },

  macroDot: {
    width: 14,
    height: 14,
    borderRadius: 7,
    marginRight: 10,
  },

  macroName: {
    fontSize: 18,
    fontWeight: "900",
  },

  macroValue: {
    fontSize: 15,
    color: "#777777",
    fontWeight: "700",
  },

  macroCurrent: {
    fontWeight: "900",
    fontSize: 17,
  },

  progressBackground: {
    width: "100%",
    height: 13,
    borderRadius: 10,
    backgroundColor: "#EEEEEE",
    overflow: "hidden",
  },

  progressFill: {
    height: "100%",
    borderRadius: 10,
  },

  macroMessage: {
    fontSize: 12,
    fontWeight: "700",
    textAlign: "right",
    marginTop: 6,
  },

  // WATER CARD

  waterCard: {
    borderWidth: 1,
    borderColor: "#222222",
    borderRadius: 20,
    padding: 18,
    backgroundColor: "#FFFFFF",
    marginBottom: 28,
    elevation: 3,
    shadowColor: "#000",
    shadowOpacity: 0.12,
    shadowRadius: 3,
    shadowOffset: { width: 0, height: 3 },
  },

  waterGoalBox: {
    alignItems: "flex-start",
  },

  waterGoalText: {
    fontSize: 15,
    fontWeight: "900",
    color: "#2459B8",
    textDecorationLine: "underline",
  },

  waterDays: {
    flexDirection: "row",
    justifyContent: "space-between",
    marginTop: 30,
    marginBottom: 18,
  },

  waterDay: {
    alignItems: "center",
    flex: 1,
  },

  waterDrop: {
    fontSize: 22,
    marginBottom: 7,
  },

  waterDayText: {
    fontSize: 14,
    fontWeight: "800",
    color: "#333333",
  },

  waterAmount: {
    fontSize: 10,
    color: "#777777",
    marginTop: 4,
  },

  waterAverage: {
    fontSize: 13,
    color: "#2459B8",
    textDecorationLine: "underline",
    fontWeight: "700",
    textAlign: "center",
  },

  // INSIGHT CARDS

  insightRow: {
    flexDirection: "row",
    justifyContent: "space-around",
    gap: 15,
    paddingHorizontal: 18,
  },

  insightCard: {
    flex: 1,
    minHeight: 135,
    borderWidth: 1,
    borderColor: "#222222",
    borderRadius: 12,
    backgroundColor: "#FFFFFF",
    padding: 12,
    elevation: 3,
    shadowColor: "#000",
    shadowOpacity: 0.13,
    shadowRadius: 3,
    shadowOffset: { width: 0, height: 3 },
  },

  insightIcon: {
    fontSize: 23,
    marginBottom: 5,
  },

  insightLabel: {
    fontSize: 12,
    color: "#777777",
    fontWeight: "700",
  },

  insightTitle: {
    fontSize: 16,
    fontWeight: "900",
    color: "#222222",
    marginTop: 3,
  },

  insightDescription: {
    fontSize: 13,
    fontWeight: "700",
    color: "#E5AC35",
    marginTop: 4,
  },
});
