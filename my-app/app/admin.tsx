import React, { useState, useEffect, useMemo } from "react";
import {
  View,
  Text,
  TextInput,
  TouchableOpacity,
  Pressable,
  ScrollView,
  Modal,
  Image,
  Platform,
  useWindowDimensions,
} from "react-native";
import { styles, COLORS } from "../style/adminStudio.styles";


// =========================================================================
// TYPES & INTERFACES
// =========================================================================
interface AllergenRule {
  parent_category: string;
  parent_label: string;
  specific_type: string;
  specific_label: string;
}

interface MenuCategory {
  type: string;
  label: string;
}

interface MenuSummary {
  filename: string;
  id: string;
  name: string;
  name_en?: string;
  category_type: string;
  category_type_label: string;
  has_image: boolean;
  thumbnail: string;
  ing_count: number;
  allergens_count: number;
  allergens_summary: AllergenRule[];
  is_complete: boolean;
  is_new_item: boolean;
  source: string;
  is_excluded: boolean;
  created_at: string;
  order_idx: number;
  _prefix?: boolean;
}

interface MenuDetail {
  _id?: string;
  name: string;
  name_en?: string;
  category_type: string;
  category_type_label?: string;
  images?: string[];
  ingredients?: Array<string | { name?: string; name_snap?: string; ingredient_id?: string }>;
  allergens_summary?: AllergenRule[];
  is_new_item?: boolean;
  source?: string;
}

interface MenuDraft {
  name: string;
  category_type: string;
  ingredients: string[];
  allergens_summary: AllergenRule[];
  images: string[];
}

interface IngredientCategoryGroup {
  label: string;
  subs: Record<string, string>;
}

interface IngredientItem {
  _id: string;
  filename: string;
  name: string;
  name_en?: string;
  category_group: string;
  category_group_label?: string;
  sub_category: string;
  sub_category_label?: string;
  serving_base?: { qty: number; unit: string };
  nutrition_per_100g?: {
    kcal?: number;
    protein_g?: number;
    carb_g?: number;
    fat_g?: number;
  };
  keywords?: string[] | string;
  source?: string;
  is_curated?: boolean;
  is_new_item?: boolean;
  is_excluded?: boolean;
  created_at?: string;
  _prefix?: boolean;
}

interface IngredientLookup {
  id: string;
  name: string;
  category: string;
}

interface DuplicateMatch {
  type: string;
  id: string;
  name: string;
}

interface DuplicateCheck {
  match_level: "new" | "exact" | "partial";
  matches: DuplicateMatch[];
}

interface SubmissionItem {
  _id: string;
  filename: string;
  item_type: "menu" | "ingredient";
  name: string;
  name_en?: string;
  category_type?: string;
  category_group?: string;
  sub_category?: string;
  serving_base?: { qty: number; unit: string };
  nutrition_per_100g?: {
    kcal?: number;
    protein_g?: number;
    carb_g?: number;
    fat_g?: number;
  };
  ingredients?: string[];
  allergens_summary?: AllergenRule[];
  keywords?: string[] | string;
  images?: string[];
  submitted_by?: string;
  submitted_at?: string;
  duplicate_check?: DuplicateCheck;
}

interface SubmissionEditDraft {
  name: string;
  name_en: string;
  category_type: string;
  ingredients: string[];
  newIngText: string;
  showAutocomplete: boolean;
  allergens_summary: AllergenRule[];
  images: string[];
  category_group: string;
  sub_category: string;
  serving_qty: string;
  serving_unit: string;
  kcal: string;
  protein_g: string;
  carb_g: string;
  fat_g: string;
  keywords: string;
}

interface SubmissionReplyItem {
  message: string;
  created_at: string;
}

interface ImportPreviewItem {
  row_no: number;
  is_valid: boolean;
  warning: string;
  duplicate_check: DuplicateCheck;
  name: string;
  name_en?: string;
  category_type?: string;
  category_type_label?: string;
  ingredients?: string[];
  images?: string[];
  nutrition_per_100g?: { kcal: number; protein_g: number; carb_g: number; fat_g: number };
  category_group?: string;
  category_group_label?: string;
  sub_category?: string;
  sub_category_label?: string;
  kcal?: number;
  protein_g?: number;
  carb_g?: number;
  fat_g?: number;
  keywords?: string[];
  _selected: boolean;
}

interface SyncPreviewData {
  ingredients: { ready: number; excluded: number; pending: number };
  menus: { ready: number; excluded: number; pending: number };
}

interface AdminUser {
  _id: string;
  user_id: string;
  username: string;
  email: string;
  name: string;
  is_owner: boolean;
  promoted_at: string;
}

interface ToastItem {
  id: string;
  title: string;
  msg: string;
  actionLabel?: string;
  actionFn?: () => void;
}

export interface AdminStudioProps {
  apiBaseUrl?: string;
  currentAdminId?: string;
}

// =========================================================================
// CROSS-PLATFORM STORAGE & DIALOG HELPERS
// =========================================================================
const memoryStorage: Record<string, string> = {};

function getStorageItem(key: string): string | null {
  try {
    if (typeof window !== "undefined" && window.localStorage) {
      return window.localStorage.getItem(key);
    }
  } catch {
    // ignore
  }
  return memoryStorage[key] ?? null;
}

function setStorageItem(key: string, value: string): void {
  try {
    if (typeof window !== "undefined" && window.localStorage) {
      window.localStorage.setItem(key, value);
      return;
    }
  } catch {
    // ignore
  }
  memoryStorage[key] = value;
}

// =========================================================================
// CONSTANTS
// =========================================================================
const TABLE_PAGE_SIZE = 25;
const MENU_DRAFT_KEY = "unified_menu_drafts_v1";
const ING_DRAFT_KEY = "unified_ing_drafts_v1";
const DAILY_QUEST_KEY = "unified_daily_quest";
const SUB_REPLIES_KEY = "unified_sub_replies_v1";

const FALLBACK_THUMB =
  "data:image/svg+xml,<svg xmlns='http://www.w3.org/2000/svg' width='44' height='44'><rect width='44' height='44' fill='%23e5e7eb'/></svg>";

function getTodayKey(): string {
  const d = new Date();
  return `${d.getFullYear()}-${d.getMonth() + 1}-${d.getDate()}`;
}

function readDailyCount(): number {
  try {
    const raw = JSON.parse(getStorageItem(DAILY_QUEST_KEY) || "{}");
    return raw.date === getTodayKey() ? Number(raw.count) || 0 : 0;
  } catch {
    return 0;
  }
}

// =========================================================================
// MAIN COMPONENT
// =========================================================================
export default function AdminStudio({
  apiBaseUrl = "https://nutrition-backend-uary.onrender.com",
  currentAdminId = "admin_root",
}: AdminStudioProps) {
  const { width } = useWindowDimensions();
  const isWideScreen = width >= 900;
  const api = (path: string) => `${apiBaseUrl}${path}`;

  // Workspace Navigation
  const [activeWorkspace, setActiveWorkspace] = useState<
    "menus" | "ingredients" | "submissions" | "sync"
  >("menus");

  // Master Data Lists
  const [allMenus, setAllMenus] = useState<MenuSummary[]>([]);
  const [menuCategories, setMenuCategories] = useState<MenuCategory[]>([]);
  const [allergenRules, setAllergenRules] = useState<AllergenRule[]>([]);

  const [allIngredients, setAllIngredients] = useState<IngredientItem[]>([]);
  const [ingCategories, setIngCategories] = useState<Record<string, IngredientCategoryGroup>>({});
  const [ingLookupList, setIngLookupList] = useState<IngredientLookup[]>([]);

  const [allSubmissions, setAllSubmissions] = useState<SubmissionItem[]>([]);

  // Drafts
  const [menuDrafts, setMenuDrafts] = useState<Record<string, MenuDraft>>(() => {
    try {
      return JSON.parse(getStorageItem(MENU_DRAFT_KEY) || "{}");
    } catch {
      return {};
    }
  });
  const [ingDrafts, setIngDrafts] = useState<Record<string, IngredientItem>>(() => {
    try {
      return JSON.parse(getStorageItem(ING_DRAFT_KEY) || "{}");
    } catch {
      return {};
    }
  });

  const updateMenuDrafts = (
    updater: (prev: Record<string, MenuDraft>) => Record<string, MenuDraft>
  ) => {
    setMenuDrafts((prev) => {
      const next = updater(prev);
      setStorageItem(MENU_DRAFT_KEY, JSON.stringify(next));
      return next;
    });
  };

  const updateIngDrafts = (
    updater: (prev: Record<string, IngredientItem>) => Record<string, IngredientItem>
  ) => {
    setIngDrafts((prev) => {
      const next = updater(prev);
      setStorageItem(ING_DRAFT_KEY, JSON.stringify(next));
      return next;
    });
  };

  // Toasts
  const [toasts, setToasts] = useState<ToastItem[]>([]);
  const [alertModal, setAlertModal] = useState<{
    visible: boolean;
    message: string;
    mode: "alert" | "confirm" | "delete";
    onConfirm?: () => void;
  }>({
    visible: false,
    message: "",
    mode: "alert",
  });

  const showAlert = (title: string, message?: string) => {
    setAlertModal({
      visible: true,
      message: message ? `${title}\n${message}` : title,
      mode: "alert",
    });
  };

  const showConfirm = (
    title: string,
    message: string,
    onConfirm: () => void,
    isDelete: boolean = false
  ) => {
    setAlertModal({
      visible: true,
      message: `${title}\n${message}`,
      mode: isDelete ? "delete" : "confirm",
      onConfirm,
    });
  };

  const showToast = (
    title: string,
    msg: string,
    actionLabel?: string,
    actionFn?: () => void
  ) => {
    const id = `${Date.now()}_${Math.random().toString(36).slice(2, 7)}`;
    setToasts((prev) => [...prev, { id, title, msg, actionLabel, actionFn }]);
    setTimeout(() => {
      setToasts((prev) => prev.filter((t) => t.id !== id));
    }, 7000);
  };

  // Daily Quest Progress
  const [dailyCount, setDailyCount] = useState<number>(() => readDailyCount());
  const addDailyProgress = (n: number) => {
    const oldC = readDailyCount();
    const newC = oldC + n;
    setStorageItem(DAILY_QUEST_KEY, JSON.stringify({ date: getTodayKey(), count: newC }));
    setDailyCount(newC);
    if (Math.floor(newC / 50) > Math.floor(oldC / 50)) {
      showToast(
        `Checkpoint: ครบ ${Math.floor(newC / 50) * 50} รายการแล้ว`,
        `วันนี้คุณจัดการข้อมูลไปแล้ว ${newC} รายการ`
      );
    }
  };

  // =========================================================================
  // WORKSPACE 1: MENUS STATE
  // =========================================================================
  const [menuSubTab, setMenuSubTab] = useState<"pending" | "completed" | "excluded">("pending");
  const [menuSearchQuery, setMenuSearchQuery] = useState("");
  const [menuSortOrder, setMenuSortOrder] = useState<"default" | "name">("default");
  const [currentMenuFile, setCurrentMenuFile] = useState("");
  const [menuServerMeta, setMenuServerMeta] = useState<{
    is_new_item?: boolean;
    source?: string;
  }>({});

  const [mName, setMName] = useState("");
  const [mCategory, setMCategory] = useState("");
  const [mIngredients, setMIngredients] = useState<string[]>([]);
  const [mNewIngText, setMNewIngText] = useState("");
  const [mShowAutocomplete, setMShowAutocomplete] = useState(false);
  const [mAllergens, setMAllergens] = useState<AllergenRule[]>([]);
  const [mImages, setMImages] = useState<string[]>(["", "", ""]);

  const [menuTableSearch, setMenuTableSearch] = useState("");
  const [menuTableCatFilter, setMenuTableCatFilter] = useState("");
  const [menuTablePage, setMenuTablePage] = useState(1);

  // =========================================================================
  // WORKSPACE 2: INGREDIENTS STATE
  // =========================================================================
  const [ingSubTab, setIngSubTab] = useState<"pending" | "completed" | "excluded">("pending");
  const [ingSearchQuery, setIngSearchQuery] = useState("");
  const [ingCurrentGroupIdx, setIngCurrentGroupIdx] = useState(-1);
  const [ingCurrentGroupItems, setIngCurrentGroupItems] = useState<IngredientItem[]>([]);
  const [ingChecks, setIngChecks] = useState<Record<string, boolean>>({});
  const [ingCollapsed, setIngCollapsed] = useState<Record<number, boolean>>({});

  const [ingTableSearch, setIngTableSearch] = useState("");
  const [ingTableCatFilter, setIngTableCatFilter] = useState("");
  const [ingTablePage, setIngTablePage] = useState(1);

  // =========================================================================
  // WORKSPACE 3: SUBMISSIONS STATE
  // =========================================================================
  const [subTypeFilter, setSubTypeFilter] = useState<"all" | "menu" | "ingredient">("all");
  const [simSubModalOpen, setSimSubModalOpen] = useState(false);
  const [simSubType, setSimSubType] = useState<"menu" | "ingredient">("menu");
  const [simSubName, setSimSubName] = useState("");
  const [simSubKcal, setSimSubKcal] = useState("165");
  const [simSubPro, setSimSubPro] = useState("25");
  const [simSubCarb, setSimSubCarb] = useState("10");
  const [simSubFat, setSimSubFat] = useState("3");
  const [simSubIngs, setSimSubIngs] = useState("");
  const [simSubImg, setSimSubImg] = useState("");

  const [expandedSubs, setExpandedSubs] = useState<Record<string, boolean>>({});
  const [subEdits, setSubEdits] = useState<Record<string, SubmissionEditDraft>>({});
  const [replyTarget, setReplyTarget] = useState<SubmissionItem | null>(null);
  const [replyText, setReplyText] = useState("");
  const [subReplies, setSubReplies] = useState<Record<string, SubmissionReplyItem[]>>(() => {
    try {
      return JSON.parse(getStorageItem(SUB_REPLIES_KEY) || "{}");
    } catch {
      return {};
    }
  });

  // =========================================================================
  // WORKSPACE 4: MONGODB SYNC STATE
  // =========================================================================
  const [syncPreview, setSyncPreview] = useState<SyncPreviewData | null>(null);
  const [chkSyncIng, setChkSyncIng] = useState(true);
  const [chkSyncMenu, setChkSyncMenu] = useState(false);
  const [syncMenuColName, setSyncMenuColName] = useState("MasterFoods");
  const [isSyncing, setIsSyncing] = useState(false);
  const [syncLogText, setSyncLogText] = useState(
    "พร้อมทำงาน... กดปุ่มด้านบนเพื่อเริ่มซิงค์ข้อมูลขึ้น MongoDB"
  );

  // =========================================================================
  // MODALS & DRAWERS STATE
  // =========================================================================
  const [importModalOpen, setImportModalOpen] = useState(false);
  const [importTargetType, setImportTargetType] = useState<"ingredient" | "menu">("ingredient");
  const [importMode, setImportMode] = useState<"batch" | "single">("batch");
  const [importStep, setImportStep] = useState<"upload" | "preview">("upload");
  const [importFilename, setImportFilename] = useState("");
  const [importPreviewItems, setImportPreviewItems] = useState<ImportPreviewItem[]>([]);

  const [drawerOpen, setDrawerOpen] = useState(false);
  const [drawerType, setDrawerType] = useState<"menu" | "ingredient">("menu");
  const [drawerMenuData, setDrawerMenuData] = useState<{
    filename: string;
    name: string;
    category_type: string;
    ingredientsText: string;
    allergens: AllergenRule[];
    images: string[];
  } | null>(null);
  const [drawerIngData, setDrawerIngData] = useState<{
    filename: string;
    name: string;
    name_en: string;
    category_group: string;
    sub_category: string;
    kcal: string;
    protein_g: string;
    carb_g: string;
    fat_g: string;
    keywords: string;
    origNutrition: Record<string, unknown>;
  } | null>(null);

  const [createModalType, setCreateModalType] = useState<"menu" | "ingredient" | null>(null);
  const [newMenuName, setNewMenuName] = useState("");
  const [newMenuCat, setNewMenuCat] = useState("");
  const [newIngName, setNewIngName] = useState("");
  const [newIngEn, setNewIngEn] = useState("");
  const [newIngMain, setNewIngMain] = useState("");
  const [newIngSub, setNewIngSub] = useState("");
  const [newIngKcal, setNewIngKcal] = useState("0");
  const [newIngPro, setNewIngPro] = useState("0");
  const [newIngCarb, setNewIngCarb] = useState("0");
  const [newIngFat, setNewIngFat] = useState("0");

  const [adminModalOpen, setAdminModalOpen] = useState(false);
  const [adminDataSource, setAdminDataSource] = useState("กำลังโหลด...");
  const [adminsList, setAdminsList] = useState<AdminUser[]>([]);
  const [adminsLoading, setAdminsLoading] = useState(false);
  const [adminsError, setAdminsError] = useState("");
  const [newAdminIdentifier, setNewAdminIdentifier] = useState("");
  const [newAdminDisplayName, setNewAdminDisplayName] = useState("");

  // =========================================================================
  // DATA FETCHING
  // =========================================================================
  const refreshMenusData = async () => {
    const res = await fetch(api("/api/menus"));
    if (res.ok) setAllMenus(await res.json());
  };

  const refreshIngredientsData = async () => {
    const [resAll, resLookup] = await Promise.all([
      fetch(api("/api/ingredients?status=all")),
      fetch(api("/api/ingredients/lookup")),
    ]);
    if (resAll.ok) setAllIngredients(await resAll.json());
    if (resLookup.ok) setIngLookupList(await resLookup.json());
  };

  const refreshSubmissionsData = async () => {
    const res = await fetch(api("/api/submissions"));
    if (res.ok) setAllSubmissions(await res.json());
  };

  const loadSyncPreview = async () => {
    const res = await fetch(api("/api/sync/preview"));
    if (res.ok) setSyncPreview(await res.json());
  };

  useEffect(() => {
    const init = async () => {
      try {
        const [resAl, resMCat, resICat] = await Promise.all([
          fetch(api("/api/allergen-rules")),
          fetch(api("/api/menu-categories")),
          fetch(api("/api/ingredient-categories")),
        ]);
        if (resAl.ok) setAllergenRules(await resAl.json());
        if (resMCat.ok) setMenuCategories(await resMCat.json());
        if (resICat.ok) setIngCategories(await resICat.json());

        await Promise.all([
          refreshMenusData(),
          refreshIngredientsData(),
          refreshSubmissionsData(),
        ]);
      } catch (err) {
        console.error("Failed to initialize Admin Studio:", err);
      }
    };
    init();
  }, []);

  // =========================================================================
  // COMPUTED LISTS & STATS
  // =========================================================================
  const menuStats = useMemo(() => {
    const pending = allMenus.filter((m) => !m.is_complete && !m.is_excluded).length;
    const completed = allMenus.filter((m) => m.is_complete && !m.is_excluded).length;
    const excluded = allMenus.filter((m) => m.is_excluded).length;
    const totalActive = pending + completed;
    const pct = totalActive ? Math.round((completed / totalActive) * 100) : 0;
    return { pending, completed, excluded, totalActive, pct };
  }, [allMenus]);

  const filteredPendingMenus = useMemo(() => {
    const list = allMenus.filter((m) => !m.is_complete && !m.is_excluded);
    const q = menuSearchQuery.trim().toLowerCase();

    if (q) {
      const prefix: MenuSummary[] = [];
      const contains: MenuSummary[] = [];
      list.forEach((m) => {
        const dName = (menuDrafts[m.filename]?.name || m.name || "").trim();
        if (dName.toLowerCase().startsWith(q)) prefix.push({ ...m, _prefix: true });
        else if (dName.toLowerCase().includes(q) || m.filename.toLowerCase().includes(q)) {
          contains.push({ ...m, _prefix: false });
        }
      });
      prefix.sort((a, b) => (a.name || "").localeCompare(b.name || "", "th"));
      return [...prefix, ...contains];
    }

    return [...list].sort((a, b) => {
      const aNew = a.is_new_item ? 1 : 0;
      const bNew = b.is_new_item ? 1 : 0;
      if (aNew !== bNew) return bNew - aNew;
      if (aNew && bNew) return (b.created_at || "").localeCompare(a.created_at || "");
      if (menuSortOrder === "name") return (a.name || "").localeCompare(b.name || "", "th");
      return a.order_idx - b.order_idx;
    });
  }, [allMenus, menuSearchQuery, menuSortOrder, menuDrafts]);

  const filteredTableMenus = useMemo(() => {
    const q = menuTableSearch.trim().toLowerCase();
    let list = allMenus.filter((m) =>
      menuSubTab === "excluded" ? m.is_excluded : m.is_complete && !m.is_excluded
    );
    if (menuTableCatFilter) list = list.filter((m) => m.category_type === menuTableCatFilter);
    if (q) {
      const prefix = list.filter((m) => m.name.toLowerCase().startsWith(q));
      const contains = list.filter(
        (m) =>
          !m.name.toLowerCase().startsWith(q) &&
          (m.name.toLowerCase().includes(q) || m.id.toLowerCase().includes(q))
      );
      list = [...prefix, ...contains];
    }
    return list;
  }, [allMenus, menuSubTab, menuTableSearch, menuTableCatFilter]);

  const ingStats = useMemo(() => {
    const pending = allIngredients.filter((i) => !i.is_curated && !i.is_excluded).length;
    const completed = allIngredients.filter((i) => i.is_curated && !i.is_excluded).length;
    const excluded = allIngredients.filter((i) => i.is_excluded).length;
    return { pending, completed, excluded };
  }, [allIngredients]);

  const ingDisplayList = useMemo(() => {
    const list = allIngredients.filter((i) => !i.is_curated && !i.is_excluded);
    const q = ingSearchQuery.trim().toLowerCase();

    if (q) {
      const prefix: IngredientItem[] = [];
      const contains: IngredientItem[] = [];
      list.forEach((item) => {
        const dName = (ingDrafts[item.filename]?.name || item.name || "").trim();
        const dEn = (ingDrafts[item.filename]?.name_en || item.name_en || "").trim();
        if (dName.toLowerCase().startsWith(q) || dEn.toLowerCase().startsWith(q)) {
          prefix.push({ ...item, _prefix: true });
        } else if (
          dName.toLowerCase().includes(q) ||
          dEn.toLowerCase().includes(q) ||
          (item._id || "").toLowerCase().includes(q)
        ) {
          contains.push({ ...item, _prefix: false });
        }
      });
      prefix.sort((a, b) => (a.name || "").localeCompare(b.name || "", "th"));
      return [...prefix, ...contains];
    }

    return [...list].sort((a, b) => {
      const aNew = a.is_new_item ? 1 : 0;
      const bNew = b.is_new_item ? 1 : 0;
      if (aNew !== bNew) return bNew - aNew;
      if (aNew && bNew) return (b.created_at || "").localeCompare(a.created_at || "");
      return a.filename.localeCompare(b.filename);
    });
  }, [allIngredients, ingSearchQuery, ingDrafts]);

  const filteredTableIngs = useMemo(() => {
    const q = ingTableSearch.trim().toLowerCase();
    let list = allIngredients.filter((i) =>
      ingSubTab === "excluded" ? i.is_excluded : i.is_curated && !i.is_excluded
    );
    if (ingTableCatFilter) list = list.filter((i) => i.category_group === ingTableCatFilter);
    if (q) {
      const prefix = list.filter(
        (i) =>
          (i.name || "").toLowerCase().startsWith(q) ||
          (i.name_en || "").toLowerCase().startsWith(q)
      );
      const contains = list.filter(
        (i) =>
          !(i.name || "").toLowerCase().startsWith(q) &&
          ((i.name || "").toLowerCase().includes(q) ||
            (i.name_en || "").toLowerCase().includes(q) ||
            (i._id || "").toLowerCase().includes(q))
      );
      list = [...prefix, ...contains];
    }
    return list;
  }, [allIngredients, ingSubTab, ingTableSearch, ingTableCatFilter]);

  const filteredSubmissions = useMemo(() => {
    if (subTypeFilter === "all") return allSubmissions;
    return allSubmissions.filter((s) => s.item_type === subTypeFilter);
  }, [allSubmissions, subTypeFilter]);

  const autocompleteMatches = useMemo(() => {
    const q = mNewIngText.trim().toLowerCase();
    if (!q) return [];
    const prefix = ingLookupList.filter((i) => i.name.toLowerCase().startsWith(q));
    const contains = ingLookupList.filter(
      (i) => !i.name.toLowerCase().startsWith(q) && i.name.toLowerCase().includes(q)
    );
    return [...prefix, ...contains].slice(0, 12);
  }, [mNewIngText, ingLookupList]);

  // =========================================================================
  // HELPERS
  // =========================================================================
  const switchMainWorkspace = (ws: "menus" | "ingredients" | "submissions" | "sync") => {
    setActiveWorkspace(ws);
    if (ws === "submissions") refreshSubmissionsData();
    if (ws === "sync") loadSyncPreview();
  };

  const renderDupBadge = (dupInfo?: DuplicateCheck) => {
    if (!dupInfo || dupInfo.match_level === "new") {
      return (
        <View style={[styles.badge, styles.badgeGreen]}>
          <Text style={[styles.badgeText, styles.badgeGreenText]}>รายการใหม่ (ไม่ซ้ำ)</Text>
        </View>
      );
    }
    const names = (dupInfo.matches || []).map((m) => `${m.name} (${m.type})`).join(", ");
    if (dupInfo.match_level === "exact") {
      return (
        <View style={[styles.badge, styles.badgeRed]}>
          <Text style={[styles.badgeText, styles.badgeRedText]}>ซ้ำตรงเป๊ะ: {names}</Text>
        </View>
      );
    }
    return (
      <View style={[styles.badge, styles.badgeAmber]}>
        <Text style={[styles.badgeText, styles.badgeAmberText]}>คล้ายกับ: {names}</Text>
      </View>
    );
  };

  // =========================================================================
  // MENU EDITOR HANDLERS
  // =========================================================================
  const selectMenuToEdit = async (
    filename: string,
    draftsOverride?: Record<string, MenuDraft>
  ) => {
    setCurrentMenuFile(filename);
    const res = await fetch(api(`/api/menu/${filename}`));
    if (!res.ok) return;
    const serverData: MenuDetail = await res.json();
    const activeDrafts = draftsOverride ?? menuDrafts;
    const draft = activeDrafts[filename];
    const data = draft ? { ...serverData, ...draft } : serverData;

    setMenuServerMeta({ is_new_item: serverData.is_new_item, source: serverData.source });
    setMName(data.name || "");
    setMCategory(data.category_type || (menuCategories[0]?.type ?? ""));

    const rawIngs = data.ingredients || [];
    const parsedIngs = rawIngs
      .map((i) => (typeof i === "string" ? i : i.name || i.name_snap || i.ingredient_id || ""))
      .filter(Boolean);
    setMIngredients(parsedIngs);
    setMNewIngText("");
    setMShowAutocomplete(false);

    const existingCats = new Set((data.allergens_summary || []).map((a) => a.parent_category));
    setMAllergens(allergenRules.filter((r) => existingCats.has(r.parent_category)));

    const imgs = data.images || [];
    setMImages([imgs[0] || "", imgs[1] || "", imgs[2] || ""]);
  };

  const syncMenuDraft = (
    overrides: Partial<{
      name: string;
      category_type: string;
      ingredients: string[];
      allergens_summary: AllergenRule[];
      images: string[];
    }> = {}
  ) => {
    if (!currentMenuFile) return;
    const nextDraft: MenuDraft = {
      name: overrides.name !== undefined ? overrides.name : mName,
      category_type: overrides.category_type !== undefined ? overrides.category_type : mCategory,
      ingredients: overrides.ingredients !== undefined ? overrides.ingredients : [...mIngredients],
      allergens_summary:
        overrides.allergens_summary !== undefined ? overrides.allergens_summary : [...mAllergens],
      images: overrides.images !== undefined ? overrides.images : [...mImages],
    };
    updateMenuDrafts((prev) => ({ ...prev, [currentMenuFile]: nextDraft }));
  };

  const discardMenuDraft = async () => {
    if (!currentMenuFile) return;
    const next = { ...menuDrafts };
    delete next[currentMenuFile];
    updateMenuDrafts(() => next);
    await selectMenuToEdit(currentMenuFile, next);
  };

  const addMenuIngredient = (pickedName?: string) => {
    setMShowAutocomplete(false);
    if (pickedName) {
      const next = [...mIngredients, pickedName];
      setMIngredients(next);
      setMNewIngText("");
      syncMenuDraft({ ingredients: next });
      return;
    }
    const val = mNewIngText.trim();
    if (!val) return;
    const items = val
      .split(",")
      .map((s) => s.trim())
      .filter(Boolean);
    const next = [...mIngredients, ...items];
    setMIngredients(next);
    setMNewIngText("");
    syncMenuDraft({ ingredients: next });
  };

  const removeMenuIngredient = (idx: number) => {
    const next = mIngredients.filter((_, i) => i !== idx);
    setMIngredients(next);
    syncMenuDraft({ ingredients: next });
  };

  const toggleMenuAllergen = (rule: AllergenRule, checked: boolean) => {
    const next = checked
      ? [...mAllergens.filter((a) => a.parent_category !== rule.parent_category), rule]
      : mAllergens.filter((a) => a.parent_category !== rule.parent_category);
    setMAllergens(next);
    syncMenuDraft({ allergens_summary: next });
  };

  const saveCurrentMenu = async () => {
    const trimmedName = mName.trim();
    if (!trimmedName) return showAlert("แจ้งเตือน", "กรุณากรอกชื่อเมนูก่อนบันทึกครับ");
    const catObj = menuCategories.find((c) => c.type === mCategory);
    const cleanImages = mImages.map((u) => u.trim()).filter(Boolean);

    const res = await fetch(api("/api/menu/save"), {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        filename: currentMenuFile,
        name: trimmedName,
        category_type: mCategory,
        category_type_label: catObj ? catObj.label : "",
        images: cleanImages,
        ingredients: mIngredients,
        allergens: mAllergens,
      }),
    });

    if (res.ok) {
      updateMenuDrafts((prev) => {
        const next = { ...prev };
        delete next[currentMenuFile];
        return next;
      });
      setMenuServerMeta((prev) => ({ ...prev, is_new_item: false }));
      showToast("บันทึกเมนูสำเร็จ", `บันทึก "${trimmedName}" เรียบร้อยแล้ว`);
      await refreshMenusData();
    }
  };

  const toggleExcludeMenu = async (filename: string, exclude: boolean) => {
    const res = await fetch(api("/api/menu/toggle-exclude"), {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ filename, exclude }),
    });
    if (res.ok) {
      updateMenuDrafts((prev) => {
        const next = { ...prev };
        delete next[filename];
        return next;
      });
      if (filename === currentMenuFile) setCurrentMenuFile("");
      showToast(exclude ? "ซ่อนเมนูเรียบร้อย" : "กู้คืนเมนูแล้ว", filename);
      await refreshMenusData();
    }
  };

  const deleteMenu = (filename: string, menuName: string, onSuccess?: () => void) => {
    showConfirm(
      "ยืนยันลบเมนูถาวร",
      `ยืนยันลบเมนู "${menuName}" ออกจากระบบใช่หรือไม่?\n(การกระทำนี้ไม่สามารถกู้คืนได้)`,
      async () => {
        try {
          const res = await fetch(api(`/api/menu/${encodeURIComponent(filename)}`), {
            method: "DELETE",
          });
          if (res.ok) {
            updateMenuDrafts((prev) => {
              const next = { ...prev };
              delete next[filename];
              return next;
            });
            if (filename === currentMenuFile) setCurrentMenuFile("");
            onSuccess?.();
            showToast("ลบเมนูเรียบร้อย", `ลบ "${menuName}" ออกจากระบบแล้ว`);
            await refreshMenusData();
          } else {
            let errDetail = "ไม่สามารถลบเมนูได้";
            try {
              const data = await res.json();
              errDetail = data.detail || data.message || errDetail;
            } catch {
              // ignore json parse error
            }
            showAlert(
              "ยังลบเมนูบนเซิร์ฟเวอร์ไม่สำเร็จ",
              `${errDetail} (HTTP ${res.status})\nหมายเหตุ: ฝั่ง Backend ต้องมี Endpoint DELETE /api/menu/:filename เพื่อลบออกจากระบบจริง`
            );
          }
        } catch (err) {
          showAlert("ผิดพลาด", `เกิดข้อผิดพลาดในการเชื่อมต่อ: ${err}`);
        }
      },
      true
    );
  };

  const convertMenuToIngredient = (filename: string) => {
    showConfirm(
      "ยืนยันแปลงเป็นวัตถุดิบ",
      "ยืนยันแปลงรายการนี้เป็น 'วัตถุดิบ'?\nรายการจะย้ายไปอยู่ที่แท็บคลังวัตถุดิบทันที",
      async () => {
        const res = await fetch(api("/api/menu/convert-to-ingredient"), {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ filename }),
        });
        if (res.ok) {
          const data = await res.json();
          updateMenuDrafts((prev) => {
            const next = { ...prev };
            delete next[filename];
            return next;
          });
          if (filename === currentMenuFile) setCurrentMenuFile("");
          await Promise.all([refreshMenusData(), refreshIngredientsData()]);

          showToast(
            "แปลงเป็นวัตถุดิบสำเร็จ",
            `ย้าย "${data.name}" ไปยังคลังวัตถุดิบแล้ว`,
            "เปิดดูในหน้าวัตถุดิบ ➔",
            () => {
              switchMainWorkspace("ingredients");
              setIngSubTab("pending");
              setIngSearchQuery("");
              selectIngGroupByList(0, false);
            }
          );
        }
      }
    );
  };

  // =========================================================================
  // INGREDIENT BATCH HANDLERS
  // =========================================================================
  const selectIngGroupByList = (
    gIdx: number,
    isSearchMode = Boolean(ingSearchQuery.trim()),
    customList?: IngredientItem[],
    customDrafts?: Record<string, IngredientItem>
  ) => {
    const step = isSearchMode ? 1 : 5;
    const sourceList = customList ?? ingDisplayList;
    const activeDrafts = customDrafts ?? ingDrafts;
    const start = gIdx * step;
    const chunk = sourceList.slice(start, start + step);

    setIngCurrentGroupIdx(gIdx);
    setIngCollapsed({});
    setIngCurrentGroupItems(
      chunk.map((orig) => {
        const base: IngredientItem = JSON.parse(JSON.stringify(orig));
        return activeDrafts[orig.filename]
          ? { ...base, ...JSON.parse(JSON.stringify(activeDrafts[orig.filename])) }
          : base;
      })
    );
  };

  const updateIngBatchItem = (idx: number, mutator: (item: IngredientItem) => IngredientItem) => {
    setIngCurrentGroupItems((prev) => {
      const next = [...prev];
      const updated = mutator(JSON.parse(JSON.stringify(next[idx])));
      next[idx] = updated;
      updateIngDrafts((dPrev) => ({ ...dPrev, [updated.filename]: updated }));
      return next;
    });
  };

  const saveIngBatch = async () => {
    const toSave = ingCurrentGroupItems.filter((it) => ingChecks[it.filename] ?? true);
    if (toSave.length === 0) return showAlert("แจ้งเตือน", "กรุณาติ๊กเลือกอย่างน้อย 1 รายการครับ");

    const res = await fetch(api("/api/ingredients/save-batch"), {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ items: toSave }),
    });

    if (res.ok) {
      const savedSet = new Set(toSave.map((x) => x.filename));
      const nextDrafts = { ...ingDrafts };
      toSave.forEach((it) => delete nextDrafts[it.filename]);
      updateIngDrafts(() => nextDrafts);

      setIngChecks((prev) => {
        const next = { ...prev };
        toSave.forEach((it) => delete next[it.filename]);
        return next;
      });

      addDailyProgress(toSave.length);
      showToast("บันทึกวัตถุดิบสำเร็จ", `บันทึกแล้ว ${toSave.length} รายการ`);

      const resAll = await fetch(api("/api/ingredients?status=all"));
      const resLookup = await fetch(api("/api/ingredients/lookup"));
      if (resAll.ok) setAllIngredients(await resAll.json());
      if (resLookup.ok) setIngLookupList(await resLookup.json());

      const remaining = ingDisplayList.filter((it) => !savedSet.has(it.filename));
      const step = ingSearchQuery.trim() ? 1 : 5;
      const maxG = Math.ceil(remaining.length / step);
      if (maxG === 0) {
        setIngCurrentGroupIdx(-1);
        setIngCurrentGroupItems([]);
      } else {
        selectIngGroupByList(
          Math.min(ingCurrentGroupIdx, maxG - 1),
          Boolean(ingSearchQuery.trim()),
          remaining,
          nextDrafts
        );
      }
    }
  };

  const toggleExcludeIng = async (filename: string, exclude: boolean) => {
    const res = await fetch(api("/api/ingredients/toggle-exclude"), {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ filename, exclude }),
    });
    if (res.ok) {
      const nextDrafts = { ...ingDrafts };
      delete nextDrafts[filename];
      updateIngDrafts(() => nextDrafts);

      setIngChecks((prev) => {
        const next = { ...prev };
        delete next[filename];
        return next;
      });
      if (exclude) addDailyProgress(1);
      showToast(exclude ? "ติดแท็กไม่เอาเรียบร้อย" : "กู้คืนวัตถุดิบแล้ว", filename);

      await refreshIngredientsData();
      if (ingSubTab === "pending") {
        const remaining = ingDisplayList.filter((it) => it.filename !== filename);
        const step = ingSearchQuery.trim() ? 1 : 5;
        const maxG = Math.ceil(remaining.length / step);
        if (maxG === 0) {
          setIngCurrentGroupIdx(-1);
          setIngCurrentGroupItems([]);
        } else {
          selectIngGroupByList(
            Math.min(ingCurrentGroupIdx, maxG - 1),
            Boolean(ingSearchQuery.trim()),
            remaining,
            nextDrafts
          );
        }
      }
    }
  };

  const convertIngToMenu = (filename: string) => {
    showConfirm(
      "ยืนยันแปลงเป็นเมนูอาหาร",
      "ยืนยันแปลงรายการนี้เป็น 'เมนูอาหาร'?\nรายการจะย้ายไปอยู่ที่แท็บเมนูอาหารทันที",
      async () => {
        const res = await fetch(api("/api/ingredients/convert-to-food"), {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ filename }),
        });
        if (res.ok) {
          const data = await res.json();
          const nextDrafts = { ...ingDrafts };
          delete nextDrafts[filename];
          updateIngDrafts(() => nextDrafts);
          addDailyProgress(1);

          await Promise.all([refreshIngredientsData(), refreshMenusData()]);
          if (ingSubTab === "pending") {
            const remaining = ingDisplayList.filter((it) => it.filename !== filename);
            const step = ingSearchQuery.trim() ? 1 : 5;
            const maxG = Math.ceil(remaining.length / step);
            if (maxG === 0) {
              setIngCurrentGroupIdx(-1);
              setIngCurrentGroupItems([]);
            } else {
              selectIngGroupByList(
                Math.min(ingCurrentGroupIdx, maxG - 1),
                Boolean(ingSearchQuery.trim()),
                remaining,
                nextDrafts
              );
            }
          }

          showToast(
            "แปลงเป็นเมนูอาหารสำเร็จ",
            `ย้าย "${data.name}" ไปยังหน้าเมนูอาหารแล้ว`,
            "เปิดแก้ไขเมนูนี้ทันที ➔",
            () => {
              switchMainWorkspace("menus");
              setMenuSubTab("pending");
              setMenuSearchQuery("");
              selectMenuToEdit(data.new_filename);
            }
          );
        }
      }
    );
  };

  // =========================================================================
  // USER SUBMISSIONS HANDLERS
  // =========================================================================
  const createSubmissionDraft = (s: SubmissionItem): SubmissionEditDraft => {
    const firstMain = Object.keys(ingCategories)[0] || "others_group";
    const curMain =
      s.category_group && ingCategories[s.category_group] ? s.category_group : firstMain;
    const firstSub = Object.keys(ingCategories[curMain]?.subs || {})[0] || "misc";
    const nut = s.nutrition_per_100g || {};
    const sb = s.serving_base || { qty: 100, unit: "g" };
    const existingCats = new Set((s.allergens_summary || []).map((a) => a.parent_category));
    const imgs = Array.isArray(s.images) ? s.images : [];
    const ings = Array.isArray(s.ingredients)
      ? s.ingredients
          .map((i) => (typeof i === "string" ? i : (i as any)?.name || ""))
          .filter(Boolean)
      : [];
    const kws = Array.isArray(s.keywords) ? s.keywords.join(", ") : s.keywords || "";

    return {
      name: s.name || "",
      name_en: s.name_en || "",
      category_type: s.category_type || (menuCategories[0]?.type ?? ""),
      ingredients: ings,
      newIngText: "",
      showAutocomplete: false,
      allergens_summary: allergenRules.filter((r) => existingCats.has(r.parent_category)),
      images: [imgs[0] || "", imgs[1] || "", imgs[2] || ""],
      category_group: curMain,
      sub_category: s.sub_category || firstSub,
      serving_qty: String(sb.qty ?? 100),
      serving_unit: sb.unit || "g",
      kcal: String(nut.kcal ?? 0),
      protein_g: String(nut.protein_g ?? 0),
      carb_g: String(nut.carb_g ?? 0),
      fat_g: String(nut.fat_g ?? 0),
      keywords: kws,
    };
  };

  const toggleExpandSubmission = (s: SubmissionItem) => {
    const nextOpen = !expandedSubs[s.filename];
    if (nextOpen && !subEdits[s.filename]) {
      setSubEdits((ePrev) => ({
        ...ePrev,
        [s.filename]: createSubmissionDraft(s),
      }));
    }
    setExpandedSubs((prev) => ({ ...prev, [s.filename]: nextOpen }));
  };

  const updateSubEdit = (
    filename: string,
    s: SubmissionItem,
    updater: (draft: SubmissionEditDraft) => SubmissionEditDraft
  ) => {
    setSubEdits((prev) => {
      const base = prev[filename] ?? createSubmissionDraft(s);
      return { ...prev, [filename]: updater(base) };
    });
  };

  const getSubAutocomplete = (query: string) => {
    const q = query.trim().toLowerCase();
    if (!q) return [];
    const prefix = ingLookupList.filter((i) => i.name.toLowerCase().startsWith(q));
    const contains = ingLookupList.filter(
      (i) => !i.name.toLowerCase().startsWith(q) && i.name.toLowerCase().includes(q)
    );
    return [...prefix, ...contains].slice(0, 12);
  };

  const openReplyModal = (s: SubmissionItem) => {
    setReplyTarget(s);
    setReplyText("");
  };

  const saveSubmissionReply = (alsoReject = false) => {
    if (!replyTarget) return;
    const msg = replyText.trim();
    if (!msg) return showAlert("แจ้งเตือน", "กรุณาพิมพ์ข้อความตอบกลับก่อนบันทึกครับ");

    const entry: SubmissionReplyItem = {
      message: msg,
      created_at: new Date().toLocaleString("th-TH"),
    };
    const nextMap: Record<string, SubmissionReplyItem[]> = {
      ...subReplies,
      [replyTarget.filename]: [...(subReplies[replyTarget.filename] || []), entry],
    };
    setSubReplies(nextMap);
    setStorageItem(SUB_REPLIES_KEY, JSON.stringify(nextMap));

    const targetFilename = replyTarget.filename;
    const targetName = replyTarget.name;
    setReplyText("");
    setReplyTarget(null);

    if (alsoReject) {
      showToast("บันทึกข้อความตอบกลับแล้ว", `กำลังปฏิเสธรายการ "${targetName}"`);
      rejectSubmission(targetFilename);
    } else {
      showToast(
        "บันทึกข้อความตอบกลับแล้ว",
        `เก็บข้อความสำหรับ "${targetName}" ไว้ในเครื่อง (รอเชื่อม API ในอนาคต)`
      );
    }
  };

  const approveSubmission = async (
    filename: string,
    targetType: "menu" | "ingredient",
    autoCurate: boolean
  ) => {
    const draft = subEdits[filename];
    const updatedPayload = draft
      ? targetType === "menu"
        ? {
            name: draft.name.trim(),
            name_en: draft.name_en.trim(),
            category_type: draft.category_type,
            category_type_label:
              menuCategories.find((c) => c.type === draft.category_type)?.label || "",
            ingredients: draft.ingredients,
            allergens_summary: draft.allergens_summary,
            images: draft.images.map((u) => u.trim()).filter(Boolean),
          }
        : {
            name: draft.name.trim(),
            name_en: draft.name_en.trim(),
            category_group: draft.category_group,
            category_group_label: ingCategories[draft.category_group]?.label || "",
            sub_category: draft.sub_category,
            sub_category_label:
              ingCategories[draft.category_group]?.subs[draft.sub_category] || "",
            serving_base: {
              qty: parseFloat(draft.serving_qty) || 0,
              unit: draft.serving_unit || "g",
            },
            nutrition_per_100g: {
              kcal: parseFloat(draft.kcal) || 0,
              protein_g: parseFloat(draft.protein_g) || 0,
              carb_g: parseFloat(draft.carb_g) || 0,
              fat_g: parseFloat(draft.fat_g) || 0,
            },
            keywords: draft.keywords
              .split(",")
              .map((k) => k.trim())
              .filter(Boolean),
          }
      : undefined;

    const res = await fetch(api("/api/submissions/approve"), {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        filename,
        target_type: targetType,
        auto_curate: autoCurate,
        ...(updatedPayload ? { updated_data: updatedPayload } : {}),
      }),
    });
    if (res.ok) {
      const data = await res.json();
      setExpandedSubs((prev) => {
        const next = { ...prev };
        delete next[filename];
        return next;
      });
      setSubEdits((prev) => {
        const next = { ...prev };
        delete next[filename];
        return next;
      });
      await Promise.all([refreshSubmissionsData(), refreshMenusData(), refreshIngredientsData()]);

      if (!autoCurate) {
        if (data.target_type === "menu") {
          switchMainWorkspace("menus");
          setMenuSubTab("pending");
          setMenuSearchQuery("");
          selectMenuToEdit(data.new_filename);
        } else {
          switchMainWorkspace("ingredients");
          setIngSubTab("pending");
          setIngSearchQuery("");
          setIngCurrentGroupIdx(-1);
        }
        showToast("นำเข้าคิวแก้ไขแล้ว", `เปิด "${data.name}" เพื่อให้แอดมินปรับเพิ่มเติม`);
      } else {
        showToast("อนุมัติเข้าคลังเรียบร้อย", `เพิ่ม "${data.name}" เข้าสู่ระบบหลักแล้ว`);
      }
    }
  };

  const rejectSubmission = (filename: string) => {
    showConfirm("ยืนยันการลบ", "ยืนยันปฏิเสธและลบคำร้องนี้ทิ้งใช่หรือไม่?", async () => {
      const res = await fetch(api(`/api/submissions/${filename}`), { method: "DELETE" });
      if (res.ok) {
        setExpandedSubs((prev) => {
          const next = { ...prev };
          delete next[filename];
          return next;
        });
        setSubEdits((prev) => {
          const next = { ...prev };
          delete next[filename];
          return next;
        });
        showToast("ลบคำร้องเรียบร้อย", filename);
        await refreshSubmissionsData();
      }
    }, true);
  };

  const submitSimUserSubmission = async () => {
    const name = simSubName.trim();
    if (!name) return showAlert("แจ้งเตือน", "กรุณากรอกชื่อรายการจำลองครับ");
    const ings = simSubIngs
      .split(",")
      .map((s) => s.trim())
      .filter(Boolean);
    const imgUrl = simSubImg.trim();

    const res = await fetch(api("/api/submissions/receive"), {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        item_type: simSubType,
        name,
        kcal: parseFloat(simSubKcal) || 0,
        protein_g: parseFloat(simSubPro) || 0,
        carb_g: parseFloat(simSubCarb) || 0,
        fat_g: parseFloat(simSubFat) || 0,
        ingredients: ings,
        images: imgUrl ? [imgUrl] : [],
        submitted_by: "user_demo_01",
      }),
    });

    if (res.ok) {
      setSimSubModalOpen(false);
      await refreshSubmissionsData();
      showToast("ได้รับข้อเสนอใหม่จากผู้ใช้", `ตรวจเช็กความซ้ำซ้อนให้ "${name}" เรียบร้อยแล้ว`);
    }
  };

  // =========================================================================
  // FILE IMPORTER HANDLERS (CROSS-PLATFORM)
  // =========================================================================
  const openImportModal = (defaultTarget?: "ingredient" | "menu") => {
    setImportTargetType(defaultTarget || (activeWorkspace === "menus" ? "menu" : "ingredient"));
    setImportPreviewItems([]);
    setImportStep("upload");
    setImportModalOpen(true);
  };

  const triggerPickImportFile = () => {
    if (Platform.OS === "web" && typeof document !== "undefined") {
      const input = document.createElement("input");
      input.type = "file";
      input.accept = ".xlsx,.xls,.csv,.json,.txt";
      input.onchange = async (e: Event) => {
        const target = e.target as HTMLInputElement;
        const file = target.files?.[0];
        if (!file) return;
        const formData = new FormData();
        formData.append("file", file);
        formData.append("target_type", importTargetType);
        formData.append("import_mode", importMode);

        try {
          const res = await fetch(api("/api/import/preview"), {
            method: "POST",
            body: formData,
          });
          const data = await res.json();
          if (!res.ok) {
            showAlert("ผิดพลาด", data.detail || "ไม่สามารถอ่านไฟล์ได้");
            return;
          }
          setImportFilename(data.filename);
          setImportPreviewItems(
            (data.items || []).map((it: ImportPreviewItem) => ({ ...it, _selected: it.is_valid }))
          );
          setImportStep("preview");
        } catch (err) {
          showAlert("ผิดพลาด", `เกิดข้อผิดพลาดในการเชื่อมต่อ: ${err}`);
        }
      };
      input.click();
    } else {
      showAlert(
        "รองรับบนเบราว์เซอร์ / Expo Web",
        "ฟีเจอร์เลือกไฟล์จากเครื่องรองรับการใช้งานบนหน้าเว็บ Admin Studio ครับ"
      );
    }
  };

  const downloadSampleCsv = () => {
    if (Platform.OS !== "web" || typeof document === "undefined") {
      showAlert("แจ้งเตือน", "การดาวน์โหลดไฟล์ตัวอย่างรองรับบนหน้าเว็บครับ");
      return;
    }
    let csvContent = "\uFEFF";
    if (importTargetType === "ingredient") {
      csvContent += "name,name_en,kcal,protein_g,carb_g,fat_g,keywords\n";
      csvContent += 'อกไก่ลอกหนัง,Chicken breast skinless,165,31,0,3.6,"อกไก่, เนื้อไก่"\n';
      csvContent += 'ข้าวหอมมะลิหุงสุก,Cooked jasmine rice,130,2.7,28,0.3,"ข้าวสวย, ข้าวหอมมะลิ"\n';
    } else {
      csvContent += "name,name_en,category_type,ingredients,images\n";
      csvContent += 'ข้าวผัดกุ้ง,Shrimp Fried Rice,single_dish,"ข้าวสวย, กุ้งสด, ไข่ไก่, กระเทียม, ซีอิ๊วขาว",\n';
      csvContent += 'ต้มยำกุ้งน้ำข้น,Tom Yum Goong,soup_curry,"กุ้งแม่น้ำ, ข่า, ตะไคร้, ใบมะกรูด, เห็ดฟาง, น้ำพริกเผา, นมข้นจืด",\n';
    }
    const blob = new Blob([csvContent], { type: "text/csv;charset=utf-8;" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download =
      importTargetType === "ingredient" ? "sample_ingredients.csv" : "sample_menus.csv";
    a.click();
    URL.revokeObjectURL(url);
  };

  const commitImportToQueue = async () => {
    const selectedItems = importPreviewItems.filter((it) => it._selected);
    if (selectedItems.length === 0) return;

    const res = await fetch(api("/api/import/commit"), {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ target_type: importTargetType, items: selectedItems }),
    });

    if (res.ok) {
      const data = await res.json();
      setImportModalOpen(false);
      if (importTargetType === "menu") {
        await refreshMenusData();
        switchMainWorkspace("menus");
        setMenuSubTab("pending");
        setMenuSearchQuery("");
        if (data.created && data.created[0]) {
          selectMenuToEdit(data.created[0].filename);
        }
      } else {
        await refreshIngredientsData();
        switchMainWorkspace("ingredients");
        setIngSubTab("pending");
        setIngSearchQuery("");
        setIngCurrentGroupIdx(-1);
      }
      showToast(
        `นำเข้าสำเร็จ ${data.imported_count} รายการ`,
        "ติดป้าย 'ใหม่ล่าสุด' ไว้บนสุดของคิวรอจัดการเรียบร้อยแล้ว"
      );
    }
  };

  // =========================================================================
  // SLIDE-OVER DRAWER HANDLERS
  // =========================================================================
  const openMenuDrawer = async (filename: string) => {
    const res = await fetch(api(`/api/menu/${filename}`));
    if (!res.ok) return;
    const data: MenuDetail = await res.json();
    const drawerIngs = (data.ingredients || [])
      .map((i) => (typeof i === "string" ? i : i.name || ""))
      .filter(Boolean);
    const existingCats = new Set((data.allergens_summary || []).map((a) => a.parent_category));
    const imgs = data.images || [];

    setDrawerType("menu");
    setDrawerIngData(null);
    setDrawerMenuData({
      filename,
      name: data.name || "",
      category_type: data.category_type || (menuCategories[0]?.type ?? ""),
      ingredientsText: drawerIngs.join(", "),
      allergens: allergenRules.filter((r) => existingCats.has(r.parent_category)),
      images: [imgs[0] || "", imgs[1] || "", imgs[2] || ""],
    });
    setDrawerOpen(true);
  };

  const saveMenuDrawer = async () => {
    if (!drawerMenuData) return;
    const catObj = menuCategories.find((c) => c.type === drawerMenuData.category_type);
    const ings = drawerMenuData.ingredientsText
      .split(",")
      .map((s) => s.trim())
      .filter(Boolean);
    const images = drawerMenuData.images.map((i) => i.trim()).filter(Boolean);

    const res = await fetch(api("/api/menu/save"), {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        filename: drawerMenuData.filename,
        name: drawerMenuData.name.trim(),
        category_type: drawerMenuData.category_type,
        category_type_label: catObj ? catObj.label : "",
        images,
        ingredients: ings,
        allergens: drawerMenuData.allergens,
      }),
    });
    if (res.ok) {
      setDrawerOpen(false);
      showToast("อัปเดตเมนูเรียบร้อย", drawerMenuData.name.trim());
      await refreshMenusData();
    }
  };

  const openIngDrawer = (filename: string) => {
    const item = allIngredients.find((i) => i.filename === filename);
    if (!item) return;
    const curMain = ingCategories[item.category_group]
      ? item.category_group
      : Object.keys(ingCategories)[0] || "others_group";
    const nut = item.nutrition_per_100g || {};
    const kws = Array.isArray(item.keywords) ? item.keywords.join(", ") : item.keywords || "";

    setDrawerType("ingredient");
    setDrawerMenuData(null);
    setDrawerIngData({
      filename,
      name: item.name || "",
      name_en: item.name_en || "",
      category_group: curMain,
      sub_category:
        item.sub_category || Object.keys(ingCategories[curMain]?.subs || {})[0] || "misc",
      kcal: String(nut.kcal ?? 0),
      protein_g: String(nut.protein_g ?? 0),
      carb_g: String(nut.carb_g ?? 0),
      fat_g: String(nut.fat_g ?? 0),
      keywords: kws,
      origNutrition: { ...nut },
    });
    setDrawerOpen(true);
  };

  const saveIngDrawer = async () => {
    if (!drawerIngData) return;
    const mainObj = ingCategories[drawerIngData.category_group];
    const updated = {
      filename: drawerIngData.filename,
      name: drawerIngData.name.trim(),
      name_en: drawerIngData.name_en.trim(),
      category_group: drawerIngData.category_group,
      category_group_label: mainObj ? mainObj.label : "",
      sub_category: drawerIngData.sub_category,
      sub_category_label: mainObj?.subs[drawerIngData.sub_category] || "",
      nutrition_per_100g: {
        ...drawerIngData.origNutrition,
        kcal: parseFloat(drawerIngData.kcal) || 0,
        protein_g: parseFloat(drawerIngData.protein_g) || 0,
        carb_g: parseFloat(drawerIngData.carb_g) || 0,
        fat_g: parseFloat(drawerIngData.fat_g) || 0,
      },
      keywords: drawerIngData.keywords,
    };

    const res = await fetch(api("/api/ingredients/save-batch"), {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ items: [updated] }),
    });
    if (res.ok) {
      setDrawerOpen(false);
      showToast("อัปเดตวัตถุดิบเรียบร้อย", updated.name);
      await refreshIngredientsData();
    }
  };

  // =========================================================================
  // CREATE NEW ITEM HANDLERS
  // =========================================================================
  const openCreateModal = (type: "menu" | "ingredient") => {
    if (type === "menu") {
      setNewMenuName("");
      setNewMenuCat(menuCategories[0]?.type || "");
    } else {
      const firstMain = Object.keys(ingCategories)[0] || "others_group";
      const firstSub = Object.keys(ingCategories[firstMain]?.subs || {})[0] || "misc";
      setNewIngName("");
      setNewIngEn("");
      setNewIngMain(firstMain);
      setNewIngSub(firstSub);
      setNewIngKcal("0");
      setNewIngPro("0");
      setNewIngCarb("0");
      setNewIngFat("0");
    }
    setCreateModalType(type);
  };

  const submitCreateMenu = async () => {
    const name = newMenuName.trim();
    if (!name) return showAlert("แจ้งเตือน", "กรุณากรอกชื่อเมนูครับ");
    const catObj = menuCategories.find((c) => c.type === newMenuCat);

    const res = await fetch(api("/api/menu/create"), {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        name,
        category_type: newMenuCat,
        category_type_label: catObj ? catObj.label : "",
      }),
    });
    if (res.ok) {
      const data = await res.json();
      setCreateModalType(null);
      await refreshMenusData();
      switchMainWorkspace("menus");
      setMenuSubTab("pending");
      setMenuSearchQuery("");
      selectMenuToEdit(data.filename);
      showToast("สร้างเมนูใหม่เรียบร้อย", `ติดป้าย 'ใหม่ล่าสุด' ให้ "${name}" แล้ว`);
    }
  };

  const submitCreateIngredient = async () => {
    const name = newIngName.trim();
    if (!name) return showAlert("แจ้งเตือน", "กรุณากรอกชื่อวัตถุดิบครับ");

    const res = await fetch(api("/api/ingredients/create"), {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        name,
        name_en: newIngEn.trim(),
        category_group: newIngMain,
        sub_category: newIngSub,
        kcal: parseFloat(newIngKcal) || 0,
        protein_g: parseFloat(newIngPro) || 0,
        carb_g: parseFloat(newIngCarb) || 0,
        fat_g: parseFloat(newIngFat) || 0,
      }),
    });
    if (res.ok) {
      setCreateModalType(null);
      await refreshIngredientsData();
      switchMainWorkspace("ingredients");
      setIngSubTab("pending");
      setIngSearchQuery("");
      setIngCurrentGroupIdx(-1);
      showToast("สร้างวัตถุดิบใหม่เรียบร้อย", "ติดป้าย 'ใหม่ล่าสุด' ไว้บนสุดของคิวรอตรวจสอบแล้ว");
    }
  };

  // =========================================================================
  // MONGODB SYNC HANDLER
  // =========================================================================
  const runMongoSync = () => {
    if (!chkSyncIng && !chkSyncMenu) {
      return showAlert("แจ้งเตือน", "กรุณาติ๊กเลือกอย่างน้อย 1 ส่วนที่จะอัปโหลดครับ");
    }
    showConfirm(
      "ยืนยันซิงค์ MongoDB",
      "ยืนยันการอัปโหลดและซิงค์ข้อมูลขึ้น MongoDB Atlas ใช่หรือไม่?",
      async () => {
        setIsSyncing(true);
        setSyncLogText("กำลังประมวลผล...");
        try {
          const res = await fetch(api("/api/sync/execute"), {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({
              sync_ingredients: chkSyncIng,
              sync_menus: chkSyncMenu,
              menus_collection: syncMenuColName.trim() || "MasterFoods",
            }),
          });
          const data = await res.json();
          if (res.ok) {
            setSyncLogText(
              (data.logs || []).join("\n") + "\n\nเสร็จสิ้นกระบวนการซิงค์ข้อมูลสมบูรณ์"
            );
            showToast("ซิงค์ MongoDB สำเร็จ", "อัปเดตข้อมูลขึ้น Database เรียบร้อยแล้ว");
          } else {
            setSyncLogText(`เกิดข้อผิดพลาด: ${data.detail}`);
          }
        } catch (e) {
          setSyncLogText(`ไม่สามารถเชื่อมต่อเซิร์ฟเวอร์ได้: ${e}`);
        } finally {
          setIsSyncing(false);
        }
      }
    );
  };

  // =========================================================================
  // ADMIN MANAGEMENT HANDLERS
  // =========================================================================
  const loadAdminsList = async () => {
    setAdminsLoading(true);
    setAdminsError("");
    try {
      const res = await fetch(api("/api/admins"));
      const data = await res.json();
      setAdminsList(data.admins || []);
      setAdminDataSource(
        data.source === "mongodb" ? "เชื่อมต่อ MongoDB จริง" : "โหมดจำลอง (Local)"
      );
    } catch (e) {
      setAdminsError(`โหลดข้อมูลไม่สำเร็จ: ${e}`);
    } finally {
      setAdminsLoading(false);
    }
  };

  const openAdminModal = () => {
    setNewAdminIdentifier("");
    setNewAdminDisplayName("");
    setAdminModalOpen(true);
    loadAdminsList();
  };

  const promoteUserToAdmin = async () => {
    const ident = newAdminIdentifier.trim();
    if (!ident) return showAlert("แจ้งเตือน", "กรุณากรอก Email หรือ Username ของผู้ใช้ครับ");
    try {
      const res = await fetch(api("/api/admins/promote"), {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ identifier: ident, name: newAdminDisplayName.trim() }),
      });
      const data = await res.json();
      if (!res.ok) return showAlert("ผิดพลาด", data.detail || "ไม่สามารถตั้งเป็นแอดมินได้");
      setNewAdminIdentifier("");
      setNewAdminDisplayName("");
      showToast("เพิ่มแอดมินเรียบร้อย", data.message);
      await loadAdminsList();
    } catch (e) {
      showAlert("ผิดพลาด", `เกิดข้อผิดพลาด: ${e}`);
    }
  };

  const demoteAdmin = (userId: string, name: string) => {
    showConfirm(
      "ยืนยันถอดสิทธิ์แอดมิน",
      `ยืนยันถอดสิทธิ์แอดมินของ "${name}" กลับเป็นผู้ใช้งานทั่วไป (User) ใช่หรือไม่?`,
      async () => {
        try {
          const res = await fetch(api("/api/admins/demote"), {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({ user_id: userId, current_admin_id: currentAdminId }),
          });
          const data = await res.json();
          if (!res.ok) return showAlert("ผิดพลาด", data.detail || "ไม่สามารถถอดสิทธิ์ได้");
          showToast("ถอดสิทธิ์เรียบร้อย", data.message);
          await loadAdminsList();
        } catch (e) {
          showAlert("ผิดพลาด", `เกิดข้อผิดพลาด: ${e}`);
        }
      }
    );
  };

  // =========================================================================
  // PAGINATION SLICES
  // =========================================================================
  const menuMaxPage = Math.max(1, Math.ceil(filteredTableMenus.length / TABLE_PAGE_SIZE));
  const safeMenuPage = Math.min(menuTablePage, menuMaxPage);
  const menuPageItems = filteredTableMenus.slice(
    (safeMenuPage - 1) * TABLE_PAGE_SIZE,
    safeMenuPage * TABLE_PAGE_SIZE
  );

  const ingMaxPage = Math.max(1, Math.ceil(filteredTableIngs.length / TABLE_PAGE_SIZE));
  const safeIngPage = Math.min(ingTablePage, ingMaxPage);
  const ingPageItems = filteredTableIngs.slice(
    (safeIngPage - 1) * TABLE_PAGE_SIZE,
    safeIngPage * TABLE_PAGE_SIZE
  );

  const selectedIngBatchCount = ingCurrentGroupItems.filter(
    (it) => ingChecks[it.filename] ?? true
  ).length;
  const selectedImportCount = importPreviewItems.filter((it) => it._selected).length;

  // =========================================================================
  // RENDER
  // =========================================================================
  return (
    <View style={styles.root}>
      {/* ================= GLOBAL TOP NAVBAR ================= */}
      <View style={styles.navbar}>
        <View style={styles.brandRow}>
          <Text style={styles.brandText}>Nutrition Admin Studio</Text>
        </View>

        <View style={styles.navTabsWrap}>
          {[
            { key: "menus", label: "เมนูอาหาร", count: menuStats.pending },
            { key: "ingredients", label: "คลังวัตถุดิบ", count: ingStats.pending },
            {
              key: "submissions",
              label: "ข้อเสนอจากผู้ใช้",
              count: allSubmissions.length,
              isPending: true,
            },
            { key: "sync", label: "ซิงค์ MongoDB", count: null },
          ].map((tab) => {
            const isActive = activeWorkspace === tab.key;
            return (
              <Pressable
                key={tab.key}
                onPress={() => switchMainWorkspace(tab.key as any)}
                style={({ hovered }: any) => [
                  styles.navTab,
                  hovered && !isActive && styles.navTabHover,
                  isActive && styles.navTabActive,
                ]}
              >
                {({ hovered }: any) => {
                  const isHighlighted = isActive || hovered;
                  return (
                    <>
                      <View
                        style={[
                          styles.navDot,
                          isActive && styles.navDotActive,
                        ]}
                      />
                      <Text
                        style={[
                          styles.navTabText,
                          isHighlighted && styles.navTabTextActive,
                        ]}
                      >
                        {tab.label}
                      </Text>
                      {tab.count !== null && (
                        <View
                          style={[
                            tab.isPending && tab.count > 0
                              ? styles.navPillAmber
                              : isHighlighted
                              ? styles.navPillActive
                              : styles.navPill,
                          ]}
                        >
                          <Text
                            style={
                              tab.isPending && tab.count > 0
                                ? styles.navPillTextActive
                                : isHighlighted
                                ? styles.navPillTextActive
                                : styles.navPillText
                            }
                          >
                            {tab.count}
                          </Text>
                        </View>
                      )}
                    </>
                  );
                }}
              </Pressable>
            );
          })}
        </View>

        <View style={styles.navActions}>
          <TouchableOpacity style={styles.btnNavSoft} onPress={() => openImportModal()}>
            <Text style={styles.btnNavSoftText}>นำเข้า / แปลงไฟล์</Text>
          </TouchableOpacity>
          <TouchableOpacity style={styles.btnNavSoftAlt} onPress={() => openCreateModal("menu")}>
            <Text style={styles.btnNavSoftAltText}>+ เมนูใหม่</Text>
          </TouchableOpacity>
          <TouchableOpacity
            style={styles.btnNavSoftAlt}
            onPress={() => openCreateModal("ingredient")}
          >
            <Text style={styles.btnNavSoftAltText}>+ วัตถุดิบใหม่</Text>
          </TouchableOpacity>
          <TouchableOpacity style={styles.btnNavSoftPurple} onPress={openAdminModal}>
            <Text style={styles.btnNavSoftPurpleText}>จัดการแอดมิน</Text>
          </TouchableOpacity>
        </View>
      </View>

      {/* =====================================================================
           WORKSPACE 1: จัดการเมนูอาหาร (MASTER FOODS)
           ===================================================================== */}
      {activeWorkspace === "menus" && (
        <View style={{ flex: 1 }}>
          <View style={styles.subTopbar}>
            <View style={styles.subTabsRow}>
              <TouchableOpacity
                style={[
                  styles.subTab,
                  styles.subTabPending,
                  menuSubTab === "pending" && styles.subTabPendingActive,
                ]}
                onPress={() => {
                  setMenuSubTab("pending");
                  setMenuTablePage(1);
                }}
              >
                <Text
                  style={[
                    styles.subTabText,
                    { color: menuSubTab === "pending" ? "#ffffff" : "#92400e" },
                  ]}
                >
                  รอจัดการ ({menuStats.pending})
                </Text>
              </TouchableOpacity>

              <TouchableOpacity
                style={[
                  styles.subTab,
                  styles.subTabGreen,
                  menuSubTab === "completed" && styles.subTabGreenActive,
                ]}
                onPress={() => {
                  setMenuSubTab("completed");
                  setMenuTablePage(1);
                }}
              >
                <Text
                  style={[
                    styles.subTabText,
                    { color: menuSubTab === "completed" ? "#ffffff" : "#166534" },
                  ]}
                >
                  เสร็จสมบูรณ์แล้ว ({menuStats.completed})
                </Text>
              </TouchableOpacity>

              <TouchableOpacity
                style={[
                  styles.subTab,
                  styles.subTabRed,
                  menuSubTab === "excluded" && styles.subTabRedActive,
                ]}
                onPress={() => {
                  setMenuSubTab("excluded");
                  setMenuTablePage(1);
                }}
              >
                <Text
                  style={[
                    styles.subTabText,
                    { color: menuSubTab === "excluded" ? "#ffffff" : "#991b1b" },
                  ]}
                >
                  ไม่เอา ({menuStats.excluded})
                </Text>
              </TouchableOpacity>
            </View>
          </View>

          {menuSubTab === "pending" ? (
            <View style={isWideScreen ? styles.splitBody : styles.splitBodyMobile}>
              {/* Sidebar */}
              <View style={isWideScreen ? styles.sidebar : styles.sidebarMobile}>
                <View style={styles.sidebarHeader}>
                  <View style={styles.searchWrapper}>
                    <TextInput
                      style={styles.searchInput}
                      value={menuSearchQuery}
                      placeholder="ค้นหาชื่อเมนู (ขึ้นต้นตรงมาก่อน)..."
                      placeholderTextColor={COLORS.muted}
                      onChangeText={setMenuSearchQuery}
                    />
                    {menuSearchQuery.length > 0 && (
                      <TouchableOpacity
                        style={styles.searchClearBtn}
                        onPress={() => setMenuSearchQuery("")}
                      >
                        <Text style={{ color: COLORS.muted, fontSize: 13 }}>✕</Text>
                      </TouchableOpacity>
                    )}
                  </View>

                  <View
                    style={{
                      flexDirection: "row",
                      justifyContent: "space-between",
                      alignItems: "center",
                    }}
                  >
                    <Text style={{ fontSize: 11, color: COLORS.muted }}>จัดกลุ่มละ 5 รายการ</Text>
                    <View style={{ flexDirection: "row", gap: 4 }}>
                      <TouchableOpacity
                        style={[
                          styles.selectChip,
                          { paddingVertical: 2, paddingHorizontal: 7 },
                          menuSortOrder === "default" && styles.selectChipActive,
                        ]}
                        onPress={() => setMenuSortOrder("default")}
                      >
                        <Text
                          style={[
                            styles.selectChipText,
                            { fontSize: 10.5 },
                            menuSortOrder === "default" && styles.selectChipTextActive,
                          ]}
                        >
                          ใหม่ล่าสุด
                        </Text>
                      </TouchableOpacity>
                      <TouchableOpacity
                        style={[
                          styles.selectChip,
                          { paddingVertical: 2, paddingHorizontal: 7 },
                          menuSortOrder === "name" && styles.selectChipActive,
                        ]}
                        onPress={() => setMenuSortOrder("name")}
                      >
                        <Text
                          style={[
                            styles.selectChipText,
                            { fontSize: 10.5 },
                            menuSortOrder === "name" && styles.selectChipTextActive,
                          ]}
                        >
                          ชื่อ ก-ฮ
                        </Text>
                      </TouchableOpacity>
                    </View>
                  </View>
                </View>

                <ScrollView style={styles.listContainer}>
                  {filteredPendingMenus.length === 0 ? (
                    <Text
                      style={{
                        textAlign: "center",
                        padding: 30,
                        color: COLORS.muted,
                        fontSize: 12,
                      }}
                    >
                      ไม่พบรายการเมนูในคิวนี้
                    </Text>
                  ) : menuSearchQuery.trim() ? (
                    filteredPendingMenus.map((m) => {
                      const isDirty = menuDrafts[m.filename] !== undefined;
                      const displayName = menuDrafts[m.filename]?.name || m.name;
                      const ingCount = menuDrafts[m.filename]?.ingredients
                        ? menuDrafts[m.filename].ingredients.length
                        : m.ing_count;
                      return (
                        <TouchableOpacity
                          key={m.filename}
                          style={[
                            styles.groupCard,
                            m.filename === currentMenuFile && styles.groupCardActiveMenu,
                            isDirty && styles.groupCardDirty,
                          ]}
                          onPress={() => selectMenuToEdit(m.filename)}
                        >
                          <View style={styles.groupTitleRow}>
                            <Text style={styles.groupTitleText}>{displayName}</Text>
                            <View style={styles.badgeRow}>
                              {m.source === "user_submission" && (
                                <View style={[styles.badge, styles.badgeUser]}>
                                  <Text style={[styles.badgeText, styles.badgeUserText]}>
                                    จากผู้ใช้
                                  </Text>
                                </View>
                              )}
                              {m.is_new_item && (
                                <View style={[styles.badge, styles.badgeLatest]}>
                                  <Text style={[styles.badgeText, styles.badgeLatestText]}>
                                    ใหม่ล่าสุด
                                  </Text>
                                </View>
                              )}
                              {m._prefix && (
                                <View style={[styles.badge, styles.badgePrefix]}>
                                  <Text style={[styles.badgeText, styles.badgePrefixText]}>
                                    ขึ้นต้นตรง
                                  </Text>
                                </View>
                              )}
                              {isDirty && (
                                <View style={[styles.badge, styles.badgeDraft]}>
                                  <Text style={[styles.badgeText, styles.badgeDraftText]}>
                                    แก้ค้าง
                                  </Text>
                                </View>
                              )}
                            </View>
                          </View>
                          <Text style={styles.groupSubText}>
                            {m.id} • วัตถุดิบ: {ingCount}
                          </Text>
                        </TouchableOpacity>
                      );
                    })
                  ) : (
                    Array.from({ length: Math.ceil(filteredPendingMenus.length / 5) }, (_, gIdx) => {
                      const chunk = filteredPendingMenus.slice(gIdx * 5, gIdx * 5 + 5);
                      const hasDraft = chunk.some((m) => menuDrafts[m.filename] !== undefined);
                      const hasNew = chunk.some((m) => m.is_new_item);
                      return (
                        <View key={gIdx} style={{ marginBottom: 10 }}>
                          <View
                            style={{
                              flexDirection: "row",
                              justifyContent: "space-between",
                              alignItems: "center",
                              paddingVertical: 4,
                              paddingHorizontal: 2,
                            }}
                          >
                            <Text
                              style={{
                                fontSize: 11,
                                fontWeight: "600",
                                color: COLORS.textSecondary,
                              }}
                            >
                              ชุดที่ {gIdx + 1} ({gIdx * 5 + 1}-{gIdx * 5 + chunk.length})
                            </Text>
                            <View style={styles.badgeRow}>
                              {hasNew && (
                                <View style={[styles.badge, styles.badgeLatest]}>
                                  <Text style={[styles.badgeText, styles.badgeLatestText]}>
                                    ใหม่ล่าสุด
                                  </Text>
                                </View>
                              )}
                              {hasDraft && (
                                <View style={[styles.badge, styles.badgeDraft]}>
                                  <Text style={[styles.badgeText, styles.badgeDraftText]}>
                                    มีแก้ค้าง
                                  </Text>
                                </View>
                              )}
                            </View>
                          </View>

                          {chunk.map((m) => {
                            const isDirty = menuDrafts[m.filename] !== undefined;
                            const displayName = menuDrafts[m.filename]?.name || m.name;
                            const ingCount = menuDrafts[m.filename]?.ingredients
                              ? menuDrafts[m.filename].ingredients.length
                              : m.ing_count;
                            return (
                              <TouchableOpacity
                                key={m.filename}
                                style={[
                                  styles.groupCard,
                                  m.filename === currentMenuFile && styles.groupCardActiveMenu,
                                  isDirty && styles.groupCardDirty,
                                ]}
                                onPress={() => selectMenuToEdit(m.filename)}
                              >
                                <View style={styles.groupTitleRow}>
                                  <Text style={styles.groupTitleText}>{displayName}</Text>
                                  <View style={styles.badgeRow}>
                                    {m.source === "user_submission" && (
                                      <View style={[styles.badge, styles.badgeUser]}>
                                        <Text style={[styles.badgeText, styles.badgeUserText]}>
                                          จากผู้ใช้
                                        </Text>
                                      </View>
                                    )}
                                    {m.is_new_item && (
                                      <View style={[styles.badge, styles.badgeLatest]}>
                                        <Text style={[styles.badgeText, styles.badgeLatestText]}>
                                          ใหม่ล่าสุด
                                        </Text>
                                      </View>
                                    )}
                                    {isDirty && (
                                      <View style={[styles.badge, styles.badgeDraft]}>
                                        <Text style={[styles.badgeText, styles.badgeDraftText]}>
                                          แก้ค้าง
                                        </Text>
                                      </View>
                                    )}
                                  </View>
                                </View>
                                <Text style={styles.groupSubText}>
                                  {m.id} • วัตถุดิบ: {ingCount}
                                </Text>
                              </TouchableOpacity>
                            );
                          })}
                        </View>
                      );
                    })
                  )}
                </ScrollView>
              </View>

              {/* Main Editor */}
              <ScrollView
                style={styles.mainEditor}
                contentContainerStyle={styles.mainEditorContent}
              >
                {!currentMenuFile ? (
                  <View style={{ alignItems: "center", paddingTop: 100 }}>
                    <Text
                      style={{ fontSize: 15, fontWeight: "600", color: COLORS.textSecondary }}
                    >
                      เลือกรายการเมนูทางซ้ายเพื่อเริ่มแก้ไข
                    </Text>
                    <Text style={{ fontSize: 12, color: COLORS.muted, marginTop: 4 }}>
                      หรือกดปุ่ม + เมนูใหม่ / นำเข้า / แปลงไฟล์ ด้านบน
                    </Text>
                  </View>
                ) : (
                  <View style={{ maxWidth: 820, width: "100%", alignSelf: "center" }}>
                    {menuDrafts[currentMenuFile] && (
                      <View
                        style={{
                          flexDirection: "row",
                          backgroundColor: "#fffbeb",
                          borderWidth: 1,
                          borderColor: "#f59e0b",
                          paddingVertical: 10,
                          paddingHorizontal: 14,
                          borderRadius: 6,
                          marginBottom: 14,
                          justifyContent: "space-between",
                          alignItems: "center",
                        }}
                      >
                        <Text style={{ color: "#92400e", fontSize: 12, flex: 1 }}>
                          มีข้อมูลที่แก้ไขค้างไว้ในเครื่อง (สลับแท็บข้อมูลจะไม่หาย)
                        </Text>
                        <TouchableOpacity
                          style={[styles.btn, styles.btnGhost, { paddingVertical: 4 }]}
                          onPress={discardMenuDraft}
                        >
                          <Text style={[styles.btnText, styles.btnGhostText, { fontSize: 11 }]}>
                            ยกเลิกการแก้
                          </Text>
                        </TouchableOpacity>
                      </View>
                    )}

                    {/* Header Box */}
                    <View
                      style={[
                        styles.cardBox,
                        {
                          flexDirection: "row",
                          flexWrap: "wrap",
                          justifyContent: "space-between",
                          alignItems: "center",
                          gap: 10,
                          borderTopWidth: 3,
                          borderTopColor: COLORS.catMenu,
                        },
                      ]}
                    >
                      <View>
                        <View style={{ flexDirection: "row", alignItems: "center", gap: 6 }}>
                          <Text style={{ fontSize: 11, color: COLORS.muted }}>
                            ID: {currentMenuFile.replace(".json", "")}
                          </Text>
                          {menuServerMeta.is_new_item && (
                            <View style={[styles.badge, styles.badgeLatest]}>
                              <Text style={[styles.badgeText, styles.badgeLatestText]}>
                                ใหม่ล่าสุด
                              </Text>
                            </View>
                          )}
                          {menuServerMeta.source === "user_submission" && (
                            <View style={[styles.badge, styles.badgeUser]}>
                              <Text style={[styles.badgeText, styles.badgeUserText]}>
                                จากผู้ใช้
                              </Text>
                            </View>
                          )}
                        </View>
                        <Text
                          style={{
                            marginTop: 4,
                            fontSize: 18,
                            fontWeight: "700",
                            color: COLORS.text,
                          }}
                        >
                          {mName.trim() || "(ไม่มีชื่อเมนู)"}
                        </Text>
                      </View>

                      <View style={{ flexDirection: "row", flexWrap: "wrap", gap: 8 }}>
                        <TouchableOpacity
                          style={[styles.btn, styles.btnDangerSoft]}
                          onPress={() => toggleExcludeMenu(currentMenuFile, true)}
                        >
                          <Text style={[styles.btnText, styles.btnDangerSoftText]}>ไม่เอา</Text>
                        </TouchableOpacity>
                        <TouchableOpacity
                          style={[styles.btn, styles.btnInfoSoft]}
                          onPress={() => convertMenuToIngredient(currentMenuFile)}
                        >
                          <Text style={[styles.btnText, styles.btnInfoSoftText]}>
                            แปลงเป็นวัตถุดิบ
                          </Text>
                        </TouchableOpacity>
                        <TouchableOpacity
                          style={[styles.btn, styles.btnPrimary]}
                          onPress={saveCurrentMenu}
                        >
                          <Text style={[styles.btnText, styles.btnPrimaryText]}>บันทึกเมนู</Text>
                        </TouchableOpacity>
                      </View>
                    </View>

                    {/* Form Box */}
                    <View style={styles.cardBox}>
                      <View style={styles.inputGroup}>
                        <Text style={styles.inputLabel}>1. ชื่อเมนูอาหาร (ภาษาไทย)</Text>
                        <TextInput
                          style={styles.inputControl}
                          value={mName}
                          onChangeText={(txt) => {
                            setMName(txt);
                            syncMenuDraft({ name: txt });
                          }}
                        />
                      </View>

                      <View style={styles.inputGroup}>
                        <Text style={styles.inputLabel}>2. ประเภทหมวดหมู่เมนู</Text>
                        <View style={styles.selectRow}>
                          {menuCategories.map((c) => {
                            const active = mCategory === c.type;
                            return (
                              <TouchableOpacity
                                key={c.type}
                                style={[styles.selectChip, active && styles.selectChipActive]}
                                onPress={() => {
                                  setMCategory(c.type);
                                  syncMenuDraft({ category_type: c.type });
                                }}
                              >
                                <Text
                                  style={[
                                    styles.selectChipText,
                                    active && styles.selectChipTextActive,
                                  ]}
                                >
                                  {c.label}
                                </Text>
                              </TouchableOpacity>
                            );
                          })}
                        </View>
                      </View>

                      <View style={[styles.inputGroup, { marginTop: 6 }]}>
                        <Text style={styles.inputLabel}>
                          3. วัตถุดิบในเมนู (พิมพ์ค้นหาจากคลังวัตถุดิบ หรือพิมพ์เพิ่มเองคั่นด้วยลูกน้ำ ,)
                        </Text>
                        <View style={{ flexDirection: "row", gap: 8 }}>
                          <TextInput
                            style={[styles.inputControl, { flex: 1 }]}
                            value={mNewIngText}
                            placeholder="พิมพ์ชื่อวัตถุดิบ เช่น กุ้ง, น้ำปลา, กระเทียม..."
                            placeholderTextColor={COLORS.muted}
                            onChangeText={(txt) => {
                              setMNewIngText(txt);
                              setMShowAutocomplete(true);
                            }}
                            onSubmitEditing={() => addMenuIngredient()}
                          />
                          <TouchableOpacity
                            style={[styles.btn, styles.btnSuccessSoft]}
                            onPress={() => addMenuIngredient()}
                          >
                            <Text style={[styles.btnText, styles.btnSuccessSoftText]}>+ เพิ่ม</Text>
                          </TouchableOpacity>
                        </View>

                        {mShowAutocomplete && autocompleteMatches.length > 0 && (
                          <ScrollView style={styles.autocompleteList} nestedScrollEnabled>
                            {autocompleteMatches.map((m) => (
                              <TouchableOpacity
                                key={`${m.id}_${m.name}`}
                                style={styles.autocompleteItem}
                                onPress={() => addMenuIngredient(m.name)}
                              >
                                <Text style={{ fontWeight: "700", fontSize: 12.5 }}>{m.name}</Text>
                                <View style={[styles.badge, styles.badgeGreen]}>
                                  <Text style={[styles.badgeText, styles.badgeGreenText]}>
                                    คลังวัตถุดิบ • {m.category || "ทั่วไป"}
                                  </Text>
                                </View>
                              </TouchableOpacity>
                            ))}
                          </ScrollView>
                        )}

                        <View style={{ marginTop: 8 }}>
                          {mIngredients.length === 0 ? (
                            <Text style={{ fontSize: 12, color: COLORS.muted }}>
                              (ยังไม่มีวัตถุดิบในเมนูนี้)
                            </Text>
                          ) : (
                            mIngredients.map((ing, i) => (
                              <View key={`${ing}_${i}`} style={styles.ingItem}>
                                <Text style={{ fontSize: 13 }}>• {ing}</Text>
                                <TouchableOpacity
                                  style={[
                                    styles.btn,
                                    styles.btnDangerSoft,
                                    { paddingVertical: 2, paddingHorizontal: 8 },
                                  ]}
                                  onPress={() => removeMenuIngredient(i)}
                                >
                                  <Text
                                    style={[
                                      styles.btnText,
                                      styles.btnDangerSoftText,
                                      { fontSize: 11 },
                                    ]}
                                  >
                                    ลบ
                                  </Text>
                                </TouchableOpacity>
                              </View>
                            ))
                          )}
                        </View>
                      </View>
                    </View>

                    {/* Allergens Box */}
                    <View style={styles.allergenBox}>
                      <Text style={[styles.inputLabel, { color: "#9a3412" }]}>
                        4. ข้อมูลสารก่อภูมิแพ้ (Allergens)
                      </Text>
                      <View style={styles.allergenGrid}>
                        {allergenRules.map((rule) => {
                          const checked = mAllergens.some(
                            (a) => a.parent_category === rule.parent_category
                          );
                          return (
                            <TouchableOpacity
                              key={rule.parent_category}
                              style={[
                                styles.allergenChip,
                                checked && styles.allergenChipChecked,
                              ]}
                              onPress={() => toggleMenuAllergen(rule, !checked)}
                            >
                              <View
                                style={[
                                  styles.checkboxBox,
                                  checked && styles.checkboxBoxChecked,
                                ]}
                              >
                                {checked && (
                                  <Text style={{ color: "#fff", fontSize: 10, fontWeight: "700" }}>
                                    ✓
                                  </Text>
                                )}
                              </View>
                              <View>
                                <Text style={{ fontSize: 12, fontWeight: "700", color: "#7c2d12" }}>
                                  {rule.parent_label}
                                </Text>
                                <Text style={{ fontSize: 10, color: "#9a3412" }}>
                                  ({rule.specific_label})
                                </Text>
                              </View>
                            </TouchableOpacity>
                          );
                        })}
                      </View>
                    </View>

                    {/* Images Box */}
                    <View style={styles.cardBox}>
                      <Text style={styles.inputLabel}>5. URL รูปภาพอาหาร (1-3 รูป)</Text>
                      {[0, 1, 2].map((i) => (
                        <View key={i} style={styles.inputGroup}>
                          <TextInput
                            style={styles.inputControl}
                            value={mImages[i] || ""}
                            placeholder={`URL รูปภาพที่ ${i + 1}`}
                            placeholderTextColor={COLORS.muted}
                            onChangeText={(txt) => {
                              const next = [...mImages];
                              next[i] = txt;
                              setMImages(next);
                              syncMenuDraft({ images: next });
                            }}
                          />
                        </View>
                      ))}

                      {!isWideScreen &&
                        mImages
                          .map((u) => u.trim())
                          .filter(Boolean)
                          .map((u, idx) => (
                            <Image
                              key={`${u}_${idx}`}
                              source={{ uri: u }}
                              style={{
                                width: "100%",
                                height: 160,
                                borderRadius: 5,
                                marginBottom: 8,
                                borderWidth: 1,
                                borderColor: COLORS.border,
                              }}
                              resizeMode="cover"
                            />
                          ))}

                      <TouchableOpacity
                        style={[
                          styles.btn,
                          styles.btnPrimary,
                          { paddingVertical: 11, marginTop: 6 },
                        ]}
                        onPress={saveCurrentMenu}
                      >
                        <Text style={[styles.btnText, styles.btnPrimaryText, { fontSize: 13 }]}>
                          บันทึกการแก้ไขเมนูอาหาร (เสร็จสิ้น)
                        </Text>
                      </TouchableOpacity>
                    </View>
                  </View>
                )}
              </ScrollView>

              {/* Right Image Preview (Desktop/Tablet) */}
              {isWideScreen && (
                <ScrollView style={styles.previewPanel}>
                  <Text
                    style={{
                      fontSize: 12,
                      fontWeight: "700",
                      color: COLORS.muted,
                      marginBottom: 12,
                      paddingBottom: 8,
                      borderBottomWidth: 1,
                      borderBottomColor: COLORS.border,
                    }}
                  >
                    IMAGE PREVIEW
                  </Text>
                  {mImages.filter((u) => u.trim()).length === 0 ? (
                    <Text
                      style={{
                        color: COLORS.muted,
                        fontSize: 12,
                        textAlign: "center",
                        paddingTop: 40,
                      }}
                    >
                      ยังไม่มีรูปภาพ
                    </Text>
                  ) : (
                    mImages
                      .map((u) => u.trim())
                      .filter(Boolean)
                      .map((u, idx) => (
                        <Image
                          key={`${u}_${idx}`}
                          source={{ uri: u }}
                          style={{
                            width: "100%",
                            height: 165,
                            borderRadius: 5,
                            marginBottom: 10,
                            borderWidth: 1,
                            borderColor: COLORS.border,
                          }}
                          resizeMode="cover"
                        />
                      ))
                  )}
                </ScrollView>
              )}
            </View>
          ) : (
            /* Table View for Completed / Excluded Menus */
            <View style={styles.tableWorkspace}>
              <View style={styles.tableToolbar}>
                <View style={{ flexDirection: "row", flexWrap: "wrap", gap: 8, flex: 1 }}>
                  <TextInput
                    style={[styles.inputControl, { maxWidth: 280 }]}
                    value={menuTableSearch}
                    placeholder="ค้นหาในตาราง (ชื่อเมนู หรือ รหัส)..."
                    placeholderTextColor={COLORS.muted}
                    onChangeText={(txt) => {
                      setMenuTableSearch(txt);
                      setMenuTablePage(1);
                    }}
                  />
                  <ScrollView horizontal showsHorizontalScrollIndicator={false}>
                    <View style={styles.selectRow}>
                      <TouchableOpacity
                        style={[
                          styles.selectChip,
                          menuTableCatFilter === "" && styles.selectChipActive,
                        ]}
                        onPress={() => {
                          setMenuTableCatFilter("");
                          setMenuTablePage(1);
                        }}
                      >
                        <Text
                          style={[
                            styles.selectChipText,
                            menuTableCatFilter === "" && styles.selectChipTextActive,
                          ]}
                        >
                          ทุกหมวดหมู่
                        </Text>
                      </TouchableOpacity>
                      {menuCategories.map((c) => (
                        <TouchableOpacity
                          key={c.type}
                          style={[
                            styles.selectChip,
                            menuTableCatFilter === c.type && styles.selectChipActive,
                          ]}
                          onPress={() => {
                            setMenuTableCatFilter(c.type);
                            setMenuTablePage(1);
                          }}
                        >
                          <Text
                            style={[
                              styles.selectChipText,
                              menuTableCatFilter === c.type && styles.selectChipTextActive,
                            ]}
                          >
                            {c.label}
                          </Text>
                        </TouchableOpacity>
                      ))}
                    </View>
                  </ScrollView>
                </View>
                <Text style={{ fontSize: 12, color: COLORS.muted }}>
                  คลิกที่แถวเพื่อเปิดหน้าต่างแก้ไขด่วน
                </Text>
              </View>

              <ScrollView style={styles.tableContainer}>
                <View style={styles.tableHeaderRow}>
                  <Text style={[styles.tableHeaderCell, { width: 56 }]}>รูปภาพ</Text>
                  <Text style={[styles.tableHeaderCell, { flex: 1.5 }]}>ชื่อเมนูอาหาร</Text>
                  <Text style={[styles.tableHeaderCell, { flex: 1 }]}>หมวดหมู่</Text>
                  <Text style={[styles.tableHeaderCell, { width: 95 }]}>วัตถุดิบ</Text>
                  <Text
                    style={[
                      styles.tableHeaderCell,
                      { width: menuSubTab === "excluded" ? 140 : 95, textAlign: "right" },
                    ]}
                  >
                    จัดการ
                  </Text>
                </View>

                {menuPageItems.length === 0 ? (
                  <Text
                    style={{
                      textAlign: "center",
                      padding: 30,
                      color: COLORS.muted,
                      fontSize: 13,
                    }}
                  >
                    ไม่พบข้อมูลในหมวดนี้
                  </Text>
                ) : (
                  menuPageItems.map((m) => (
                    <View key={m.filename} style={styles.tableDataRow}>
                      <TouchableOpacity
                        style={{ flex: 1, flexDirection: "row", alignItems: "center" }}
                        onPress={() => openMenuDrawer(m.filename)}
                      >
                        <View style={{ width: 56 }}>
                          <Image
                            source={{ uri: m.thumbnail || FALLBACK_THUMB }}
                            style={styles.thumbImg}
                          />
                        </View>
                        <View style={{ flex: 1.5, paddingRight: 8 }}>
                          <Text style={{ fontWeight: "600", fontSize: 13 }}>{m.name}</Text>
                          <Text style={{ fontSize: 11, color: COLORS.muted }}>{m.id}</Text>
                        </View>
                        <View style={{ flex: 1 }}>
                          <View style={[styles.badge, styles.badgeMenuCat]}>
                            <Text style={[styles.badgeText, styles.badgeMenuCatText]}>
                              {m.category_type_label || m.category_type}
                            </Text>
                          </View>
                        </View>
                        <View style={{ width: 95 }}>
                          <View style={[styles.badge, styles.badgeGreen]}>
                            <Text style={[styles.badgeText, styles.badgeGreenText]}>
                              {m.ing_count} รายการ
                            </Text>
                          </View>
                        </View>
                      </TouchableOpacity>

                      <View
                        style={{
                          width: menuSubTab === "excluded" ? 140 : 95,
                          flexDirection: "row",
                          justifyContent: "flex-end",
                          gap: 6,
                        }}
                      >
                        {menuSubTab === "excluded" ? (
                          <>
                            <TouchableOpacity
                              style={[
                                styles.btn,
                                styles.btnSuccessSoft,
                                { paddingVertical: 4, paddingHorizontal: 10 },
                              ]}
                              onPress={() => toggleExcludeMenu(m.filename, false)}
                            >
                              <Text
                                style={[
                                  styles.btnText,
                                  styles.btnSuccessSoftText,
                                  { fontSize: 11 },
                                ]}
                              >
                                กู้คืน
                              </Text>
                            </TouchableOpacity>
                            <TouchableOpacity
                              style={[
                                styles.btn,
                                styles.btnDangerSoft,
                                { paddingVertical: 4, paddingHorizontal: 10 },
                              ]}
                              onPress={() => deleteMenu(m.filename, m.name)}
                            >
                              <Text
                                style={[
                                  styles.btnText,
                                  styles.btnDangerSoftText,
                                  { fontSize: 11 },
                                ]}
                              >
                                ลบ
                              </Text>
                            </TouchableOpacity>
                          </>
                        ) : (
                          <TouchableOpacity
                            style={[
                              styles.btn,
                              styles.btnGhost,
                              { paddingVertical: 4, paddingHorizontal: 10 },
                            ]}
                            onPress={() => openMenuDrawer(m.filename)}
                          >
                            <Text
                              style={[styles.btnText, styles.btnGhostText, { fontSize: 11 }]}
                            >
                              แก้ไข
                            </Text>
                          </TouchableOpacity>
                        )}
                      </View>
                    </View>
                  ))
                )}
              </ScrollView>

              <View style={styles.tableFooter}>
                <Text style={{ fontSize: 12, color: COLORS.muted }}>
                  แสดง {menuPageItems.length} จากทั้งหมด {filteredTableMenus.length} รายการ
                </Text>
                <View style={{ flexDirection: "row", alignItems: "center", gap: 6 }}>
                  <TouchableOpacity
                    style={[styles.btn, styles.btnGhost]}
                    onPress={() => setMenuTablePage((p) => Math.max(1, p - 1))}
                  >
                    <Text style={[styles.btnText, styles.btnGhostText]}>◀ ก่อนหน้า</Text>
                  </TouchableOpacity>
                  <Text style={{ paddingHorizontal: 8, fontWeight: "600", fontSize: 12 }}>
                    หน้า {safeMenuPage} / {menuMaxPage}
                  </Text>
                  <TouchableOpacity
                    style={[styles.btn, styles.btnGhost]}
                    onPress={() => setMenuTablePage((p) => Math.min(menuMaxPage, p + 1))}
                  >
                    <Text style={[styles.btnText, styles.btnGhostText]}>ถัดไป ▶</Text>
                  </TouchableOpacity>
                </View>
              </View>
            </View>
          )}
        </View>
      )}

      {/* =====================================================================
           WORKSPACE 2: จัดการวัตถุดิบ (INGREDIENTS)
           ===================================================================== */}
      {activeWorkspace === "ingredients" && (
        <View style={{ flex: 1 }}>
          <View style={styles.subTopbar}>
            <View style={styles.subTabsRow}>
              <TouchableOpacity
                style={[
                  styles.subTab,
                  styles.subTabPending,
                  ingSubTab === "pending" && styles.subTabPendingActive,
                ]}
                onPress={() => {
                  setIngSubTab("pending");
                  setIngTablePage(1);
                }}
              >
                <Text
                  style={[
                    styles.subTabText,
                    { color: ingSubTab === "pending" ? "#ffffff" : "#92400e" },
                  ]}
                >
                  รอตรวจสอบ ({ingStats.pending})
                </Text>
              </TouchableOpacity>

              <TouchableOpacity
                style={[
                  styles.subTab,
                  styles.subTabGreen,
                  ingSubTab === "completed" && styles.subTabGreenActive,
                ]}
                onPress={() => {
                  setIngSubTab("completed");
                  setIngTablePage(1);
                }}
              >
                <Text
                  style={[
                    styles.subTabText,
                    { color: ingSubTab === "completed" ? "#ffffff" : "#166534" },
                  ]}
                >
                  เสร็จสมบูรณ์แล้ว ({ingStats.completed})
                </Text>
              </TouchableOpacity>

              <TouchableOpacity
                style={[
                  styles.subTab,
                  styles.subTabRed,
                  ingSubTab === "excluded" && styles.subTabRedActive,
                ]}
                onPress={() => {
                  setIngSubTab("excluded");
                  setIngTablePage(1);
                }}
              >
                <Text
                  style={[
                    styles.subTabText,
                    { color: ingSubTab === "excluded" ? "#ffffff" : "#991b1b" },
                  ]}
                >
                  ไม่เอา ({ingStats.excluded})
                </Text>
              </TouchableOpacity>
            </View>
          </View>

          {ingSubTab === "pending" ? (
            <View style={isWideScreen ? styles.splitBody : styles.splitBodyMobile}>
              {/* Sidebar */}
              <View style={isWideScreen ? styles.sidebar : styles.sidebarMobile}>
                <View style={styles.sidebarHeader}>
                  <View style={styles.dailyBox}>
                    <View style={{ flexDirection: "row", justifyContent: "space-between" }}>
                      <Text style={{ fontSize: 11, fontWeight: "600", color: "#166534" }}>
                        ความคืบหน้ารายวัน
                      </Text>
                      <Text style={{ fontSize: 11, fontWeight: "600", color: "#166534" }}>
                        {dailyCount} / 200
                      </Text>
                    </View>
                    <View style={styles.dailyBar}>
                      <View
                        style={[
                          styles.dailyFill,
                          { width: `${Math.min(100, (dailyCount / 200) * 100)}%` },
                        ]}
                      />
                    </View>
                  </View>

                  <View style={[styles.searchWrapper, { marginBottom: 0 }]}>
                    <TextInput
                      style={styles.searchInput}
                      value={ingSearchQuery}
                      placeholder="ค้นหาชื่อวัตถุดิบ (ขึ้นต้นตรงมาก่อน)..."
                      placeholderTextColor={COLORS.muted}
                      onChangeText={(txt) => {
                        setIngSearchQuery(txt);
                        setIngCurrentGroupIdx(-1);
                      }}
                    />
                    {ingSearchQuery.length > 0 && (
                      <TouchableOpacity
                        style={styles.searchClearBtn}
                        onPress={() => {
                          setIngSearchQuery("");
                          setIngCurrentGroupIdx(-1);
                        }}
                      >
                        <Text style={{ color: COLORS.muted, fontSize: 13 }}>✕</Text>
                      </TouchableOpacity>
                    )}
                  </View>
                </View>

                <ScrollView style={styles.listContainer}>
                  {ingDisplayList.length === 0 ? (
                    <Text
                      style={{
                        textAlign: "center",
                        padding: 30,
                        color: COLORS.muted,
                        fontSize: 12,
                      }}
                    >
                      ไม่พบรายการวัตถุดิบในคิวนี้
                    </Text>
                  ) : (
                    (() => {
                      const isSearch = Boolean(ingSearchQuery.trim());
                      const step = isSearch ? 1 : 5;
                      const groupCount = Math.ceil(ingDisplayList.length / step);
                      return Array.from({ length: groupCount }, (_, gIdx) => {
                        const chunk = ingDisplayList.slice(gIdx * step, gIdx * step + step);
                        const hasDraft = chunk.some((c) => ingDrafts[c.filename] !== undefined);
                        const hasNew = chunk.some((c) => c.is_new_item);
                        const isActive = gIdx === ingCurrentGroupIdx;

                        if (isSearch) {
                          const it = chunk[0];
                          const dName = ingDrafts[it.filename]?.name || it.name;
                          return (
                            <TouchableOpacity
                              key={it.filename}
                              style={[
                                styles.groupCard,
                                isActive && styles.groupCardActiveIng,
                                hasDraft && styles.groupCardDirty,
                              ]}
                              onPress={() => selectIngGroupByList(gIdx, true)}
                            >
                              <View style={styles.groupTitleRow}>
                                <Text style={styles.groupTitleText}>{dName}</Text>
                                <View style={styles.badgeRow}>
                                  {it.source === "user_submission" && (
                                    <View style={[styles.badge, styles.badgeUser]}>
                                      <Text style={[styles.badgeText, styles.badgeUserText]}>
                                        จากผู้ใช้
                                      </Text>
                                    </View>
                                  )}
                                  {it.is_new_item && (
                                    <View style={[styles.badge, styles.badgeLatest]}>
                                      <Text style={[styles.badgeText, styles.badgeLatestText]}>
                                        ใหม่ล่าสุด
                                      </Text>
                                    </View>
                                  )}
                                  {it._prefix && (
                                    <View style={[styles.badge, styles.badgePrefix]}>
                                      <Text style={[styles.badgeText, styles.badgePrefixText]}>
                                        ขึ้นต้นตรง
                                      </Text>
                                    </View>
                                  )}
                                  {hasDraft && (
                                    <View style={[styles.badge, styles.badgeDraft]}>
                                      <Text style={[styles.badgeText, styles.badgeDraftText]}>
                                        แก้ค้าง
                                      </Text>
                                    </View>
                                  )}
                                </View>
                              </View>
                              <Text style={styles.groupSubText}>
                                {it._id} • {it.category_group_label || ""}
                              </Text>
                            </TouchableOpacity>
                          );
                        }

                        const previewNames = chunk
                          .map((c) => ingDrafts[c.filename]?.name || c.name)
                          .slice(0, 3)
                          .join(", ");
                        return (
                          <TouchableOpacity
                            key={gIdx}
                            style={[
                              styles.groupCard,
                              isActive && styles.groupCardActiveIng,
                              hasDraft && styles.groupCardDirty,
                            ]}
                            onPress={() => selectIngGroupByList(gIdx, false)}
                          >
                            <View style={styles.groupTitleRow}>
                              <Text style={styles.groupTitleText}>
                                กลุ่มที่ {gIdx + 1} ({gIdx * 5 + 1}-{gIdx * 5 + chunk.length})
                              </Text>
                              <View style={styles.badgeRow}>
                                {hasNew && (
                                  <View style={[styles.badge, styles.badgeLatest]}>
                                    <Text style={[styles.badgeText, styles.badgeLatestText]}>
                                      ใหม่ล่าสุด
                                    </Text>
                                  </View>
                                )}
                                {hasDraft && (
                                  <View style={[styles.badge, styles.badgeDraft]}>
                                    <Text style={[styles.badgeText, styles.badgeDraftText]}>
                                      แก้ค้าง
                                    </Text>
                                  </View>
                                )}
                              </View>
                            </View>
                            <Text style={styles.groupSubText}>{previewNames}...</Text>
                          </TouchableOpacity>
                        );
                      });
                    })()
                  )}
                </ScrollView>
              </View>

              {/* Batch Editor */}
              <ScrollView
                style={styles.mainEditor}
                contentContainerStyle={styles.mainEditorContent}
              >
                {ingCurrentGroupIdx < 0 || ingCurrentGroupItems.length === 0 ? (
                  <View style={{ alignItems: "center", paddingTop: 100 }}>
                    <Text
                      style={{ fontSize: 15, fontWeight: "600", color: COLORS.textSecondary }}
                    >
                      เลือกกลุ่มวัตถุดิบทางซ้ายเพื่อเริ่มตรวจสอบ
                    </Text>
                    <Text style={{ fontSize: 12, color: COLORS.muted, marginTop: 4 }}>
                      จัดชุดละ 5 รายการเพื่อบันทึกพร้อมกัน
                    </Text>
                  </View>
                ) : (
                  <View style={{ maxWidth: 920, width: "100%", alignSelf: "center" }}>
                    <View
                      style={[
                        styles.cardBox,
                        {
                          flexDirection: "row",
                          flexWrap: "wrap",
                          justifyContent: "space-between",
                          alignItems: "center",
                          gap: 10,
                          borderTopWidth: 3,
                          borderTopColor: COLORS.catIng,
                        },
                      ]}
                    >
                      <View>
                        <Text style={{ fontSize: 15, fontWeight: "700" }}>
                          {ingSearchQuery.trim()
                            ? `ผลการค้นหา: ${ingCurrentGroupItems[0]?.name || ""}`
                            : `กลุ่มที่ ${ingCurrentGroupIdx + 1} (รวม ${ingCurrentGroupItems.length} รายการ)`}
                        </Text>
                        <View style={{ marginTop: 6, flexDirection: "row", gap: 6 }}>
                          <TouchableOpacity
                            style={[
                              styles.btn,
                              styles.btnGhost,
                              { paddingVertical: 3, paddingHorizontal: 8 },
                            ]}
                            onPress={() => {
                              const next: Record<number, boolean> = {};
                              ingCurrentGroupItems.forEach((_, idx) => (next[idx] = true));
                              setIngCollapsed(next);
                            }}
                          >
                            <Text style={[styles.btnText, styles.btnGhostText, { fontSize: 11 }]}>
                              พับทั้งหมด
                            </Text>
                          </TouchableOpacity>
                          <TouchableOpacity
                            style={[
                              styles.btn,
                              styles.btnGhost,
                              { paddingVertical: 3, paddingHorizontal: 8 },
                            ]}
                            onPress={() => setIngCollapsed({})}
                          >
                            <Text style={[styles.btnText, styles.btnGhostText, { fontSize: 11 }]}>
                              กางทั้งหมด
                            </Text>
                          </TouchableOpacity>
                        </View>
                      </View>

                      <TouchableOpacity
                        style={[
                          styles.btn,
                          styles.btnPrimary,
                          { paddingVertical: 9, paddingHorizontal: 16 },
                        ]}
                        onPress={saveIngBatch}
                      >
                        <Text style={[styles.btnText, styles.btnPrimaryText, { fontSize: 13 }]}>
                          บันทึกที่เลือก ({selectedIngBatchCount})
                        </Text>
                      </TouchableOpacity>
                    </View>

                    {ingCurrentGroupItems.map((item, idx) => {
                      const isDirty = ingDrafts[item.filename] !== undefined;
                      const isChecked = ingChecks[item.filename] ?? true;
                      const isCollapsed = Boolean(ingCollapsed[idx]);
                      const curMain = ingCategories[item.category_group]
                        ? item.category_group
                        : Object.keys(ingCategories)[0] || "others_group";
                      const subsMap = ingCategories[curMain]?.subs || {};
                      const nut = item.nutrition_per_100g || {};
                      const sb = item.serving_base || { qty: 100, unit: "g" };
                      const kws = Array.isArray(item.keywords)
                        ? item.keywords.join(", ")
                        : item.keywords || "";

                      return (
                        <View
                          key={item.filename}
                          style={[styles.ingCard, isDirty && styles.ingCardDirty]}
                        >
                          <TouchableOpacity
                            style={[
                              styles.ingCardHeader,
                              isDirty && styles.ingCardHeaderDirty,
                            ]}
                            onPress={() =>
                              setIngCollapsed((prev) => ({ ...prev, [idx]: !prev[idx] }))
                            }
                          >
                            <View
                              style={{
                                flexDirection: "row",
                                flexWrap: "wrap",
                                alignItems: "center",
                                gap: 8,
                                flex: 1,
                              }}
                            >
                              <TouchableOpacity
                                style={[
                                  styles.checkboxBox,
                                  { borderColor: "#15803d" },
                                  isChecked && {
                                    backgroundColor: "#15803d",
                                    borderColor: "#15803d",
                                  },
                                ]}
                                onPress={() =>
                                  setIngChecks((prev) => ({
                                    ...prev,
                                    [item.filename]: !isChecked,
                                  }))
                                }
                              >
                                {isChecked && (
                                  <Text style={{ color: "#fff", fontSize: 10, fontWeight: "700" }}>
                                    ✓
                                  </Text>
                                )}
                              </TouchableOpacity>

                              <View style={[styles.badge, { backgroundColor: "#374151" }]}>
                                <Text style={[styles.badgeText, { color: "#ffffff" }]}>
                                  {idx + 1}/{ingCurrentGroupItems.length}
                                </Text>
                              </View>

                              <Text style={{ fontWeight: "600", fontSize: 13.5 }}>
                                {item.name}{" "}
                                <Text style={{ fontSize: 11, color: COLORS.muted }}>
                                  ({item._id})
                                </Text>
                              </Text>

                              {item.source === "user_submission" && (
                                <View style={[styles.badge, styles.badgeUser]}>
                                  <Text style={[styles.badgeText, styles.badgeUserText]}>
                                    จากผู้ใช้
                                  </Text>
                                </View>
                              )}
                              {item.is_new_item && (
                                <View style={[styles.badge, styles.badgeLatest]}>
                                  <Text style={[styles.badgeText, styles.badgeLatestText]}>
                                    ใหม่ล่าสุด
                                  </Text>
                                </View>
                              )}
                              {isDirty && (
                                <View style={[styles.badge, styles.badgeDraft]}>
                                  <Text style={[styles.badgeText, styles.badgeDraftText]}>
                                    ยังไม่บันทึก
                                  </Text>
                                </View>
                              )}
                            </View>

                            <View style={{ flexDirection: "row", gap: 6 }}>
                              <TouchableOpacity
                                style={[
                                  styles.btn,
                                  styles.btnDangerSoft,
                                  { paddingVertical: 4, paddingHorizontal: 10 },
                                ]}
                                onPress={() => toggleExcludeIng(item.filename, true)}
                              >
                                <Text
                                  style={[
                                    styles.btnText,
                                    styles.btnDangerSoftText,
                                    { fontSize: 11 },
                                  ]}
                                >
                                  ไม่เอา
                                </Text>
                              </TouchableOpacity>
                              <TouchableOpacity
                                style={[
                                  styles.btn,
                                  styles.btnInfoSoft,
                                  { paddingVertical: 4, paddingHorizontal: 10 },
                                ]}
                                onPress={() => convertIngToMenu(item.filename)}
                              >
                                <Text
                                  style={[
                                    styles.btnText,
                                    styles.btnInfoSoftText,
                                    { fontSize: 11 },
                                  ]}
                                >
                                  แปลงเป็นเมนู
                                </Text>
                              </TouchableOpacity>
                              <TouchableOpacity
                                style={[
                                  styles.btn,
                                  styles.btnGhost,
                                  { paddingVertical: 4, paddingHorizontal: 10 },
                                ]}
                                onPress={() =>
                                  setIngCollapsed((prev) => ({ ...prev, [idx]: !prev[idx] }))
                                }
                              >
                                <Text
                                  style={[styles.btnText, styles.btnGhostText, { fontSize: 11 }]}
                                >
                                  {isCollapsed ? "กาง" : "พับ"}
                                </Text>
                              </TouchableOpacity>
                            </View>
                          </TouchableOpacity>

                          {!isCollapsed && (
                            <View style={styles.ingCardBody}>
                              <View style={[styles.rowGap, { marginBottom: 10 }]}>
                                <View style={styles.colHalf}>
                                  <Text style={styles.inputLabel}>ชื่อวัตถุดิบ (TH)</Text>
                                  <TextInput
                                    style={styles.inputControl}
                                    value={item.name}
                                    onChangeText={(txt) =>
                                      updateIngBatchItem(idx, (it) => ({ ...it, name: txt }))
                                    }
                                  />
                                </View>
                                <View style={styles.colHalf}>
                                  <Text style={styles.inputLabel}>ชื่อภาษาอังกฤษ (EN)</Text>
                                  <TextInput
                                    style={styles.inputControl}
                                    value={item.name_en || ""}
                                    onChangeText={(txt) =>
                                      updateIngBatchItem(idx, (it) => ({ ...it, name_en: txt }))
                                    }
                                  />
                                </View>
                              </View>

                              <View style={{ marginBottom: 10 }}>
                                <Text style={styles.inputLabel}>หมวดหมู่หลัก</Text>
                                <View style={styles.selectRow}>
                                  {Object.entries(ingCategories).map(([k, v]) => {
                                    const active = curMain === k;
                                    return (
                                      <TouchableOpacity
                                        key={k}
                                        style={[styles.selectChip, active && styles.selectChipActive]}
                                        onPress={() => {
                                          const firstSub =
                                            Object.keys(ingCategories[k]?.subs || {})[0] || "misc";
                                          updateIngBatchItem(idx, (it) => ({
                                            ...it,
                                            category_group: k,
                                            category_group_label: ingCategories[k]?.label || "",
                                            sub_category: firstSub,
                                            sub_category_label:
                                              ingCategories[k]?.subs[firstSub] || "",
                                          }));
                                        }}
                                      >
                                        <Text
                                          style={[
                                            styles.selectChipText,
                                            active && styles.selectChipTextActive,
                                          ]}
                                        >
                                          {v.label}
                                        </Text>
                                      </TouchableOpacity>
                                    );
                                  })}
                                </View>
                              </View>

                              <View style={{ marginBottom: 10 }}>
                                <Text style={styles.inputLabel}>หมวดหมู่ย่อย</Text>
                                <View style={styles.selectRow}>
                                  {Object.entries(subsMap).map(([sk, sl]) => {
                                    const active = item.sub_category === sk;
                                    return (
                                      <TouchableOpacity
                                        key={sk}
                                        style={[styles.selectChip, active && styles.selectChipActive]}
                                        onPress={() =>
                                          updateIngBatchItem(idx, (it) => ({
                                            ...it,
                                            sub_category: sk,
                                            sub_category_label: subsMap[sk] || "",
                                          }))
                                        }
                                      >
                                        <Text
                                          style={[
                                            styles.selectChipText,
                                            active && styles.selectChipTextActive,
                                          ]}
                                        >
                                          {sl}
                                        </Text>
                                      </TouchableOpacity>
                                    );
                                  })}
                                </View>
                              </View>

                              <View style={[styles.rowGap, { marginBottom: 10 }]}>
                                <View style={styles.colThird}>
                                  <Text style={styles.inputLabel}>ฐานปริมาณ (Qty)</Text>
                                  <TextInput
                                    style={styles.inputControl}
                                    keyboardType="numeric"
                                    value={String(sb.qty ?? 100)}
                                    onChangeText={(txt) =>
                                      updateIngBatchItem(idx, (it) => ({
                                        ...it,
                                        serving_base: {
                                          qty: parseFloat(txt) || 0,
                                          unit: it.serving_base?.unit || "g",
                                        },
                                      }))
                                    }
                                  />
                                </View>
                                <View style={styles.colThird}>
                                  <Text style={styles.inputLabel}>หน่วย (Unit)</Text>
                                  <TextInput
                                    style={styles.inputControl}
                                    value={sb.unit || "g"}
                                    onChangeText={(txt) =>
                                      updateIngBatchItem(idx, (it) => ({
                                        ...it,
                                        serving_base: {
                                          qty: it.serving_base?.qty ?? 100,
                                          unit: txt,
                                        },
                                      }))
                                    }
                                  />
                                </View>
                                <View style={styles.colThird}>
                                  <Text style={styles.inputLabel}>พลังงาน (kcal)</Text>
                                  <TextInput
                                    style={styles.inputControl}
                                    keyboardType="numeric"
                                    value={String(nut.kcal ?? 0)}
                                    onChangeText={(txt) =>
                                      updateIngBatchItem(idx, (it) => ({
                                        ...it,
                                        nutrition_per_100g: {
                                          ...(it.nutrition_per_100g || {}),
                                          kcal: parseFloat(txt) || 0,
                                        },
                                      }))
                                    }
                                  />
                                </View>
                              </View>

                              <View style={[styles.rowGap, { marginBottom: 10 }]}>
                                <View style={styles.colThird}>
                                  <Text style={styles.inputLabel}>โปรตีน (g)</Text>
                                  <TextInput
                                    style={styles.inputControl}
                                    keyboardType="numeric"
                                    value={String(nut.protein_g ?? 0)}
                                    onChangeText={(txt) =>
                                      updateIngBatchItem(idx, (it) => ({
                                        ...it,
                                        nutrition_per_100g: {
                                          ...(it.nutrition_per_100g || {}),
                                          protein_g: parseFloat(txt) || 0,
                                        },
                                      }))
                                    }
                                  />
                                </View>
                                <View style={styles.colThird}>
                                  <Text style={styles.inputLabel}>คาร์โบไฮเดรต (g)</Text>
                                  <TextInput
                                    style={styles.inputControl}
                                    keyboardType="numeric"
                                    value={String(nut.carb_g ?? 0)}
                                    onChangeText={(txt) =>
                                      updateIngBatchItem(idx, (it) => ({
                                        ...it,
                                        nutrition_per_100g: {
                                          ...(it.nutrition_per_100g || {}),
                                          carb_g: parseFloat(txt) || 0,
                                        },
                                      }))
                                    }
                                  />
                                </View>
                                <View style={styles.colThird}>
                                  <Text style={styles.inputLabel}>ไขมัน (g)</Text>
                                  <TextInput
                                    style={styles.inputControl}
                                    keyboardType="numeric"
                                    value={String(nut.fat_g ?? 0)}
                                    onChangeText={(txt) =>
                                      updateIngBatchItem(idx, (it) => ({
                                        ...it,
                                        nutrition_per_100g: {
                                          ...(it.nutrition_per_100g || {}),
                                          fat_g: parseFloat(txt) || 0,
                                        },
                                      }))
                                    }
                                  />
                                </View>
                              </View>

                              <View>
                                <Text style={styles.inputLabel}>Keywords (คั่นด้วยลูกน้ำ)</Text>
                                <TextInput
                                  style={styles.inputControl}
                                  value={kws}
                                  onChangeText={(txt) =>
                                    updateIngBatchItem(idx, (it) => ({ ...it, keywords: txt }))
                                  }
                                />
                              </View>
                            </View>
                          )}
                        </View>
                      );
                    })}
                  </View>
                )}
              </ScrollView>
            </View>
          ) : (
            /* Table View for Completed / Excluded Ingredients */
            <View style={styles.tableWorkspace}>
              <View style={styles.tableToolbar}>
                <View style={{ flexDirection: "row", flexWrap: "wrap", gap: 8, flex: 1 }}>
                  <TextInput
                    style={[styles.inputControl, { maxWidth: 280 }]}
                    value={ingTableSearch}
                    placeholder="ค้นหาในตาราง (ชื่อไทย / EN / รหัส)..."
                    placeholderTextColor={COLORS.muted}
                    onChangeText={(txt) => {
                      setIngTableSearch(txt);
                      setIngTablePage(1);
                    }}
                  />
                  <ScrollView horizontal showsHorizontalScrollIndicator={false}>
                    <View style={styles.selectRow}>
                      <TouchableOpacity
                        style={[
                          styles.selectChip,
                          ingTableCatFilter === "" && styles.selectChipActive,
                        ]}
                        onPress={() => {
                          setIngTableCatFilter("");
                          setIngTablePage(1);
                        }}
                      >
                        <Text
                          style={[
                            styles.selectChipText,
                            ingTableCatFilter === "" && styles.selectChipTextActive,
                          ]}
                        >
                          ทุกหมวดหมู่ (9 หมวด)
                        </Text>
                      </TouchableOpacity>
                      {Object.entries(ingCategories).map(([k, v]) => (
                        <TouchableOpacity
                          key={k}
                          style={[
                            styles.selectChip,
                            ingTableCatFilter === k && styles.selectChipActive,
                          ]}
                          onPress={() => {
                            setIngTableCatFilter(k);
                            setIngTablePage(1);
                          }}
                        >
                          <Text
                            style={[
                              styles.selectChipText,
                              ingTableCatFilter === k && styles.selectChipTextActive,
                            ]}
                          >
                            {v.label}
                          </Text>
                        </TouchableOpacity>
                      ))}
                    </View>
                  </ScrollView>
                </View>
                <Text style={{ fontSize: 12, color: COLORS.muted }}>
                  คลิกที่แถวเพื่อเปิดหน้าต่างแก้ไขด่วน
                </Text>
              </View>

              <ScrollView style={styles.tableContainer}>
                <View style={styles.tableHeaderRow}>
                  <Text style={[styles.tableHeaderCell, { flex: 1.4 }]}>
                    ชื่อวัตถุดิบ (TH / EN)
                  </Text>
                  <Text style={[styles.tableHeaderCell, { flex: 1.1 }]}>หมวดหมู่หลัก / ย่อย</Text>
                  <Text style={[styles.tableHeaderCell, { flex: 1.2 }]}>
                    โภชนาการต่อ 100g
                  </Text>
                  <Text style={[styles.tableHeaderCell, { width: 90, textAlign: "right" }]}>
                    จัดการ
                  </Text>
                </View>

                {ingPageItems.length === 0 ? (
                  <Text
                    style={{
                      textAlign: "center",
                      padding: 30,
                      color: COLORS.muted,
                      fontSize: 13,
                    }}
                  >
                    ไม่พบข้อมูลในหมวดนี้
                  </Text>
                ) : (
                  ingPageItems.map((i) => {
                    const nut = i.nutrition_per_100g || {};
                    return (
                      <TouchableOpacity
                        key={i.filename}
                        style={styles.tableDataRow}
                        onPress={() => openIngDrawer(i.filename)}
                      >
                        <View style={{ flex: 1.4, paddingRight: 8 }}>
                          <Text style={{ fontWeight: "600", fontSize: 13 }}>{i.name}</Text>
                          <Text style={{ fontSize: 11, color: COLORS.muted }}>
                            {i.name_en || "-"} • {i._id}
                          </Text>
                        </View>
                        <View style={{ flex: 1.1 }}>
                          <View style={[styles.badge, styles.badgeGreen]}>
                            <Text style={[styles.badgeText, styles.badgeGreenText]}>
                              {i.category_group_label || "-"}
                            </Text>
                          </View>
                          <Text style={{ fontSize: 11, color: COLORS.muted, marginTop: 2 }}>
                            {i.sub_category_label || ""}
                          </Text>
                        </View>
                        <View style={{ flex: 1.2 }}>
                          <Text style={{ fontSize: 12 }}>
                            <Text style={{ fontWeight: "700" }}>{nut.kcal ?? 0}</Text> kcal • P:
                            {nut.protein_g ?? 0}g • C:{nut.carb_g ?? 0}g • F:{nut.fat_g ?? 0}g
                          </Text>
                        </View>
                        <View style={{ width: 90, alignItems: "flex-end" }}>
                          {ingSubTab === "excluded" ? (
                            <TouchableOpacity
                              style={[
                                styles.btn,
                                styles.btnSuccessSoft,
                                { paddingVertical: 4, paddingHorizontal: 10 },
                              ]}
                              onPress={() => toggleExcludeIng(i.filename, false)}
                            >
                              <Text
                                style={[
                                  styles.btnText,
                                  styles.btnSuccessSoftText,
                                  { fontSize: 11 },
                                ]}
                              >
                                กู้คืน
                              </Text>
                            </TouchableOpacity>
                          ) : (
                            <TouchableOpacity
                              style={[
                                styles.btn,
                                styles.btnGhost,
                                { paddingVertical: 4, paddingHorizontal: 10 },
                              ]}
                              onPress={() => openIngDrawer(i.filename)}
                            >
                              <Text
                                style={[styles.btnText, styles.btnGhostText, { fontSize: 11 }]}
                              >
                                แก้ไข
                              </Text>
                            </TouchableOpacity>
                          )}
                        </View>
                      </TouchableOpacity>
                    );
                  })
                )}
              </ScrollView>

              <View style={styles.tableFooter}>
                <Text style={{ fontSize: 12, color: COLORS.muted }}>
                  แสดง {ingPageItems.length} จากทั้งหมด {filteredTableIngs.length} รายการ
                </Text>
                <View style={{ flexDirection: "row", alignItems: "center", gap: 6 }}>
                  <TouchableOpacity
                    style={[styles.btn, styles.btnGhost]}
                    onPress={() => setIngTablePage((p) => Math.max(1, p - 1))}
                  >
                    <Text style={[styles.btnText, styles.btnGhostText]}>◀ ก่อนหน้า</Text>
                  </TouchableOpacity>
                  <Text style={{ paddingHorizontal: 8, fontWeight: "600", fontSize: 12 }}>
                    หน้า {safeIngPage} / {ingMaxPage}
                  </Text>
                  <TouchableOpacity
                    style={[styles.btn, styles.btnGhost]}
                    onPress={() => setIngTablePage((p) => Math.min(ingMaxPage, p + 1))}
                  >
                    <Text style={[styles.btnText, styles.btnGhostText]}>ถัดไป ▶</Text>
                  </TouchableOpacity>
                </View>
              </View>
            </View>
          )}
        </View>
      )}

      {/* =====================================================================
           WORKSPACE 3: ข้อเสนอจากผู้ใช้ (USER SUBMISSIONS - STAGING QUEUE)
           ===================================================================== */}
      {activeWorkspace === "submissions" && (
        <View style={styles.tableWorkspace}>
          <View
            style={[
              styles.tableToolbar,
              { borderTopWidth: 3, borderTopColor: COLORS.catSub },
            ]}
          >
            <View>
              <Text style={{ fontSize: 15, fontWeight: "700", color: "#1e3a8a" }}>
                ข้อเสนอเมนูอาหาร / วัตถุดิบใหม่จากผู้ใช้ (Staging Queue)
              </Text>
              <Text style={{ fontSize: 12, color: COLORS.muted, marginTop: 2 }}>
                ระบบตรวจเช็กความซ้ำซ้อนกับคลังข้อมูลให้อัตโนมัติ • กดอนุมัติเพื่อย้ายเข้าคลังหลักทันที
              </Text>
            </View>

            <View style={{ flexDirection: "row", flexWrap: "wrap", gap: 6, alignItems: "center" }}>
              {(
                [
                  { id: "all", label: "ทั้งหมด" },
                  { id: "menu", label: "เฉพาะเมนู" },
                  { id: "ingredient", label: "เฉพาะวัตถุดิบ" },
                ] as const
              ).map((opt) => (
                <TouchableOpacity
                  key={opt.id}
                  style={[
                    styles.selectChip,
                    subTypeFilter === opt.id && styles.selectChipActive,
                  ]}
                  onPress={() => setSubTypeFilter(opt.id)}
                >
                  <Text
                    style={[
                      styles.selectChipText,
                      subTypeFilter === opt.id && styles.selectChipTextActive,
                    ]}
                  >
                    {opt.label}
                  </Text>
                </TouchableOpacity>
              ))}

              <TouchableOpacity
                style={[styles.btn, styles.btnInfoSoft]}
                onPress={() => {
                  setSimSubName("");
                  setSimSubIngs("");
                  setSimSubImg("");
                  setSimSubModalOpen(true);
                }}
              >
                <Text style={[styles.btnText, styles.btnInfoSoftText]}>จำลองผู้ใช้ส่งข้อมูล</Text>
              </TouchableOpacity>
              <TouchableOpacity
                style={[styles.btn, styles.btnGhost]}
                onPress={refreshSubmissionsData}
              >
                <Text style={[styles.btnText, styles.btnGhostText]}>รีเฟรช</Text>
              </TouchableOpacity>
            </View>
          </View>

          <ScrollView style={styles.tableContainer}>
            <View style={styles.tableHeaderRow}>
              <View style={{ flex: 1, flexDirection: "row", alignItems: "center" }}>
                <Text style={[styles.tableHeaderCell, { width: 110 }]}>ประเภท</Text>
                <Text style={[styles.tableHeaderCell, { flex: 1.2 }]}>
                  ชื่อรายการที่ผู้ใช้กรอก
                </Text>
                <Text style={[styles.tableHeaderCell, { flex: 1.1 }]}>ตรวจความซ้ำซ้อน</Text>
                <Text style={[styles.tableHeaderCell, { flex: 1.2 }]}>ข้อมูลโภชนาการ</Text>
              </View>
              <Text style={[styles.tableHeaderCell, { width: 230, textAlign: "right" }]}>
                การตัดสินใจของแอดมิน
              </Text>
            </View>

            {filteredSubmissions.length === 0 ? (
              <Text
                style={{
                  textAlign: "center",
                  padding: 40,
                  color: COLORS.muted,
                  fontSize: 13,
                }}
              >
                ไม่มีรายการค้างจากผู้ใช้ในขณะนี้
              </Text>
            ) : (
              filteredSubmissions.map((s) => {
                const isMenu = s.item_type === "menu";
                const isExpanded = Boolean(expandedSubs[s.filename]);
                const draft = subEdits[s.filename] ?? createSubmissionDraft(s);
                const replyCount = (subReplies[s.filename] || []).length;
                const nut = s.nutrition_per_100g || {};
                const origIngs = Array.isArray(s.ingredients) ? s.ingredients : [];
                const origImgs = Array.isArray(s.images) ? s.images : [];
                const curMain = ingCategories[draft.category_group]
                  ? draft.category_group
                  : Object.keys(ingCategories)[0] || "others_group";
                const subsMap = ingCategories[curMain]?.subs || {};
                const subAutoMatches =
                  isMenu && draft.showAutocomplete
                    ? getSubAutocomplete(draft.newIngText)
                    : [];

                return (
                  <View
                    key={s.filename}
                    style={[
                      styles.ingCard,
                      { marginHorizontal: 10, marginVertical: 5, marginBottom: 5 },
                      isExpanded && { borderColor: COLORS.catSub, borderWidth: 1.5 },
                    ]}
                  >
                    {/* แถวหัวรายการ (คลิกฝั่งซ้ายเพื่อขยาย/พับ) */}
                    <View
                      style={{
                        flexDirection: "row",
                        alignItems: "center",
                        paddingVertical: 10,
                        paddingHorizontal: 12,
                        backgroundColor: isExpanded ? "#eff6ff" : "#ffffff",
                      }}
                    >
                      <TouchableOpacity
                        style={{ flex: 1, flexDirection: "row", alignItems: "center" }}
                        onPress={() => toggleExpandSubmission(s)}
                      >
                        <View style={{ width: 110, paddingRight: 6 }}>
                          <View
                            style={[
                              styles.badge,
                              isMenu ? styles.badgeMenuCat : styles.badgeGreen,
                            ]}
                          >
                            <Text
                              style={[
                                styles.badgeText,
                                isMenu ? styles.badgeMenuCatText : styles.badgeGreenText,
                              ]}
                            >
                              {isMenu ? "เมนูอาหาร" : "วัตถุดิบ"}
                            </Text>
                          </View>
                          <Text style={{ fontSize: 10, color: COLORS.muted, marginTop: 4 }}>
                            โดย: {s.submitted_by || "user"}
                          </Text>
                          <Text
                            style={{
                              fontSize: 10.5,
                              color: COLORS.catSub,
                              fontWeight: "600",
                              marginTop: 2,
                            }}
                          >
                            {isExpanded ? "▲ พับเก็บ" : "▼ กดเพื่อแก้ไข"}
                          </Text>
                        </View>

                        <View style={{ flex: 1.2, paddingRight: 6 }}>
                          <Text style={{ fontWeight: "600", fontSize: 13 }}>
                            {subEdits[s.filename]?.name ?? s.name}
                          </Text>
                          {(subEdits[s.filename]?.name_en ?? s.name_en) ? (
                            <Text style={{ fontSize: 11, color: COLORS.muted }}>
                              {subEdits[s.filename]?.name_en ?? s.name_en}
                            </Text>
                          ) : null}
                          {replyCount > 0 && (
                            <View
                              style={[styles.badge, styles.badgeCat, { marginTop: 4 }]}
                            >
                              <Text style={[styles.badgeText, styles.badgeCatText]}>
                                ตอบกลับแล้ว {replyCount} ข้อความ
                              </Text>
                            </View>
                          )}
                        </View>

                        <View style={{ flex: 1.1, paddingRight: 6 }}>
                          {renderDupBadge(s.duplicate_check)}
                        </View>

                        <View style={{ flex: 1.2, paddingRight: 6 }}>
                          <Text style={{ fontSize: 12 }}>
                            <Text style={{ fontWeight: "700" }}>
                              {subEdits[s.filename]?.kcal ?? nut.kcal ?? 0}
                            </Text>{" "}
                            kcal • P:{subEdits[s.filename]?.protein_g ?? nut.protein_g ?? 0} • C:
                            {subEdits[s.filename]?.carb_g ?? nut.carb_g ?? 0} • F:
                            {subEdits[s.filename]?.fat_g ?? nut.fat_g ?? 0}
                          </Text>
                          {isMenu && (
                            <Text style={{ fontSize: 11, color: COLORS.muted, marginTop: 2 }}>
                              วัตถุดิบ:{" "}
                              {(subEdits[s.filename]?.ingredients ?? origIngs).length} รายการ •
                              รูป:{" "}
                              {(subEdits[s.filename]?.images ?? origImgs).filter((u) =>
                                (u || "").trim()
                              ).length}
                            </Text>
                          )}
                        </View>
                      </TouchableOpacity>

                      {/* ปุ่มการตัดสินใจของแอดมิน (เหลือ 3 ปุ่ม) */}
                      <View
                        style={{
                          width: 230,
                          flexDirection: "row",
                          flexWrap: "wrap",
                          gap: 6,
                          justifyContent: "flex-end",
                          alignItems: "center",
                        }}
                      >
                        <TouchableOpacity
                          style={[
                            styles.btn,
                            styles.btnSuccessSoft,
                            { paddingVertical: 5, paddingHorizontal: 10 },
                          ]}
                          onPress={() => approveSubmission(s.filename, s.item_type, true)}
                        >
                          <Text
                            style={[styles.btnText, styles.btnSuccessSoftText, { fontSize: 11.5 }]}
                          >
                            อนุมัติ
                          </Text>
                        </TouchableOpacity>
                        <TouchableOpacity
                          style={[
                            styles.btn,
                            styles.btnInfoSoft,
                            { paddingVertical: 5, paddingHorizontal: 10 },
                          ]}
                          onPress={() => openReplyModal(s)}
                        >
                          <Text
                            style={[styles.btnText, styles.btnInfoSoftText, { fontSize: 11.5 }]}
                          >
                            ตอบกลับ
                          </Text>
                        </TouchableOpacity>
                        <TouchableOpacity
                          style={[
                            styles.btn,
                            styles.btnDangerSoft,
                            { paddingVertical: 5, paddingHorizontal: 10 },
                          ]}
                          onPress={() => rejectSubmission(s.filename)}
                        >
                          <Text
                            style={[styles.btnText, styles.btnDangerSoftText, { fontSize: 11.5 }]}
                          >
                            ไม่เอา
                          </Text>
                        </TouchableOpacity>
                      </View>
                    </View>

                    {/* ส่วนขยายแก้ไขข้อมูลตามประเภท */}
                    {isExpanded && (
                      <View
                        style={[
                          styles.ingCardBody,
                          { borderTopWidth: 1, borderTopColor: COLORS.border },
                        ]}
                      >
                        {isMenu ? (
                          /* ฟอร์มขยายแบบฝั่งเมนูอาหาร */
                          <View>
                            <View style={[styles.rowGap, { marginBottom: 10 }]}>
                              <View style={styles.colHalf}>
                                <Text style={styles.inputLabel}>
                                  1. ชื่อเมนูอาหาร (ภาษาไทย)
                                </Text>
                                <TextInput
                                  style={styles.inputControl}
                                  value={draft.name}
                                  onChangeText={(txt) =>
                                    updateSubEdit(s.filename, s, (d) => ({ ...d, name: txt }))
                                  }
                                />
                              </View>
                              <View style={styles.colHalf}>
                                <Text style={styles.inputLabel}>ชื่อภาษาอังกฤษ (EN)</Text>
                                <TextInput
                                  style={styles.inputControl}
                                  value={draft.name_en}
                                  onChangeText={(txt) =>
                                    updateSubEdit(s.filename, s, (d) => ({
                                      ...d,
                                      name_en: txt,
                                    }))
                                  }
                                />
                              </View>
                            </View>

                            <View style={styles.inputGroup}>
                              <Text style={styles.inputLabel}>2. ประเภทหมวดหมู่เมนู</Text>
                              <View style={styles.selectRow}>
                                {menuCategories.map((c) => {
                                  const active = draft.category_type === c.type;
                                  return (
                                    <TouchableOpacity
                                      key={c.type}
                                      style={[
                                        styles.selectChip,
                                        active && styles.selectChipActive,
                                      ]}
                                      onPress={() =>
                                        updateSubEdit(s.filename, s, (d) => ({
                                          ...d,
                                          category_type: c.type,
                                        }))
                                      }
                                    >
                                      <Text
                                        style={[
                                          styles.selectChipText,
                                          active && styles.selectChipTextActive,
                                        ]}
                                      >
                                        {c.label}
                                      </Text>
                                    </TouchableOpacity>
                                  );
                                })}
                              </View>
                            </View>

                            <View style={styles.inputGroup}>
                              <Text style={styles.inputLabel}>
                                3. วัตถุดิบในเมนู (พิมพ์ค้นหาจากคลังวัตถุดิบ หรือพิมพ์เพิ่มเองคั่นด้วยลูกน้ำ ,)
                              </Text>
                              <View style={{ flexDirection: "row", gap: 8 }}>
                                <TextInput
                                  style={[styles.inputControl, { flex: 1 }]}
                                  value={draft.newIngText}
                                  placeholder="พิมพ์ชื่อวัตถุดิบ เช่น กุ้ง, น้ำปลา, กระเทียม..."
                                  placeholderTextColor={COLORS.muted}
                                  onChangeText={(txt) =>
                                    updateSubEdit(s.filename, s, (d) => ({
                                      ...d,
                                      newIngText: txt,
                                      showAutocomplete: true,
                                    }))
                                  }
                                  onSubmitEditing={() => {
                                    const items = draft.newIngText
                                      .split(",")
                                      .map((x) => x.trim())
                                      .filter(Boolean);
                                    if (!items.length) return;
                                    updateSubEdit(s.filename, s, (d) => ({
                                      ...d,
                                      ingredients: [...d.ingredients, ...items],
                                      newIngText: "",
                                      showAutocomplete: false,
                                    }));
                                  }}
                                />
                                <TouchableOpacity
                                  style={[styles.btn, styles.btnSuccessSoft]}
                                  onPress={() => {
                                    const items = draft.newIngText
                                      .split(",")
                                      .map((x) => x.trim())
                                      .filter(Boolean);
                                    if (!items.length) return;
                                    updateSubEdit(s.filename, s, (d) => ({
                                      ...d,
                                      ingredients: [...d.ingredients, ...items],
                                      newIngText: "",
                                      showAutocomplete: false,
                                    }));
                                  }}
                                >
                                  <Text style={[styles.btnText, styles.btnSuccessSoftText]}>
                                    + เพิ่ม
                                  </Text>
                                </TouchableOpacity>
                              </View>

                              {subAutoMatches.length > 0 && (
                                <ScrollView
                                  style={styles.autocompleteList}
                                  nestedScrollEnabled
                                >
                                  {subAutoMatches.map((m) => (
                                    <TouchableOpacity
                                      key={`${m.id}_${m.name}`}
                                      style={styles.autocompleteItem}
                                      onPress={() =>
                                        updateSubEdit(s.filename, s, (d) => ({
                                          ...d,
                                          ingredients: [...d.ingredients, m.name],
                                          newIngText: "",
                                          showAutocomplete: false,
                                        }))
                                      }
                                    >
                                      <Text style={{ fontWeight: "700", fontSize: 12.5 }}>
                                        {m.name}
                                      </Text>
                                      <View style={[styles.badge, styles.badgeGreen]}>
                                        <Text
                                          style={[styles.badgeText, styles.badgeGreenText]}
                                        >
                                          คลังวัตถุดิบ • {m.category || "ทั่วไป"}
                                        </Text>
                                      </View>
                                    </TouchableOpacity>
                                  ))}
                                </ScrollView>
                              )}

                              <View style={{ marginTop: 8 }}>
                                {draft.ingredients.length === 0 ? (
                                  <Text style={{ fontSize: 12, color: COLORS.muted }}>
                                    (ยังไม่มีวัตถุดิบในเมนูนี้)
                                  </Text>
                                ) : (
                                  draft.ingredients.map((ing, i) => (
                                    <View key={`${ing}_${i}`} style={styles.ingItem}>
                                      <Text style={{ fontSize: 13 }}>• {ing}</Text>
                                      <TouchableOpacity
                                        style={[
                                          styles.btn,
                                          styles.btnDangerSoft,
                                          { paddingVertical: 2, paddingHorizontal: 8 },
                                        ]}
                                        onPress={() =>
                                          updateSubEdit(s.filename, s, (d) => ({
                                            ...d,
                                            ingredients: d.ingredients.filter(
                                              (_, idx) => idx !== i
                                            ),
                                          }))
                                        }
                                      >
                                        <Text
                                          style={[
                                            styles.btnText,
                                            styles.btnDangerSoftText,
                                            { fontSize: 11 },
                                          ]}
                                        >
                                          ลบ
                                        </Text>
                                      </TouchableOpacity>
                                    </View>
                                  ))
                                )}
                              </View>
                            </View>

                            <View style={styles.allergenBox}>
                              <Text style={[styles.inputLabel, { color: "#9a3412" }]}>
                                4. ข้อมูลสารก่อภูมิแพ้ (Allergens)
                              </Text>
                              <View style={styles.allergenGrid}>
                                {allergenRules.map((rule) => {
                                  const checked = draft.allergens_summary.some(
                                    (a) => a.parent_category === rule.parent_category
                                  );
                                  return (
                                    <TouchableOpacity
                                      key={rule.parent_category}
                                      style={[
                                        styles.allergenChip,
                                        checked && styles.allergenChipChecked,
                                      ]}
                                      onPress={() =>
                                        updateSubEdit(s.filename, s, (d) => ({
                                          ...d,
                                          allergens_summary: !checked
                                            ? [
                                                ...d.allergens_summary.filter(
                                                  (a) =>
                                                    a.parent_category !== rule.parent_category
                                                ),
                                                rule,
                                              ]
                                            : d.allergens_summary.filter(
                                                (a) =>
                                                  a.parent_category !== rule.parent_category
                                              ),
                                        }))
                                      }
                                    >
                                      <View
                                        style={[
                                          styles.checkboxBox,
                                          checked && styles.checkboxBoxChecked,
                                        ]}
                                      >
                                        {checked && (
                                          <Text
                                            style={{
                                              color: "#fff",
                                              fontSize: 10,
                                              fontWeight: "700",
                                            }}
                                          >
                                            ✓
                                          </Text>
                                        )}
                                      </View>
                                      <View>
                                        <Text
                                          style={{
                                            fontSize: 12,
                                            fontWeight: "700",
                                            color: "#7c2d12",
                                          }}
                                        >
                                          {rule.parent_label}
                                        </Text>
                                        <Text style={{ fontSize: 10, color: "#9a3412" }}>
                                          ({rule.specific_label})
                                        </Text>
                                      </View>
                                    </TouchableOpacity>
                                  );
                                })}
                              </View>
                            </View>

                            <View>
                              <Text style={styles.inputLabel}>
                                5. URL รูปภาพอาหาร (1-3 รูป)
                              </Text>
                              {[0, 1, 2].map((i) => (
                                <TextInput
                                  key={i}
                                  style={[styles.inputControl, { marginBottom: 6 }]}
                                  value={draft.images[i] || ""}
                                  placeholder={`URL รูปภาพที่ ${i + 1}`}
                                  placeholderTextColor={COLORS.muted}
                                  onChangeText={(txt) =>
                                    updateSubEdit(s.filename, s, (d) => {
                                      const imgs = [...d.images];
                                      imgs[i] = txt;
                                      return { ...d, images: imgs };
                                    })
                                  }
                                />
                              ))}
                              {draft.images.some((u) => u.trim()) && (
                                <View
                                  style={{
                                    flexDirection: "row",
                                    flexWrap: "wrap",
                                    gap: 8,
                                    marginTop: 6,
                                  }}
                                >
                                  {draft.images
                                    .map((u) => u.trim())
                                    .filter(Boolean)
                                    .map((u, idx) => (
                                      <Image
                                        key={`${u}_${idx}`}
                                        source={{ uri: u }}
                                        style={{
                                          width: 120,
                                          height: 90,
                                          borderRadius: 5,
                                          borderWidth: 1,
                                          borderColor: COLORS.border,
                                        }}
                                        resizeMode="cover"
                                      />
                                    ))}
                                </View>
                              )}
                            </View>
                          </View>
                        ) : (
                          /* ฟอร์มขยายแบบฝั่งวัตถุดิบ */
                          <View>
                            <View style={[styles.rowGap, { marginBottom: 10 }]}>
                              <View style={styles.colHalf}>
                                <Text style={styles.inputLabel}>ชื่อวัตถุดิบ (TH)</Text>
                                <TextInput
                                  style={styles.inputControl}
                                  value={draft.name}
                                  onChangeText={(txt) =>
                                    updateSubEdit(s.filename, s, (d) => ({ ...d, name: txt }))
                                  }
                                />
                              </View>
                              <View style={styles.colHalf}>
                                <Text style={styles.inputLabel}>ชื่อภาษาอังกฤษ (EN)</Text>
                                <TextInput
                                  style={styles.inputControl}
                                  value={draft.name_en}
                                  onChangeText={(txt) =>
                                    updateSubEdit(s.filename, s, (d) => ({
                                      ...d,
                                      name_en: txt,
                                    }))
                                  }
                                />
                              </View>
                            </View>

                            <View style={{ marginBottom: 10 }}>
                              <Text style={styles.inputLabel}>หมวดหมู่หลัก</Text>
                              <View style={styles.selectRow}>
                                {Object.entries(ingCategories).map(([k, v]) => {
                                  const active = curMain === k;
                                  return (
                                    <TouchableOpacity
                                      key={k}
                                      style={[
                                        styles.selectChip,
                                        active && styles.selectChipActive,
                                      ]}
                                      onPress={() => {
                                        const firstSub =
                                          Object.keys(ingCategories[k]?.subs || {})[0] ||
                                          "misc";
                                        updateSubEdit(s.filename, s, (d) => ({
                                          ...d,
                                          category_group: k,
                                          sub_category: firstSub,
                                        }));
                                      }}
                                    >
                                      <Text
                                        style={[
                                          styles.selectChipText,
                                          active && styles.selectChipTextActive,
                                        ]}
                                      >
                                        {v.label}
                                      </Text>
                                    </TouchableOpacity>
                                  );
                                })}
                              </View>
                            </View>

                            <View style={{ marginBottom: 10 }}>
                              <Text style={styles.inputLabel}>หมวดหมู่ย่อย</Text>
                              <View style={styles.selectRow}>
                                {Object.entries(subsMap).map(([sk, sl]) => {
                                  const active = draft.sub_category === sk;
                                  return (
                                    <TouchableOpacity
                                      key={sk}
                                      style={[
                                        styles.selectChip,
                                        active && styles.selectChipActive,
                                      ]}
                                      onPress={() =>
                                        updateSubEdit(s.filename, s, (d) => ({
                                          ...d,
                                          sub_category: sk,
                                        }))
                                      }
                                    >
                                      <Text
                                        style={[
                                          styles.selectChipText,
                                          active && styles.selectChipTextActive,
                                        ]}
                                      >
                                        {sl}
                                      </Text>
                                    </TouchableOpacity>
                                  );
                                })}
                              </View>
                            </View>

                            <View style={[styles.rowGap, { marginBottom: 10 }]}>
                              <View style={styles.colThird}>
                                <Text style={styles.inputLabel}>ฐานปริมาณ (Qty)</Text>
                                <TextInput
                                  style={styles.inputControl}
                                  keyboardType="numeric"
                                  value={draft.serving_qty}
                                  onChangeText={(txt) =>
                                    updateSubEdit(s.filename, s, (d) => ({
                                      ...d,
                                      serving_qty: txt,
                                    }))
                                  }
                                />
                              </View>
                              <View style={styles.colThird}>
                                <Text style={styles.inputLabel}>หน่วย (Unit)</Text>
                                <TextInput
                                  style={styles.inputControl}
                                  value={draft.serving_unit}
                                  onChangeText={(txt) =>
                                    updateSubEdit(s.filename, s, (d) => ({
                                      ...d,
                                      serving_unit: txt,
                                    }))
                                  }
                                />
                              </View>
                              <View style={styles.colThird}>
                                <Text style={styles.inputLabel}>พลังงาน (kcal)</Text>
                                <TextInput
                                  style={styles.inputControl}
                                  keyboardType="numeric"
                                  value={draft.kcal}
                                  onChangeText={(txt) =>
                                    updateSubEdit(s.filename, s, (d) => ({ ...d, kcal: txt }))
                                  }
                                />
                              </View>
                            </View>

                            <View style={[styles.rowGap, { marginBottom: 10 }]}>
                              <View style={styles.colThird}>
                                <Text style={styles.inputLabel}>โปรตีน (g)</Text>
                                <TextInput
                                  style={styles.inputControl}
                                  keyboardType="numeric"
                                  value={draft.protein_g}
                                  onChangeText={(txt) =>
                                    updateSubEdit(s.filename, s, (d) => ({
                                      ...d,
                                      protein_g: txt,
                                    }))
                                  }
                                />
                              </View>
                              <View style={styles.colThird}>
                                <Text style={styles.inputLabel}>คาร์โบไฮเดรต (g)</Text>
                                <TextInput
                                  style={styles.inputControl}
                                  keyboardType="numeric"
                                  value={draft.carb_g}
                                  onChangeText={(txt) =>
                                    updateSubEdit(s.filename, s, (d) => ({
                                      ...d,
                                      carb_g: txt,
                                    }))
                                  }
                                />
                              </View>
                              <View style={styles.colThird}>
                                <Text style={styles.inputLabel}>ไขมัน (g)</Text>
                                <TextInput
                                  style={styles.inputControl}
                                  keyboardType="numeric"
                                  value={draft.fat_g}
                                  onChangeText={(txt) =>
                                    updateSubEdit(s.filename, s, (d) => ({
                                      ...d,
                                      fat_g: txt,
                                    }))
                                  }
                                />
                              </View>
                            </View>

                            <View>
                              <Text style={styles.inputLabel}>Keywords (คั่นด้วยลูกน้ำ)</Text>
                              <TextInput
                                style={styles.inputControl}
                                value={draft.keywords}
                                onChangeText={(txt) =>
                                  updateSubEdit(s.filename, s, (d) => ({
                                    ...d,
                                    keywords: txt,
                                  }))
                                }
                              />
                            </View>
                          </View>
                        )}
                      </View>
                    )}
                  </View>
                );
              })
            )}
          </ScrollView>

          <View style={styles.tableFooter}>
            <Text style={{ fontSize: 12, color: COLORS.muted }}>
              รอแอดมินตรวจสอบ {filteredSubmissions.length} รายการ
            </Text>
            <Text style={{ fontSize: 11, color: COLORS.muted }}>
              API Endpoint สำหรับแอปหลัก: POST /api/submissions/receive
            </Text>
          </View>
        </View>
      )}

      {/* =====================================================================
           WORKSPACE 4: ศูนย์อัปโหลด MONGODB ATLAS
           ===================================================================== */}
      {activeWorkspace === "sync" && (
        <ScrollView style={{ flex: 1 }} contentContainerStyle={styles.syncContainer}>
          <View
            style={[
              styles.cardBox,
              {
                flexDirection: "row",
                flexWrap: "wrap",
                justifyContent: "space-between",
                alignItems: "center",
                gap: 10,
                borderTopWidth: 3,
                borderTopColor: COLORS.catSync,
              },
            ]}
          >
            <View style={{ flex: 1 }}>
              <Text style={{ fontSize: 17, fontWeight: "700", color: "#4c1d95" }}>
                ศูนย์ตรวจสอบและอัปโหลดข้อมูลขึ้น MongoDB Atlas
              </Text>
              <Text style={{ fontSize: 12, color: COLORS.muted, marginTop: 3 }}>
                ระบบจะอัปเดตเฉพาะรายการที่เสร็จสมบูรณ์แล้ว และลบรายการที่ติดแท็ก ไม่เอา ออกจาก
                Database ให้อัตโนมัติ
              </Text>
            </View>
            <TouchableOpacity style={[styles.btn, styles.btnGhost]} onPress={loadSyncPreview}>
              <Text style={[styles.btnText, styles.btnGhostText]}>รีเฟรชยอดล่าสุด</Text>
            </TouchableOpacity>
          </View>

          <View style={[styles.rowGap, { marginBottom: 14 }]}>
            {/* Ingredients Card */}
            <View
              style={[
                styles.cardBox,
                styles.colHalf,
                { borderTopWidth: 3, borderTopColor: COLORS.catIng, marginBottom: 0 },
              ]}
            >
              <View
                style={{
                  flexDirection: "row",
                  justifyContent: "space-between",
                  alignItems: "center",
                  marginBottom: 12,
                  paddingBottom: 8,
                  borderBottomWidth: 1,
                  borderBottomColor: COLORS.border,
                }}
              >
                <Text style={{ fontSize: 14, fontWeight: "700", color: "#14532d" }}>
                  คลังวัตถุดิบ (Ingredients)
                </Text>
                <TouchableOpacity
                  style={{ flexDirection: "row", alignItems: "center", gap: 6 }}
                  onPress={() => setChkSyncIng(!chkSyncIng)}
                >
                  <View
                    style={[
                      styles.checkboxBox,
                      { borderColor: "#14532d" },
                      chkSyncIng && { backgroundColor: "#14532d", borderColor: "#14532d" },
                    ]}
                  >
                    {chkSyncIng && (
                      <Text style={{ color: "#fff", fontSize: 10, fontWeight: "700" }}>✓</Text>
                    )}
                  </View>
                  <Text style={{ fontSize: 12, fontWeight: "600" }}>อัปโหลดส่วนนี้</Text>
                </TouchableOpacity>
              </View>

              <View style={styles.statRow}>
                <Text style={{ fontSize: 13 }}>พร้อมอัปเดต / เพิ่มใหม่ (is_curated):</Text>
                <Text style={{ fontSize: 13, fontWeight: "700", color: COLORS.catIng }}>
                  {syncPreview ? `${syncPreview.ingredients.ready} รายการ` : "-"}
                </Text>
              </View>
              <View style={styles.statRow}>
                <Text style={{ fontSize: 13 }}>เตรียมลบออกจาก MongoDB (ไม่เอา):</Text>
                <Text style={{ fontSize: 13, fontWeight: "700", color: COLORS.red }}>
                  {syncPreview ? `${syncPreview.ingredients.excluded} รายการ` : "-"}
                </Text>
              </View>
              <View style={[styles.statRow, { borderBottomWidth: 0 }]}>
                <Text style={{ fontSize: 13 }}>ยังไม่เสร็จ (ข้ามการอัปโหลด):</Text>
                <Text style={{ fontSize: 13, fontWeight: "700", color: COLORS.muted }}>
                  {syncPreview ? `${syncPreview.ingredients.pending} รายการ` : "-"}
                </Text>
              </View>
            </View>

            {/* Menus Card */}
            <View
              style={[
                styles.cardBox,
                styles.colHalf,
                { borderTopWidth: 3, borderTopColor: COLORS.catMenu, marginBottom: 0 },
              ]}
            >
              <View
                style={{
                  flexDirection: "row",
                  justifyContent: "space-between",
                  alignItems: "center",
                  marginBottom: 12,
                  paddingBottom: 8,
                  borderBottomWidth: 1,
                  borderBottomColor: COLORS.border,
                }}
              >
                <Text style={{ fontSize: 14, fontWeight: "700", color: "#9a3412" }}>
                  รายการเมนูอาหาร (Master Foods)
                </Text>
                <TouchableOpacity
                  style={{ flexDirection: "row", alignItems: "center", gap: 6 }}
                  onPress={() => setChkSyncMenu(!chkSyncMenu)}
                >
                  <View
                    style={[
                      styles.checkboxBox,
                      { borderColor: "#9a3412" },
                      chkSyncMenu && { backgroundColor: "#9a3412", borderColor: "#9a3412" },
                    ]}
                  >
                    {chkSyncMenu && (
                      <Text style={{ color: "#fff", fontSize: 10, fontWeight: "700" }}>✓</Text>
                    )}
                  </View>
                  <Text style={{ fontSize: 12, fontWeight: "600" }}>อัปโหลดส่วนนี้</Text>
                </TouchableOpacity>
              </View>

              <View style={styles.statRow}>
                <Text style={{ fontSize: 13 }}>พร้อมอัปเดต / เพิ่มใหม่ (สมบูรณ์):</Text>
                <Text style={{ fontSize: 13, fontWeight: "700", color: COLORS.catIng }}>
                  {syncPreview ? `${syncPreview.menus.ready} รายการ` : "-"}
                </Text>
              </View>
              <View style={styles.statRow}>
                <Text style={{ fontSize: 13 }}>เตรียมลบออกจาก MongoDB (ไม่เอา):</Text>
                <Text style={{ fontSize: 13, fontWeight: "700", color: COLORS.red }}>
                  {syncPreview ? `${syncPreview.menus.excluded} รายการ` : "-"}
                </Text>
              </View>
              <View style={[styles.statRow, { borderBottomWidth: 0 }]}>
                <Text style={{ fontSize: 13 }}>ยังไม่เสร็จ (ข้ามการอัปโหลด):</Text>
                <Text style={{ fontSize: 13, fontWeight: "700", color: COLORS.muted }}>
                  {syncPreview ? `${syncPreview.menus.pending} รายการ` : "-"}
                </Text>
              </View>

              <View
                style={{
                  marginTop: 10,
                  flexDirection: "row",
                  alignItems: "center",
                  gap: 8,
                }}
              >
                <Text style={{ fontSize: 12, color: COLORS.muted }}>ชื่อ Collection ใน DB:</Text>
                <TextInput
                  style={[styles.inputControl, { paddingVertical: 4, width: 160 }]}
                  value={syncMenuColName}
                  onChangeText={setSyncMenuColName}
                />
              </View>
            </View>
          </View>

          <View style={styles.cardBox}>
            <TouchableOpacity
              disabled={isSyncing}
              style={[
                styles.btn,
                { backgroundColor: COLORS.catSync, paddingVertical: 11 },
                isSyncing && styles.btnDisabled,
              ]}
              onPress={runMongoSync}
            >
              <Text style={[styles.btnText, { color: "#ffffff", fontSize: 13 }]}>
                {isSyncing
                  ? "กำลังเชื่อมต่อและซิงค์ข้อมูลกับ MongoDB Atlas..."
                  : "เริ่มดำเนินการอัปโหลดและซิงค์ข้อมูลขึ้น MongoDB Atlas"}
              </Text>
            </TouchableOpacity>

            <Text
              style={{
                marginTop: 14,
                fontSize: 12,
                fontWeight: "600",
                color: COLORS.textSecondary,
                marginBottom: 6,
              }}
            >
              บันทึกการทำงาน (Execution Log):
            </Text>
            <View style={styles.terminalLogBox}>
              <Text style={styles.terminalLogText}>{syncLogText}</Text>
            </View>
          </View>
        </ScrollView>
      )}

      {/* =====================================================================
           FILE IMPORTER MODAL
           ===================================================================== */}
      <Modal
        visible={importModalOpen}
        transparent
        animationType="fade"
        onRequestClose={() => setImportModalOpen(false)}
      >
        <View style={styles.modalBackdrop}>
          <View style={styles.modalBoxWide}>
            <View
              style={{
                flexDirection: "row",
                justifyContent: "space-between",
                alignItems: "center",
                borderBottomWidth: 1,
                borderBottomColor: COLORS.border,
                paddingBottom: 12,
              }}
            >
              <View style={{ flex: 1 }}>
                <Text style={{ fontSize: 16, fontWeight: "700" }}>
                  นำเข้าและแปลงไฟล์เป็น JSON อัตโนมัติ
                </Text>
                <Text style={{ fontSize: 12, color: COLORS.muted, marginTop: 2 }}>
                  ระบบจะแสดงตารางตัวอย่างและตรวจเช็กชื่อซ้ำให้คุณตรวจสอบก่อนนำเข้าคิวรอจัดการ
                </Text>
              </View>
              <TouchableOpacity
                style={[styles.btn, styles.btnGhost, { paddingVertical: 5, paddingHorizontal: 10 }]}
                onPress={() => setImportModalOpen(false)}
              >
                <Text style={[styles.btnText, styles.btnGhostText]}>✕</Text>
              </TouchableOpacity>
            </View>

            {importStep === "upload" ? (
              <ScrollView style={{ paddingTop: 14 }}>
                <View style={[styles.rowGap, { marginBottom: 12 }]}>
                  <View style={styles.colHalf}>
                    <Text style={styles.inputLabel}>
                      1. เลือกปลายทางที่ต้องการแปลงข้อมูลเข้าสู่ระบบ
                    </Text>
                    <View style={styles.segControl}>
                      <TouchableOpacity
                        style={[
                          styles.segBtn,
                          importTargetType === "ingredient" && styles.segBtnActive,
                        ]}
                        onPress={() => setImportTargetType("ingredient")}
                      >
                        <Text
                          style={[
                            styles.segBtnText,
                            importTargetType === "ingredient" && styles.segBtnTextActive,
                          ]}
                        >
                          แปลงเป็นวัตถุดิบ
                        </Text>
                      </TouchableOpacity>
                      <TouchableOpacity
                        style={[
                          styles.segBtn,
                          importTargetType === "menu" && styles.segBtnActive,
                        ]}
                        onPress={() => setImportTargetType("menu")}
                      >
                        <Text
                          style={[
                            styles.segBtnText,
                            importTargetType === "menu" && styles.segBtnTextActive,
                          ]}
                        >
                          แปลงเป็นเมนูอาหาร
                        </Text>
                      </TouchableOpacity>
                    </View>
                  </View>

                  <View style={styles.colHalf}>
                    <Text style={styles.inputLabel}>
                      2. รูปแบบการนำเข้า (ทีละรายการ หรือ หลายรายการ)
                    </Text>
                    <View style={styles.segControl}>
                      <TouchableOpacity
                        style={[styles.segBtn, importMode === "batch" && styles.segBtnActive]}
                        onPress={() => setImportMode("batch")}
                      >
                        <Text
                          style={[
                            styles.segBtnText,
                            importMode === "batch" && styles.segBtnTextActive,
                          ]}
                        >
                          หลายรายการพร้อมกัน (ทั้งไฟล์)
                        </Text>
                      </TouchableOpacity>
                      <TouchableOpacity
                        style={[styles.segBtn, importMode === "single" && styles.segBtnActive]}
                        onPress={() => setImportMode("single")}
                      >
                        <Text
                          style={[
                            styles.segBtnText,
                            importMode === "single" && styles.segBtnTextActive,
                          ]}
                        >
                          ทีละรายการ (เฉพาะรายการแรก)
                        </Text>
                      </TouchableOpacity>
                    </View>
                  </View>
                </View>

                <TouchableOpacity style={styles.googleDropzone} onPress={triggerPickImportFile}>
                  <Text style={{ fontSize: 15, fontWeight: "700", color: "#1e3a8a" }}>
                    กดที่นี่เพื่อเลือกไฟล์จากเครื่องของคุณ
                  </Text>
                  <Text style={{ fontSize: 12, color: COLORS.textSecondary, marginTop: 4 }}>
                    รองรับไฟล์ได้ 4 ชนิดเท่านั้น เพื่อความแม่นยำของ Schema:
                  </Text>
                  <View style={styles.fileTypeChips}>
                    {[".XLSX (Excel)", ".CSV (UTF-8)", ".JSON (ดิบ / Array)", ".TXT (บรรทัด / Tab)"].map(
                      (chip) => (
                        <View key={chip} style={styles.fileChip}>
                          <Text style={styles.fileChipText}>{chip}</Text>
                        </View>
                      )
                    )}
                  </View>
                </TouchableOpacity>

                <View
                  style={{
                    flexDirection: "row",
                    flexWrap: "wrap",
                    justifyContent: "space-between",
                    alignItems: "center",
                    backgroundColor: COLORS.surfaceAlt,
                    paddingVertical: 10,
                    paddingHorizontal: 14,
                    borderRadius: 6,
                    borderWidth: 1,
                    borderColor: COLORS.border,
                    gap: 8,
                  }}
                >
                  <Text style={{ fontSize: 12, color: COLORS.textSecondary }}>
                    ต้องการดูตัวอย่างหัวตารางที่ระบบรองรับอัตโนมัติ?
                  </Text>
                  <TouchableOpacity
                    style={[
                      styles.btn,
                      styles.btnInfoSoft,
                      { paddingVertical: 5, paddingHorizontal: 10 },
                    ]}
                    onPress={downloadSampleCsv}
                  >
                    <Text style={[styles.btnText, styles.btnInfoSoftText, { fontSize: 11.5 }]}>
                      ดาวน์โหลดไฟล์ตัวอย่าง (.csv)
                    </Text>
                  </TouchableOpacity>
                </View>
              </ScrollView>
            ) : (
              <View style={{ paddingTop: 12, flex: 1 }}>
                <View
                  style={{
                    flexDirection: "row",
                    flexWrap: "wrap",
                    justifyContent: "space-between",
                    alignItems: "center",
                    gap: 8,
                  }}
                >
                  <View style={{ flexDirection: "row", alignItems: "center", gap: 6 }}>
                    <View style={[styles.badge, styles.badgeCat]}>
                      <Text style={[styles.badgeText, styles.badgeCatText]}>
                        ไฟล์: {importFilename}
                      </Text>
                    </View>
                    <Text style={{ fontSize: 13, fontWeight: "600" }}>
                      ตรวจพบ {importPreviewItems.length} รายการ
                    </Text>
                  </View>
                  <View style={{ flexDirection: "row", gap: 6 }}>
                    <TouchableOpacity
                      style={[
                        styles.btn,
                        styles.btnGhost,
                        { paddingVertical: 4, paddingHorizontal: 10 },
                      ]}
                      onPress={() =>
                        setImportPreviewItems((prev) =>
                          prev.map((it) => (it.is_valid ? { ...it, _selected: true } : it))
                        )
                      }
                    >
                      <Text style={[styles.btnText, styles.btnGhostText, { fontSize: 11 }]}>
                        เลือกทั้งหมด
                      </Text>
                    </TouchableOpacity>
                    <TouchableOpacity
                      style={[
                        styles.btn,
                        styles.btnGhost,
                        { paddingVertical: 4, paddingHorizontal: 10 },
                      ]}
                      onPress={() =>
                        setImportPreviewItems((prev) =>
                          prev.map((it) => (it.is_valid ? { ...it, _selected: false } : it))
                        )
                      }
                    >
                      <Text style={[styles.btnText, styles.btnGhostText, { fontSize: 11 }]}>
                        ไม่เลือกเลย
                      </Text>
                    </TouchableOpacity>
                    <TouchableOpacity
                      style={[
                        styles.btn,
                        styles.btnDangerSoft,
                        { paddingVertical: 4, paddingHorizontal: 10 },
                      ]}
                      onPress={() => {
                        setImportPreviewItems([]);
                        setImportStep("upload");
                      }}
                    >
                      <Text style={[styles.btnText, styles.btnDangerSoftText, { fontSize: 11 }]}>
                        ยกเลิก / เลือกไฟล์ใหม่
                      </Text>
                    </TouchableOpacity>
                  </View>
                </View>

                <ScrollView
                  style={{
                    maxHeight: 320,
                    borderWidth: 1,
                    borderColor: COLORS.border,
                    borderRadius: 6,
                    marginVertical: 10,
                  }}
                >
                  {importPreviewItems.map((it, idx) => (
                    <TouchableOpacity
                      key={idx}
                      style={[
                        styles.tableDataRow,
                        !it.is_valid && { backgroundColor: "#fef2f2" },
                      ]}
                      onPress={() => {
                        if (!it.is_valid) return;
                        setImportPreviewItems((prev) =>
                          prev.map((row, rIdx) =>
                            rIdx === idx ? { ...row, _selected: !row._selected } : row
                          )
                        );
                      }}
                    >
                      <View
                        style={[
                          styles.checkboxBox,
                          { marginRight: 10, borderColor: "#15803d" },
                          it._selected && {
                            backgroundColor: "#15803d",
                            borderColor: "#15803d",
                          },
                        ]}
                      >
                        {it._selected && (
                          <Text style={{ color: "#fff", fontSize: 10, fontWeight: "700" }}>✓</Text>
                        )}
                      </View>
                      <View style={{ flex: 1 }}>
                        <Text
                          style={{
                            fontWeight: "700",
                            fontSize: 13,
                            color: it.is_valid ? COLORS.text : COLORS.red,
                          }}
                        >
                          #{it.row_no} {it.is_valid ? it.name : it.warning}
                        </Text>
                        {it.is_valid && (
                          <View style={{ flexDirection: "row", flexWrap: "wrap", gap: 6, marginTop: 4 }}>
                            {renderDupBadge(it.duplicate_check)}
                            <Text style={{ fontSize: 11.5, color: COLORS.muted }}>
                              {importTargetType === "ingredient"
                                ? `${it.category_group_label} • ${it.kcal} kcal`
                                : `${it.category_type_label}`}
                            </Text>
                          </View>
                        )}
                      </View>
                    </TouchableOpacity>
                  ))}
                </ScrollView>

                <View
                  style={{
                    flexDirection: "row",
                    justifyContent: "flex-end",
                    gap: 10,
                    paddingTop: 8,
                    borderTopWidth: 1,
                    borderTopColor: COLORS.border,
                  }}
                >
                  <TouchableOpacity
                    style={[styles.btn, styles.btnDangerSoft]}
                    onPress={() => setImportModalOpen(false)}
                  >
                    <Text style={[styles.btnText, styles.btnDangerSoftText]}>
                      ไม่เอาไฟล์นี้ (ปิด)
                    </Text>
                  </TouchableOpacity>
                  <TouchableOpacity
                    disabled={selectedImportCount === 0}
                    style={[
                      styles.btn,
                      styles.btnPrimary,
                      selectedImportCount === 0 && styles.btnDisabled,
                    ]}
                    onPress={commitImportToQueue}
                  >
                    <Text style={[styles.btnText, styles.btnPrimaryText]}>
                      ยืนยันนำเข้าคิวรอจัดการ ({selectedImportCount} รายการ)
                    </Text>
                  </TouchableOpacity>
                </View>
              </View>
            )}
          </View>
        </View>
      </Modal>

      {/* =====================================================================
           SIMULATE USER SUBMISSION MODAL
           ===================================================================== */}
      <Modal
        visible={simSubModalOpen}
        transparent
        animationType="fade"
        onRequestClose={() => setSimSubModalOpen(false)}
      >
        <View style={styles.modalBackdrop}>
          <ScrollView
            style={styles.modalBox}
            contentContainerStyle={{ paddingBottom: 10 }}
          >
            <View
              style={{
                flexDirection: "row",
                justifyContent: "space-between",
                alignItems: "center",
                marginBottom: 14,
                paddingBottom: 10,
                borderBottomWidth: 1,
                borderBottomColor: COLORS.border,
              }}
            >
              <Text style={{ fontSize: 15, fontWeight: "700" }}>
                จำลองผู้ใช้ส่งเมนู / วัตถุดิบใหม่จากแอป
              </Text>
              <TouchableOpacity
                style={[styles.btn, styles.btnGhost, { paddingVertical: 4, paddingHorizontal: 8 }]}
                onPress={() => setSimSubModalOpen(false)}
              >
                <Text style={[styles.btnText, styles.btnGhostText]}>✕</Text>
              </TouchableOpacity>
            </View>

            <View style={styles.inputGroup}>
              <Text style={styles.inputLabel}>ประเภทที่ผู้ใช้เลือกส่ง</Text>
              <View style={styles.segControl}>
                <TouchableOpacity
                  style={[styles.segBtn, simSubType === "menu" && styles.segBtnActive]}
                  onPress={() => setSimSubType("menu")}
                >
                  <Text
                    style={[
                      styles.segBtnText,
                      simSubType === "menu" && styles.segBtnTextActive,
                    ]}
                  >
                    เมนูอาหาร
                  </Text>
                </TouchableOpacity>
                <TouchableOpacity
                  style={[styles.segBtn, simSubType === "ingredient" && styles.segBtnActive]}
                  onPress={() => setSimSubType("ingredient")}
                >
                  <Text
                    style={[
                      styles.segBtnText,
                      simSubType === "ingredient" && styles.segBtnTextActive,
                    ]}
                  >
                    วัตถุดิบ
                  </Text>
                </TouchableOpacity>
              </View>
            </View>

            <View style={styles.inputGroup}>
              <Text style={styles.inputLabel}>ชื่อรายการ</Text>
              <TextInput
                style={styles.inputControl}
                value={simSubName}
                placeholder="เช่น ข้าวมันไก่ต้มไม่เอาหนัง หรือ อกไก่"
                placeholderTextColor={COLORS.muted}
                onChangeText={setSimSubName}
              />
            </View>

            <View style={[styles.rowGap, { marginBottom: 10 }]}>
              <View style={styles.colHalf}>
                <Text style={styles.inputLabel}>พลังงาน (kcal / 100g)</Text>
                <TextInput
                  style={styles.inputControl}
                  keyboardType="numeric"
                  value={simSubKcal}
                  onChangeText={setSimSubKcal}
                />
              </View>
              <View style={styles.colHalf}>
                <Text style={styles.inputLabel}>โปรตีน (g)</Text>
                <TextInput
                  style={styles.inputControl}
                  keyboardType="numeric"
                  value={simSubPro}
                  onChangeText={setSimSubPro}
                />
              </View>
              <View style={styles.colHalf}>
                <Text style={styles.inputLabel}>คาร์บ (g)</Text>
                <TextInput
                  style={styles.inputControl}
                  keyboardType="numeric"
                  value={simSubCarb}
                  onChangeText={setSimSubCarb}
                />
              </View>
              <View style={styles.colHalf}>
                <Text style={styles.inputLabel}>ไขมัน (g)</Text>
                <TextInput
                  style={styles.inputControl}
                  keyboardType="numeric"
                  value={simSubFat}
                  onChangeText={setSimSubFat}
                />
              </View>
            </View>

            <View style={styles.inputGroup}>
              <Text style={styles.inputLabel}>วัตถุดิบ / ส่วนประกอบ (คั่นด้วยลูกน้ำ)</Text>
              <TextInput
                style={styles.inputControl}
                value={simSubIngs}
                placeholder="เช่น ข้าวสวย, เนื้อไก่, แตงกวา"
                placeholderTextColor={COLORS.muted}
                onChangeText={setSimSubIngs}
              />
            </View>

            <View style={styles.inputGroup}>
              <Text style={styles.inputLabel}>URL รูปภาพ (ถ้าผู้ใช้แนบมาด้วย)</Text>
              <TextInput
                style={styles.inputControl}
                value={simSubImg}
                placeholder="https://..."
                placeholderTextColor={COLORS.muted}
                onChangeText={setSimSubImg}
              />
            </View>

            <View style={{ flexDirection: "row", justifyContent: "flex-end", gap: 8, marginTop: 10 }}>
              <TouchableOpacity
                style={[styles.btn, styles.btnGhost]}
                onPress={() => setSimSubModalOpen(false)}
              >
                <Text style={[styles.btnText, styles.btnGhostText]}>ยกเลิก</Text>
              </TouchableOpacity>
              <TouchableOpacity
                style={[styles.btn, styles.btnPrimary]}
                onPress={submitSimUserSubmission}
              >
                <Text style={[styles.btnText, styles.btnPrimaryText]}>ส่งเข้าคิวแอดมิน</Text>
              </TouchableOpacity>
            </View>
          </ScrollView>
        </View>
      </Modal>

      {/* =====================================================================
           REPLY TO USER SUBMISSION MODAL (รองรับการโต้ตอบในอนาคต)
           ===================================================================== */}
      <Modal
        visible={replyTarget !== null}
        transparent
        animationType="fade"
        onRequestClose={() => setReplyTarget(null)}
      >
        <View style={styles.modalBackdrop}>
          <View style={styles.modalBox}>
            <View
              style={{
                flexDirection: "row",
                justifyContent: "space-between",
                alignItems: "center",
                marginBottom: 12,
                paddingBottom: 10,
                borderBottomWidth: 1,
                borderBottomColor: COLORS.border,
              }}
            >
              <View style={{ flex: 1, paddingRight: 8 }}>
                <Text style={{ fontSize: 15, fontWeight: "700" }}>
                  ตอบกลับผู้ใช้: {replyTarget?.name}
                </Text>
                <Text style={{ fontSize: 11.5, color: COLORS.muted, marginTop: 2 }}>
                  ผู้ส่ง: {replyTarget?.submitted_by || "user"} • รองรับการโต้ตอบ/แจ้งเหตุผลในอนาคต
                </Text>
              </View>
              <TouchableOpacity
                style={[styles.btn, styles.btnGhost, { paddingVertical: 4, paddingHorizontal: 8 }]}
                onPress={() => setReplyTarget(null)}
              >
                <Text style={[styles.btnText, styles.btnGhostText]}>✕</Text>
              </TouchableOpacity>
            </View>

            {replyTarget && (subReplies[replyTarget.filename] || []).length > 0 && (
              <ScrollView
                style={{
                  maxHeight: 110,
                  marginBottom: 12,
                  backgroundColor: COLORS.surfaceAlt,
                  borderWidth: 1,
                  borderColor: COLORS.border,
                  borderRadius: 6,
                  padding: 8,
                }}
              >
                <Text style={[styles.inputLabel, { marginBottom: 4 }]}>
                  ประวัติข้อความที่บันทึกไว้ ({(subReplies[replyTarget.filename] || []).length})
                </Text>
                {(subReplies[replyTarget.filename] || []).map((r, idx) => (
                  <View
                    key={`${r.created_at}_${idx}`}
                    style={{
                      paddingVertical: 4,
                      borderBottomWidth:
                        idx < (subReplies[replyTarget.filename] || []).length - 1 ? 1 : 0,
                      borderBottomColor: COLORS.border,
                    }}
                  >
                    <Text style={{ fontSize: 12, color: COLORS.text }}>{r.message}</Text>
                    <Text style={{ fontSize: 10, color: COLORS.muted }}>{r.created_at}</Text>
                  </View>
                ))}
              </ScrollView>
            )}

            <View style={styles.inputGroup}>
              <Text style={styles.inputLabel}>เลือกเหตุผลด่วน (กดเพื่อเติมข้อความ)</Text>
              <View style={styles.selectRow}>
                {[
                  "มีรายการนี้ซ้ำในระบบแล้ว",
                  "ข้อมูลโภชนาการไม่ครบถ้วน",
                  "ชื่อรายการไม่ชัดเจน",
                  "กรุณาแนบรูปภาพเพิ่มเติม",
                ].map((preset) => (
                  <TouchableOpacity
                    key={preset}
                    style={styles.selectChip}
                    onPress={() => setReplyText(preset)}
                  >
                    <Text style={[styles.selectChipText, { fontSize: 11 }]}>{preset}</Text>
                  </TouchableOpacity>
                ))}
              </View>
            </View>

            <View style={styles.inputGroup}>
              <Text style={styles.inputLabel}>ข้อความตอบกลับถึงผู้ใช้</Text>
              <TextInput
                style={[styles.inputControl, { minHeight: 88, textAlignVertical: "top" }]}
                multiline
                value={replyText}
                placeholder="พิมพ์เหตุผลที่ปฏิเสธ หรือคำถามเพิ่มเติมเพื่อโต้ตอบกับผู้ใช้..."
                placeholderTextColor={COLORS.muted}
                onChangeText={setReplyText}
              />
              <Text style={{ fontSize: 10.5, color: COLORS.muted, marginTop: 4 }}>
                * ขณะนี้ระบบจะบันทึกข้อความเก็บไว้ในเครื่อง (localStorage) เพื่อรอเชื่อมต่อ API แชท/แจ้งเตือนฝั่ง Backend ในอนาคต
              </Text>
            </View>

            <View
              style={{
                flexDirection: "row",
                flexWrap: "wrap",
                justifyContent: "flex-end",
                gap: 8,
                marginTop: 6,
              }}
            >
              <TouchableOpacity
                style={[styles.btn, styles.btnGhost]}
                onPress={() => setReplyTarget(null)}
              >
                <Text style={[styles.btnText, styles.btnGhostText]}>ยกเลิก</Text>
              </TouchableOpacity>
              <TouchableOpacity
                style={[styles.btn, styles.btnDangerSoft]}
                onPress={() => saveSubmissionReply(true)}
              >
                <Text style={[styles.btnText, styles.btnDangerSoftText]}>
                  บันทึกและไม่เอา
                </Text>
              </TouchableOpacity>
              <TouchableOpacity
                style={[styles.btn, styles.btnInfoSoft]}
                onPress={() => saveSubmissionReply(false)}
              >
                <Text style={[styles.btnText, styles.btnInfoSoftText]}>
                  บันทึกข้อความตอบกลับ
                </Text>
              </TouchableOpacity>
            </View>
          </View>
        </View>
      </Modal>

      {/* =====================================================================
           SLIDE-OVER DRAWER (หน้าต่างแก้ไขด่วนเมื่อคลิกจากตารางสากล)
           ===================================================================== */}
      <Modal
        visible={drawerOpen}
        transparent
        animationType="slide"
        onRequestClose={() => setDrawerOpen(false)}
      >
        <View style={styles.drawerBackdrop}>
          <View style={styles.drawerPanel}>
            <View style={styles.drawerHeader}>
              <View>
                <View style={[styles.badge, styles.badgeCat]}>
                  <Text style={[styles.badgeText, styles.badgeCatText]}>
                    {drawerType === "menu" ? "แก้ไขเมนูอาหาร" : "แก้ไขวัตถุดิบ"}
                  </Text>
                </View>
                <Text style={{ marginTop: 4, fontSize: 15, fontWeight: "700" }}>
                  {drawerType === "menu" ? drawerMenuData?.name : drawerIngData?.name}
                </Text>
              </View>
              <TouchableOpacity
                style={[styles.btn, styles.btnGhost]}
                onPress={() => setDrawerOpen(false)}
              >
                <Text style={[styles.btnText, styles.btnGhostText]}>✕ ปิด</Text>
              </TouchableOpacity>
            </View>

            <ScrollView style={{ flex: 1, padding: 18 }}>
              {drawerType === "menu" && drawerMenuData && (
                <>
                  <View style={styles.inputGroup}>
                    <Text style={styles.inputLabel}>ชื่อเมนูอาหาร</Text>
                    <TextInput
                      style={styles.inputControl}
                      value={drawerMenuData.name}
                      onChangeText={(txt) =>
                        setDrawerMenuData({ ...drawerMenuData, name: txt })
                      }
                    />
                  </View>

                  <View style={styles.inputGroup}>
                    <Text style={styles.inputLabel}>หมวดหมู่เมนู</Text>
                    <View style={styles.selectRow}>
                      {menuCategories.map((c) => {
                        const active = drawerMenuData.category_type === c.type;
                        return (
                          <TouchableOpacity
                            key={c.type}
                            style={[styles.selectChip, active && styles.selectChipActive]}
                            onPress={() =>
                              setDrawerMenuData({ ...drawerMenuData, category_type: c.type })
                            }
                          >
                            <Text
                              style={[
                                styles.selectChipText,
                                active && styles.selectChipTextActive,
                              ]}
                            >
                              {c.label}
                            </Text>
                          </TouchableOpacity>
                        );
                      })}
                    </View>
                  </View>

                  <View style={styles.inputGroup}>
                    <Text style={styles.inputLabel}>วัตถุดิบ (คั่นด้วยลูกน้ำ ,)</Text>
                    <TextInput
                      style={styles.inputControl}
                      value={drawerMenuData.ingredientsText}
                      onChangeText={(txt) =>
                        setDrawerMenuData({ ...drawerMenuData, ingredientsText: txt })
                      }
                    />
                  </View>

                  <View style={styles.allergenBox}>
                    <Text style={[styles.inputLabel, { color: "#9a3412" }]}>สารก่อภูมิแพ้</Text>
                    <View style={styles.allergenGrid}>
                      {allergenRules.map((rule) => {
                        const checked = drawerMenuData.allergens.some(
                          (a) => a.parent_category === rule.parent_category
                        );
                        return (
                          <TouchableOpacity
                            key={rule.parent_category}
                            style={[
                              styles.allergenChip,
                              checked && styles.allergenChipChecked,
                            ]}
                            onPress={() => {
                              const next = !checked
                                ? [
                                    ...drawerMenuData.allergens.filter(
                                      (a) => a.parent_category !== rule.parent_category
                                    ),
                                    rule,
                                  ]
                                : drawerMenuData.allergens.filter(
                                    (a) => a.parent_category !== rule.parent_category
                                  );
                              setDrawerMenuData({ ...drawerMenuData, allergens: next });
                            }}
                          >
                            <View
                              style={[
                                styles.checkboxBox,
                                checked && styles.checkboxBoxChecked,
                              ]}
                            >
                              {checked && (
                                <Text style={{ color: "#fff", fontSize: 10, fontWeight: "700" }}>
                                  ✓
                                </Text>
                              )}
                            </View>
                            <Text style={{ fontSize: 12, fontWeight: "700", color: "#7c2d12" }}>
                              {rule.parent_label}
                            </Text>
                          </TouchableOpacity>
                        );
                      })}
                    </View>
                  </View>

                  <View style={styles.inputGroup}>
                    <Text style={styles.inputLabel}>URL รูปภาพ (1-3 รูป)</Text>
                    {[0, 1, 2].map((i) => (
                      <TextInput
                        key={i}
                        style={[styles.inputControl, { marginBottom: 6 }]}
                        value={drawerMenuData.images[i] || ""}
                        placeholder={`URL รูปที่ ${i + 1}`}
                        placeholderTextColor={COLORS.muted}
                        onChangeText={(txt) => {
                          const imgs = [...drawerMenuData.images];
                          imgs[i] = txt;
                          setDrawerMenuData({ ...drawerMenuData, images: imgs });
                        }}
                      />
                    ))}
                  </View>
                </>
              )}

              {drawerType === "ingredient" && drawerIngData && (
                <>
                  <View style={styles.inputGroup}>
                    <Text style={styles.inputLabel}>ชื่อวัตถุดิบ (TH)</Text>
                    <TextInput
                      style={styles.inputControl}
                      value={drawerIngData.name}
                      onChangeText={(txt) => setDrawerIngData({ ...drawerIngData, name: txt })}
                    />
                  </View>

                  <View style={styles.inputGroup}>
                    <Text style={styles.inputLabel}>ชื่อภาษาอังกฤษ (EN)</Text>
                    <TextInput
                      style={styles.inputControl}
                      value={drawerIngData.name_en}
                      onChangeText={(txt) =>
                        setDrawerIngData({ ...drawerIngData, name_en: txt })
                      }
                    />
                  </View>

                  <View style={styles.inputGroup}>
                    <Text style={styles.inputLabel}>หมวดหมู่หลัก</Text>
                    <View style={styles.selectRow}>
                      {Object.entries(ingCategories).map(([k, v]) => {
                        const active = drawerIngData.category_group === k;
                        return (
                          <TouchableOpacity
                            key={k}
                            style={[styles.selectChip, active && styles.selectChipActive]}
                            onPress={() => {
                              const firstSub =
                                Object.keys(ingCategories[k]?.subs || {})[0] || "misc";
                              setDrawerIngData({
                                ...drawerIngData,
                                category_group: k,
                                sub_category: firstSub,
                              });
                            }}
                          >
                            <Text
                              style={[
                                styles.selectChipText,
                                active && styles.selectChipTextActive,
                              ]}
                            >
                              {v.label}
                            </Text>
                          </TouchableOpacity>
                        );
                      })}
                    </View>
                  </View>

                  <View style={styles.inputGroup}>
                    <Text style={styles.inputLabel}>หมวดหมู่ย่อย</Text>
                    <View style={styles.selectRow}>
                      {Object.entries(
                        ingCategories[drawerIngData.category_group]?.subs || {}
                      ).map(([sk, sl]) => {
                        const active = drawerIngData.sub_category === sk;
                        return (
                          <TouchableOpacity
                            key={sk}
                            style={[styles.selectChip, active && styles.selectChipActive]}
                            onPress={() => setDrawerIngData({ ...drawerIngData, sub_category: sk })}
                          >
                            <Text
                              style={[
                                styles.selectChipText,
                                active && styles.selectChipTextActive,
                              ]}
                            >
                              {sl}
                            </Text>
                          </TouchableOpacity>
                        );
                      })}
                    </View>
                  </View>

                  <View style={[styles.rowGap, { marginBottom: 12 }]}>
                    <View style={styles.colHalf}>
                      <Text style={styles.inputLabel}>พลังงาน (kcal)</Text>
                      <TextInput
                        style={styles.inputControl}
                        keyboardType="numeric"
                        value={drawerIngData.kcal}
                        onChangeText={(txt) => setDrawerIngData({ ...drawerIngData, kcal: txt })}
                      />
                    </View>
                    <View style={styles.colHalf}>
                      <Text style={styles.inputLabel}>โปรตีน (g)</Text>
                      <TextInput
                        style={styles.inputControl}
                        keyboardType="numeric"
                        value={drawerIngData.protein_g}
                        onChangeText={(txt) =>
                          setDrawerIngData({ ...drawerIngData, protein_g: txt })
                        }
                      />
                    </View>
                    <View style={styles.colHalf}>
                      <Text style={styles.inputLabel}>คาร์โบไฮเดรต (g)</Text>
                      <TextInput
                        style={styles.inputControl}
                        keyboardType="numeric"
                        value={drawerIngData.carb_g}
                        onChangeText={(txt) =>
                          setDrawerIngData({ ...drawerIngData, carb_g: txt })
                        }
                      />
                    </View>
                    <View style={styles.colHalf}>
                      <Text style={styles.inputLabel}>ไขมัน (g)</Text>
                      <TextInput
                        style={styles.inputControl}
                        keyboardType="numeric"
                        value={drawerIngData.fat_g}
                        onChangeText={(txt) =>
                          setDrawerIngData({ ...drawerIngData, fat_g: txt })
                        }
                      />
                    </View>
                  </View>

                  <View style={styles.inputGroup}>
                    <Text style={styles.inputLabel}>Keywords (คั่นด้วยลูกน้ำ)</Text>
                    <TextInput
                      style={styles.inputControl}
                      value={drawerIngData.keywords}
                      onChangeText={(txt) =>
                        setDrawerIngData({ ...drawerIngData, keywords: txt })
                      }
                    />
                  </View>
                </>
              )}
            </ScrollView>

            <View style={styles.drawerFooter}>
              {drawerType === "menu" &&
              drawerMenuData &&
              allMenus.find((m) => m.filename === drawerMenuData.filename)?.is_excluded ? (
                <View style={{ flexDirection: "row", gap: 8, marginRight: "auto" }}>
                  <TouchableOpacity
                    style={[styles.btn, styles.btnSuccessSoft]}
                    onPress={() => {
                      toggleExcludeMenu(drawerMenuData.filename, false);
                      setDrawerOpen(false);
                    }}
                  >
                    <Text style={[styles.btnText, styles.btnSuccessSoftText]}>กู้คืน</Text>
                  </TouchableOpacity>
                  <TouchableOpacity
                    style={[styles.btn, styles.btnDangerSoft]}
                    onPress={() =>
                      deleteMenu(drawerMenuData.filename, drawerMenuData.name, () =>
                        setDrawerOpen(false)
                      )
                    }
                  >
                    <Text style={[styles.btnText, styles.btnDangerSoftText]}>ลบ</Text>
                  </TouchableOpacity>
                </View>
              ) : (
                <TouchableOpacity
                  style={[styles.btn, styles.btnDangerSoft, { marginRight: "auto" }]}
                  onPress={() => {
                    if (drawerType === "menu" && drawerMenuData) {
                      toggleExcludeMenu(drawerMenuData.filename, true);
                    } else if (drawerType === "ingredient" && drawerIngData) {
                      toggleExcludeIng(drawerIngData.filename, true);
                    }
                    setDrawerOpen(false);
                  }}
                >
                  <Text style={[styles.btnText, styles.btnDangerSoftText]}>ย้ายไปไม่เอา</Text>
                </TouchableOpacity>
              )}
              <TouchableOpacity
                style={[styles.btn, styles.btnGhost]}
                onPress={() => setDrawerOpen(false)}
              >
                <Text style={[styles.btnText, styles.btnGhostText]}>ยกเลิก</Text>
              </TouchableOpacity>
              <TouchableOpacity
                style={[styles.btn, styles.btnPrimary]}
                onPress={drawerType === "menu" ? saveMenuDrawer : saveIngDrawer}
              >
                <Text style={[styles.btnText, styles.btnPrimaryText]}>บันทึกการแก้ไข</Text>
              </TouchableOpacity>
            </View>
          </View>
        </View>
      </Modal>

      {/* =====================================================================
           CREATE NEW ITEM MODAL
           ===================================================================== */}
      <Modal
        visible={createModalType !== null}
        transparent
        animationType="fade"
        onRequestClose={() => setCreateModalType(null)}
      >
        <View style={styles.modalBackdrop}>
          <ScrollView style={styles.modalBox} contentContainerStyle={{ paddingBottom: 10 }}>
            <View
              style={{
                flexDirection: "row",
                justifyContent: "space-between",
                alignItems: "center",
                marginBottom: 14,
                paddingBottom: 10,
                borderBottomWidth: 1,
                borderBottomColor: COLORS.border,
              }}
            >
              <Text style={{ fontSize: 15, fontWeight: "700" }}>
                {createModalType === "menu"
                  ? "สร้างรายการเมนูอาหารใหม่"
                  : "สร้างรายการวัตถุดิบใหม่"}
              </Text>
              <TouchableOpacity
                style={[styles.btn, styles.btnGhost, { paddingVertical: 4, paddingHorizontal: 8 }]}
                onPress={() => setCreateModalType(null)}
              >
                <Text style={[styles.btnText, styles.btnGhostText]}>✕</Text>
              </TouchableOpacity>
            </View>

            {createModalType === "menu" ? (
              <>
                <View style={styles.inputGroup}>
                  <Text style={styles.inputLabel}>ชื่อเมนูอาหาร (TH) *</Text>
                  <TextInput
                    style={styles.inputControl}
                    value={newMenuName}
                    placeholder="เช่น ข้าวผัดกะเพราหมูสับ"
                    placeholderTextColor={COLORS.muted}
                    onChangeText={setNewMenuName}
                  />
                </View>

                <View style={styles.inputGroup}>
                  <Text style={styles.inputLabel}>หมวดหมู่เมนู</Text>
                  <View style={styles.selectRow}>
                    {menuCategories.map((c) => {
                      const active = newMenuCat === c.type;
                      return (
                        <TouchableOpacity
                          key={c.type}
                          style={[styles.selectChip, active && styles.selectChipActive]}
                          onPress={() => setNewMenuCat(c.type)}
                        >
                          <Text
                            style={[
                              styles.selectChipText,
                              active && styles.selectChipTextActive,
                            ]}
                          >
                            {c.label}
                          </Text>
                        </TouchableOpacity>
                      );
                    })}
                  </View>
                </View>

                <View
                  style={{ flexDirection: "row", justifyContent: "flex-end", gap: 8, marginTop: 12 }}
                >
                  <TouchableOpacity
                    style={[styles.btn, styles.btnGhost]}
                    onPress={() => setCreateModalType(null)}
                  >
                    <Text style={[styles.btnText, styles.btnGhostText]}>ยกเลิก</Text>
                  </TouchableOpacity>
                  <TouchableOpacity
                    style={[styles.btn, styles.btnPrimary]}
                    onPress={submitCreateMenu}
                  >
                    <Text style={[styles.btnText, styles.btnPrimaryText]}>สร้างและเปิดแก้ไข</Text>
                  </TouchableOpacity>
                </View>
              </>
            ) : (
              <>
                <View style={[styles.rowGap, { marginBottom: 10 }]}>
                  <View style={styles.colHalf}>
                    <Text style={styles.inputLabel}>ชื่อวัตถุดิบ (TH) *</Text>
                    <TextInput
                      style={styles.inputControl}
                      value={newIngName}
                      onChangeText={setNewIngName}
                    />
                  </View>
                  <View style={styles.colHalf}>
                    <Text style={styles.inputLabel}>ชื่อภาษาอังกฤษ (EN)</Text>
                    <TextInput
                      style={styles.inputControl}
                      value={newIngEn}
                      onChangeText={setNewIngEn}
                    />
                  </View>
                </View>

                <View style={styles.inputGroup}>
                  <Text style={styles.inputLabel}>หมวดหมู่หลัก</Text>
                  <View style={styles.selectRow}>
                    {Object.entries(ingCategories).map(([k, v]) => {
                      const active = newIngMain === k;
                      return (
                        <TouchableOpacity
                          key={k}
                          style={[styles.selectChip, active && styles.selectChipActive]}
                          onPress={() => {
                            const firstSub =
                              Object.keys(ingCategories[k]?.subs || {})[0] || "misc";
                            setNewIngMain(k);
                            setNewIngSub(firstSub);
                          }}
                        >
                          <Text
                            style={[
                              styles.selectChipText,
                              active && styles.selectChipTextActive,
                            ]}
                          >
                            {v.label}
                          </Text>
                        </TouchableOpacity>
                      );
                    })}
                  </View>
                </View>

                <View style={styles.inputGroup}>
                  <Text style={styles.inputLabel}>หมวดหมู่ย่อย</Text>
                  <View style={styles.selectRow}>
                    {Object.entries(ingCategories[newIngMain]?.subs || {}).map(([sk, sl]) => {
                      const active = newIngSub === sk;
                      return (
                        <TouchableOpacity
                          key={sk}
                          style={[styles.selectChip, active && styles.selectChipActive]}
                          onPress={() => setNewIngSub(sk)}
                        >
                          <Text
                            style={[
                              styles.selectChipText,
                              active && styles.selectChipTextActive,
                            ]}
                          >
                            {sl}
                          </Text>
                        </TouchableOpacity>
                      );
                    })}
                  </View>
                </View>

                <View style={[styles.rowGap, { marginBottom: 10 }]}>
                  <View style={styles.colHalf}>
                    <Text style={styles.inputLabel}>พลังงาน (kcal / 100g)</Text>
                    <TextInput
                      style={styles.inputControl}
                      keyboardType="numeric"
                      value={newIngKcal}
                      onChangeText={setNewIngKcal}
                    />
                  </View>
                  <View style={styles.colHalf}>
                    <Text style={styles.inputLabel}>โปรตีน (g)</Text>
                    <TextInput
                      style={styles.inputControl}
                      keyboardType="numeric"
                      value={newIngPro}
                      onChangeText={setNewIngPro}
                    />
                  </View>
                  <View style={styles.colHalf}>
                    <Text style={styles.inputLabel}>คาร์โบไฮเดรต (g)</Text>
                    <TextInput
                      style={styles.inputControl}
                      keyboardType="numeric"
                      value={newIngCarb}
                      onChangeText={setNewIngCarb}
                    />
                  </View>
                  <View style={styles.colHalf}>
                    <Text style={styles.inputLabel}>ไขมัน (g)</Text>
                    <TextInput
                      style={styles.inputControl}
                      keyboardType="numeric"
                      value={newIngFat}
                      onChangeText={setNewIngFat}
                    />
                  </View>
                </View>

                <View
                  style={{ flexDirection: "row", justifyContent: "flex-end", gap: 8, marginTop: 12 }}
                >
                  <TouchableOpacity
                    style={[styles.btn, styles.btnGhost]}
                    onPress={() => setCreateModalType(null)}
                  >
                    <Text style={[styles.btnText, styles.btnGhostText]}>ยกเลิก</Text>
                  </TouchableOpacity>
                  <TouchableOpacity
                    style={[styles.btn, styles.btnPrimary]}
                    onPress={submitCreateIngredient}
                  >
                    <Text style={[styles.btnText, styles.btnPrimaryText]}>
                      เพิ่มเข้าคิวตรวจสอบ
                    </Text>
                  </TouchableOpacity>
                </View>
              </>
            )}
          </ScrollView>
        </View>
      </Modal>

      {/* =====================================================================
           ADMIN MANAGEMENT MODAL
           ===================================================================== */}
      <Modal
        visible={adminModalOpen}
        transparent
        animationType="fade"
        onRequestClose={() => setAdminModalOpen(false)}
      >
        <View style={styles.modalBackdrop}>
          <View style={[styles.modalBox, { maxWidth: 640 }]}>
            <View
              style={{
                flexDirection: "row",
                justifyContent: "space-between",
                alignItems: "center",
                marginBottom: 14,
                paddingBottom: 10,
                borderBottomWidth: 1,
                borderBottomColor: COLORS.border,
              }}
            >
              <Text style={{ fontSize: 15, fontWeight: "700" }}>
                จัดการสิทธิ์ผู้ดูแลระบบ (Admin Management)
              </Text>
              <TouchableOpacity
                style={[styles.btn, styles.btnGhost, { paddingVertical: 4, paddingHorizontal: 8 }]}
                onPress={() => setAdminModalOpen(false)}
              >
                <Text style={[styles.btnText, styles.btnGhostText]}>✕</Text>
              </TouchableOpacity>
            </View>

            <View
              style={{
                backgroundColor: "#f5f3ff",
                borderWidth: 1,
                borderColor: "#ddd6fe",
                borderRadius: 6,
                padding: 12,
                marginBottom: 14,
              }}
            >
              <Text style={[styles.inputLabel, { color: "#4c1d95" }]}>
                เลื่อนขั้นผู้ใช้เป็นแอดมิน (กรอก Email หรือ Username ของบัญชีในแอป)
              </Text>
              <View style={{ flexDirection: "row", flexWrap: "wrap", gap: 8 }}>
                <TextInput
                  style={[styles.inputControl, { flex: 2, minWidth: 180 }]}
                  value={newAdminIdentifier}
                  placeholder="เช่น somchai@example.com หรือ somchai_fit"
                  placeholderTextColor={COLORS.muted}
                  onChangeText={setNewAdminIdentifier}
                />
                <TextInput
                  style={[styles.inputControl, { flex: 1, minWidth: 130 }]}
                  value={newAdminDisplayName}
                  placeholder="ชื่อเรียก (ถ้ามี)"
                  placeholderTextColor={COLORS.muted}
                  onChangeText={setNewAdminDisplayName}
                />
                <TouchableOpacity
                  style={[styles.btn, { backgroundColor: "#6d28d9" }]}
                  onPress={promoteUserToAdmin}
                >
                  <Text style={[styles.btnText, { color: "#ffffff" }]}>+ ตั้งเป็นแอดมิน</Text>
                </TouchableOpacity>
              </View>
            </View>

            <Text
              style={{
                fontSize: 12.5,
                fontWeight: "700",
                color: COLORS.textSecondary,
                marginBottom: 8,
              }}
            >
              รายชื่อแอดมินทั้งหมดในระบบ ({adminsList.length} คน)
            </Text>

            <ScrollView
              style={{
                borderWidth: 1,
                borderColor: COLORS.border,
                borderRadius: 6,
                maxHeight: 240,
              }}
            >
              {adminsLoading ? (
                <Text style={{ textAlign: "center", padding: 20, color: COLORS.muted }}>
                  กำลังโหลดรายชื่อแอดมิน...
                </Text>
              ) : adminsError ? (
                <Text style={{ textAlign: "center", padding: 20, color: COLORS.red }}>
                  {adminsError}
                </Text>
              ) : adminsList.length === 0 ? (
                <Text style={{ textAlign: "center", padding: 20, color: COLORS.muted }}>
                  ยังไม่มีรายชื่อแอดมิน
                </Text>
              ) : (
                adminsList.map((a) => {
                  const isSelf = a._id === currentAdminId;
                  const isProtected = a.is_owner || isSelf;
                  return (
                    <View key={a._id} style={styles.tableDataRow}>
                      <View style={{ flex: 1 }}>
                        <Text style={{ fontWeight: "600", fontSize: 13 }}>{a.name}</Text>
                        <Text style={{ fontSize: 11, color: COLORS.muted }}>
                          @{a.username} • {a.email}
                        </Text>
                      </View>
                      <View style={{ marginRight: 10 }}>
                        {a.is_owner ? (
                          <View style={[styles.badge, { backgroundColor: "#4c1d95" }]}>
                            <Text style={[styles.badgeText, { color: "#ffffff" }]}>
                              Owner (หลัก)
                            </Text>
                          </View>
                        ) : (
                          <View style={[styles.badge, styles.badgeGreen]}>
                            <Text style={[styles.badgeText, styles.badgeGreenText]}>Admin</Text>
                          </View>
                        )}
                      </View>
                      <View>
                        {isProtected ? (
                          <Text style={{ fontSize: 11, color: COLORS.muted }}>
                            {isSelf ? "บัญชีของคุณ" : "ล็อกสิทธิ์"}
                          </Text>
                        ) : (
                          <TouchableOpacity
                            style={[
                              styles.btn,
                              styles.btnDangerSoft,
                              { paddingVertical: 4, paddingHorizontal: 9 },
                            ]}
                            onPress={() => demoteAdmin(a._id, a.name)}
                          >
                            <Text
                              style={[
                                styles.btnText,
                                styles.btnDangerSoftText,
                                { fontSize: 11 },
                              ]}
                            >
                              ถอดสิทธิ์
                            </Text>
                          </TouchableOpacity>
                        )}
                      </View>
                    </View>
                  );
                })
              )}
            </ScrollView>

            <View style={{ flexDirection: "row", justifyContent: "flex-end", marginTop: 14 }}>
              <TouchableOpacity
                style={[styles.btn, styles.btnGhost]}
                onPress={() => setAdminModalOpen(false)}
              >
                <Text style={[styles.btnText, styles.btnGhostText]}>ปิดหน้าต่าง</Text>
              </TouchableOpacity>
            </View>
          </View>
        </View>
      </Modal>

      {/* ================= CUSTOM ALERT / CONFIRM MODAL ================= */}
      <Modal
        visible={alertModal.visible}
        transparent
        animationType="fade"
        onRequestClose={() =>
          setAlertModal((prev) => ({ ...prev, visible: false }))
        }
      >
        <View
          style={{
            flex: 1,
            justifyContent: "center",
            alignItems: "center",
            padding: 24,
            backgroundColor: "rgba(15, 23, 42, 0.48)",
          }}
        >
          <Pressable
            accessibilityRole="button"
            accessibilityLabel="ปิดหน้าต่างแจ้งเตือน"
            onPress={() => setAlertModal((prev) => ({ ...prev, visible: false }))}
            style={{ position: "absolute", top: 0, right: 0, bottom: 0, left: 0 }}
          />
          <View
            style={{
              width: "100%",
              maxWidth: 420,
              padding: 22,
              borderRadius: 18,
              backgroundColor: "#ffffff",
              elevation: 12,
              shadowColor: "#000000",
              shadowOpacity: 0.2,
              shadowRadius: 18,
              shadowOffset: { width: 0, height: 8 },
            }}
          >
            <Text
              style={{
                color: "#1f2937",
                fontSize: 15,
                lineHeight: 24,
                textAlign: "center",
                whiteSpace: "pre-line",
              } as any}
            >
              {alertModal.message}
            </Text>

            <View
              style={{
                flexDirection: "row",
                justifyContent: "flex-end",
                gap: 10,
                marginTop: 22,
              }}
            >
              {alertModal.mode !== "alert" && (
                <TouchableOpacity
                  onPress={() => setAlertModal((prev) => ({ ...prev, visible: false }))}
                  style={{
                    flex: 1,
                    alignItems: "center",
                    paddingVertical: 11,
                    borderRadius: 10,
                    backgroundColor: "#f3f4f6",
                  }}
                >
                  <Text style={{ color: "#4b5563", fontSize: 14, fontWeight: "600" }}>
                    ยกเลิก
                  </Text>
                </TouchableOpacity>
              )}
              <TouchableOpacity
                onPress={() => {
                  const callback = alertModal.onConfirm;
                  setAlertModal((prev) => ({ ...prev, visible: false }));
                  callback?.();
                }}
                style={{
                  flex: 1,
                  alignItems: "center",
                  paddingVertical: 11,
                  borderRadius: 10,
                  backgroundColor: alertModal.mode === "delete" ? "#dc2626" : "#2563eb",
                }}
              >
                <Text style={{ color: "#ffffff", fontSize: 14, fontWeight: "700" }}>
                  {alertModal.mode === "delete"
                    ? "ลบ"
                    : alertModal.mode === "confirm"
                    ? "ยืนยัน"
                    : "ตกลง"}
                </Text>
              </TouchableOpacity>
            </View>
          </View>
        </View>
      </Modal>

      {/* =====================================================================
           TOAST NOTIFICATIONS
           ===================================================================== */}
      {toasts.length > 0 && (
        <View style={styles.toastContainer} pointerEvents="box-none">
          {toasts.map((t) => (
            <View key={t.id} style={styles.toastCard}>
              <View
                style={{
                  flexDirection: "row",
                  justifyContent: "space-between",
                  alignItems: "flex-start",
                  gap: 10,
                }}
              >
                <View style={{ flex: 1 }}>
                  <Text style={styles.toastTitle}>{t.title}</Text>
                  <Text style={styles.toastMsg}>{t.msg}</Text>
                </View>
                <TouchableOpacity
                  onPress={() => setToasts((prev) => prev.filter((item) => item.id !== t.id))}
                >
                  <Text style={{ color: "#9ca3af", fontSize: 14 }}>✕</Text>
                </TouchableOpacity>
              </View>
              {t.actionLabel && t.actionFn && (
                <TouchableOpacity
                  style={[styles.btn, styles.btnPrimary, { alignSelf: "flex-start" }]}
                  onPress={() => {
                    setToasts((prev) => prev.filter((item) => item.id !== t.id));
                    t.actionFn?.();
                  }}
                >
                  <Text style={[styles.btnText, styles.btnPrimaryText]}>{t.actionLabel}</Text>
                </TouchableOpacity>
              )}
            </View>
          ))}
        </View>
      )}
    </View>
  );
}