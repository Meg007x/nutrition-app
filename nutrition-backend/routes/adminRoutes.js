const express = require('express');
const multer = require('multer');
const path = require('path');
const fs = require('fs');
const adminController = require('../controllers/adminController');
const authenticateUser = require('../middleware/authenticateUser');

const router = express.Router();
const requireAdmin = (req, res, next) => {
  if (req.user?.role !== 'admin') {
    return res.status(403).json({ success: false, message: 'ต้องใช้สิทธิ์ผู้ดูแลระบบ' });
  }
  return next();
};

// ตั้งค่า Multer สำหรับอ่านไฟล์นำเข้า (CSV/Excel/JSON) ใน Memory
const memoryUpload = multer({ storage: multer.memoryStorage() });

// ตั้งค่า Multer สำหรับอัปโหลดรูปภาพลงโฟลเดอร์ uploads/foods จริงบน Server
const uploadDir = path.join(__dirname, '..', 'uploads', 'foods');
fs.mkdirSync(uploadDir, { recursive: true });

const imageStorage = multer.diskStorage({
  destination: (req, file, cb) => cb(null, uploadDir),
  filename: (req, file, cb) => {
    const ext = path.extname(file.originalname || '.jpg') || '.jpg';
    const uniqueName = `food_${Date.now()}_${Math.random().toString(36).slice(2, 8)}${ext}`;
    cb(null, uniqueName);
  },
});
const imageUpload = multer({ storage: imageStorage, limits: { fileSize: 10 * 1024 * 1024 } });

// อัปโหลดรูปภาพเมนูขึ้น Server
router.post('/upload-image', authenticateUser, imageUpload.single('image'), adminController.uploadFoodImage);

// ข้อเสนอจากผู้ใช้ (MongoDB: UserSubmissions)
router.post('/submissions/receive', authenticateUser, adminController.receiveUserSubmission);
router.get('/submissions/:id/messages', authenticateUser, adminController.getSubmissionMessages);
router.post('/submissions/:id/messages', authenticateUser, adminController.createSubmissionMessage);
router.get('/submissions', authenticateUser, requireAdmin, adminController.listUserSubmissions);
router.post('/submissions/approve', authenticateUser, requireAdmin, adminController.approveUserSubmission);
router.post('/submissions/reject', authenticateUser, requireAdmin, adminController.rejectUserSubmissionWithReason);
router.delete('/submissions/:filename', authenticateUser, requireAdmin, adminController.rejectUserSubmission);

// นำเข้า / แปลงไฟล์ (Preview -> Commit ลง MongoDB)
router.post('/import/preview', memoryUpload.single('file'), adminController.previewImportFile);
router.post('/import/commit', adminController.commitImportItems);

// เมนูอาหาร (MongoDB: MasterFood)
router.get('/allergen-rules', adminController.getAllergenRules);
router.get('/menu-categories', adminController.getMenuCategories);
router.get('/menus', adminController.listMenus);
router.post('/menu/create', adminController.createMenu);
router.post('/menu/save', adminController.saveMenu);
router.post('/menu/toggle-exclude', adminController.toggleExcludeMenu);
router.delete('/menu/:id', adminController.deleteMenuPermanent);
router.post('/menu/convert-to-ingredient', adminController.convertToIngredient);
router.get('/menu/:filename', adminController.getMenuDetail);

// วัตถุดิบ (MongoDB: Ingredients)
router.get('/ingredient-categories', adminController.getIngredientCategories);
router.get('/ingredients/lookup', adminController.lookupIngredients);
router.get('/ingredients', adminController.listIngredients);
router.post('/ingredients/create', adminController.createIngredient);
router.post('/ingredients/save-batch', adminController.saveBatchIngredients);
router.post('/ingredients/toggle-exclude', adminController.toggleExcludeIngredient);
router.post('/ingredients/convert-to-food', adminController.convertToFood);

// สถิติภาพรวม & ตรวจสอบฐานข้อมูล (MongoDB Atlas)
router.get('/sync/preview', adminController.previewMongodbSync);
router.post('/sync/execute', adminController.executeMongodbSync);

// จัดการสิทธิ์แอดมิน (MongoDB: Users)
router.post('/admin/login', adminController.adminLogin);
router.get('/admins', adminController.listAdmins);
router.post('/admins/promote', adminController.promoteToAdmin);
router.post('/admins/demote', adminController.demoteAdmin);

module.exports = router;