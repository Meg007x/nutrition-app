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

// ======================================================
// Helper: แลก Authorization Code เป็นข้อมูลโปรไฟล์จากแต่ละค่าย
// ======================================================
const fetchSocialProfile = async (provider, code, redirectUri, codeVerifier) => {
  if (provider === "google") {
    const params = new URLSearchParams({
      code,
      client_id: process.env.GOOGLE_CLIENT_ID,
      client_secret: process.env.GOOGLE_CLIENT_SECRET,
      redirect_uri: redirectUri,
      grant_type: "authorization_code",
    });
    if (codeVerifier) params.append("code_verifier", codeVerifier);

    const tokenRes = await fetch("https://oauth2.googleapis.com/token", {
      method: "POST",
      headers: { "Content-Type": "application/x-www-form-urlencoded" },
      body: params.toString(),
    });
    const tokenData = await tokenRes.json();
    if (!tokenRes.ok || !tokenData.access_token) {
      throw new Error(tokenData.error_description || "ไม่สามารถยืนยันตัวตนกับ Google ได้");
    }

    const userRes = await fetch("https://www.googleapis.com/oauth2/v2/userinfo", {
      headers: { Authorization: `Bearer ${tokenData.access_token}` },
    });
    const userData = await userRes.json();
    return {
      provider_id: String(userData.id),
      email: userData.email ? String(userData.email).trim().toLowerCase() : "",
      username: userData.name || "",
      avatar_url: userData.picture || "",
    };
  }

  if (provider === "line") {
    const params = new URLSearchParams({
      grant_type: "authorization_code",
      code,
      redirect_uri: redirectUri,
      client_id: process.env.LINE_CHANNEL_ID,
      client_secret: process.env.LINE_CHANNEL_SECRET,
    });
    if (codeVerifier) params.append("code_verifier", codeVerifier);

    const tokenRes = await fetch("https://api.line.me/oauth2/v2.1/token", {
      method: "POST",
      headers: { "Content-Type": "application/x-www-form-urlencoded" },
      body: params.toString(),
    });
    const tokenData = await tokenRes.json();
    if (!tokenRes.ok || !tokenData.access_token) {
      throw new Error(tokenData.error_description || "ไม่สามารถยืนยันตัวตนกับ LINE ได้");
    }

    const profileRes = await fetch("https://api.line.me/v2/profile", {
      headers: { Authorization: `Bearer ${tokenData.access_token}` },
    });
    const profileData = await profileRes.json();

    // ถอดรหัส id_token เพื่อดึง email (ถ้าผู้ใช้กดอนุญาต)
    let email = "";
    if (tokenData.id_token) {
      try {
        const payload = JSON.parse(
          Buffer.from(tokenData.id_token.split(".")[1], "base64").toString("utf8")
        );
        if (payload.email) email = String(payload.email).trim().toLowerCase();
      } catch (e) { /* ไม่มีอีเมลไม่เป็นไร */ }
    }

    return {
      provider_id: String(profileData.userId),
      email,
      username: profileData.displayName || "",
      avatar_url: profileData.pictureUrl || "",
    };
  }

  if (provider === "discord") {
    const params = new URLSearchParams({
      client_id: process.env.DISCORD_CLIENT_ID,
      client_secret: process.env.DISCORD_CLIENT_SECRET,
      grant_type: "authorization_code",
      code,
      redirect_uri: redirectUri,
    });
    if (codeVerifier) params.append("code_verifier", codeVerifier);

    const tokenRes = await fetch("https://discord.com/api/oauth2/token", {
      method: "POST",
      headers: { "Content-Type": "application/x-www-form-urlencoded" },
      body: params.toString(),
    });
    const tokenData = await tokenRes.json();
    if (!tokenRes.ok || !tokenData.access_token) {
      throw new Error(tokenData.error_description || "ไม่สามารถยืนยันตัวตนกับ Discord ได้");
    }

    const userRes = await fetch("https://discord.com/api/users/@me", {
      headers: { Authorization: `Bearer ${tokenData.access_token}` },
    });
    const userData = await userRes.json();
    const avatarUrl = userData.avatar
      ? `https://cdn.discordapp.com/avatars/${userData.id}/${userData.avatar}.png`
      : "";

    return {
      provider_id: String(userData.id),
      email: userData.email ? String(userData.email).trim().toLowerCase() : "",
      username: userData.global_name || userData.username || "",
      avatar_url: avatarUrl,
    };
  }

  if (provider === "github") {
    const bodyData = {
      client_id: process.env.GITHUB_CLIENT_ID,
      client_secret: process.env.GITHUB_CLIENT_SECRET,
      code,
      redirect_uri: redirectUri,
    };
    if (codeVerifier) bodyData.code_verifier = codeVerifier;

    const tokenRes = await fetch("https://github.com/login/oauth/access_token", {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        Accept: "application/json",
      },
      body: JSON.stringify(bodyData),
    });
    const tokenData = await tokenRes.json();
    if (!tokenRes.ok || !tokenData.access_token) {
      throw new Error(tokenData.error_description || "ไม่สามารถยืนยันตัวตนกับ GitHub ได้");
    }

    const userRes = await fetch("https://api.github.com/user", {
      headers: {
        Authorization: `Bearer ${tokenData.access_token}`,
        "User-Agent": "NutritionApp",
      },
    });
    const userData = await userRes.json();

    let email = userData.email ? String(userData.email).trim().toLowerCase() : "";
    if (!email) {
      try {
        const emailRes = await fetch("https://api.github.com/user/emails", {
          headers: {
            Authorization: `Bearer ${tokenData.access_token}`,
            "User-Agent": "NutritionApp",
          },
        });
        const emails = await emailRes.json();
        if (Array.isArray(emails)) {
          const primary = emails.find((e) => e.primary && e.verified) || emails[0];
          if (primary?.email) email = String(primary.email).trim().toLowerCase();
        }
      } catch (e) { /* ไม่บังคับ */ }
    }

    return {
      provider_id: String(userData.id),
      email,
      username: userData.name || userData.login || "",
      avatar_url: userData.avatar_url || "",
    };
  }

  throw new Error("ไม่รองรับผู้ให้บริการ Social Login นี้");
};

// ======================================================
// POST /api/auth/social-login
// ======================================================
const socialLogin = async (req, res) => {
  try {
    const db = mongoose.connection.db;
    const { provider, code, redirect_uri, code_verifier } = req.body;

    if (!provider || !code || !redirect_uri) {
      return res.status(400).json({ message: "ข้อมูลสำหรับ Social Login ไม่ครบถ้วน" });
    }

    const normalizedProvider = String(provider).trim().toLowerCase();
    const profile = await fetchSocialProfile(
      normalizedProvider,
      code,
      redirect_uri,
      code_verifier
    );

    let accountLinked = false;

    // 1. ค้นหาจาก provider + provider_id ก่อน
    let user = await db.collection('Users').findOne({
      auth_provider: normalizedProvider,
      provider_id: profile.provider_id,
    });

    // 2. ถ้าไม่เจอ แต่ค่ายนี้ส่ง email มา ให้เช็กว่าเคยสมัครด้วย email นี้ไว้หรือยัง
    if (!user && profile.email) {
      user = await db.collection('Users').findOne({ email: profile.email });
      accountLinked = Boolean(user);
    }

    const session = createSession();

    // 3. กรณีเคยมีบัญชีอยู่แล้ว
    if (user) {
      const updateFields = {
        auth_token_hash: session.tokenHash,
        auth_token_expires_at: session.expiresAt,
        updated_at: new Date(),
      };
      // ผูก provider_id ให้เรียบร้อยหากเดิมสมัครด้วยอีเมลปกติ
      if (!user.provider_id) {
        updateFields.auth_provider = normalizedProvider;
        updateFields.provider_id = profile.provider_id;
      }
      if (!user.avatar_url && profile.avatar_url) {
        updateFields.avatar_url = profile.avatar_url;
      }

      await db.collection('Users').updateOne(
        { user_id: user.user_id },
        { $set: updateFields }
      );

      const {
        password,
        auth_token_hash,
        auth_token_expires_at,
        ...userWithoutPassword
      } = { ...user, ...updateFields };

      userWithoutPassword.role = user.role || "user";

      return res.status(200).json({
        message: "เข้าสู่ระบบสำเร็จ",
        is_new_user: !user.onboarding_completed,
        account_linked: accountLinked,
        provider: normalizedProvider,
        user: { ...userWithoutPassword, access_token: session.token },
      });
    }

    // 4. กรณีผู้ใช้ใหม่ (สร้างบัญชีพื้นฐานไว้ก่อน โดยตั้ง onboarding_completed: false)
    const newSocialUser = {
      user_id: "U" + crypto.randomUUID(),
      auth_token_hash: session.tokenHash,
      auth_token_expires_at: session.expiresAt,
      username: profile.username,
      email: profile.email,
      password: "",
      auth_provider: normalizedProvider,
      provider_id: profile.provider_id,
      avatar_url: profile.avatar_url,
      role: "user",
      onboarding_completed: false,
      current_streak: 0,
      last_active_date: null,
      created_at: new Date(),
      updated_at: new Date(),
    };

    await db.collection('Users').insertOne(newSocialUser);

    const {
      password,
      auth_token_hash,
      auth_token_expires_at,
      ...userWithoutPassword
    } = newSocialUser;

    return res.status(201).json({
      message: "ยืนยันตัวตนสำเร็จ กรุณากรอกข้อมูลร่างกายเพิ่มเติม",
      is_new_user: true,
      account_linked: accountLinked,
      provider: normalizedProvider,
      user: { ...userWithoutPassword, access_token: session.token },
    });
  } catch (error) {
    console.error("Social Login Error:", error);
    return res.status(500).json({
      message: error.message || "เกิดข้อผิดพลาดในการเข้าสู่ระบบผ่าน Social",
    });
  }
};

const registerUser = async (req, res) => {
  try {
    const db = mongoose.connection.db;
    const d = req.body;
    const isSocialOnboarding = Boolean(d.user_id && d.auth_provider && d.auth_provider !== "local");

    if (!d.username || (!isSocialOnboarding && (!d.email || !d.password))) {
      return res.status(400).json({ message: "กรุณากรอกชื่อผู้ใช้ อีเมล และรหัสผ่านให้ครบ" });
    }

    if (!d.date_of_birth || !d.gender) {
      return res.status(400).json({ message: "กรุณากรอกข้อมูลพื้นฐานให้ครบ" });
    }

    if (!d.height_cm || !d.weight_kg) {
      return res.status(400).json({ message: "กรุณากรอกส่วนสูงและน้ำหนักให้ครบ" });
    }

    const normalizedEmail = d.email ? String(d.email).trim().toLowerCase() : "";

    // เช็กอีเมลซ้ำ (ยกเว้นบัญชีของตัวเองที่กำลังทำ Social Onboarding)
    if (normalizedEmail) {
      const emailQuery = isSocialOnboarding
        ? { email: normalizedEmail, user_id: { $ne: d.user_id } }
        : { email: normalizedEmail };
      const existingUser = await db.collection('Users').findOne(emailQuery);
      if (existingUser) {
        return res.status(400).json({ message: "อีเมลนี้ถูกใช้งานแล้ว!" });
      }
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

    let hashedPassword = "";
    if (d.password) {
      const salt = await bcrypt.genSalt(10);
      hashedPassword = await bcrypt.hash(d.password, salt);
    }

    const session = createSession();
    const targetUserId = isSocialOnboarding ? d.user_id : "U" + crypto.randomUUID();

    const userData = {
      user_id: targetUserId,
      auth_token_hash: session.tokenHash,
      auth_token_expires_at: session.expiresAt,

      // [หน้า 1] ข้อมูลบัญชี
      username: d.username,
      email: normalizedEmail,
      password: hashedPassword,
      auth_provider: d.auth_provider || "local",
      provider_id: d.provider_id || "",
      avatar_url: d.avatar_url || "",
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
      current_streak: 0,
      last_active_date: null,
      updated_at: new Date()
    };

    if (isSocialOnboarding) {
      await db.collection('Users').updateOne(
        { user_id: targetUserId },
        { $set: userData },
        { upsert: true }
      );
    } else {
      userData.created_at = new Date();
      await db.collection('Users').insertOne(userData);
    }

    // 🚀 สร้าง BodyLogs ประวัติน้ำหนักวันแรก (Day 1) ลง Database ทันที
    const currentMonth = `${new Date().getFullYear()}${String(new Date().getMonth() + 1).padStart(2, '0')}`;
    const bodyLogId = `body_${targetUserId}_${currentMonth}`;
    await db.collection('BodyLogs').updateOne(
      { _id: bodyLogId },
      {
        $setOnInsert: {
          _id: bodyLogId,
          user_id: targetUserId,
          history: [
            {
              date: new Date(),
              weight: userData.weight_kg,
              bmi: bmiResult.bmi,
              source: "manual"
            }
          ]
        }
      },
      { upsert: true }
    );

    const {
      password,
      auth_token_hash,
      auth_token_expires_at,
      ...userWithoutPassword
    } = userData;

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

    if (!user.password) {
      return res.status(400).json({
        message: `บัญชีนี้ลงทะเบียนผ่าน ${user.auth_provider || "Social"} กรุณากดปุ่มเข้าสู่ระบบด้านล่าง`,
      });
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

module.exports = { registerUser, loginUser, socialLogin };