import { StyleSheet, Platform } from "react-native";

export const COLORS = {
  catMenu: "#c2410c",
  catIng: "#15803d",
  catSub: "#1d4ed8",
  catSync: "#6d28d9",


  brandOrange: "#EBA032",
  brandOrangeDark: "#DF9226",
  contrastBlue: "#1E3A8A",      // สีคู่ตรงข้ามกับส้ม-เหลือง (ตอน Active)
  contrastBlueHover: "#2563EB", // สีคู่ตรงข้ามตอน Hover
  activeDotGreen: "#22C55E",    // จุดสีเขียวตอนเลือกเมนู

  primary: "#15803d",
  primaryDark: "#14532d",
  red: "#b91c1c",
  amber: "#b45309",

  bg: "#ebedef",
  surface: "#ffffff",
  surfaceAlt: "#f8f9fa",
  border: "#d0d7de",
  borderStrong: "#9ca3af",
  text: "#111827",
  textSecondary: "#374151",
  muted: "#57606a",
};

export const styles = StyleSheet.create({
  root: {
    flex: 1,
    backgroundColor: COLORS.bg,
  },

  // ================= NAVBAR (ปรับเป็นธีมส้ม #EBA032 / #DF9226) =================
 navbar: {
    backgroundColor: "#EBA032",
    paddingHorizontal: 18,
    paddingVertical: 12,
    borderBottomWidth: 1,
    borderBottomColor: "#C27A15",
    flexDirection: "row",
    flexWrap: "wrap",
    alignItems: "center",
    justifyContent: "space-between",
    gap: 12,
    ...Platform.select({
      ios: { paddingTop: 44 },
    }),
  },
  brandRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: 8,
  },
  brandText: {
    color: "#ffffff",
    fontWeight: "700",
    fontSize: 20, // ขยายให้ใหญ่และเด่นขึ้น
    letterSpacing: 0.3,
    fontFamily: "NotoSansThaiBold",
    textShadowColor: "rgba(0, 0, 0, 0.2)",
    textShadowOffset: { width: 0, height: 1 },
    textShadowRadius: 2,
  },

  navTabsWrap: {
    flexDirection: "row",
    flexWrap: "wrap",
    gap: 6,
    backgroundColor: "#DF9226",
    padding: 5,
    borderRadius: 8,
    borderWidth: 1,
    borderColor: "#C77D16",
  },
  // ปุ่มปกติ (ไม่ได้เลือก): พื้นขาว ตัวหนังสือดำ
  navTab: {
    backgroundColor: "#ffffff",
    borderWidth: 1,
    borderColor: "#e5e7eb",
    paddingHorizontal: 13,
    paddingVertical: 7,
    borderRadius: 6,
    flexDirection: "row",
    alignItems: "center",
    gap: 8,
  },
  // ปุ่มตอนเอาเมาส์ชี้ (Hover): สีน้ำเงินคู่ตรงข้ามกับส้ม
  navTabHover: {
    backgroundColor: "#2563EB",
    borderColor: "#1D4ED8",
  },
  // ปุ่มที่กำลังเลือก (Active): สีน้ำเงินเข้มคู่ตรงข้ามกับส้ม
  navTabActive: {
    backgroundColor: "#1E3A8A",
    borderColor: "#172554",
    borderBottomWidth: 3,
    borderBottomColor: "#22C55E",
  },
  // จุดกลมหน้าชื่อเมนู
  navDot: {
    width: 9,
    height: 9,
    borderRadius: 5,
    backgroundColor: "#ffffff", // ไม่ได้เลือก = จุดสีขาว
    borderWidth: 1.5,
    borderColor: "#9ca3af",     // ขอบเทาอ่อนให้เห็นจุดขาวบนปุ่มขาว
  },
  navDotActive: {
    backgroundColor: "#22C55E", // เลือกอยู่ = จุดสีเขียว
    borderColor: "#bbf7d0",
  },
  navTabText: {
    fontSize: 13.5,
    fontWeight: "600",
    color: "#111827", // ไม่ได้เลือก = ตัวหนังสือสีดำ
    fontFamily: "NotoSansThaiBold",
  },
  navTabTextActive: {
    fontWeight: "700",
    color: "#ffffff", // เลือกอยู่ / Hover = ตัวหนังสือสีขาว
    fontFamily: "NotoSansThaiBold",
  },
  navPill: {
    backgroundColor: "#f1f5f9",
    borderWidth: 1,
    borderColor: "#cbd5e1",
    paddingHorizontal: 6,
    paddingVertical: 1,
    borderRadius: 4,
  },
  navPillActive: {
    backgroundColor: "rgba(255, 255, 255, 0.2)",
    borderWidth: 1,
    borderColor: "rgba(255, 255, 255, 0.4)",
  },
  navPillAmber: {
    backgroundColor: "#d97706",
    paddingHorizontal: 6,
    paddingVertical: 1,
    borderRadius: 4,
  },
  navPillText: {
    fontSize: 11,
    fontWeight: "700",
    color: "#111827",
  },
  navPillTextActive: {
    fontSize: 11,
    fontWeight: "700",
    color: "#ffffff",
  },

  navActions: {
    flexDirection: "row",
    flexWrap: "wrap",
    gap: 6,
    alignItems: "center",
  },
  btnNavSoft: {
    backgroundColor: "#ffffff",
    borderColor: "#bfdbfe",
    borderWidth: 1,
    paddingHorizontal: 10,
    paddingVertical: 6,
    borderRadius: 5,
  },
  btnNavSoftText: {
    color: "#1e40af",
    fontSize: 12,
    fontWeight: "600",
    fontFamily: "NotoSansThaiBold",
  },
  btnNavSoftAlt: {
    backgroundColor: "#ffffff",
    borderColor: "#bbf7d0",
    borderWidth: 1,
    paddingHorizontal: 10,
    paddingVertical: 6,
    borderRadius: 5,
  },
  btnNavSoftAltText: {
    color: "#166534",
    fontSize: 12,
    fontWeight: "600",
    fontFamily: "NotoSansThaiBold",
  },
  btnNavSoftPurple: {
    backgroundColor: "#ffffff",
    borderColor: "#ddd6fe",
    borderWidth: 1,
    paddingHorizontal: 10,
    paddingVertical: 6,
    borderRadius: 5,
  },
  btnNavSoftPurpleText: {
    color: "#5b21b6",
    fontSize: 12,
    fontWeight: "600",
    fontFamily: "NotoSansThaiBold",
  },

  // ================= SUB TOPBAR =================
  subTopbar: {
    backgroundColor: COLORS.surface,
    borderBottomWidth: 1,
    borderBottomColor: COLORS.border,
    paddingHorizontal: 16,
    paddingVertical: 8,
    flexDirection: "row",
    flexWrap: "wrap",
    alignItems: "center",
    justifyContent: "space-between",
    gap: 8,
  },
  subTabsRow: {
    flexDirection: "row",
    flexWrap: "wrap",
    gap: 8,
  },
  subTab: {
    borderWidth: 1,
    paddingHorizontal: 12,
    paddingVertical: 5,
    borderRadius: 5,
  },
  subTabPending: {
    backgroundColor: "#fffbeb",
    borderColor: "#fcd34d",
  },
  subTabPendingActive: {
    backgroundColor: "#d97706",
    borderColor: "#b45309",
  },
  subTabGreen: {
    backgroundColor: "#f0fdf4",
    borderColor: "#86efac",
  },
  subTabGreenActive: {
    backgroundColor: "#15803d",
    borderColor: "#14532d",
  },
  subTabRed: {
    backgroundColor: "#fef2f2",
    borderColor: "#fca5a5",
  },
  subTabRedActive: {
    backgroundColor: "#b91c1c",
    borderColor: "#7f1d1d",
  },
  subTabText: {
    fontSize: 12.5,
    fontWeight: "600",
    fontFamily: "NotoSansThaiBold",
  },

  // ================= SPLIT WORKSPACE =================
  splitBody: {
    flex: 1,
    flexDirection: "row",
  },
  splitBodyMobile: {
    flex: 1,
    flexDirection: "column",
  },
  sidebar: {
    width: 330,
    backgroundColor: COLORS.surface,
    borderRightWidth: 1,
    borderRightColor: COLORS.border,
  },
  sidebarMobile: {
    maxHeight: 260,
    backgroundColor: COLORS.surface,
    borderBottomWidth: 1,
    borderBottomColor: COLORS.border,
  },
  sidebarHeader: {
    padding: 12,
    borderBottomWidth: 1,
    borderBottomColor: COLORS.border,
    backgroundColor: COLORS.surfaceAlt,
  },
  searchWrapper: {
    position: "relative",
    marginBottom: 8,
    justifyContent: "center",
  },
  searchInput: {
    width: "100%",
    paddingVertical: 7,
    paddingLeft: 10,
    paddingRight: 28,
    borderWidth: 1,
    borderColor: COLORS.border,
    borderRadius: 5,
    fontSize: 12.5,
    backgroundColor: "#ffffff",
    color: COLORS.text,
    fontFamily: "NotoSansThai",
  },
  searchClearBtn: {
    position: "absolute",
    right: 8,
    padding: 4,
  },
  listContainer: {
    flex: 1,
    padding: 10,
    backgroundColor: "#fbfcfd",
  },
  groupCard: {
    marginBottom: 6,
    backgroundColor: "#ffffff",
    borderWidth: 1,
    borderColor: COLORS.border,
    borderRadius: 6,
    paddingVertical: 9,
    paddingHorizontal: 11,
  },
  groupCardActiveMenu: {
    backgroundColor: "#fff7ed",
    borderColor: "#f97316",
    borderLeftWidth: 4,
    borderLeftColor: "#ea580c",
  },
  groupCardActiveIng: {
    backgroundColor: "#f0fdf4",
    borderColor: "#22c55e",
    borderLeftWidth: 4,
    borderLeftColor: "#16a34a",
  },
  groupCardDirty: {
    backgroundColor: "#fffbeb",
    borderColor: "#f59e0b",
  },
  groupTitleRow: {
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "center",
    gap: 6,
  },
  groupTitleText: {
    fontWeight: "600",
    fontSize: 13,
    color: COLORS.text,
    flexShrink: 1,
    fontFamily: "NotoSansThaiBold",
  },
  groupSubText: {
    fontSize: 11,
    color: COLORS.muted,
    marginTop: 3,
    fontFamily: "NotoSansThai",
  },

  mainEditor: {
    flex: 1,
    backgroundColor: COLORS.bg,
  },
  mainEditorContent: {
    padding: 18,
    paddingBottom: 60,
  },
  previewPanel: {
    width: 260,
    backgroundColor: COLORS.surface,
    borderLeftWidth: 1,
    borderLeftColor: COLORS.border,
    padding: 14,
  },

  // ================= BADGES =================
  badgeRow: {
    flexDirection: "row",
    flexWrap: "wrap",
    gap: 4,
  },
  badge: {
    paddingHorizontal: 7,
    paddingVertical: 2,
    borderRadius: 4,
    borderWidth: 1,
    borderColor: "transparent",
    alignSelf: "flex-start",
  },
  badgeText: {
    fontSize: 10.5,
    fontWeight: "600",
    fontFamily: "NotoSansThaiBold",
  },
  badgeDraft: { backgroundColor: "#fef3c7", borderColor: "#f59e0b" },
  badgeDraftText: { color: "#92400e" },
  badgePrefix: { backgroundColor: "#eff6ff", borderColor: "#93c5fd" },
  badgePrefixText: { color: "#1e40af" },
  badgeLatest: { backgroundColor: "#15803d", borderColor: "#14532d" },
  badgeLatestText: { color: "#ffffff" },
  badgeUser: { backgroundColor: "#1d4ed8", borderColor: "#1e3a8a" },
  badgeUserText: { color: "#ffffff" },
  badgeCat: { backgroundColor: "#f1f5f9", borderColor: "#cbd5e1" },
  badgeCatText: { color: "#334155" },
  badgeMenuCat: { backgroundColor: "#fff7ed", borderColor: "#fdba74" },
  badgeMenuCatText: { color: "#9a3412" },
  badgeGreen: { backgroundColor: "#f0fdf4", borderColor: "#86efac" },
  badgeGreenText: { color: "#166534" },
  badgeAmber: { backgroundColor: "#fffbeb", borderColor: "#fcd34d" },
  badgeAmberText: { color: "#92400e" },
  badgeRed: { backgroundColor: "#fef2f2", borderColor: "#fca5a5" },
  badgeRedText: { color: "#991b1b" },

  // ================= CARDS & INPUTS =================
  cardBox: {
    backgroundColor: COLORS.surface,
    borderWidth: 1,
    borderColor: COLORS.border,
    borderRadius: 6,
    padding: 16,
    marginBottom: 14,
  },
  inputGroup: {
    marginBottom: 12,
  },
  inputLabel: {
    fontSize: 12,
    fontWeight: "600",
    color: COLORS.textSecondary,
    marginBottom: 5,
    fontFamily: "NotoSansThaiBold",
  },
  inputControl: {
    width: "100%",
    paddingVertical: 8,
    paddingHorizontal: 10,
    borderWidth: 1,
    borderColor: COLORS.border,
    borderRadius: 5,
    fontSize: 13,
    backgroundColor: "#ffffff",
    color: COLORS.text,
    fontFamily: "NotoSansThai",
  },
  rowGap: {
    flexDirection: "row",
    flexWrap: "wrap",
    gap: 12,
  },
  colHalf: {
    flex: 1,
    minWidth: 210,
  },
  colThird: {
    flex: 1,
    minWidth: 140,
  },

  // ================= BUTTONS =================
  btn: {
    borderWidth: 1,
    borderColor: "transparent",
    borderRadius: 5,
    paddingVertical: 7,
    paddingHorizontal: 12,
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: 6,
  },
  btnDisabled: {
    opacity: 0.45,
  },
  btnText: {
    fontSize: 12.5,
    fontWeight: "600",
    fontFamily: "NotoSansThaiBold",
  },
  btnPrimary: {
    backgroundColor: COLORS.primary,
    borderColor: COLORS.primaryDark,
  },
  btnPrimaryText: {
    color: "#ffffff",
  },
  btnDangerSoft: {
    backgroundColor: "#fef2f2",
    borderColor: "#fca5a5",
  },
  btnDangerSoftText: {
    color: "#b91c1c",
  },
  btnInfoSoft: {
    backgroundColor: "#eff6ff",
    borderColor: "#93c5fd",
  },
  btnInfoSoftText: {
    color: "#1e40af",
  },
  btnSuccessSoft: {
    backgroundColor: "#f0fdf4",
    borderColor: "#86efac",
  },
  btnSuccessSoftText: {
    color: "#166534",
  },
  btnGhost: {
    backgroundColor: "#ffffff",
    borderColor: COLORS.border,
  },
  btnGhostText: {
    color: COLORS.textSecondary,
  },

  // ================= AUTOCOMPLETE & ING ITEMS =================
  autocompleteList: {
    backgroundColor: "#ffffff",
    borderWidth: 1,
    borderColor: COLORS.borderStrong,
    borderRadius: 6,
    maxHeight: 190,
    marginTop: 4,
  },
  autocompleteItem: {
    paddingVertical: 8,
    paddingHorizontal: 12,
    borderBottomWidth: 1,
    borderBottomColor: "#f1f5f9",
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "center",
  },
  ingItem: {
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "center",
    backgroundColor: COLORS.surfaceAlt,
    borderWidth: 1,
    borderColor: COLORS.border,
    paddingVertical: 6,
    paddingHorizontal: 12,
    borderRadius: 5,
    marginTop: 5,
  },

  // ================= ALLERGENS =================
  allergenBox: {
    backgroundColor: "#fffaf5",
    borderWidth: 1,
    borderColor: "#f59e0b",
    padding: 14,
    borderRadius: 6,
    marginBottom: 14,
  },
  allergenGrid: {
    flexDirection: "row",
    flexWrap: "wrap",
    gap: 8,
    marginTop: 8,
  },
  allergenChip: {
    flexDirection: "row",
    alignItems: "center",
    gap: 6,
    paddingVertical: 6,
    paddingHorizontal: 10,
    borderRadius: 5,
    borderWidth: 1,
    borderColor: "#fed7aa",
    backgroundColor: "#ffffff",
    minWidth: 185,
  },
  allergenChipChecked: {
    backgroundColor: "#ffedd5",
    borderColor: "#ea580c",
  },
  checkboxBox: {
    width: 16,
    height: 16,
    borderRadius: 3,
    borderWidth: 1.5,
    borderColor: "#9a3412",
    alignItems: "center",
    justifyContent: "center",
    backgroundColor: "#ffffff",
  },
  checkboxBoxChecked: {
    backgroundColor: "#ea580c",
    borderColor: "#ea580c",
  },

  // ================= BATCH INGREDIENT CARD =================
  ingCard: {
    backgroundColor: "#ffffff",
    borderWidth: 1,
    borderColor: COLORS.borderStrong,
    borderRadius: 6,
    marginBottom: 14,
    overflow: "hidden",
  },
  ingCardDirty: {
    borderColor: "#d97706",
    borderWidth: 2,
  },
  ingCardHeader: {
    backgroundColor: COLORS.surfaceAlt,
    paddingVertical: 9,
    paddingHorizontal: 14,
    flexDirection: "row",
    flexWrap: "wrap",
    justifyContent: "space-between",
    alignItems: "center",
    borderBottomWidth: 1,
    borderBottomColor: COLORS.border,
    gap: 8,
  },
  ingCardHeaderDirty: {
    backgroundColor: "#fef3c7",
  },
  ingCardBody: {
    padding: 14,
  },

  // ================= TABLE VIEW =================
  tableWorkspace: {
    flex: 1,
    padding: 14,
    backgroundColor: COLORS.bg,
  },
  tableToolbar: {
    backgroundColor: "#ffffff",
    borderWidth: 1,
    borderColor: COLORS.border,
    borderTopLeftRadius: 6,
    borderTopRightRadius: 6,
    padding: 12,
    flexDirection: "row",
    flexWrap: "wrap",
    justifyContent: "space-between",
    alignItems: "center",
    gap: 10,
  },
  tableContainer: {
    flex: 1,
    backgroundColor: "#ffffff",
    borderLeftWidth: 1,
    borderRightWidth: 1,
    borderColor: COLORS.border,
  },
  tableHeaderRow: {
    flexDirection: "row",
    backgroundColor: "#f3f4f6",
    paddingVertical: 10,
    paddingHorizontal: 12,
    borderBottomWidth: 1,
    borderBottomColor: COLORS.borderStrong,
  },
  tableHeaderCell: {
    color: "#374151",
    fontWeight: "600",
    fontSize: 12,
    fontFamily: "NotoSansThaiBold",
  },
  tableDataRow: {
    flexDirection: "row",
    alignItems: "center",
    paddingVertical: 10,
    paddingHorizontal: 12,
    borderBottomWidth: 1,
    borderBottomColor: "#e5e7eb",
  },
  thumbImg: {
    width: 42,
    height: 42,
    borderRadius: 4,
    borderWidth: 1,
    borderColor: COLORS.border,
    backgroundColor: "#f1f5f9",
  },
  tableFooter: {
    backgroundColor: COLORS.surfaceAlt,
    borderWidth: 1,
    borderColor: COLORS.border,
    borderBottomLeftRadius: 6,
    borderBottomRightRadius: 6,
    paddingVertical: 9,
    paddingHorizontal: 14,
    flexDirection: "row",
    flexWrap: "wrap",
    justifyContent: "space-between",
    alignItems: "center",
    gap: 8,
  },

  // ================= PICKER / SELECT CHIPS =================
  selectRow: {
    flexDirection: "row",
    flexWrap: "wrap",
    gap: 6,
  },
  selectChip: {
    paddingVertical: 5,
    paddingHorizontal: 10,
    borderRadius: 5,
    borderWidth: 1,
    borderColor: COLORS.border,
    backgroundColor: "#ffffff",
  },
  selectChipActive: {
    backgroundColor: "#1e293b",
    borderColor: "#0f172a",
  },
  selectChipText: {
    fontSize: 12,
    color: COLORS.textSecondary,
    fontFamily: "NotoSansThai",
  },
  selectChipTextActive: {
    color: "#ffffff",
    fontWeight: "600",
    fontFamily: "NotoSansThaiBold",
  },

  // ================= MODALS & DRAWERS =================
  modalBackdrop: {
    flex: 1,
    backgroundColor: "rgba(17, 24, 39, 0.6)",
    justifyContent: "center",
    alignItems: "center",
    padding: 16,
  },
  modalBox: {
    backgroundColor: "#ffffff",
    width: "100%",
    maxWidth: 540,
    maxHeight: "90%",
    borderRadius: 8,
    padding: 20,
    borderWidth: 1,
    borderColor: COLORS.border,
  },
  modalBoxWide: {
    backgroundColor: "#ffffff",
    width: "100%",
    maxWidth: 880,
    maxHeight: "92%",
    borderRadius: 8,
    padding: 20,
    borderWidth: 1,
    borderColor: COLORS.border,
  },
  drawerBackdrop: {
    flex: 1,
    backgroundColor: "rgba(17, 24, 39, 0.5)",
    flexDirection: "row",
    justifyContent: "flex-end",
  },
  drawerPanel: {
    width: "100%",
    maxWidth: 560,
    backgroundColor: "#ffffff",
    height: "100%",
    borderLeftWidth: 1,
    borderLeftColor: COLORS.border,
  },
  drawerHeader: {
    padding: 15,
    borderBottomWidth: 1,
    borderBottomColor: COLORS.border,
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "center",
    backgroundColor: COLORS.surfaceAlt,
  },
  drawerFooter: {
    padding: 13,
    borderTopWidth: 1,
    borderTopColor: COLORS.border,
    flexDirection: "row",
    justifyContent: "flex-end",
    gap: 10,
    backgroundColor: COLORS.surfaceAlt,
  },

  // ================= DROPZONE & SEGMENTED =================
  googleDropzone: {
    borderWidth: 2,
    borderStyle: "dashed",
    borderColor: "#93c5fd",
    backgroundColor: "#eff6ff",
    borderRadius: 6,
    paddingVertical: 26,
    paddingHorizontal: 18,
    alignItems: "center",
    marginVertical: 12,
  },
  fileTypeChips: {
    flexDirection: "row",
    flexWrap: "wrap",
    justifyContent: "center",
    gap: 6,
    marginTop: 10,
  },
  fileChip: {
    backgroundColor: "#ffffff",
    borderWidth: 1,
    borderColor: "#93c5fd",
    paddingVertical: 3,
    paddingHorizontal: 9,
    borderRadius: 4,
  },
  fileChipText: {
    color: "#1e40af",
    fontSize: 11,
    fontWeight: "600",
  },
  segControl: {
    flexDirection: "row",
    backgroundColor: "#e5e7eb",
    padding: 3,
    borderRadius: 6,
    gap: 3,
  },
  segBtn: {
    flex: 1,
    paddingVertical: 7,
    paddingHorizontal: 10,
    borderRadius: 4,
    alignItems: "center",
  },
  segBtnActive: {
    backgroundColor: "#ffffff",
    borderWidth: 1,
    borderColor: "#d1d5db",
  },
  segBtnText: {
    fontSize: 12,
    color: "#4b5563",
    fontFamily: "NotoSansThai",
  },
  segBtnTextActive: {
    color: "#111827",
    fontWeight: "700",
    fontFamily: "NotoSansThaiBold",
  },

  // ================= SYNC & TERMINAL =================
  syncContainer: {
    maxWidth: 900,
    width: "100%",
    alignSelf: "center",
    padding: 16,
  },
  statRow: {
    flexDirection: "row",
    justifyContent: "space-between",
    paddingVertical: 8,
    borderBottomWidth: 1,
    borderBottomColor: "#e5e7eb",
  },
  terminalLogBox: {
    backgroundColor: "#161b22",
    padding: 14,
    borderRadius: 6,
    borderWidth: 1,
    borderColor: "#30363d",
    minHeight: 130,
  },
  terminalLogText: {
    color: "#86efac",
    fontSize: 12,
    lineHeight: 18,
  },

  // ================= DAILY BAR & TOASTS =================
  dailyBox: {
    backgroundColor: "#f0fdf4",
    borderWidth: 1,
    borderColor: "#bbf7d0",
    borderRadius: 5,
    padding: 8,
    marginBottom: 10,
  },
  dailyBar: {
    width: "100%",
    height: 6,
    backgroundColor: "#d1d5db",
    borderRadius: 3,
    marginTop: 5,
    overflow: "hidden",
  },
  dailyFill: {
    height: "100%",
    backgroundColor: COLORS.catIng,
  },
  toastContainer: {
    position: "absolute",
    bottom: 20,
    right: 16,
    left: 16,
    alignItems: "flex-end",
    gap: 8,
    zIndex: 999,
  },
  toastCard: {
    backgroundColor: "#18181b",
    paddingVertical: 12,
    paddingHorizontal: 14,
    borderRadius: 6,
    borderLeftWidth: 4,
    borderLeftColor: "#22c55e",
    borderWidth: 1,
    borderColor: "#3f3f46",
    maxWidth: 380,
    width: "100%",
    gap: 8,
  },
  toastTitle: {
    color: "#f9fafb",
    fontWeight: "600",
    fontSize: 13,
    fontFamily: "NotoSansThaiBold",
  },
  toastMsg: {
    color: "#d1d5db",
    fontSize: 12,
    marginTop: 2,
    fontFamily: "NotoSansThai",
  },

  // ================= CUSTOM ALERT / CONFIRM CARD =================
  alertOverlay: {
    flex: 1,
    backgroundColor: "rgba(0, 0, 0, 0.45)",
    justifyContent: "center",
    alignItems: "center",
    padding: 16,
  },
  alertCard: {
    backgroundColor: "#ffffff",
    width: "100%",
    maxWidth: 360,
    borderRadius: 12,
    padding: 22,
    borderWidth: 1,
    borderColor: "#e5e7eb",
    shadowColor: "#000",
    shadowOffset: { width: 0, height: 8 },
    shadowOpacity: 0.15,
    shadowRadius: 18,
    elevation: 10,
  },
  alertMessage: {
    color: "#000000",
    fontSize: 14.5,
    lineHeight: 22,
    marginBottom: 20,
    fontFamily: "NotoSansThai",
  },
  alertActions: {
    flexDirection: "row",
    justifyContent: "flex-end",
    gap: 10,
  },
  alertBtn: {
    paddingVertical: 8,
    paddingHorizontal: 18,
    borderRadius: 8,
    borderWidth: 1,
    alignItems: "center",
    justifyContent: "center",
  },
  alertBtnCancel: {
    backgroundColor: "#f3f4f6",
    borderColor: "#d1d5db",
  },
  alertBtnCancelText: {
    color: "#000000",
    fontSize: 13,
    fontWeight: "600",
    fontFamily: "NotoSansThaiBold",
  },
  alertBtnConfirm: {
    backgroundColor: "#000000",
    borderColor: "#000000",
  },
  alertBtnConfirmText: {
    color: "#ffffff",
    fontSize: 13,
    fontWeight: "600",
    fontFamily: "NotoSansThaiBold",
  },
  alertBtnDelete: {
    backgroundColor: "#dc2626",
    borderColor: "#dc2626",
  },
  alertBtnDeleteText: {
    color: "#ffffff",
    fontSize: 13,
    fontWeight: "600",
    fontFamily: "NotoSansThaiBold",
  },
});