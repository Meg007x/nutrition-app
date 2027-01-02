const path = require('path');
const crypto = require('crypto');
const mongoose = require('mongoose');
const bcrypt = require('bcryptjs');
const Notification = require('../models/Notification');

const FOODS_COLLECTION = 'MasterFood';
const INGREDIENTS_COLLECTION = 'Ingredients';
const USERS_COLLECTION = 'Users';
const SUBMISSIONS_COLLECTION = 'UserSubmissions';
const SUPPORT_MESSAGES_COLLECTION = 'SupportMessages';

// ==========================================
// 1. กฎสารก่อภูมิแพ้ & หมวดหมู่วัตถุดิบ
// ==========================================
const MAJOR_ALLERGEN_RULES = [
  { parent_category: 'crustaceans', parent_label: 'สัตว์น้ำมีเปลือก', specific_type: 'shrimp_crab', specific_label: 'กุ้ง/ปู/กั้ง/กะปิ' },
  { parent_category: 'molluscs', parent_label: 'สัตว์จำพวกหอยและหมึก', specific_type: 'mollusks_squid', specific_label: 'หอย/หมึก' },
  { parent_category: 'fish', parent_label: 'ปลา', specific_type: 'fish_products', specific_label: 'ปลาและผลิตภัณฑ์จากปลา' },
  { parent_category: 'milk', parent_label: 'นมและผลิตภัณฑ์นม', specific_type: 'dairy', specific_label: 'นม/ชีส/เนย/โยเกิร์ต' },
  { parent_category: 'eggs', parent_label: 'ไข่และผลิตภัณฑ์จากไข่', specific_type: 'egg_products', specific_label: 'ไข่/มายองเนส/น้ำสลัด' },
  { parent_category: 'tree_nuts', parent_label: 'ถั่วเปลือกแข็ง', specific_type: 'tree_nuts', specific_label: 'วอลนัท/อัลมอนด์/มะม่วงหิมพานต์' },
  { parent_category: 'peanuts', parent_label: 'ถั่วลิสง', specific_type: 'peanut', specific_label: 'ถั่วลิสง/น้ำสะเต๊ะ' },
  { parent_category: 'wheat', parent_label: 'ข้าวสาลีและกลูเตน', specific_type: 'wheat_gluten', specific_label: 'แป้งสาลี/ขนมปัง/บะหมี่/กลูเตน' },
  { parent_category: 'soybeans', parent_label: 'ถั่วเหลือง', specific_type: 'soy_products', specific_label: 'ถั่วเหลือง/เต้าหู้/ซีอิ๊ว/ซอสปรุงรส' },
  { parent_category: 'sesame', parent_label: 'งา', specific_type: 'sesame_seed', specific_label: 'งา/น้ำมันงา' },
  { parent_category: 'edible_insects', parent_label: 'แมลงและสัตว์ข้อปล้องกินได้', specific_type: 'insects', specific_label: 'แมลง/ดักแด้/ตัวอ่อน' },
];

const INGREDIENT_CATEGORIES = {
  carbs_group: { label: 'คาร์โบไฮเดรตและแป้ง', subs: { grains_flour: 'ธัญพืช ข้าว และแป้ง', tubers_roots: 'พืชหัวและแป้งหัว', sugars: 'น้ำตาลและสารให้ความหวาน' } },
  protein_group: { label: 'เนื้อสัตว์และโปรตีน', subs: { meat_poultry: 'เนื้อสัตว์ปีกและสัตว์บก', seafood: 'อาหารทะเลและสัตว์น้ำ', eggs: 'ไข่', nuts_seeds_plantprotein: 'ถั่ว เมล็ดพืช และโปรตีนพืช', insects: 'แมลงกินได้' } },
  dairy_group: { label: 'นมและผลิตภัณฑ์นม', subs: { dairy: 'นมและผลิตภัณฑ์นม' } },
  vegetables_group: { label: 'ผัก สมุนไพร และเห็ด', subs: { vegetables: 'ผักสดและสมุนไพร', mushrooms_seaweed: 'เห็ดและสาหร่าย' } },
  fruits_group: { label: 'ผลไม้', subs: { fruits: 'ผลไม้สดและอบแห้ง' } },
  fats_group: { label: 'ไขมันและน้ำมัน', subs: { oils_fats: 'น้ำมันพืชและไขมันสัตว์' } },
  condiments_group: { label: 'เครื่องปรุงรสและซอส', subs: { seasonings_sauces: 'เครื่องปรุงรส ซอส และพริกแกง' } },
  beverages_group: { label: 'เครื่องดื่ม', subs: { drinks: 'เครื่องดื่มสำเร็จและชง' } },
  others_group: { label: 'เบ็ดเตล็ดและแปรรูป', subs: { misc: 'เบ็ดเตล็ด' } },
};

const DEFAULT_MENU_CATEGORIES = [
  { type: 'single_dish', label: 'อาหารจานเดียว' },
  { type: 'main_dish', label: 'กับข้าว / จานหลัก' },
  { type: 'side_dish', label: 'เครื่องเคียง / ของทานเล่น' },
  { type: 'soup_curry', label: 'ต้ม / แกง' },
  { type: 'salad_spicy', label: 'ยำ / สลัด' },
  { type: 'drink', label: 'เครื่องดื่ม' },
  { type: 'dessert', label: 'ของหวาน / ผลไม้' },
  { type: 'converted', label: 'แปลงจากวัตถุดิบ' },
];

// ==========================================
// Helper Functions
// ==========================================
const shortId = () => crypto.randomUUID().replace(/-/g, '').slice(0, 8);
const escapeRegex = (str) => String(str || '').replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
const cleanIdParam = (raw) => String(raw || '').replace(/\.json$/i, '').trim();

const formatNowDateTime = () => {
  const d = new Date();
  const pad = (n) => String(n).padStart(2, '0');
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())} ${pad(d.getHours())}:${pad(d.getMinutes())}`;
};

const toFloat = (val, defaultVal = 0.0) => {
  if (val === null || val === undefined || val === '') return defaultVal;
  const num = parseFloat(String(val).replace(/,/g, '').trim());
  return Number.isNaN(num) ? defaultVal : num;
};

const getDb = () => {
  if (!mongoose.connection || mongoose.connection.readyState !== 1 || !mongoose.connection.db) {
    throw new Error('ยังไม่ได้เชื่อมต่อ MongoDB');
  }
  return mongoose.connection.db;
};

const getSubmissionOwnerId = (submission) => {
  const rawId = submission?.user_id || submission?.submitted_by;
  const userId = String(rawId || '').trim();
  return userId && userId !== 'app_user' ? userId : null;
};

const createSubmissionNotification = async (submission, type, title, message) => {
  const userId = getSubmissionOwnerId(submission);
  if (!userId) return;

  try {
    const now = new Date();
    await new Notification({
      user_id: userId,
      type,
      title,
      message,
      isRead: false,
      submission_id: String(submission._id),
      item_name: submission.name || '',
      createdAt: now,
    }).save();
  } catch (error) {
    // Notification failure should not roll back a completed review action.
    console.error('ไม่สามารถสร้างการแจ้งเตือนคำร้องได้:', error);
  }
};

const getUsersCollection = async () => {
  const db = getDb();
  const cols = await db.listCollections().toArray();
  const names = cols.map((c) => c.name);
  if (names.includes(USERS_COLLECTION)) return db.collection(USERS_COLLECTION);
  if (names.includes('users')) return db.collection('users');
  return db.collection(USERS_COLLECTION);
};

const pickField = (row, candidates, defaultVal = '') => {
  const lowerMap = {};
  Object.entries(row || {}).forEach(([k, v]) => {
    if (k !== null && k !== undefined) lowerMap[String(k).trim().toLowerCase()] = v;
  });
  for (const cand of candidates) {
    if (cand in lowerMap && lowerMap[cand] !== null && lowerMap[cand] !== undefined && lowerMap[cand] !== '') {
      return lowerMap[cand];
    }
  }
  return defaultVal;
};

const mapIngredientCategory = (itemName) => {
  const nameStr = String(itemName || '').toLowerCase();
  const has = (arr) => arr.some((k) => nameStr.includes(k));

  if (has(['น้ำปลา', 'ปลาร้า', 'กะปิ', 'ซอส', 'ซีอิ๊ว', 'เต้าเจี้ยว', 'ผงชูรส', 'ผงรสดี', 'พริกแกง', 'เครื่องแกง', 'เกลือ', 'ผงปรุงรส'])) {
    return ['condiments_group', 'เครื่องปรุงรสและซอส', 'seasonings_sauces', 'เครื่องปรุงรส ซอส และพริกแกง'];
  }
  if (has(['เครื่องดื่ม', 'ชา', 'กาแฟ', 'โกโก้', 'น้ำผลไม้', 'เบียร์', 'เหล้า', 'น้ำนม', 'น้ำอัดลม'])) {
    return ['beverages_group', 'เครื่องดื่ม', 'drinks', 'เครื่องดื่มสำเร็จและชง'];
  }
  if (has(['น้ำมัน', 'กะทิ', 'เนย', 'มาการีน', 'มันหมู', 'มันเนื้อ', 'ครีมเทียม'])) {
    return ['fats_group', 'ไขมันและน้ำมัน', 'oils_fats', 'น้ำมันพืชและไขมันสัตว์'];
  }
  if (has(['น้ำตาล', 'น้ำผึ้ง', 'ไซรัป', 'คาราเมล', 'น้ำเชื่อม'])) {
    return ['carbs_group', 'คาร์โบไฮเดรตและแป้ง', 'sugars', 'น้ำตาลและสารให้ความหวาน'];
  }
  if (has(['นม', 'ชีส', 'โยเกิร์ต', 'เนยแข็ง'])) {
    return ['dairy_group', 'นมและผลิตภัณฑ์นม', 'dairy', 'นมและผลิตภัณฑ์นม'];
  }
  if (has(['ไข่', 'ไข่ไก่', 'ไข่เป็ด', 'ไข่นกกระทา', 'ไข่เค็ม'])) {
    return ['protein_group', 'เนื้อสัตว์และโปรตีน', 'eggs', 'ไข่'];
  }
  if (has(['ถั่ว', 'งา', 'อัลมอนด์', 'มะม่วงหิมพานต์', 'พิสตาชิโอ', 'เกาลัด', 'เต้าหู้'])) {
    return ['protein_group', 'เนื้อสัตว์และโปรตีน', 'nuts_seeds_plantprotein', 'ถั่ว เมล็ดพืช และโปรตีนพืช'];
  }
  if (has(['ปลา', 'กุ้ง', 'ปู', 'หอย', 'หมึก', 'กั้ง', 'เคย'])) {
    return ['protein_group', 'เนื้อสัตว์และโปรตีน', 'seafood', 'อาหารทะเลและสัตว์น้ำ'];
  }
  if (has(['เนื้อ', 'หมู', 'ไก่', 'เป็ด', 'วัว', 'ตับ', 'ไส้กรอก', 'กุนเชียง'])) {
    return ['protein_group', 'เนื้อสัตว์และโปรตีน', 'meat_poultry', 'เนื้อสัตว์ปีกและสัตว์บก'];
  }
  if (has(['ข้าว', 'แป้ง', 'เส้น', 'มันฝรั่ง', 'เผือก', 'บะหมี่', 'ขนมปัง', 'วุ้นเส้น'])) {
    return ['carbs_group', 'คาร์โบไฮเดรตและแป้ง', 'grains_flour', 'ธัญพืช ข้าว และแป้ง'];
  }
  if (has(['ผัก', 'เห็ด', 'สาหร่าย', 'พริก', 'กระเทียม', 'หอมแดง', 'ขิง', 'ข่า', 'ตะไคร้', 'ใบกะเพรา', 'ผักชี'])) {
    return ['vegetables_group', 'ผัก สมุนไพร และเห็ด', 'vegetables', 'ผักสดและสมุนไพร'];
  }
  if (has(['ผลไม้', 'ส้ม', 'กล้วย', 'มะม่วง', 'ทุเรียน', 'สับปะรด', 'มะละกอ', 'ฝรั่ง', 'แตงโม'])) {
    return ['fruits_group', 'ผลไม้', 'fruits', 'ผลไม้สดและอบแห้ง'];
  }
  return ['others_group', 'เบ็ดเตล็ดและแปรรูป', 'misc', 'เบ็ดเตล็ด'];
};

const checkDuplicateInDb = async (name) => {
  const cleanQ = String(name || '').trim();
  if (!cleanQ) return { match_level: 'new', matches: [] };

  const db = getDb();
  const exactRegex = new RegExp(`^${escapeRegex(cleanQ)}$`, 'i');
  const partialRegex = new RegExp(escapeRegex(cleanQ), 'i');

  const [exactFoods, exactIngs] = await Promise.all([
    db.collection(FOODS_COLLECTION).find({ is_excluded: { $ne: true }, name: exactRegex }).limit(3).toArray(),
    db.collection(INGREDIENTS_COLLECTION).find({ is_excluded: { $ne: true }, name: exactRegex }).limit(3).toArray(),
  ]);

  const exactMatches = [
    ...exactFoods.map((d) => ({ type: 'เมนูอาหาร', id: d._id, name: d.name })),
    ...exactIngs.map((d) => ({ type: 'วัตถุดิบ', id: d._id, name: d.name })),
  ];
  if (exactMatches.length) return { match_level: 'exact', matches: exactMatches };

  if (cleanQ.length >= 2) {
    const [partFoods, partIngs] = await Promise.all([
      db.collection(FOODS_COLLECTION).find({ is_excluded: { $ne: true }, name: partialRegex }).limit(3).toArray(),
      db.collection(INGREDIENTS_COLLECTION).find({ is_excluded: { $ne: true }, name: partialRegex }).limit(3).toArray(),
    ]);
    const partialMatches = [
      ...partFoods.map((d) => ({ type: 'เมนูอาหาร', id: d._id, name: d.name })),
      ...partIngs.map((d) => ({ type: 'วัตถุดิบ', id: d._id, name: d.name })),
    ];
    if (partialMatches.length) return { match_level: 'partial', matches: partialMatches };
  }

  return { match_level: 'new', matches: [] };
};

// ==========================================
// อัปโหลดรูปภาพขึ้น Server (/uploads/foods/...)
// ==========================================
exports.uploadFoodImage = (req, res) => {
  if (!req.file) {
    return res.status(400).json({ detail: 'ไม่พบไฟล์รูปภาพที่อัปโหลด' });
  }
  const relativeUrl = `/uploads/foods/${req.file.filename}`;
  const fullUrl = `${req.protocol}://${req.get('host')}${relativeUrl}`;
  return res.json({
    status: 'success',
    filename: req.file.filename,
    url: fullUrl,
    relative_url: relativeUrl,
  });
};

// ==========================================
// 2. ข้อเสนอจากผู้ใช้ (MongoDB: UserSubmissions)
// ==========================================
exports.receiveUserSubmission = async (req, res) => {
  try {
    const db = getDb();
    const {
      item_type = 'menu',
      name = '',
      name_en = '',
      category_type = '',
      category_type_label = '',
      category_group = '',
      category_group_label = '',
      sub_category = '',
      sub_category_label = '',
      serving_base,
      kcal = 0,
      protein_g = 0,
      carb_g = 0,
      fat_g = 0,
      fiber_g = 0,
      sodium_mg = 0,
      ingredients,
      ingredients_text = '',
      images = [],
      allergens_summary,
      allergens,
      keywords,
      description = '',
      submitted_by = 'app_user',
    } = req.body;

    const cleanName = String(name).trim();
    if (!cleanName) return res.status(400).json({ detail: 'กรุณาระบุชื่อเมนูหรือวัตถุดิบ' });

    const ingredientValues = Array.isArray(ingredients)
      ? ingredients
      : ingredients === undefined && typeof ingredients_text === 'string'
        ? ingredients_text.split(',')
        : [];
    const allergenValues = Array.isArray(allergens_summary)
      ? allergens_summary
      : Array.isArray(allergens)
        ? allergens
        : [];
    const keywordValues = Array.isArray(keywords)
      ? keywords
      : typeof keywords === 'string'
        ? keywords.split(',')
        : [];
    const servingBase = serving_base && typeof serving_base === 'object'
      ? {
          qty: toFloat(serving_base.qty),
          unit: String(serving_base.unit || '').trim(),
        }
      : { qty: 100, unit: 'g' };

    const subId = `sub_${shortId()}`;
    const doc = {
      _id: subId,
      item_type: ['menu', 'ingredient'].includes(item_type) ? item_type : 'menu',
      name: cleanName,
      name_en: String(name_en || '').trim(),
      category_type: String(category_type || '').trim(),
      category_type_label: String(category_type_label || '').trim(),
      category_group: String(category_group || '').trim(),
      category_group_label: String(category_group_label || '').trim(),
      sub_category: String(sub_category || '').trim(),
      sub_category_label: String(sub_category_label || '').trim(),
      description: String(description || '').trim(),
      serving_base: servingBase,
      nutrition_per_100g: {
        kcal: toFloat(kcal),
        protein_g: toFloat(protein_g),
        carb_g: toFloat(carb_g),
        fat_g: toFloat(fat_g),
        fiber_g: toFloat(fiber_g),
        sodium_mg: toFloat(sodium_mg),
      },
      ingredients: ingredientValues.map((x) => String(x).trim()).filter(Boolean),
      images: (Array.isArray(images) ? images : []).map((x) => String(x).trim()).filter(Boolean),
      allergens_summary: allergenValues,
      allergens: allergenValues,
      keywords: keywordValues.map((x) => String(x).trim()).filter(Boolean),
      submitted_by: req.user?.user_id || String(req.user?._id || '') || submitted_by || 'app_user',
      submitted_at: new Date().toISOString(),
      status: 'pending',
      reviewed_at: null,
    };

    await db.collection(SUBMISSIONS_COLLECTION).insertOne(doc);
    return res.json({
      status: 'received',
      filename: subId,
      id: subId,
      duplicate_check: await checkDuplicateInDb(cleanName),
    });
  } catch (err) {
    return res.status(500).json({ detail: err.message });
  }
};

exports.listUserSubmissions = async (req, res) => {
  try {
    const db = getDb();
    const docs = await db.collection(SUBMISSIONS_COLLECTION)
      .find({ status: { $nin: ['approved', 'rejected'] } })
      .sort({ submitted_at: -1 })
      .toArray();
    const result = await Promise.all(
      docs.map(async (doc) => ({
        ...doc,
        filename: doc._id,
        duplicate_check: await checkDuplicateInDb(doc.name || ''),
      }))
    );
    return res.json(result);
  } catch (err) {
    return res.status(500).json({ detail: err.message });
  }
};

exports.approveUserSubmission = async (req, res) => {
  try {
    const db = getDb();
    const { filename, target_type, auto_curate = false } = req.body;
    const subId = cleanIdParam(filename);

    const subDoc = await db.collection(SUBMISSIONS_COLLECTION).findOne({ _id: subId });
    if (!subDoc) return res.status(404).json({ detail: 'ไม่พบรายการคำร้องนี้' });

    const targetType = target_type || subDoc.item_type || 'menu';
    const now = new Date();
    const name = String(subDoc.name || '').trim();
    let newId;

    if (targetType === 'menu') {
      newId = `f_usr_${shortId()}`;
      const imgs = subDoc.images || [];
      const ings = (subDoc.ingredients || []).filter(Boolean).map((x) => ({
        ingredient_id: null,
        name_snap: x,
        weight_g: 0,
        qty: 0,
        unit: '',
      }));

      const doc = {
        _id: newId,
        name,
        name_en: subDoc.name_en || '',
        category: subDoc.category_type || 'ทั่วไป',
        category_type: subDoc.category_type || 'single_dish',
        category_type_label: subDoc.category_type || 'อาหารจานเดียว',
        image: imgs[0] || '',
        images: imgs,
        ingredients: ings,
        allergens: [],
        allergens_summary: [],
        nutrition_per_portion: subDoc.nutrition_per_100g || { kcal: 0, protein_g: 0, carb_g: 0, fat_g: 0, fiber_g: 0, sodium_mg: 0 },
        source: 'user_submission',
        submitted_by: subDoc.submitted_by || 'app_user',
        is_new_item: !auto_curate,
        is_excluded: false,
        created_at: now,
        updated_at: now,
      };
      await db.collection(FOODS_COLLECTION).insertOne(doc);
    } else {
      newId = `i_usr_${shortId()}`;
      const [catGroup, catLabel, subCat, subLabel] = mapIngredientCategory(name);
      const doc = {
        _id: newId,
        name,
        name_en: subDoc.name_en || '',
        source: 'user_submission',
        submitted_by: subDoc.submitted_by || 'app_user',
        category_group: catGroup,
        category_group_label: catLabel,
        sub_category: subCat,
        sub_category_label: subLabel,
        serving_base: { qty: 100, unit: 'g' },
        nutrition_per_100g: subDoc.nutrition_per_100g || { kcal: 0, protein_g: 0, carb_g: 0, fat_g: 0 },
        allergens_hierarchy: {},
        keywords: [...new Set([name, ...name.split(/\s+/).filter(Boolean)])].sort(),
        is_active: true,
        is_curated: Boolean(auto_curate),
        is_new_item: !auto_curate,
        is_excluded: false,
        created_at: now,
        updated_at: now,
      };
      await db.collection(INGREDIENTS_COLLECTION).insertOne(doc);
    }

    await db.collection(SUBMISSIONS_COLLECTION).updateOne(
      { _id: subId },
      { $set: { status: 'approved', reviewed_at: now } }
    );
    await createSubmissionNotification(
      subDoc,
      'submission_approved',
      'คำร้องได้รับการอนุมัติ',
      `คำร้องของคุณได้รับการอนุมัติและเพิ่มลงในระบบแล้ว: ${name}`
    );
    return res.json({ status: 'approved', target_type: targetType, new_filename: newId, new_id: newId, name });
  } catch (err) {
    return res.status(500).json({ detail: err.message });
  }
};

exports.rejectUserSubmissionWithReason = async (req, res) => {
  try {
    const db = getDb();
    const subId = cleanIdParam(req.body?.id || req.body?.filename);
    const reason = String(req.body?.reason || '').trim();

    if (!subId) return res.status(400).json({ detail: 'กรุณาระบุ id หรือ filename ของคำร้อง' });
    if (!reason) return res.status(400).json({ detail: 'กรุณาระบุเหตุผลในการปฏิเสธ' });

    const subDoc = await db.collection(SUBMISSIONS_COLLECTION).findOne({ _id: subId });
    if (!subDoc) return res.status(404).json({ detail: 'ไม่พบรายการคำร้องนี้' });

    const reviewedAt = new Date();
    await db.collection(SUBMISSIONS_COLLECTION).updateOne(
      { _id: subId },
      { $set: { status: 'rejected', reject_reason: reason, reviewed_at: reviewedAt } }
    );

    await createSubmissionNotification(
      subDoc,
      'submission_rejected',
      'คำร้องถูกปฏิเสธ',
      `คำร้อง "${subDoc.name || ''}" ถูกปฏิเสธ: ${reason}`
    );

    return res.json({
      status: 'rejected',
      submission_id: subId,
      reject_reason: reason,
      reviewed_at: reviewedAt,
    });
  } catch (err) {
    return res.status(500).json({ detail: err.message });
  }
};

exports.rejectUserSubmission = async (req, res) => {
  try {
    const db = getDb();
    const subId = cleanIdParam(req.params.filename);
    const delRes = await db.collection(SUBMISSIONS_COLLECTION).deleteOne({ _id: subId });
    if (!delRes.deletedCount) return res.status(404).json({ detail: 'ไม่พบรายการคำร้องนี้' });
    return res.json({ status: 'rejected' });
  } catch (err) {
    return res.status(500).json({ detail: err.message });
  }
};

exports.getSubmissionMessages = async (req, res) => {
  try {
    const db = getDb();
    const submissionId = cleanIdParam(req.params.id);
    const submission = await db.collection(SUBMISSIONS_COLLECTION).findOne({ _id: submissionId });
    const isAdmin = req.user?.role === 'admin';

    if (!submission && !isAdmin) {
      return res.status(404).json({ detail: 'ไม่พบรายการคำร้องนี้' });
    }
    if (submission && !isAdmin && getSubmissionOwnerId(submission) !== String(req.user?.user_id || '')) {
      return res.status(403).json({ detail: 'ไม่มีสิทธิ์อ่านข้อความของคำร้องนี้' });
    }

    const messages = await db.collection(SUPPORT_MESSAGES_COLLECTION)
      .find({ submission_id: submissionId })
      .sort({ created_at: 1 })
      .toArray();

    return res.json({
      submission: submission ? {
        submission_id: submissionId,
        name: submission.name || '',
        status: submission.status || 'pending',
        reject_reason: submission.reject_reason || '',
        item_type: submission.item_type || 'menu',
      } : null,
      messages,
    });
  } catch (err) {
    return res.status(500).json({ detail: err.message });
  }
};

exports.createSubmissionMessage = async (req, res) => {
  try {
    const db = getDb();
    const submissionId = cleanIdParam(req.params.id);
    const text = String(req.body?.text || '').trim();
    const senderRole = String(req.body?.sender_role || '').trim();
    const authenticatedId = String(req.user?.user_id || req.user?._id || '').trim();
    const authenticatedRole = req.user?.role === 'admin' ? 'admin' : 'user';

    if (!text) return res.status(400).json({ detail: 'กรุณาระบุข้อความ' });
    if (!['user', 'admin'].includes(senderRole)) {
      return res.status(400).json({ detail: 'sender_role ต้องเป็น user หรือ admin' });
    }
    if (senderRole !== authenticatedRole) {
      return res.status(403).json({ detail: 'ไม่มีสิทธิ์ส่งข้อความในฐานะนี้' });
    }

    const submission = await db.collection(SUBMISSIONS_COLLECTION).findOne({ _id: submissionId });
    if (!submission) return res.status(404).json({ detail: 'ไม่พบรายการคำร้องนี้' });
    if (senderRole === 'user' && getSubmissionOwnerId(submission) !== String(req.user?.user_id || '')) {
      return res.status(403).json({ detail: 'ไม่มีสิทธิ์ส่งข้อความในคำร้องนี้' });
    }

    const requestedSenderId = String(req.body?.sender_id || '').trim();
    if (requestedSenderId && requestedSenderId !== authenticatedId) {
      return res.status(403).json({ detail: 'sender_id ไม่ตรงกับผู้ใช้ที่เข้าสู่ระบบ' });
    }

    const message = {
      submission_id: submissionId,
      sender_role: senderRole,
      sender_id: authenticatedId,
      text,
      created_at: new Date(),
    };
    const result = await db.collection(SUPPORT_MESSAGES_COLLECTION).insertOne(message);

    return res.status(201).json({ message: { ...message, _id: result.insertedId } });
  } catch (err) {
    return res.status(500).json({ detail: err.message });
  }
};

// ==========================================
// 3. นำเข้าและแปลงไฟล์ (Preview -> Commit ลง MongoDB)
// ==========================================
const parseCsvText = (text) => {
  const rows = [];
  let row = [], field = '', inQuotes = false;
  for (let i = 0; i < text.length; i++) {
    const ch = text[i], next = text[i + 1];
    if (inQuotes) {
      if (ch === '"' && next === '"') { field += '"'; i++; }
      else if (ch === '"') inQuotes = false;
      else field += ch;
    } else if (ch === '"') inQuotes = true;
    else if (ch === ',') { row.push(field); field = ''; }
    else if (ch === '\r' && next === '\n') { row.push(field); rows.push(row); row = []; field = ''; i++; }
    else if (ch === '\n' || ch === '\r') { row.push(field); rows.push(row); row = []; field = ''; }
    else field += ch;
  }
  if (field.length > 0 || row.length > 0) { row.push(field); rows.push(row); }
  if (rows.length < 2) return [];
  const headers = rows[0].map((h, idx) => (h && h.trim() ? h.trim() : `col_${idx}`));
  return rows.slice(1).filter((line) => line.some((v) => v && String(v).trim())).map((line) => {
    const obj = {};
    headers.forEach((h, idx) => { obj[h] = line[idx] !== undefined ? line[idx] : ''; });
    return obj;
  });
};

const parseUploadedRecords = (filename, buffer) => {
  const ext = path.extname(String(filename || '').toLowerCase());
  const stripBom = (s) => s.replace(/^\uFEFF/, '');
  if (ext === '.json') {
    const data = JSON.parse(stripBom(buffer.toString('utf-8')).trim());
    if (Array.isArray(data)) return data.map((it) => (typeof it === 'object' ? it : { name: String(it) }));
    if (data && typeof data === 'object') {
      for (const k of ['items', 'data', 'records', 'foods', 'ingredients']) {
        if (Array.isArray(data[k])) return data[k];
      }
      return [data];
    }
    return [];
  }
  if (ext === '.csv') return parseCsvText(stripBom(buffer.toString('utf-8')));
  if (ext === '.txt') {
    return stripBom(buffer.toString('utf-8')).split(/\r?\n/).map((l) => l.trim()).filter(Boolean).map((ln) => {
      if (ln.includes('\t')) {
        const p = ln.split('\t').map((x) => x.trim());
        return { name: p[0] || '', name_en: p[1] || '', kcal: p[2] || 0, protein_g: p[3] || 0, carb_g: p[4] || 0, fat_g: p[5] || 0 };
      }
      if (ln.includes(',')) {
        const p = ln.split(',').map((x) => x.trim());
        return { name: p[0], name_en: p[1] || '', kcal: p[2] || 0 };
      }
      return { name: ln };
    });
  }
  if (ext === '.xlsx' || ext === '.xls') {
    const XLSX = require('xlsx');
    const wb = XLSX.read(buffer, { type: 'buffer' });
    return XLSX.utils.sheet_to_json(wb.Sheets[wb.SheetNames[0]], { defval: '' });
  }
  const err = new Error(`ไม่รองรับนามสกุลไฟล์ ${ext}`);
  err.status = 400;
  throw err;
};

exports.previewImportFile = async (req, res) => {
  try {
    if (!req.file || !req.file.buffer?.length) return res.status(400).json({ detail: 'ไฟล์ว่างเปล่า' });
    const targetType = req.body.target_type || 'menu';
    const importMode = req.body.import_mode || 'batch';

    let rawRecords = parseUploadedRecords(req.file.originalname || 'upload.txt', req.file.buffer);
    if (!rawRecords.length) return res.status(400).json({ detail: 'ไม่พบข้อมูลในไฟล์' });
    if (importMode === 'single') rawRecords = rawRecords.slice(0, 1);

    const normalizedItems = await Promise.all(
      rawRecords.map(async (row, idx) => {
        const name = String(pickField(row, ['name', 'ชื่อ', 'ชื่อเมนู', 'ชื่อวัตถุดิบ', 'food_name', 'ingredient_name'], '')).trim();
        const name_en = String(pickField(row, ['name_en', 'en', 'english', 'ชื่ออังกฤษ'], '')).trim();
        const nutObj = row.nutrition_per_portion || row.nutrition_per_100g || {};
        const kcal = toFloat(pickField(row, ['kcal', 'calories', 'พลังงาน', 'แคลอรี่'], nutObj.kcal || 0));
        const protein = toFloat(pickField(row, ['protein_g', 'protein', 'โปรตีน'], nutObj.protein_g || 0));
        const carb = toFloat(pickField(row, ['carb_g', 'carb', 'carbohydrate', 'คาร์โบไฮเดรต'], nutObj.carb_g || 0));
        const fat = toFloat(pickField(row, ['fat_g', 'fat', 'ไขมัน'], nutObj.fat_g || 0));

        const isValid = name.length > 0;
        const duplicate_check = isValid ? await checkDuplicateInDb(name) : { match_level: 'new', matches: [] };

        if (targetType === 'menu') {
          const rawCat = String(pickField(row, ['category_type', 'category', 'หมวดหมู่'], '')).trim();
          const matchedCat = DEFAULT_MENU_CATEGORIES.find((c) => c.type === rawCat || c.label === rawCat) || DEFAULT_MENU_CATEGORIES[0];
          const rawIngs = pickField(row, ['ingredients', 'วัตถุดิบ'], []);
          const ingredients = typeof rawIngs === 'string'
            ? rawIngs.split(',').map((x) => x.trim()).filter(Boolean)
            : Array.isArray(rawIngs) ? rawIngs.map((x) => (typeof x === 'string' ? x.trim() : x?.name_snap || x?.name || '')).filter(Boolean) : [];
          const rawImgs = pickField(row, ['images', 'image', 'img', 'รูปภาพ'], []);
          const images = typeof rawImgs === 'string'
            ? rawImgs.split(',').map((x) => x.trim()).filter(Boolean)
            : Array.isArray(rawImgs) ? rawImgs.filter(Boolean) : [];

          return {
            row_no: idx + 1,
            is_valid: isValid,
            warning: isValid ? '' : 'ไม่พบชื่อรายการ',
            duplicate_check,
            name,
            name_en,
            category_type: matchedCat.type,
            category_type_label: matchedCat.label,
            ingredients,
            images,
            nutrition_per_100g: { kcal, protein_g: protein, carb_g: carb, fat_g: fat },
          };
        }

        const [catGroup, catLabel, subCat, subLabel] = mapIngredientCategory(name);
        return {
          row_no: idx + 1,
          is_valid: isValid,
          warning: isValid ? '' : 'ไม่พบชื่อรายการ',
          duplicate_check,
          name,
          name_en,
          category_group: catGroup,
          category_group_label: catLabel,
          sub_category: subCat,
          sub_category_label: subLabel,
          kcal,
          protein_g: protein,
          carb_g: carb,
          fat_g: fat,
          keywords: name ? [...new Set([name, ...name.split(/\s+/).filter(Boolean)])] : [],
        };
      })
    );

    return res.json({ status: 'preview_ready', filename: req.file.originalname, target_type: targetType, total_parsed: normalizedItems.length, items: normalizedItems });
  } catch (err) {
    return res.status(err.status || 400).json({ detail: err.message });
  }
};

exports.commitImportItems = async (req, res) => {
  try {
    const db = getDb();
    const { target_type, items = [] } = req.body;
    if (!items.length) return res.status(400).json({ detail: 'ไม่มีรายการที่เลือกสำหรับนำเข้า' });

    const now = new Date();
    const created = [];

    for (const it of items) {
      const name = String(it.name || '').trim();
      if (!name) continue;

      if (target_type === 'menu') {
        const newId = `f_imp_${shortId()}`;
        const imgs = it.images || [];
        const ings = (it.ingredients || []).filter(Boolean).map((x) => ({
          ingredient_id: null,
          name_snap: x,
          weight_g: 0,
          qty: 0,
          unit: '',
        }));
        const nut = it.nutrition_per_100g || {};

        await db.collection(FOODS_COLLECTION).insertOne({
          _id: newId,
          name,
          name_en: String(it.name_en || '').trim(),
          category: it.category_type_label || 'ทั่วไป',
          category_type: it.category_type || 'single_dish',
          category_type_label: it.category_type_label || 'อาหารจานเดียว',
          image: imgs[0] || '',
          images: imgs,
          ingredients: ings,
          allergens: [],
          allergens_summary: [],
          nutrition_per_portion: {
            kcal: toFloat(nut.kcal),
            protein_g: toFloat(nut.protein_g),
            carb_g: toFloat(nut.carb_g),
            fat_g: toFloat(nut.fat_g),
            fiber_g: 0,
            sodium_mg: 0,
          },
          source: 'file_import',
          is_new_item: true,
          is_excluded: false,
          created_at: now,
          updated_at: now,
        });
        created.push({ filename: newId, id: newId, name });
      } else {
        const newId = `i_imp_${shortId()}`;
        const catGroup = it.category_group || 'others_group';
        const catObj = INGREDIENT_CATEGORIES[catGroup] || INGREDIENT_CATEGORIES.others_group;
        const subCat = it.sub_category || 'misc';

        await db.collection(INGREDIENTS_COLLECTION).insertOne({
          _id: newId,
          name,
          name_en: String(it.name_en || '').trim(),
          source: 'file_import',
          category_group: catGroup,
          category_group_label: catObj.label,
          sub_category: subCat,
          sub_category_label: catObj.subs[subCat] || 'เบ็ดเตล็ด',
          serving_base: { qty: 100, unit: 'g' },
          nutrition_per_100g: {
            kcal: toFloat(it.kcal),
            protein_g: toFloat(it.protein_g),
            carb_g: toFloat(it.carb_g),
            fat_g: toFloat(it.fat_g),
          },
          allergens_hierarchy: {},
          keywords: it.keywords || [name],
          is_active: true,
          is_curated: false,
          is_new_item: true,
          is_excluded: false,
          created_at: now,
          updated_at: now,
        });
        created.push({ filename: newId, id: newId, name });
      }
    }

    return res.json({ status: 'success', imported_count: created.length, created });
  } catch (err) {
    return res.status(500).json({ detail: err.message });
  }
};

// ==========================================
// 4. เมนูอาหาร (MongoDB: MasterFood)
// ==========================================
exports.getAllergenRules = (req, res) => res.json(MAJOR_ALLERGEN_RULES);

exports.getMenuCategories = async (req, res) => {
  try {
    const db = getDb();
    const docs = await db.collection(FOODS_COLLECTION).find({}, { projection: { category_type: 1, category_type_label: 1, category: 1 } }).toArray();
    const catMap = new Map(DEFAULT_MENU_CATEGORIES.map((c) => [c.type, c.label]));

    docs.forEach((d) => {
      if (d.category_type && !catMap.has(d.category_type)) {
        catMap.set(d.category_type, d.category_type_label || d.category || d.category_type);
      }
    });

    return res.json(Array.from(catMap.entries()).map(([type, label]) => ({ type, label })));
  } catch (err) {
    return res.json(DEFAULT_MENU_CATEGORIES);
  }
};

exports.listMenus = async (req, res) => {
  try {
    const db = getDb();
    const docs = await db.collection(FOODS_COLLECTION).find({}).sort({ updated_at: -1, _id: 1 }).toArray();

    const result = docs.map((doc, idx) => {
      const ings = doc.ingredients || [];
      const ingCount = ings.length;
      const images = Array.isArray(doc.images) && doc.images.length > 0
        ? doc.images
        : doc.image ? [doc.image] : [];
      const hasImg = images.length > 0;
      const isExcluded = Boolean(doc.is_excluded);
      const idStr = String(doc._id);

      return {
        filename: idStr,
        id: idStr,
        name: doc.name || idStr,
        name_en: doc.name_en || '',
        category_type: doc.category_type || 'single_dish',
        category_type_label: doc.category_type_label || doc.category || 'อาหารจานเดียว',
        has_image: hasImg,
        thumbnail: images[0] || '',
        ing_count: ingCount,
        allergens_count: (doc.allergens_summary || []).length,
        allergens_summary: doc.allergens_summary || [],
        is_complete: hasImg && ingCount > 0 && !isExcluded,
        is_new_item: Boolean(doc.is_new_item),
        source: doc.source || 'MasterFood',
        is_excluded: isExcluded,
        created_at: doc.created_at || '',
        order_idx: idx,
      };
    });

    return res.json(result);
  } catch (err) {
    return res.status(500).json({ detail: err.message });
  }
};

exports.getMenuDetail = async (req, res) => {
  try {
    const db = getDb();
    const id = cleanIdParam(req.params.filename);
    const doc = await db.collection(FOODS_COLLECTION).findOne({ _id: id });
    if (!doc) return res.status(404).json({ detail: 'ไม่พบเมนูอาหารนี้ในฐานข้อมูล' });

    const images = Array.isArray(doc.images) && doc.images.length > 0
      ? doc.images
      : doc.image ? [doc.image] : [];

    const ingredients = (doc.ingredients || []).map((ing) => ({
      ingredient_id: ing.ingredient_id || null,
      name: ing.name_snap || ing.name || '',
      weight_g: ing.weight_g || 0,
      qty: ing.qty || 0,
      unit: ing.unit || '',
    }));

    return res.json({
      ...doc,
      filename: String(doc._id),
      images,
      ingredients,
      nutrition_per_100g: doc.nutrition_per_portion || { kcal: 0, protein_g: 0, carb_g: 0, fat_g: 0 },
    });
  } catch (err) {
    return res.status(500).json({ detail: err.message });
  }
};

exports.createMenu = async (req, res) => {
  try {
    const db = getDb();
    const { name = '', name_en = '', category_type = 'single_dish', category_type_label = 'อาหารจานเดียว' } = req.body;
    const cleanName = String(name).trim();
    if (!cleanName) return res.status(400).json({ detail: 'กรุณาระบุชื่อเมนู' });

    const now = new Date();
    const newId = `f_manual_${shortId()}`;

    await db.collection(FOODS_COLLECTION).insertOne({
      _id: newId,
      name: cleanName,
      name_en: String(name_en || '').trim(),
      category: category_type_label,
      category_type,
      category_type_label,
      image: '',
      images: [],
      ingredients: [],
      allergens: [],
      allergens_summary: [],
      nutrition_per_portion: { kcal: 0, protein_g: 0, carb_g: 0, fat_g: 0, fiber_g: 0, sodium_mg: 0 },
      source: 'manual_admin',
      is_new_item: true,
      is_excluded: false,
      created_at: now,
      updated_at: now,
    });

    return res.json({ status: 'success', filename: newId, id: newId });
  } catch (err) {
    return res.status(500).json({ detail: err.message });
  }
};

exports.saveMenu = async (req, res) => {
  try {
    const db = getDb();
    const { filename, name, name_en, category_type, category_type_label, images = [], ingredients = [], allergens = [] } = req.body;
    const id = cleanIdParam(filename);

    const existing = await db.collection(FOODS_COLLECTION).findOne({ _id: id });
    if (!existing) return res.status(404).json({ detail: 'ไม่พบข้อมูลเมนูในฐานข้อมูล' });

    const cleanIngNames = ingredients.map((x) => (typeof x === 'string' ? x.trim() : String(x?.name || '').trim())).filter(Boolean);
    const ingDocs = cleanIngNames.length
      ? await db.collection(INGREDIENTS_COLLECTION).find({ name: { $in: cleanIngNames } }).toArray()
      : [];
    const ingMap = new Map(ingDocs.map((d) => [d.name, String(d._id)]));

    const formattedIngredients = cleanIngNames.map((ingName) => ({
      ingredient_id: ingMap.get(ingName) || null,
      name_snap: ingName,
      weight_g: 0,
      qty: 0,
      unit: '',
    }));

    const validImages = (images || []).map((u) => String(u).trim()).filter(Boolean);

    await db.collection(FOODS_COLLECTION).updateOne(
      { _id: id },
      {
        $set: {
          name: String(name || existing.name).trim(),
          name_en: name_en !== undefined && name_en !== null ? String(name_en).trim() : existing.name_en || '',
          category: category_type_label || existing.category || '',
          category_type: category_type || existing.category_type || 'single_dish',
          category_type_label: category_type_label || existing.category_type_label || 'อาหารจานเดียว',
          image: validImages[0] || '',
          images: validImages,
          ingredients: formattedIngredients,
          allergens: allergens,
          allergens_summary: allergens,
          is_new_item: false,
          is_excluded: false,
          updated_at: new Date(),
        },
      }
    );

    return res.json({ status: 'success', message: `บันทึกเมนู ${name} ลง MongoDB สำเร็จ` });
  } catch (err) {
    return res.status(500).json({ detail: err.message });
  }
};

exports.toggleExcludeMenu = async (req, res) => {
  try {
    const db = getDb();
    const { filename, exclude = true } = req.body;
    const id = cleanIdParam(filename);

    const upd = await db.collection(FOODS_COLLECTION).updateOne(
      { _id: id },
      {
        $set: {
          is_excluded: Boolean(exclude),
          ...(exclude ? { is_new_item: false } : {}),
          updated_at: new Date(),
        },
      }
    );
    if (!upd.matchedCount) return res.status(404).json({ detail: 'ไม่พบเมนูอาหารนี้' });
    return res.json({ status: 'success' });
  } catch (err) {
    return res.status(500).json({ detail: err.message });
  }
};

exports.deleteMenuPermanent = async (req, res) => {
  try {
    const db = getDb();
    const id = cleanIdParam(req.params.id);
    const del = await db.collection(FOODS_COLLECTION).deleteOne({ _id: id });
    if (!del.deletedCount) return res.status(404).json({ detail: 'ไม่พบเมนูอาหารนี้' });
    return res.json({ status: 'success', deleted_id: id });
  } catch (err) {
    return res.status(500).json({ detail: err.message });
  }
};

exports.convertToIngredient = async (req, res) => {
  try {
    const db = getDb();
    const id = cleanIdParam(req.body.filename);
    const foodDoc = await db.collection(FOODS_COLLECTION).findOne({ _id: id });
    if (!foodDoc) return res.status(404).json({ detail: 'ไม่พบเมนูต้นทาง' });

    const ingId = id.startsWith('f_') ? id.replace(/^f_/, 'i_') : `i_${id}`;
    const itemName = foodDoc.name || '';
    const [catGroup, catLabel, subCat, subLabel] = mapIngredientCategory(itemName);
    const nut = foodDoc.nutrition_per_portion || {};

    await db.collection(INGREDIENTS_COLLECTION).updateOne(
      { _id: ingId },
      {
        $set: {
          name: itemName,
          name_en: foodDoc.name_en || '',
          source: foodDoc.source || 'converted_from_food',
          category_group: catGroup,
          category_group_label: catLabel,
          sub_category: subCat,
          sub_category_label: subLabel,
          serving_base: { qty: 100, unit: 'g' },
          nutrition_per_100g: {
            kcal: nut.kcal || 0,
            protein_g: nut.protein_g || 0,
            carb_g: nut.carb_g || 0,
            fat_g: nut.fat_g || 0,
          },
          keywords: [...new Set([itemName, ...itemName.split(/\s+/).filter(Boolean)])].sort(),
          is_active: true,
          is_curated: false,
          is_new_item: true,
          is_excluded: false,
          updated_at: new Date(),
        },
        $setOnInsert: { created_at: new Date() },
      },
      { upsert: true }
    );

    await db.collection(FOODS_COLLECTION).deleteOne({ _id: id });
    return res.json({ status: 'success', new_filename: ingId, new_id: ingId, name: itemName });
  } catch (err) {
    return res.status(500).json({ detail: err.message });
  }
};

// ==========================================
// 5. วัตถุดิบ (MongoDB: Ingredients)
// ==========================================
exports.getIngredientCategories = (req, res) => res.json(INGREDIENT_CATEGORIES);

exports.lookupIngredients = async (req, res) => {
  try {
    const db = getDb();
    const docs = await db
      .collection(INGREDIENTS_COLLECTION)
      .find({ is_excluded: { $ne: true }, name: { $ne: '' } }, { projection: { _id: 1, name: 1, category_group_label: 1 } })
      .sort({ name: 1 })
      .toArray();

    return res.json(
      docs.map((d) => ({
        id: String(d._id),
        name: d.name,
        category: d.category_group_label || '',
      }))
    );
  } catch (err) {
    return res.status(500).json({ detail: err.message });
  }
};

exports.listIngredients = async (req, res) => {
  try {
    const db = getDb();
    const status = req.query.status || 'all';
    const docs = await db.collection(INGREDIENTS_COLLECTION).find({}).sort({ updated_at: -1, name: 1 }).toArray();

    const result = [];
    for (const doc of docs) {
      const isCurated = doc.is_curated !== undefined ? Boolean(doc.is_curated) : true;
      const isExcluded = Boolean(doc.is_excluded);
      const formatted = {
        ...doc,
        filename: String(doc._id),
        is_curated: isCurated,
        is_excluded: isExcluded,
      };

      if (
        status === 'all' ||
        (status === 'excluded' && isExcluded) ||
        (status === 'pending' && !isCurated && !isExcluded) ||
        (status === 'completed' && isCurated && !isExcluded)
      ) {
        result.push(formatted);
      }
    }

    return res.json(result);
  } catch (err) {
    return res.status(500).json({ detail: err.message });
  }
};

exports.createIngredient = async (req, res) => {
  try {
    const db = getDb();
    const { name = '', name_en = '', category_group = 'others_group', sub_category = 'misc', kcal = 0, protein_g = 0, carb_g = 0, fat_g = 0 } = req.body;
    const cleanName = String(name).trim();
    if (!cleanName) return res.status(400).json({ detail: 'กรุณาระบุชื่อวัตถุดิบ' });

    const now = new Date();
    const newId = `i_manual_${shortId()}`;
    const catObj = INGREDIENT_CATEGORIES[category_group] || INGREDIENT_CATEGORIES.others_group;
    const subLabel = catObj.subs[sub_category] || 'เบ็ดเตล็ด';

    await db.collection(INGREDIENTS_COLLECTION).insertOne({
      _id: newId,
      name: cleanName,
      name_en: String(name_en || '').trim(),
      source: 'manual_admin',
      category_group,
      category_group_label: catObj.label,
      sub_category,
      sub_category_label: subLabel,
      serving_base: { qty: 100, unit: 'g' },
      nutrition_per_100g: { kcal: toFloat(kcal), protein_g: toFloat(protein_g), carb_g: toFloat(carb_g), fat_g: toFloat(fat_g) },
      allergens_hierarchy: {},
      keywords: [...new Set([cleanName, ...cleanName.split(/\s+/).filter(Boolean)])].sort(),
      is_active: true,
      is_curated: false,
      is_new_item: true,
      is_excluded: false,
      created_at: now,
      updated_at: now,
    });

    return res.json({ status: 'success', filename: newId, id: newId });
  } catch (err) {
    return res.status(500).json({ detail: err.message });
  }
};

exports.saveBatchIngredients = async (req, res) => {
  try {
    const db = getDb();
    const { items = [] } = req.body;
    let savedCount = 0;

    for (const incomingItem of items) {
      const { filename, _id, ...rest } = incomingItem || {};
      const id = cleanIdParam(filename || _id);
      if (!id) continue;

      if (typeof rest.keywords === 'string') {
        rest.keywords = rest.keywords.split(',').map((k) => k.trim()).filter(Boolean);
      }

      const upd = await db.collection(INGREDIENTS_COLLECTION).updateOne(
        { _id: id },
        {
          $set: {
            ...rest,
            is_curated: true,
            is_new_item: false,
            is_excluded: false,
            is_active: true,
            updated_at: new Date(),
          },
        }
      );
      if (upd.matchedCount) savedCount++;
    }

    return res.json({ status: 'success', message: `บันทึกข้อมูลลง MongoDB สำเร็จ ${savedCount} รายการ` });
  } catch (err) {
    return res.status(500).json({ detail: err.message });
  }
};

exports.toggleExcludeIngredient = async (req, res) => {
  try {
    const db = getDb();
    const { filename, exclude = true } = req.body;
    const id = cleanIdParam(filename);

    const upd = await db.collection(INGREDIENTS_COLLECTION).updateOne(
      { _id: id },
      {
        $set: {
          is_excluded: Boolean(exclude),
          is_active: !exclude,
          ...(exclude ? { is_curated: false, is_new_item: false } : {}),
          updated_at: new Date(),
        },
      }
    );
    if (!upd.matchedCount) return res.status(404).json({ detail: 'ไม่พบข้อมูลวัตถุดิบนี้' });
    return res.json({ status: 'success' });
  } catch (err) {
    return res.status(500).json({ detail: err.message });
  }
};

exports.convertToFood = async (req, res) => {
  try {
    const db = getDb();
    const id = cleanIdParam(req.body.filename);
    const ingDoc = await db.collection(INGREDIENTS_COLLECTION).findOne({ _id: id });
    if (!ingDoc) return res.status(404).json({ detail: 'ไม่พบวัตถุดิบต้นทาง' });

    const foodId = id.startsWith('i_') ? id.replace(/^i_/, 'f_') : `f_${id}`;
    const itemName = ingDoc.name || '';
    const nut = ingDoc.nutrition_per_100g || {};

    await db.collection(FOODS_COLLECTION).updateOne(
      { _id: foodId },
      {
        $set: {
          name: itemName,
          name_en: ingDoc.name_en || '',
          category: 'แปลงจากวัตถุดิบ',
          category_type: 'converted',
          category_type_label: 'แปลงจากวัตถุดิบ',
          image: '',
          images: [],
          ingredients: [],
          allergens: [],
          allergens_summary: [],
          nutrition_per_portion: {
            kcal: nut.kcal || 0,
            protein_g: nut.protein_g || 0,
            carb_g: nut.carb_g || 0,
            fat_g: nut.fat_g || 0,
            fiber_g: nut.fiber_g || 0,
            sodium_mg: nut.sodium_mg || 0,
          },
          source: ingDoc.source || 'converted_from_ingredient',
          is_new_item: true,
          is_excluded: false,
          updated_at: new Date(),
        },
        $setOnInsert: { created_at: new Date() },
      },
      { upsert: true }
    );

    await db.collection(INGREDIENTS_COLLECTION).deleteOne({ _id: id });
    return res.json({ status: 'success', new_filename: foodId, new_id: foodId, name: itemName });
  } catch (err) {
    return res.status(500).json({ detail: err.message });
  }
};

// ==========================================
// 6. ศูนย์ตรวจสอบสถิติ & ความสมบูรณ์ของฐานข้อมูล (MongoDB Atlas)
// ==========================================
exports.previewMongodbSync = async (req, res) => {
  try {
    const db = getDb();
    const [allIngs, allFoods] = await Promise.all([
      db.collection(INGREDIENTS_COLLECTION).find({}, { projection: { is_curated: 1, is_excluded: 1 } }).toArray(),
      db.collection(FOODS_COLLECTION).find({}, { projection: { image: 1, images: 1, ingredients: 1, is_excluded: 1 } }).toArray(),
    ]);

    let ingCurated = 0, ingExcluded = 0, ingPending = 0;
    allIngs.forEach((d) => {
      if (d.is_excluded) ingExcluded++;
      else if (d.is_curated === false) ingPending++;
      else ingCurated++;
    });

    let menuComplete = 0, menuExcluded = 0, menuPending = 0;
    allFoods.forEach((d) => {
      const hasImg = (Array.isArray(d.images) && d.images.length > 0) || Boolean(d.image);
      const hasIng = Array.isArray(d.ingredients) && d.ingredients.length > 0;
      if (d.is_excluded) menuExcluded++;
      else if (hasImg && hasIng) menuComplete++;
      else menuPending++;
    });

    return res.json({
      ingredients: { ready: ingCurated, excluded: ingExcluded, pending: ingPending },
      menus: { ready: menuComplete, excluded: menuExcluded, pending: menuPending },
    });
  } catch (err) {
    return res.status(500).json({ detail: err.message });
  }
};

exports.executeMongodbSync = async (req, res) => {
  const { sync_ingredients = true, sync_menus = true } = req.body;
  const logs = [];

  try {
    const db = getDb();
    await db.admin().ping();
    logs.push(`✅ เชื่อมต่อฐานข้อมูล MongoDB Atlas (${db.databaseName}) สำเร็จ`);

    if (sync_ingredients) {
      const col = db.collection(INGREDIENTS_COLLECTION);
      const delRes = await col.deleteMany({ is_excluded: true });
      const total = await col.countDocuments({});
      logs.push(`🥦 [${INGREDIENTS_COLLECTION}] ล้างรายการที่ติดแท็ก 'คัดออก' ถาวร: ${delRes.deletedCount} รายการ`);
      logs.push(`📊 ยอดวัตถุดิบพร้อมใช้งานในระบบ: ${total} รายการ`);
    }

    if (sync_menus) {
      const col = db.collection(FOODS_COLLECTION);
      const delRes = await col.deleteMany({ is_excluded: true });
      const total = await col.countDocuments({});
      logs.push(`🍽️ [${FOODS_COLLECTION}] ล้างเมนูที่ติดแท็ก 'คัดออก' ถาวร: ${delRes.deletedCount} รายการ`);
      logs.push(`📊 ยอดเมนูอาหารพร้อมใช้งานในระบบ: ${total} รายการ`);
    }

    return res.json({ status: 'success', logs });
  } catch (err) {
    return res.status(500).json({ detail: `ตรวจสอบฐานข้อมูลไม่สำเร็จ: ${err.message}` });
  }
};

// ==========================================
// 7. จัดการสิทธิ์ผู้ดูแลระบบ (Collection Users)
// ==========================================
exports.adminLogin = async (req, res) => {
  try {
    const ident = String(req.body.identifier || '').trim();
    const password = String(req.body.password || '');
    if (!ident || !password) return res.status(400).json({ detail: 'กรุณากรอกชื่อผู้ใช้/อีเมล และรหัสผ่าน' });

    const col = await getUsersCollection();
    const escaped = escapeRegex(ident);
    const user = await col.findOne({
      $or: [
        { email: { $regex: `^${escaped}$`, $options: 'i' } },
        { username: { $regex: `^${escaped}$`, $options: 'i' } },
        { user_id: ident },
      ],
    });

    if (!user) return res.status(401).json({ detail: 'ไม่พบบัญชีผู้ใช้นี้ในระบบ' });
    const pwValid = await bcrypt.compare(password, user.password || '');
    if (!pwValid) return res.status(401).json({ detail: 'รหัสผ่านไม่ถูกต้อง' });
    if (user.role !== 'admin') return res.status(403).json({ detail: 'บัญชีนี้ไม่มีสิทธิ์ผู้ดูแลระบบ' });

    return res.json({
      ok: true,
      user: {
        _id: String(user._id),
        user_id: user.user_id || '',
        username: user.username || '',
        email: user.email || '',
        role: user.role || 'admin',
        avatar_url: user.avatar_url || '',
      },
    });
  } catch (err) {
    return res.status(500).json({ detail: err.message });
  }
};

exports.listAdmins = async (req, res) => {
  try {
    const col = await getUsersCollection();
    const docs = await col.find({ role: 'admin' }).toArray();
    const admins = docs.map((u) => ({
      _id: String(u._id),
      user_id: u.user_id || '-',
      username: u.username || '-',
      email: u.email || '-',
      name: u.username || u.email || 'Admin',
      is_owner: Boolean(u.is_owner),
      promoted_at: u.promoted_at || '-',
    }));
    return res.json({ source: 'mongodb', admins });
  } catch (err) {
    return res.status(500).json({ detail: err.message });
  }
};

exports.promoteToAdmin = async (req, res) => {
  try {
    const ident = String(req.body.identifier || '').trim();
    if (!ident) return res.status(400).json({ detail: 'กรุณากรอก Email, Username หรือ user_id ของผู้ใช้' });

    const col = await getUsersCollection();
    const escaped = escapeRegex(ident);
    const user = await col.findOne({
      $or: [
        { email: { $regex: `^${escaped}$`, $options: 'i' } },
        { username: { $regex: `^${escaped}$`, $options: 'i' } },
        { user_id: ident },
      ],
    });

    if (!user) return res.status(404).json({ detail: `ไม่พบบัญชี '${ident}' ในระบบ` });
    if (user.role === 'admin') return res.status(400).json({ detail: `บัญชี '${user.username}' เป็นแอดมินอยู่แล้ว` });

    await col.updateOne({ _id: user._id }, { $set: { role: 'admin', promoted_at: formatNowDateTime() } });
    return res.json({ ok: true, message: `ตั้งค่า '${user.username} (${user.email})' เป็นแอดมินเรียบร้อยแล้ว` });
  } catch (err) {
    return res.status(500).json({ detail: err.message });
  }
};

exports.demoteAdmin = async (req, res) => {
  try {
    const { user_id, current_admin_id = '' } = req.body;
    if (user_id && user_id === current_admin_id) {
      return res.status(400).json({ detail: 'ไม่สามารถถอดสิทธิ์แอดมินของบัญชีตัวเองได้' });
    }

    const col = await getUsersCollection();
    const query = mongoose.Types.ObjectId.isValid(user_id) ? { _id: new mongoose.Types.ObjectId(user_id) } : { user_id };
    const user = await col.findOne(query);
    if (!user) return res.status(404).json({ detail: 'ไม่พบข้อมูลแอดมินรายนี้' });
    if (user.is_owner) return res.status(400).json({ detail: 'ไม่สามารถถอดสิทธิ์ผู้ดูแลระบบหลัก (Owner) ได้' });

    await col.updateOne(query, { $unset: { role: '', promoted_at: '' } });
    return res.json({ ok: true, message: `ถอดสิทธิ์ '${user.username}' กลับเป็นผู้ใช้ธรรมดาเรียบร้อยแล้ว` });
  } catch (err) {
    return res.status(500).json({ detail: err.message });
  }
};