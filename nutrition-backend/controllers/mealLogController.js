const mongoose = require("mongoose");
const MealLog = require("../models/MealLog");
const ScanSession = require("../models/ScanSession");
const { updateStreak } = require("../utils/streakUpdater");
const User = require("../models/User");
const DailyPlan = require("../models/DailyPlan");
const { buildDailySummary } = require("../utils/nutritionCalculator");
const {
  normalizeMealType,
  isLockedMealStatus,
} = require("../utils/mealTypes");

// 🟢 ฟังก์ชันช่วยจัดการข้อมูลเดิมของระบบ
function buildMealKey(mealType) {
  const map = {
    เช้า: "breakfast",
    กลางวัน: "lunch",
    เย็น: "dinner",
    คํ่า: "dinner",
    ค่ำ: "dinner",
    ดึก: "late_night",
  };
  return map[normalizeMealType(mealType)] || "meal";
}

function buildMealOrder(mealType) {
  const map = {
    เช้า: 1,
    กลางวัน: 2,
    เย็น: 3,
    คํ่า: 4,
    ค่ำ: 4,
    ดึก: 5,
  };
  return map[normalizeMealType(mealType)] || 0;
}

function getMealLabel(mealType) {
  const labels = {
    เช้า: "เช้า",
    กลางวัน: "กลางวัน",
    เย็น: "เย็น",
    ค่ำ: "ค่ำ",
    ดึก: "ดึก",
  };
  const normalized = normalizeMealType(mealType);
  if (labels[normalized]) return labels[normalized];
  return String(mealType || "").trim().replace(/^มื้อ\s*/i, "");
}

async function findExistingMealLog(userId, date, mealType, mealLogId, session) {
  let query = MealLog.find({
    user_id: String(userId).trim(),
    date: String(date).trim(),
  }).select("_id meal_type");
  if (session) query = query.session(session);
  const mealLogs = await query.lean();

  return mealLogs.find(
    (mealLog) =>
      String(mealLog._id) === mealLogId ||
      normalizeMealType(mealLog.meal_type) === normalizeMealType(mealType)
  );
}

async function findPlanSlotsForMeal(userId, date, mealType, session) {
  let query = DailyPlan.find({
    user_id: String(userId).trim(),
    date: String(date).trim(),
    plan_status: "active",
  }).select("plan_id slots");
  if (session) query = query.session(session);
  const plans = await query.lean();
  const normalizedMealType = normalizeMealType(mealType);

  return plans.flatMap((plan) =>
    (plan.slots || [])
      .map((slot, slotIndex) => ({ plan, slot, slotIndex }))
      .filter(
        ({ slot }) =>
          normalizeMealType(slot.slot_name) === normalizedMealType ||
          normalizeMealType(slot.meal_type) === normalizedMealType
      )
  );
}

function toDailyPlanFood(item) {
  const nutrition = item.nutrition || {};
  return {
    food_id: item.food_id ? String(item.food_id) : null,
    name: item.food_name || "",
    name_en: item.food_name_en || "",
    image_url: item.image_uri || "",
    category: item.category || "",
    kcal: Number(nutrition.kcal || 0),
    nutrition_per_portion: {
      kcal: Number(nutrition.kcal || 0),
      protein_g: Number(nutrition.protein_g || 0),
      carb_g: Number(nutrition.carb_g || 0),
      fat_g: Number(nutrition.fat_g || 0),
      fiber_g: Number(nutrition.fiber_g || 0),
      sodium_mg: Number(nutrition.sodium_mg || 0),
    },
  };
}

function createRequestError(status, message) {
  const error = new Error(message);
  error.status = status;
  return error;
}

function createBlankPlanSlot(slotName, mealType, template = {}) {
  return {
    slot_name: slotName,
    meal_type: mealType,
    status: "pending",
    target_kcal: Number(template.target_kcal || 0),
    target_nutrition: template.target_nutrition || {},
    main_food: null,
    addons: [],
    original_main_food_id: null,
    current_main_food_id: null,
    is_swapped: false,
    swap_history: [],
    portion_multiplier: 1,
    actual_weight_g: 0,
    custom_ingredients: [],
    calculated_nutrition: null,
    awaiting_log: false,
  };
}

function matchesPlannedFoods(plannedFoods, submittedItems) {
  return (
    plannedFoods.length === submittedItems.length &&
    plannedFoods.every((food, index) => {
      const plannedFoodId = String(food.food_id || food._id || "");
      const submittedFoodId = String(submittedItems[index].food_id || "");
      if (plannedFoodId || submittedFoodId) {
        return Boolean(plannedFoodId) && plannedFoodId === submittedFoodId;
      }

      const plannedName = String(food.name || "").trim().toLowerCase();
      const submittedName = String(
        submittedItems[index].food_name || ""
      ).trim().toLowerCase();
      const plannedKcal = Number(
        food.nutrition_per_portion?.kcal ?? food.kcal ?? 0
      );
      const submittedKcal = Number(
        submittedItems[index].nutrition?.kcal || 0
      );
      return plannedName !== "" &&
        plannedName === submittedName &&
        plannedKcal === submittedKcal;
    })
  );
}

async function saveCartItemsToPlan({
  userId,
  date,
  mealType,
  mealLogId,
  sourcePlanId,
  slotIndex,
  formattedItems,
  totals,
}) {
  let updatedPlan = null;
  const session = await mongoose.startSession();

  try {
    await session.withTransaction(async () => {
      const duplicate = await findExistingMealLog(
        userId,
        date,
        mealType,
        mealLogId,
        session
      );
      if (duplicate) {
        throw createRequestError(
          409,
          "มื้อนี้บันทึกแล้ว ไม่สามารถแก้ไขรายการในแผนได้"
        );
      }

      let dailyPlan = null;
      if (sourcePlanId) {
        dailyPlan = await DailyPlan.findOne({
          plan_id: String(sourcePlanId),
          user_id: String(userId).trim(),
          date: String(date).trim(),
          plan_status: "active",
        }).session(session);
      }
      if (!dailyPlan) {
        dailyPlan = await DailyPlan.findOne({
          user_id: String(userId).trim(),
          date: String(date).trim(),
          plan_status: "active",
        })
          .sort({ updatedAt: -1 })
          .session(session);
      }

      if (!dailyPlan) {
        const basePlan = await DailyPlan.findOne({
          user_id: String(userId).trim(),
          plan_status: "active",
        })
          .sort({ date: -1, updatedAt: -1 })
          .session(session)
          .lean();
        const user = await User.findOne({
          $or: [
            { user_id: String(userId).trim() },
            { username: String(userId).trim() },
            { email: String(userId).trim() },
          ],
        })
          .session(session)
          .lean();
        if (!user) {
          throw createRequestError(404, "ไม่พบผู้ใช้สำหรับสร้างแผนอาหาร");
        }

        const templates = Array.isArray(basePlan?.slots)
          ? basePlan.slots
          : [];
        const schedules = Array.isArray(user.meal_settings?.schedules)
          ? user.meal_settings.schedules
          : [];
        let slots;
        if (schedules.length > 0) {
          slots = schedules.map((schedule, index) => {
            const name = String(schedule?.name || `มื้อที่ ${index + 1}`);
            const template = templates.find(
              (item) =>
                normalizeMealType(item.slot_name) === normalizeMealType(name) ||
                normalizeMealType(item.meal_type) === normalizeMealType(name)
            );
            return createBlankPlanSlot(
              name,
              name.toLowerCase().replace(/\s/g, "_"),
              template
            );
          });
        } else {
          slots = templates.map((template) =>
            createBlankPlanSlot(
              template.slot_name,
              template.meal_type,
              template
            )
          );
        }

        const healthGoals = user.health_goals || {};
        const targetKcal = Number(healthGoals.target_calories || 0);
        const dailyTarget =
          basePlan?.daily_target ||
          (targetKcal > 0
            ? {
                target_kcal: targetKcal,
                target_protein_g: Number(healthGoals.protein_target_g || 0),
                target_carb_g: Number(healthGoals.target_carb_g || 0),
                target_fat_g: Number(healthGoals.target_fat_g || 0),
              }
            : null);
        const dailyTargetSummary = basePlan?.daily_target_summary || {
          kcal: targetKcal,
          protein_g: Number(healthGoals.protein_target_g || 0),
          carb_g: Number(healthGoals.target_carb_g || 0),
          fat_g: Number(healthGoals.target_fat_g || 0),
        };
        const [createdPlan] = await DailyPlan.create(
          [
            {
              plan_id:
                basePlan?.plan_id ||
                `CART_PLAN_${Date.now()}_${Math.random()
                  .toString(36)
                  .slice(2, 8)
                  .toUpperCase()}`,
              plan_status: "active",
              user_id: String(userId).trim(),
              date: String(date).trim(),
              plan_type: "daily",
              generated_by: basePlan?.generated_by || "cart",
              goal: basePlan?.goal || healthGoals.primary_goal || "",
              meals_per_day: slots.length,
              slots,
              daily_target_summary: dailyTargetSummary,
              daily_target: dailyTarget,
              daily_summary: buildDailySummary(slots, dailyTarget),
            },
          ],
          { session }
        );
        dailyPlan = createdPlan;
      }

      const normalizedMeal = normalizeMealType(mealType);
      const requestedIndex = Number(slotIndex);
      let targetSlotIndex = -1;
      if (
        sourcePlanId &&
        String(sourcePlanId) === String(dailyPlan.plan_id) &&
        Number.isInteger(requestedIndex) &&
        requestedIndex >= 0 &&
        requestedIndex < dailyPlan.slots.length
      ) {
        const requestedSlot = dailyPlan.slots[requestedIndex];
        if (
          normalizeMealType(requestedSlot.slot_name) === normalizedMeal ||
          normalizeMealType(requestedSlot.meal_type) === normalizedMeal
        ) {
          targetSlotIndex = requestedIndex;
        }
      }
      if (targetSlotIndex < 0) {
        targetSlotIndex = dailyPlan.slots.findIndex(
          (slot) =>
            normalizeMealType(slot.slot_name) === normalizedMeal ||
            normalizeMealType(slot.meal_type) === normalizedMeal
        );
      }
      if (targetSlotIndex < 0) {
        dailyPlan.slots.push(
          createBlankPlanSlot(getMealLabel(mealType), mealType)
        );
        targetSlotIndex = dailyPlan.slots.length - 1;
      }

      const slot = dailyPlan.slots[targetSlotIndex];
      if (isLockedMealStatus(slot.status)) {
        throw createRequestError(
          409,
          "มื้อนี้ถูกล็อกแล้ว ไม่สามารถแก้ไขรายการในแผนได้"
        );
      }

      const planFoods = formattedItems.map(toDailyPlanFood);
      slot.main_food = planFoods[0];
      slot.addons = planFoods.slice(1);
      slot.status = "pending";
      slot.awaiting_log = true;
      slot.calculated_nutrition = totals;
      dailyPlan.meals_per_day = dailyPlan.slots.length;
      dailyPlan.daily_summary = buildDailySummary(
        dailyPlan.slots,
        dailyPlan.daily_target
      );
      await dailyPlan.save({ session });
      updatedPlan = dailyPlan.toObject();
    });
  } finally {
    await session.endSession();
  }

  return updatedPlan;
}

function buildDisplayText(selected_portion = {}) {
  if (selected_portion.display_text) {
    return selected_portion.display_text;
  }

  const gram = Number(selected_portion.gram || 0);
  const unit = String(selected_portion.unit || "g");
  const multiplier = Number(selected_portion.multiplier || 1);

  if (unit === "plate") return `${multiplier} จาน (${gram} กรัม)`;
  if (unit === "bowl") return `${multiplier} ชาม (${gram} กรัม)`;
  if (unit === "cup") return `${multiplier} ถ้วย (${gram} กรัม)`;
  if (unit === "piece") return `${multiplier} ชิ้น (${gram} กรัม)`;

  return `${gram} ${unit}`;
}

// ==========================================================
// 🟢 [ฟังก์ชันที่เพิ่มเข้ามาใหม่]: บันทึกอาหารแบบตะกร้าจากหน้าแอป
// ==========================================================
exports.saveMealCart = async (req, res) => {
  try {
    const {
      user_id,
      date,
      meal_type,
      items,
      source_plan_id,
      slot_index,
      planned_log,
    } = req.body;

    // 1. ตรวจสอบข้อมูลขั้นต่ำที่ต้องใช้
    if (!user_id || !date || !meal_type) {
      return res.status(400).json({
        success: false,
        error: "ข้อมูลสำคัญไม่ครบถ้วน (ต้องการ user_id, date, meal_type)",
      });
    }

    if (!items || !Array.isArray(items) || items.length === 0) {
      return res.status(400).json({
        success: false,
        error: "ตะกร้าอาหารว่างเปล่า ไม่สามารถบันทึกมื้ออาหารได้",
      });
    }

    const hasPlanReference =
      source_plan_id !== undefined &&
      source_plan_id !== null &&
      String(source_plan_id).trim() !== "";
    const hasSlotReference =
      slot_index !== undefined && slot_index !== null;
    if (hasPlanReference !== hasSlotReference) {
      return res.status(400).json({
        success: false,
        error: "การบันทึกมื้อจากแผนต้องระบุ source_plan_id และ slot_index ให้ครบ",
      });
    }

    // ทำการแมปโครงสร้างของ items แต่ละตัวเพื่อให้มั่นใจว่าฟอร์แมต display_text ถูกต้องตามระบบของเพื่อนคุณ
    let formattedItems = items.map((item, index) => ({
      item_id: item.item_id || `item_${String(index + 1).padStart(3, "0")}`,
      scan_session_id: item.scan_session_id || "",
      source: item.source || "manual", // ถ้ามาจากตะกร้าตรงๆ ให้ค่าเริ่มต้นเป็น manual

      food_id: item.food_id || null,
      food_name: item.food_name || "",
      food_name_en: item.food_name_en || "",
      category: item.category || "",
      image_uri: item.image_uri || "",

      selected_portion: {
        display_text: buildDisplayText(item.selected_portion),
        gram: Number(item?.selected_portion?.gram || 0),
        unit: item?.selected_portion?.unit || "",
        multiplier: Number(item?.selected_portion?.multiplier || 1),
      },

      nutrition: {
        kcal: Number(item?.nutrition?.kcal || 0),
        protein_g: Number(item?.nutrition?.protein_g || 0),
        carb_g: Number(item?.nutrition?.carb_g || 0),
        fat_g: Number(item?.nutrition?.fat_g || 0),
        fiber_g: Number(item?.nutrition?.fiber_g || 0),
        sodium_mg: Number(item?.nutrition?.sodium_mg || 0),
      },

      ingredients: Array.isArray(item.ingredients) ? item.ingredients : [],
      extra_ingredients: Array.isArray(item.extra_ingredients) ? item.extra_ingredients : [],
      logged_at: item.logged_at || new Date(),
    }));

    // ดึงค่า meal_key และ ID เพื่อความสอดคล้องกับฟังก์ชันสแกนเดิม
    const meal_key = buildMealKey(meal_type);
    const meal_order = buildMealOrder(meal_type);
    const mealLogId = `meal_${user_id}_${date}_${meal_key}`;
    const existingMealLog = await findExistingMealLog(
      user_id,
      date,
      meal_type,
      mealLogId
    );
    if (existingMealLog) {
      return res.status(409).json({
        success: false,
        error: "มื้อนี้บันทึกแล้ว ไม่สามารถแก้ไขหรือบันทึกซ้ำได้",
      });
    }

    if (planned_log === true) {
      if (!source_plan_id || slot_index === undefined || slot_index === null) {
        return res.status(400).json({
          success: false,
          error: "การบันทึกจากแผนต้องระบุ source_plan_id และ slot_index",
        });
      }

      const plan = await DailyPlan.findOne({
        plan_id: String(source_plan_id),
        user_id: String(user_id).trim(),
        date: String(date).trim(),
        plan_status: "active",
      }).select("plan_id slots").lean();
      const index = Number(slot_index);
      if (
        !plan ||
        !Number.isInteger(index) ||
        index < 0 ||
        index >= plan.slots.length
      ) {
        return res.status(404).json({
          success: false,
          error: "ไม่พบมื้ออาหารในแผนที่ต้องการบันทึก",
        });
      }

      const plannedSlot = plan.slots[index];
      const slotMealTypes = [
        normalizeMealType(plannedSlot.slot_name),
        normalizeMealType(plannedSlot.meal_type),
      ];
      if (!slotMealTypes.includes(normalizeMealType(meal_type))) {
        return res.status(400).json({
          success: false,
          error: "ชื่อมื้อไม่ตรงกับมื้อในแผนอาหาร",
        });
      }
      if (plannedSlot.status !== "eaten") {
        return res.status(409).json({
          success: false,
          error: "ทำเครื่องหมายว่ากินแล้วในแผนก่อนบันทึกมื้อนี้",
        });
      }

      const plannedFoods = [
        plannedSlot.main_food,
        ...(plannedSlot.addons || []),
      ].filter(Boolean);
      if (!matchesPlannedFoods(plannedFoods, formattedItems)) {
        return res.status(409).json({
          success: false,
          error: "รายการอาหารไม่ตรงกับมื้อในแผน",
        });
      }

      formattedItems = plannedFoods.map((food, foodIndex) => {
        const nutrition = food.nutrition_per_portion || {};
        const gram = Number(food.actual_weight_g || 0);
        const multiplier = Number(food.portion_multiplier || 1);
        return {
          ...formattedItems[foodIndex],
          item_id: `planned_${String(foodIndex + 1).padStart(3, "0")}`,
          scan_session_id: "",
          source: "plan",
          food_id: food.food_id || food._id || null,
          food_name: food.name || "",
          food_name_en: food.name_en || "",
          category: food.category || "",
          image_uri: food.image_url || food.image || "",
          selected_portion: {
            display_text: "1 portion",
            gram,
            unit: "portion",
            multiplier,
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
          extra_ingredients: [],
        };
      });
    } else {
      const planSlots = await findPlanSlotsForMeal(
        user_id,
        date,
        meal_type
      );
      if (planSlots.some(({ slot }) => isLockedMealStatus(slot.status))) {
        return res.status(409).json({
          success: false,
          error: "มื้อนี้ถูกล็อกแล้ว ไม่สามารถแก้ไขหรือบันทึกได้",
        });
      }
    }

    const totals = formattedItems.reduce(
      (acc, item) => {
        acc.kcal += Number(item?.nutrition?.kcal || 0);
        acc.protein_g += Number(item?.nutrition?.protein_g || 0);
        acc.fat_g += Number(item?.nutrition?.fat_g || 0);
        acc.carb_g += Number(item?.nutrition?.carb_g || 0);
        acc.fiber_g += Number(item?.nutrition?.fiber_g || 0);
        acc.sodium_mg += Number(item?.nutrition?.sodium_mg || 0);
        return acc;
      },
      { kcal: 0, protein_g: 0, fat_g: 0, carb_g: 0, fiber_g: 0, sodium_mg: 0 }
    );

    if (req.body.save_to_plan_only === true) {
      try {
        const updatedPlan = await saveCartItemsToPlan({
          userId: user_id,
          date,
          mealType: meal_type,
          mealLogId,
          sourcePlanId: hasPlanReference ? source_plan_id : null,
          slotIndex: hasSlotReference ? slot_index : null,
          formattedItems,
          totals,
        });
        return res.json({
          success: true,
          message:
            "เพิ่มรายการอาหารในแผนแล้ว กรุณาบันทึกมื้อจากหน้าแผนอาหาร",
          updated_plan: updatedPlan,
        });
      } catch (error) {
        if (error.status) {
          return res.status(error.status).json({
            success: false,
            error: error.message,
          });
        }
        if (error.code === 11000) {
          return res.status(409).json({
            success: false,
            error: "ไม่สามารถสร้างมื้อในแผนซ้ำได้",
          });
        }
        throw error;
      }
    }

    // รวบรวม session ID ทั้งหมดที่มีในรายการไอเทม
    const scanSessionIds = formattedItems
      .map((item) => String(item.scan_session_id || ""))
      .filter((id) => id !== "");

    // จัดเตรียม Payload โครงสร้างเดียวกับที่ใช้ในระบบของคุณ
    const payload = {
      _id: mealLogId,
      user_id,
      date,
      meal_type,
      meal_key,
      meal_order,
      source_plan_id: source_plan_id || null,
      source_slot_index: hasPlanReference ? Number(slot_index) : null,
      is_from_daily_plan: Boolean(
        hasPlanReference || req.body.is_from_daily_plan || planned_log
      ),
      daily_targets: req.body.daily_targets || { kcal: 0, protein_g: 0, fat_g: 0, carb_g: 0 },
      meal_targets: req.body.meal_targets || { kcal: 0, protein_g: 0, fat_g: 0, carb_g: 0, fiber_g: 0, sodium_mg: 0 },
      totals,
      items: formattedItems,
      scan_session_ids: scanSessionIds,
      status: "completed",
      note: req.body.note || "",
      updated_at: new Date(),
    };

    let mealLog;
    let updatedPlan = null;
    const session = await mongoose.startSession();
    try {
      await session.withTransaction(async () => {
        const duplicate = await findExistingMealLog(
          user_id,
          date,
          meal_type,
          mealLogId,
          session
        );
        if (duplicate) {
          throw createRequestError(
            409,
            "มื้อนี้บันทึกแล้ว ไม่สามารถแก้ไขหรือบันทึกซ้ำได้"
          );
        }

        if (hasPlanReference) {
          const dailyPlan = await DailyPlan.findOne({
            plan_id: String(source_plan_id),
            user_id: String(user_id).trim(),
            date: String(date).trim(),
            plan_status: "active",
          }).session(session);
          const index = Number(slot_index);
          if (
            !dailyPlan ||
            !Number.isInteger(index) ||
            index < 0 ||
            index >= dailyPlan.slots.length
          ) {
            throw createRequestError(
              404,
              "ไม่พบมื้ออาหารในแผนที่ต้องการบันทึก"
            );
          }

          const slot = dailyPlan.slots[index];
          const normalizedMealType = normalizeMealType(meal_type);
          if (
            normalizeMealType(slot.slot_name) !== normalizedMealType &&
            normalizeMealType(slot.meal_type) !== normalizedMealType
          ) {
            throw createRequestError(400, "ชื่อมื้อไม่ตรงกับมื้อในแผนอาหาร");
          }

          if (planned_log === true) {
            const plannedFoods = [
              slot.main_food,
              ...(slot.addons || []),
            ].filter(Boolean);
            if (
              slot.status !== "eaten" ||
              !matchesPlannedFoods(plannedFoods, formattedItems)
            ) {
              throw createRequestError(
                409,
                "รายการอาหารไม่ตรงกับมื้อในแผนหรือยังไม่ได้ทำเครื่องหมายว่ากินแล้ว"
              );
            }
            slot.awaiting_log = false;
            slot.calculated_nutrition = totals;
            dailyPlan.daily_summary = buildDailySummary(
              dailyPlan.slots,
              dailyPlan.daily_target
            );
            await dailyPlan.save({ session });
            updatedPlan = dailyPlan.toObject();
          } else {
            if (isLockedMealStatus(slot.status)) {
              throw createRequestError(
                409,
                "มื้อนี้ถูกล็อกแล้ว ไม่สามารถแก้ไขหรือบันทึกได้"
              );
            }

            const planFoods = formattedItems.map(toDailyPlanFood);
            slot.main_food = planFoods[0];
            slot.addons = planFoods.slice(1);
            slot.status = "eaten";
            slot.calculated_nutrition = totals;
            dailyPlan.daily_summary = buildDailySummary(
              dailyPlan.slots,
              dailyPlan.daily_target
            );
            await dailyPlan.save({ session });
            updatedPlan = dailyPlan.toObject();
          }
        } else {
          const planSlots = await findPlanSlotsForMeal(
            user_id,
            date,
            meal_type,
            session
          );
          if (planSlots.some(({ slot }) => isLockedMealStatus(slot.status))) {
            throw createRequestError(
              409,
              "มื้อนี้ถูกล็อกแล้ว ไม่สามารถแก้ไขหรือบันทึกได้"
            );
          }
        }

        const [createdMealLog] = await MealLog.create([payload], { session });
        mealLog = createdMealLog;
      });
    } catch (error) {
      if (error.status) {
        return res.status(error.status).json({
          success: false,
          error: error.message,
        });
      }
      if (error.code === 11000) {
        return res.status(409).json({
          success: false,
          error: "มื้อนี้บันทึกแล้ว ไม่สามารถแก้ไขหรือบันทึกซ้ำได้",
        });
      }
      throw error;
    } finally {
      await session.endSession();
    }

    // 🔥 เรียกใช้งานฟังก์ชันอัปเดตไฟ/Streak ของเพื่อนคุณทันทีหลังจากเซฟตะกร้าอาหารสำเร็จ
    await updateStreak(user_id);

    return res.json({
      success: true,
      message: "บันทึกตะกร้าอาหารลงมื้อประวัติสำเร็จเรียบร้อย",
      data: mealLog,
      updated_plan: updatedPlan,
    });
  } catch (error) {
    console.error("❌ saveMealCart error:", error);
    return res.status(500).json({
      success: false,
      error: error.message || "เกิดข้อผิดพลาดในการบันทึกตะกร้าอาหาร",
    });
  }
};

// ==========================================================
// 🟢 [ฟังก์ชันเดิมของเพื่อนคุณ]: รวมประวัติจากการบันทึกผลการสแกนกล้อง
// ==========================================================
exports.finalizeMealLog = async (req, res) => {
  try {
    const { user_id, date, meal_type } = req.body;

    if (!user_id) return res.status(400).json({ success: false, error: "ไม่พบ user_id" });
    if (!date) return res.status(400).json({ success: false, error: "ไม่พบ date" });
    if (!meal_type) return res.status(400).json({ success: false, error: "ไม่พบ meal_type" });

    const scanItems = await ScanSession.find({
      user_id: String(user_id).trim(),
      date: String(date).trim(),
      meal_type: String(meal_type).trim(),
    })
      .sort({ created_at: 1, _id: 1 })
      .lean();

    if (!scanItems.length) {
      return res.status(400).json({ success: false, error: "ยังไม่มีรายการอาหารในมื้อนี้" });
    }

    const meal_key = buildMealKey(meal_type);
    const meal_order = buildMealOrder(meal_type);
    const mealLogId = `meal_${user_id}_${date}_${meal_key}`;
    const existingMealLog = await findExistingMealLog(
      user_id,
      date,
      meal_type,
      mealLogId
    );
    if (existingMealLog) {
      return res.status(409).json({
        success: false,
        error: "มื้อนี้บันทึกแล้ว ไม่สามารถแก้ไขหรือบันทึกซ้ำได้",
      });
    }
    const planSlots = await findPlanSlotsForMeal(
      user_id,
      date,
      meal_type
    );
    if (planSlots.some(({ slot }) => isLockedMealStatus(slot.status))) {
      return res.status(409).json({
        success: false,
        error: "มื้อนี้ถูกล็อกแล้ว ไม่สามารถบันทึกได้",
      });
    }

    const items = scanItems.map((item, index) => ({
      item_id: `item_${String(index + 1).padStart(3, "0")}`,
      scan_session_id: String(item._id),
      source: item.source || "scan",
      food_id: item.food_id || null,
      food_name: item.food_name || "",
      food_name_en: item.food_name_en || "",
      category: item.category || "",
      image_uri: item.image_uri || "",
      selected_portion: {
        display_text: buildDisplayText(item.selected_portion),
        gram: Number(item?.selected_portion?.gram || 0),
        unit: item?.selected_portion?.unit || "",
        multiplier: Number(item?.selected_portion?.multiplier || 1),
      },
      nutrition: {
        kcal: Number(item?.nutrition?.kcal || 0),
        protein_g: Number(item?.nutrition?.protein_g || 0),
        carb_g: Number(item?.nutrition?.carb_g || 0),
        fat_g: Number(item?.nutrition?.fat_g || 0),
        fiber_g: Number(item?.nutrition?.fiber_g || 0),
        sodium_mg: Number(item?.nutrition?.sodium_mg || 0),
      },
      ingredients: Array.isArray(item.ingredients_from_master)
        ? item.ingredients_from_master.map((ing) => ({
            ingredient_id: ing.ingredient_id || "",
            name: ing.name || "",
            qty: Number(ing.qty || 0),
            unit: ing.unit || "",
          }))
        : [],
      extra_ingredients: Array.isArray(item.extra_ingredients)
        ? item.extra_ingredients.map((ing) => ({
            ingredient_id: ing.ingredient_id || "",
            name: ing.name || "",
            qty: Number(ing.qty || 0),
            unit: ing.unit || "",
          }))
        : [],
      logged_at: item.created_at || new Date(),
    }));

    // Use the nutrition values stored with the scanned/selected menu item.
    const totals = items.reduce(
        (acc, item) => {
          acc.kcal += Number(item?.nutrition?.kcal || 0);
          acc.protein_g += Number(item?.nutrition?.protein_g || 0);
          acc.fat_g += Number(item?.nutrition?.fat_g || 0);
          acc.carb_g += Number(item?.nutrition?.carb_g || 0);
          acc.fiber_g += Number(item?.nutrition?.fiber_g || 0);
          acc.sodium_mg += Number(item?.nutrition?.sodium_mg || 0);
          return acc;
        },
        { kcal: 0, protein_g: 0, fat_g: 0, carb_g: 0, fiber_g: 0, sodium_mg: 0 }
      );

    const payload = {
      _id: mealLogId,
      user_id,
      date,
      meal_type,
      meal_key,
      meal_order,
      source_plan_id: null,
      is_from_daily_plan: false,
      daily_targets: { kcal: 0, protein_g: 0, fat_g: 0, carb_g: 0 },
      meal_targets: { kcal: 0, protein_g: 0, fat_g: 0, carb_g: 0, fiber_g: 0, sodium_mg: 0 },
      totals,
      items,
      scan_session_ids: scanItems.map((item) => String(item._id)),
      status: "completed",
      note: "",
      updated_at: new Date(),
    };

    const mealLog = await MealLog.findOneAndUpdate(
      { _id: mealLogId },
      {
        $set: payload,
        $setOnInsert: { created_at: new Date() },
      },
      { upsert: true, new: true }
    );

    await updateStreak(user_id);

    return res.json({
      success: true,
      message: "บันทึก MealLog สำเร็จ",
      data: mealLog,
    });
  } catch (error) {
    console.error("❌ finalizeMealLog error:", error);
    return res.status(500).json({
      success: false,
      error: error.message || "เกิดข้อผิดพลาดในการบันทึก MealLog",
    });
  }
};

exports.getCartContext = async (req, res) => {
  try {
    const { user_id, date, current_time } = req.query; // current_time ส่งมาเป็น "12:45"

    if (!user_id || !date) {
      return res.status(400).json({ success: false, error: "Missing user_id or date" });
    }

    // Return every scheduled meal and only the types of existing logs.
    const user = await User.findOne({ user_id: String(user_id) }).lean();
    const schedules = Array.isArray(user?.meal_settings?.schedules)
      ? user.meal_settings.schedules
      : [];
    const loggedMeals = await MealLog.find({
      user_id: String(user_id),
      date: String(date),
    }).select("meal_type").lean();
    const loggedMealTypes = [
      ...new Set(loggedMeals.map((meal) => getMealLabel(meal.meal_type))),
    ];

    const availableMeals = [];
    const seenMealTypes = new Set();
    for (const schedule of schedules) {
      const rawMealName = schedule?.name;
      const label = getMealLabel(rawMealName);
      const normalized = normalizeMealType(label);
      if (
        !normalized ||
        seenMealTypes.has(normalized)
      ) continue;
      seenMealTypes.add(normalized);
      availableMeals.push(label);
    }

    // 4. คำนวณหา "มื้อตั้งต้น (Default)" โดยเทียบกับเวลาปัจจุบัน
    // ลอจิก: หามื้อที่เวลายังไม่เกิน หรือเพิ่งเลยมาสดๆ ร้อนๆ
    let defaultMealName = availableMeals[0] || "มื้ออาหาร";
    
    if (current_time) {
      let matchedMeal = null;
      for (let meal of schedules) {
        // ถ้าเวลาปัจจุบัน มากกว่าหรือเท่ากับ เวลาที่ตั้งไว้ ให้ถือว่าเป็นมื้อนั้น
        if (meal?.name && current_time >= meal.time) {
          matchedMeal = getMealLabel(meal.name);
        }
      }
      if (matchedMeal) {
        defaultMealName = matchedMeal;
      }
    }

    // 5. ส่งผลลัพธ์กลับไปให้หน้าบ้านแบบสำเร็จรูป
    return res.json({
      success: true,
      data: {
        available_meals: availableMeals,
        default_meal: defaultMealName, // คืนค่ามื้อที่ควรเลือกให้เป็น Default เช่น "กลางวัน"
        logged_meal_types: loggedMealTypes,
      }
    });

  } catch (error) {
    console.error("❌ getCartContext error:", error);
    return res.status(500).json({ success: false, error: "เกิดข้อผิดพลาดในการดึงบริบทตะกร้า" });
  }
};
