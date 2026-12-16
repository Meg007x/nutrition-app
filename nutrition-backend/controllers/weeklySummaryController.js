const MealLog = require("../models/MealLog");
const DailyPlan = require("../models/DailyPlan");
const User = require("../models/User");
const WaterLog = require("../models/WaterLog");
const { calculateTargetCalories } = require("../utils/calorieTargets");
const { calculateMacroTargets } = require("../utils/macroTargets");
const { getWaterTargetRange } = require("../utils/waterTargets");
const { normalizeMealType } = require("../utils/mealTypes");

const DATE_PATTERN = /^\d{4}-\d{2}-\d{2}$/;

function isValidDate(value) {
  if (!DATE_PATTERN.test(value)) return false;
  const date = new Date(`${value}T00:00:00.000Z`);
  return Number.isFinite(date.getTime()) && date.toISOString().slice(0, 10) === value;
}

function addDays(dateString, days) {
  const date = new Date(`${dateString}T00:00:00.000Z`);
  date.setUTCDate(date.getUTCDate() + days);
  return date.toISOString().slice(0, 10);
}

function numberOrZero(value) {
  const number = Number(value);
  return Number.isFinite(number) ? number : 0;
}

exports.getWeeklySummary = async (req, res) => {
  try {
    const userId = String(req.params.userId || "").trim();
    const startDate = String(req.query.startDate || "");
    const endDate = String(req.query.endDate || "");

    if (!userId || !isValidDate(startDate) || !isValidDate(endDate)) {
      return res.status(400).json({
        message: "กรุณาระบุผู้ใช้และช่วงวันที่ให้ถูกต้อง",
      });
    }

    const dayCount =
      (Date.parse(`${endDate}T00:00:00.000Z`) -
        Date.parse(`${startDate}T00:00:00.000Z`)) /
        86400000 +
      1;
    if (!Number.isInteger(dayCount) || dayCount < 1 || dayCount > 7) {
      return res.status(400).json({
        message: "ช่วงวันที่ต้องครอบคลุม 1-7 วัน",
      });
    }

    const user = await User.findOne({
      $or: [{ user_id: userId }, { username: userId }, { email: userId }],
    }).lean();

    if (!user) {
      return res.status(404).json({ message: "ไม่พบข้อมูลผู้ใช้" });
    }

    const userIds = [
      ...new Set(
        [user.user_id, user.username, user.email, String(user._id), userId]
          .filter(Boolean)
          .map(String)
      ),
    ];
    const today = new Date();
    const todayString = `${today.getFullYear()}-${String(
      today.getMonth() + 1
    ).padStart(2, "0")}-${String(today.getDate()).padStart(2, "0")}`;
    const lastDateToRead = endDate < todayString ? endDate : todayString;
    const days = Array.from({ length: dayCount }, (_, index) => ({
      date: addDays(startDate, index),
      calories: 0,
      protein_g: 0,
      carb_g: 0,
      fat_g: 0,
      water_ml: 0,
      meals_count: 0,
    }));
    const daysByDate = new Map(days.map((day) => [day.date, day]));
    const foodCounts = new Map();

    if (startDate <= lastDateToRead) {
      const dateFilter = { $gte: startDate, $lte: lastDateToRead };
      const [mealLogs, waterLogs, dailyPlans] = await Promise.all([
        MealLog.find({
          user_id: { $in: userIds },
          date: dateFilter,
          $or: [{ status: "completed" }, { status: { $exists: false } }],
        }).lean(),
        WaterLog.find({
          user_id: { $in: userIds },
          date: dateFilter,
        }).lean(),
        DailyPlan.find({
          user_id: { $in: userIds },
          date: dateFilter,
          plan_status: "active",
        }).lean(),
      ]);

      mealLogs.forEach((mealLog) => {
        const day = daysByDate.get(mealLog.date);
        if (!day) return;

        day.meals_count += 1;
        const items = Array.isArray(mealLog.items) ? mealLog.items : [];
        const totals = mealLog.totals || {};
        const itemTotals = items.reduce(
          (sum, item) => {
            sum.calories += numberOrZero(item?.nutrition?.kcal);
            sum.protein_g += numberOrZero(item?.nutrition?.protein_g);
            sum.carb_g += numberOrZero(item?.nutrition?.carb_g);
            sum.fat_g += numberOrZero(item?.nutrition?.fat_g);
            return sum;
          },
          { calories: 0, protein_g: 0, carb_g: 0, fat_g: 0 }
        );

        day.calories += numberOrZero(totals.kcal || itemTotals.calories);
        day.protein_g += numberOrZero(
          totals.protein_g || itemTotals.protein_g
        );
        day.carb_g += numberOrZero(totals.carb_g || itemTotals.carb_g);
        day.fat_g += numberOrZero(totals.fat_g || itemTotals.fat_g);

        items.forEach((item) => {
          const foodName = String(item?.food_name || "").trim();
          if (foodName) {
            foodCounts.set(foodName, (foodCounts.get(foodName) || 0) + 1);
          }
        });
      });

      dailyPlans.forEach((dailyPlan) => {
        const day = daysByDate.get(dailyPlan.date);
        if (!day) return;

        (dailyPlan.slots || []).forEach((slot, slotIndex) => {
          if (slot.status !== "eaten") return;

          const mealLogExists = mealLogs.some((mealLog) => {
            const mealLogPlanId = String(mealLog.source_plan_id || "");
            const samePlan = mealLogPlanId === String(dailyPlan.plan_id);
            const hasSlotIndex =
              mealLog.source_slot_index !== null &&
              mealLog.source_slot_index !== undefined;

            if (samePlan && hasSlotIndex) {
              return Number(mealLog.source_slot_index) === slotIndex;
            }
            if (mealLogPlanId && !samePlan) return false;

            const slotMealTypes = [
              normalizeMealType(slot.slot_name),
              normalizeMealType(slot.meal_type),
            ].filter(Boolean);
            return slotMealTypes.includes(
              normalizeMealType(mealLog.meal_type)
            );
          });
          if (mealLogExists) return;

          const foods = [slot.main_food, ...(slot.addons || [])].filter(
            Boolean
          );
          const nutrition = slot.calculated_nutrition || foods.reduce(
            (total, food) => {
              const values =
                food.nutrition_per_portion || food;
              total.kcal += numberOrZero(values?.kcal);
              total.protein_g += numberOrZero(values?.protein_g);
              total.carb_g += numberOrZero(values?.carb_g);
              total.fat_g += numberOrZero(values?.fat_g);
              return total;
            },
            { kcal: 0, protein_g: 0, carb_g: 0, fat_g: 0 }
          );

          day.meals_count += 1;
          day.calories += numberOrZero(nutrition.kcal);
          day.protein_g += numberOrZero(nutrition.protein_g);
          day.carb_g += numberOrZero(nutrition.carb_g);
          day.fat_g += numberOrZero(nutrition.fat_g);

          foods.forEach((food) => {
            const foodName = String(food.name || "").trim();
            if (foodName) {
              foodCounts.set(foodName, (foodCounts.get(foodName) || 0) + 1);
            }
          });
        });
      });

      waterLogs.forEach((waterLog) => {
        const day = daysByDate.get(waterLog.date);
        if (day) day.water_ml += numberOrZero(waterLog.total_drank_ml);
      });
    }

    const elapsedDays = Math.max(
      0,
      days.filter((day) => day.date <= lastDateToRead).length
    );
    const averageFor = (key) =>
      elapsedDays
        ? Math.round(
            days.reduce((sum, day) => sum + day[key], 0) / elapsedDays
          )
        : 0;

    const healthGoals = user.health_goals || {};
    let targetCalories = numberOrZero(healthGoals.target_calories);
    if (targetCalories <= 0) {
      targetCalories = calculateTargetCalories(
        numberOrZero(healthGoals.tdee_target_kcal),
        healthGoals.primary_goal
      );
    }
    const macroTargets = calculateMacroTargets(
      targetCalories,
      healthGoals.protein_target_g
    );
    const targetWater =
      numberOrZero(user.water_target_ml) ||
      numberOrZero(healthGoals.water_target_ml) ||
      getWaterTargetRange(user.weight_kg).minimum;
    const target = {
      calories: targetCalories,
      protein_g: macroTargets.valid
        ? macroTargets.target_protein_g
        : numberOrZero(healthGoals.protein_target_g),
      carb_g: macroTargets.valid
        ? macroTargets.target_carb_g
        : numberOrZero(healthGoals.target_carb_g),
      fat_g: macroTargets.valid
        ? macroTargets.target_fat_g
        : numberOrZero(healthGoals.target_fat_g),
      water_ml: targetWater,
    };

    const foodEntry = [...foodCounts.entries()].sort(
      (a, b) => b[1] - a[1]
    )[0];

    return res.json({
      startDate,
      endDate,
      target,
      days,
      averageCalories: averageFor("calories"),
      averageMacros: {
        protein_g: averageFor("protein_g"),
        carb_g: averageFor("carb_g"),
        fat_g: averageFor("fat_g"),
      },
      averageWater: averageFor("water_ml"),
      successfulDays: days.filter(
        (day) =>
          day.date <= lastDateToRead &&
          day.meals_count > 0 &&
          targetCalories > 0 &&
          day.calories <= targetCalories
      ).length,
      elapsedDays,
      loggedDays: days.filter((day) => day.meals_count > 0).length,
      popularFood: foodEntry?.[0] || "",
      popularFoodCount: foodEntry?.[1] || 0,
    });
  } catch (error) {
    console.error("getWeeklySummary error:", error);
    return res.status(500).json({
      message: "ไม่สามารถโหลดสรุปรายสัปดาห์ได้",
    });
  }
};
