function normalizeMealType(mealType) {
  const normalized = String(mealType || "")
    .trim()
    .toLowerCase()
    .replace(/^มื้อ\s*/, "")
    .replace(/[\s_-]+/g, "");
  const aliases = {
    breakfast: "เช้า",
    lunch: "กลางวัน",
    dinner: "เย็น",
    latenight: "ดึก",
    snack: "ดึก",
    "คํ่า": "ค่ำ",
  };
  return aliases[normalized] || normalized;
}

function isLockedMealStatus(status) {
  return status === "skipped" || status === "eaten";
}

module.exports = { normalizeMealType, isLockedMealStatus };
