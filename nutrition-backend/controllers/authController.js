const bcrypt = require('bcryptjs');
const mongoose = require('mongoose');
const crypto = require('crypto');
const { createSession } = require("../utils/authSession");
const {
  calculateTDEE,
  getActivityLabel,
} = require("../utils/activityLevels");
const { calculateTargetCalories } = require("../utils/calorieTargets");
const { getWaterTargetRange } = require("../utils/waterTargets");
const { calculateMacroTargets } = require("../utils/macroTargets");

// --- ฟังก์ชันคำนวณ BMI และ สถานะ ---
const calculateBMI = (weight, height) => {
  const bmi = Number((weight / ((height / 100) ** 2)).toFixed(1));
  let status = "";
  let color = "";

  if (bmi < 18.5) {
    status = "น้ำหนักน้อย";
    color = "blue";
  } else if (bmi < 23) {
    status = "น้ำหนักปกติ";
    color = "green";
  } else if (bmi < 25) {
    status = "น้ำหนักเกิน";
    color = "yellow";
  } else {
    status = "อ้วน";
    color = "red";
  }

  return { bmi, status, color };
};

// ฟังก์ชันคำนวณอายุจากวันเกิด
const calculateAge = (dateOfBirth) => {
  const birthDate = new Date(dateOfBirth);
  const today = new Date();

  let age = today.getFullYear() - birthDate.getFullYear();
  const monthDiff = today.getMonth() - birthDate.getMonth();

  if (
    monthDiff < 0 ||
    (monthDiff === 0 && today.getDate() < birthDate.getDate())
  ) {
    age--;
  }

  return age;
};

// --- ฟังก์ชันสร้าง "คำแนะนำอัจฉริยะ" ---
const generateAdvice = (bmiStatus, userGoal) => {
  if (bmiStatus === "น้ำหนักน้อย" && userGoal === "เพิ่มกล้ามเนื้อ") {
    return "แนะนำให้เน้นทานโปรตีนและคาร์โบไฮเดรตเชิงซ้อน เพื่อช่วยในการสร้างมวลกล้ามเนื้อและเพิ่มน้ำหนักอย่างมีสุขภาพ";
  } else if (bmiStatus === "อ้วน" || userGoal === "ลดน้ำหนัก") {
    return "ควรเน้นการทำ IF หรือลดปริมาณคาร์โบไฮเดรตในมื้อเย็น และเพิ่มการทำคาร์ดิโออย่างน้อย 150 นาทีต่อสัปดาห์";
  } else if (bmiStatus === "น้ำหนักปกติ") {
    return "ร่างกายของคุณอยู่ในเกณฑ์ดีเยี่ยม แนะนำให้เน้นการประคองระดับสารอาหารเพื่อความแข็งแรงในระยะยาว";
  }
  return "เริ่มต้นแผนการกินที่สมดุล และดื่มน้ำให้เพียงพอต่อความต้องการของร่างกาย";
};

const normalizeGender = (gender) => {
  const map = {
    male: 'ชาย',
    female: 'หญิง',
    other: 'อื่นๆ',
    ชาย: 'ชาย',
    หญิง: 'หญิง',
    'อื่นๆ': 'อื่นๆ',
  };
  return map[gender] || gender || 'อื่นๆ';
};

const normalizeGoal = (goal) => {
  const map = {
    lose_weight: 'ลดน้ำหนัก',
    maintain: 'รักษาน้ำหนัก',
    gain_weight: 'เพิ่มกล้ามเนื้อ',
    ลดน้ำหนัก: 'ลดน้ำหนัก',
    รักษาน้ำหนัก: 'รักษาน้ำหนัก',
    เพิ่มกล้ามเนื้อ: 'เพิ่มกล้ามเนื้อ',
  };
  return map[goal] || goal || 'รักษาน้ำหนัก';
};

const normalizeActivity = (activity) => {
  return getActivityLabel(activity);
};

const registerUser = async (req, res) => {
  try {
    const db = mongoose.connection.db;
    const d = req.body;

    if (!d.username || !d.email || !d.password) {
      return res.status(400).json({ message: "กรุณากรอกชื่อผู้ใช้ อีเมล และรหัสผ่านให้ครบ" });
    }

    if (!d.date_of_birth || !d.gender) {
      return res.status(400).json({ message: "กรุณากรอกข้อมูลพื้นฐานให้ครบ" });
    }

    if (!d.height_cm || !d.weight_kg) {
      return res.status(400).json({ message: "กรุณากรอกส่วนสูงและน้ำหนักให้ครบ" });
    }

    const normalizedEmail = String(d.email).trim().toLowerCase();

    const existingUser = await db.collection('Users').findOne({ email: normalizedEmail });
    if (existingUser) {
      return res.status(400).json({ message: "อีเมลนี้ถูกใช้งานแล้ว!" });
    }

    const normalizedGender = normalizeGender(d.gender);
    const normalizedGoal = normalizeGoal(d.primary_goal);
    const normalizedActivity = normalizeActivity(d.activity_level);

    const age = calculateAge(d.date_of_birth);
    const bmiResult = calculateBMI(Number(d.weight_kg), Number(d.height_cm));
    const tdeeResult = calculateTDEE(
      normalizedGender,
      Number(d.weight_kg),
      Number(d.height_cm),
      age,
      normalizedActivity
    );
    const targetCalories = calculateTargetCalories(
      tdeeResult,
      normalizedGoal
    );
    const proteinTargetG = Number(d.protein_target_g || 140);
    const macroTargets = calculateMacroTargets(
      targetCalories,
      proteinTargetG
    );
    if (!macroTargets.valid) {
      return res.status(400).json({
        success: false,
        message: macroTargets.message,
      });
    }
    const adviceText = generateAdvice(bmiResult.status, normalizedGoal);

    const salt = await bcrypt.genSalt(10);
    const hashedPassword = await bcrypt.hash(d.password, salt);

    const session = createSession();
    const newUser = {
      user_id: "U" + crypto.randomUUID(),
      auth_token_hash: session.tokenHash,
      auth_token_expires_at: session.expiresAt,

      // [หน้า 1] ข้อมูลบัญชี
      username: d.username,
      email: normalizedEmail,
      password: hashedPassword,
      gender: normalizedGender,
      date_of_birth: d.date_of_birth,
      age: age,

      // [หน้า 2 & 3] ร่างกาย
      height_cm: Number(d.height_cm),
      weight_kg: Number(d.weight_kg),
      water_target_ml: getWaterTargetRange(Number(d.weight_kg)).minimum,

      body_analysis: {
        bmi: bmiResult.bmi,
        status: bmiResult.status,
        color: bmiResult.color,
      },

      // [หน้า 4 & 5] เป้าหมายและการคำนวณ
      health_goals: {
        primary_goal: normalizedGoal,
        target_weight_kg: d.target_weight_kg ? Number(d.target_weight_kg) : null,
        duration_weeks: d.duration_weeks ? Number(d.duration_weeks) : null,
        activity_level: normalizedActivity,
        protein_target_g: macroTargets.target_protein_g,
        tdee_target_kcal: tdeeResult,
        // v2: Stored daily targets (Single Source of Truth)
        target_calories: targetCalories,
        target_carb_g: macroTargets.target_carb_g,
        target_fat_g: macroTargets.target_fat_g,
      },

// [หน้า 6] การแพ้อาหาร (แก้ให้เป็น Object)
      allergies: (typeof d.allergies === 'object' && d.allergies !== null && !Array.isArray(d.allergies)) ? 
        d.allergies : { veg: [], condiment: [], meat: [], other: [] },
      allergies_v2: Array.isArray(d.allergies_v2) ? d.allergies_v2 : [],

      // [หน้า 7] อาหารที่ไม่ชอบ (แก้ให้เป็น Object)
      disliked_foods: (typeof d.disliked_foods === 'object' && d.disliked_foods !== null && !Array.isArray(d.disliked_foods)) ? 
        d.disliked_foods : { veg: [], condiment: [], meat: [], other: [] },

      // [หน้า 8] สไตล์อาหารที่สนใจ
      interested_cuisines: Array.isArray(d.interested_cuisines) ? d.interested_cuisines : [],

      // [หน้า 9] ตั้งค่ามื้ออาหาร
      meal_settings: {
        meals_per_day: d.meals_per_day || 3,
        schedules: Array.isArray(d.meal_schedules) ? d.meal_schedules : []
      },

      summary: {
        advice: adviceText,
      },

        onboarding_completed: true,
      
      // 🔥 เติม 2 บรรทัดนี้สำหรับระบบไฟ (Streak) ให้ผู้ใช้ใหม่
        current_streak: 0,
        last_active_date: null,

        created_at: new Date(),
        updated_at: new Date()
    };

    // 1. บันทึกข้อมูลลง Collection Users
    await db.collection('Users').insertOne(newUser);

    // 🚀 2. สร้าง BodyLogs ประวัติน้ำหนักวันแรก (Day 1) ลง Database ทันที
    const currentMonth = `${new Date().getFullYear()}${String(new Date().getMonth() + 1).padStart(2, '0')}`;
    const initialBodyLog = {
      _id: `body_${newUser.user_id}_${currentMonth}`,
      user_id: newUser.user_id,
      history: [
        {
          date: new Date(), // วันที่สมัครสมาชิก
          weight: newUser.weight_kg, // น้ำหนักตั้งต้น
          bmi: bmiResult.bmi, 
          source: "manual"
        }
      ]
    };
    await db.collection('BodyLogs').insertOne(initialBodyLog);

    const {
      password,
      auth_token_hash,
      auth_token_expires_at,
      ...userWithoutPassword
    } = newUser;

    return res.status(201).json({
      message: "🎉 บันทึกข้อมูลสมาชิกและประวัติน้ำหนักเรียบร้อย!",
      user: { ...userWithoutPassword, access_token: session.token }
    });
  } catch (error) {
    console.error("Register Error:", error);
    return res.status(500).json({
      message: "เกิดข้อผิดพลาดที่ระบบหลังบ้าน",
      error: error.message
    });
  }
};

const loginUser = async (req, res) => {
  try {
    const db = mongoose.connection.db;
    const { email, password } = req.body;

    if (!email || !password) {
      return res.status(400).json({ message: "กรุณากรอกอีเมลและรหัสผ่าน" });
    }

    const normalizedEmail = String(email).trim().toLowerCase();
    const user = await db.collection('Users').findOne({ email: normalizedEmail });

    if (!user) {
      return res.status(404).json({ message: "ไม่พบบัญชีผู้ใช้นี้" });
    }

    const isMatch = await bcrypt.compare(password, user.password);

    if (!isMatch) {
      return res.status(401).json({ message: "รหัสผ่านไม่ถูกต้อง" });
    }

    const session = createSession();
    await db.collection('Users').updateOne(
      { user_id: user.user_id },
      {
        $set: {
          auth_token_hash: session.tokenHash,
          auth_token_expires_at: session.expiresAt,
        },
      }
    );

    const {
      password: hiddenPassword,
      auth_token_hash,
      auth_token_expires_at,
      ...userWithoutPassword
    } = user;

    // กำหนดค่าเริ่มต้น role เป็น "user" หากบัญชีทั่วไปยังไม่มีฟิลด์นี้ใน DB
    userWithoutPassword.role = user.role || "user";

    return res.status(200).json({
      message: "เข้าสู่ระบบสำเร็จ",
      user: { ...userWithoutPassword, access_token: session.token }
    });
  } catch (error) {
    console.error("Login Error:", error);
    return res.status(500).json({
      message: "เกิดข้อผิดพลาดที่ระบบหลังบ้าน",
      error: error.message
    });
  }
};

module.exports = { registerUser, loginUser };