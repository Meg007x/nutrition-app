const express = require("express");
const router = express.Router();
const { registerUser, loginUser, socialLogin } = require("../controllers/authController");

router.post("/register", registerUser);
router.post("/login", loginUser);
router.post("/admin/login", loginUser); // ใช้สำหรับการเข้าสู่ระบบของแอดมิน
router.post("/social-login", socialLogin); // เข้าสู่ระบบผ่าน Google, LINE, Discord, GitHub

module.exports = router;