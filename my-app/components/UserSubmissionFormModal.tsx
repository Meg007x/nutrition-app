import React, { useCallback, useEffect, useState } from "react";
import {
  ActivityIndicator,
  Image,
  KeyboardAvoidingView,
  Modal,
  Platform,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View,
} from "react-native";
import AsyncStorage from "@react-native-async-storage/async-storage";
import * as ImagePicker from "expo-image-picker";
import { Ionicons } from "@expo/vector-icons";
import { API_BASE_URL, BASE_URL } from "../constants/config";
import type { SubmissionItemType } from "./SubmissionPendingModal";

type MenuCategory = { type: string; label: string };
type IngredientCategoryGroup = { label: string; subs: Record<string, string> };
type AllergenRule = {
  parent_category: string;
  parent_label: string;
  specific_type: string;
  specific_label: string;
};

type Props = {
  visible: boolean;
  initialType: SubmissionItemType;
  initialName?: string;
  onClose: () => void;
  onSubmitted: (itemType: SubmissionItemType, name: string) => void;
};

type PickedImage = {
  uri: string;
  fileName: string;
  mimeType: string;
};

const MENU_FALLBACK: MenuCategory[] = [
  { type: "single_dish", label: "อาหารจานเดียว" },
  { type: "main_dish", label: "กับข้าว / จานหลัก" },
  { type: "side_dish", label: "เครื่องเคียง / ของทานเล่น" },
  { type: "soup_curry", label: "ต้ม / แกง" },
  { type: "salad_spicy", label: "ยำ / สลัด" },
  { type: "drink", label: "เครื่องดื่ม" },
  { type: "dessert", label: "ของหวาน / ผลไม้" },
  { type: "converted", label: "แปลงจากวัตถุดิบ" },
];

const INGREDIENT_FALLBACK: Record<string, IngredientCategoryGroup> = {
  carbs_group: { label: "คาร์โบไฮเดรตและแป้ง", subs: { grains_flour: "ธัญพืช ข้าว และแป้ง", tubers_roots: "พืชหัวและแป้งหัว", sugars: "น้ำตาลและสารให้ความหวาน" } },
  protein_group: { label: "เนื้อสัตว์และโปรตีน", subs: { meat_poultry: "เนื้อสัตว์ปีกและสัตว์บก", seafood: "อาหารทะเลและสัตว์น้ำ", eggs: "ไข่", nuts_seeds_plantprotein: "ถั่ว เมล็ดพืช และโปรตีนพืช", insects: "แมลงกินได้" } },
  dairy_group: { label: "นมและผลิตภัณฑ์นม", subs: { dairy: "นมและผลิตภัณฑ์นม" } },
  vegetables_group: { label: "ผัก สมุนไพร และเห็ด", subs: { vegetables: "ผักสดและสมุนไพร", mushrooms_seaweed: "เห็ดและสาหร่าย" } },
  fruits_group: { label: "ผลไม้", subs: { fruits: "ผลไม้สดและอบแห้ง" } },
  fats_group: { label: "ไขมันและน้ำมัน", subs: { oils_fats: "น้ำมันพืชและไขมันสัตว์" } },
  condiments_group: { label: "เครื่องปรุงรสและซอส", subs: { seasonings_sauces: "เครื่องปรุงรส ซอส และพริกแกง" } },
  beverages_group: { label: "เครื่องดื่ม", subs: { drinks: "เครื่องดื่มสำเร็จและชง" } },
  others_group: { label: "เบ็ดเตล็ดและแปรรูป", subs: { misc: "เบ็ดเตล็ด" } },
};

const readResponse = async (response: Response) => {
  const data = await response.json().catch(() => ({}));
  if (!response.ok) {
    throw new Error(data?.detail || data?.message || "ไม่สามารถส่งคำร้องได้ กรุณาลองอีกครั้ง");
  }
  return data;
};

const parseNumber = (value: string) => {
  const parsed = Number(value.trim());
  return Number.isFinite(parsed) ? parsed : 0;
};

export default function UserSubmissionFormModal({
  visible,
  initialType,
  initialName,
  onClose,
  onSubmitted,
}: Props) {
  const [itemType, setItemType] = useState<SubmissionItemType>(initialType);
  const [name, setName] = useState(initialName || "");
  const [nameEn, setNameEn] = useState("");
  const [description, setDescription] = useState("");
  const [menuCategory, setMenuCategory] = useState("");
  const [ingredientCategory, setIngredientCategory] = useState("");
  const [ingredientSubCategory, setIngredientSubCategory] = useState("");
  const [ingredientsText, setIngredientsText] = useState("");
  const [pickedImages, setPickedImages] = useState<PickedImage[]>([]);
  const [kcal, setKcal] = useState("");
  const [protein, setProtein] = useState("");
  const [carbs, setCarbs] = useState("");
  const [fat, setFat] = useState("");
  const [fiber, setFiber] = useState("");
  const [sodium, setSodium] = useState("");
  const [servingQty, setServingQty] = useState("");
  const [servingUnit, setServingUnit] = useState("");
  const [keywordsText, setKeywordsText] = useState("");
  const [allergens, setAllergens] = useState<AllergenRule[]>([]);
  const [menuCategories, setMenuCategories] = useState<MenuCategory[]>(MENU_FALLBACK);
  const [ingredientCategories, setIngredientCategories] = useState(INGREDIENT_FALLBACK);
  const [allergenRules, setAllergenRules] = useState<AllergenRule[]>([]);
  const [showOptional, setShowOptional] = useState(false);
  const [loading, setLoading] = useState(false);
  const [uploadingImage, setUploadingImage] = useState(false);
  const [error, setError] = useState("");

  const ingredientSubcategories = ingredientCategories[ingredientCategory]?.subs || {};

  useEffect(() => {
    let mounted = true;
    const loadFormOptions = async () => {
      try {
        const [menuResponse, ingredientResponse, allergenResponse] = await Promise.all([
          fetch(`${API_BASE_URL}/menu-categories`),
          fetch(`${API_BASE_URL}/ingredient-categories`),
          fetch(`${API_BASE_URL}/allergen-rules`),
        ]);
        if (menuResponse.ok) {
          const options = await menuResponse.json();
          if (mounted && Array.isArray(options) && options.length) setMenuCategories(options);
        }
        if (ingredientResponse.ok) {
          const options = await ingredientResponse.json();
          if (mounted && options && typeof options === "object") setIngredientCategories(options);
        }
        if (allergenResponse.ok) {
          const options = await allergenResponse.json();
          if (mounted && Array.isArray(options)) setAllergenRules(options);
        }
      } catch {
        // Use the same fallback category choices as Admin Studio when offline.
      }
    };
    void loadFormOptions();
    return () => {
      mounted = false;
    };
  }, []);

  const resetForm = useCallback((nextType = initialType, nextName = initialName || "") => {
    setItemType(nextType);
    setName(nextName);
    setNameEn("");
    setDescription("");
    setMenuCategory("");
    setIngredientCategory("");
    setIngredientSubCategory("");
    setIngredientsText("");
    setPickedImages([]);
    setKcal("");
    setProtein("");
    setCarbs("");
    setFat("");
    setFiber("");
    setSodium("");
    setServingQty("");
    setServingUnit("");
    setKeywordsText("");
    setAllergens([]);
    setShowOptional(false);
    setError("");
  }, [initialName, initialType]);

  useEffect(() => {
    if (visible) resetForm();
  }, [resetForm, visible]);

  const selectedIngredientCategory = ingredientCategories[ingredientCategory];

  const chooseImage = async () => {
    setError("");
    const remainingSlots = 3 - pickedImages.length;
    if (remainingSlots <= 0) {
      setError("แนบรูปเมนูได้สูงสุด 3 รูป");
      return;
    }
    const permission = await ImagePicker.requestMediaLibraryPermissionsAsync();
    if (!permission.granted) {
      setError("กรุณาอนุญาตให้เข้าถึงคลังรูปภาพก่อนเลือกรูป");
      return;
    }

    const result = await ImagePicker.launchImageLibraryAsync({
      mediaTypes: ["images"],
      allowsMultipleSelection: true,
      selectionLimit: remainingSlots,
      quality: 0.85,
    });
    if (result.canceled || !result.assets.length) return;

    const selectedImages = result.assets.slice(0, remainingSlots).map((asset, index) => ({
      uri: asset.uri,
      fileName: asset.fileName || `submission-${Date.now()}-${index + 1}.jpg`,
      mimeType: asset.mimeType || "image/jpeg",
    }));
    setPickedImages((current) => [...current, ...selectedImages].slice(0, 3));
  };

  const uploadSelectedImages = async (accessToken: string) => {
    return Promise.all(pickedImages.map(async (pickedImage) => {
      const formData = new FormData();
      if (Platform.OS === "web") {
        const imageResponse = await fetch(pickedImage.uri);
        if (!imageResponse.ok) throw new Error("ไม่สามารถอ่านไฟล์รูปภาพที่เลือกได้");
        const imageBlob = await imageResponse.blob();
        formData.append("image", imageBlob, pickedImage.fileName);
      } else {
        formData.append(
          "image",
          {
            uri: pickedImage.uri,
            name: pickedImage.fileName,
            type: pickedImage.mimeType,
          } as any
        );
      }

      const response = await fetch(`${BASE_URL}/api/upload-image`, {
        method: "POST",
        headers: { Authorization: `Bearer ${accessToken}` },
        body: formData,
      });
      const data = await readResponse(response);
      const imageUrl = String(data?.url || data?.relative_url || "").trim();
      if (!imageUrl) throw new Error("อัปโหลดรูปภาพสำเร็จแต่ไม่ได้รับ URL กลับมา");
      return imageUrl;
    }));
  };

  const toggleAllergen = (rule: AllergenRule) => {
    setAllergens((current) =>
      current.some((item) => item.parent_category === rule.parent_category)
        ? current.filter((item) => item.parent_category !== rule.parent_category)
        : [...current, rule]
    );
  };

  const submit = async () => {
    const cleanName = name.trim();
    if (!cleanName) {
      setError("กรุณากรอกชื่อรายการ");
      return;
    }

    setLoading(true);
    setError("");
    try {
      const rawUser = await AsyncStorage.getItem("currentUser");
      const user = rawUser ? JSON.parse(rawUser) : null;
      const accessToken = String(user?.access_token || "").trim();
      if (!accessToken) throw new Error("ไม่พบ access token กรุณาเข้าสู่ระบบใหม่");

      const menuImages = itemType === "menu" ? pickedImages : [];
      setUploadingImage(menuImages.length > 0);
      const uploadedImages = menuImages.length
        ? await uploadSelectedImages(accessToken)
        : [];
      setUploadingImage(false);

      const categoryGroup = itemType === "ingredient" ? ingredientCategory : "";
      const categoryGroupLabel = itemType === "ingredient" ? selectedIngredientCategory?.label || "" : "";
      const subCategoryLabel = itemType === "ingredient" ? ingredientSubcategories[ingredientSubCategory] || "" : "";
      const ingredientList = itemType === "menu"
        ? ingredientsText.split(",").map((entry) => entry.trim()).filter(Boolean)
        : [];
      const payload = {
        item_type: itemType,
        name: cleanName,
        name_en: nameEn.trim(),
        description: description.trim(),
        category_type: itemType === "menu" ? menuCategory : ingredientSubCategory,
        category_type_label: itemType === "menu"
          ? menuCategories.find((category) => category.type === menuCategory)?.label || ""
          : ingredientSubcategories[ingredientSubCategory] || "",
        category_group: categoryGroup,
        category_group_label: categoryGroupLabel,
        sub_category: itemType === "ingredient" ? ingredientSubCategory : "",
        sub_category_label: subCategoryLabel,
        serving_base: {
          qty: parseNumber(servingQty),
          unit: servingUnit.trim(),
        },
        kcal: parseNumber(kcal),
        protein_g: parseNumber(protein),
        carb_g: parseNumber(carbs),
        fat_g: parseNumber(fat),
        fiber_g: parseNumber(fiber),
        sodium_mg: parseNumber(sodium),
        ingredients: ingredientList,
        images: uploadedImages,
        allergens_summary: allergens,
        allergens,
        keywords: keywordsText.split(",").map((keyword) => keyword.trim()).filter(Boolean),
      };

      const response = await fetch(`${BASE_URL}/api/submissions/receive`, {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          Authorization: `Bearer ${accessToken}`,
        },
        body: JSON.stringify(payload),
      });
      await readResponse(response);
      const submittedType = itemType;
      resetForm(initialType, "");
      setLoading(false);
      onSubmitted(submittedType, cleanName);
    } catch (submitError: any) {
      setError(submitError?.message || "ส่งคำร้องไม่สำเร็จ กรุณาลองอีกครั้ง");
      setLoading(false);
      setUploadingImage(false);
    }
  };

  const renderTextField = (
    label: string,
    value: string,
    onChangeText: (value: string) => void,
    placeholder: string,
    options: { keyboardType?: "default" | "numeric"; multiline?: boolean; compact?: boolean } = {}
  ) => (
    <View style={[styles.field, options.compact && styles.numberField]}>
      <Text style={styles.label}>{label}</Text>
      <TextInput
        value={value}
        onChangeText={onChangeText}
        placeholder={placeholder}
        placeholderTextColor="#9BA49C"
        keyboardType={options.keyboardType || "default"}
        multiline={options.multiline}
        textAlignVertical={options.multiline ? "top" : "center"}
        style={[styles.input, options.multiline && styles.multilineInput]}
      />
    </View>
  );

  return (
    <Modal
      visible={visible}
      transparent
      animationType="slide"
      onRequestClose={onClose}
      statusBarTranslucent
    >
      <View style={styles.overlay}>
        <Pressable style={styles.backdrop} onPress={onClose} />
        <KeyboardAvoidingView
          behavior={Platform.OS === "ios" ? "padding" : undefined}
          style={styles.keyboardWrap}
        >
          <View style={styles.sheet}>
            <View style={styles.handle} />
            <View style={styles.header}>
              <View style={styles.headerTextWrap}>
                <Text style={styles.eyebrow}>ส่งข้อเสนอให้ทีมงาน</Text>
                <Text style={styles.title}>เพิ่มรายการใหม่</Text>
              </View>
              <Pressable onPress={onClose} hitSlop={10} style={styles.closeButton}>
                <Ionicons name="close" size={22} color="#58635A" />
              </Pressable>
            </View>

            <View style={styles.typeSwitch}>
              {([
                ["menu", "เมนูอาหาร", "restaurant-outline"],
                ["ingredient", "วัตถุดิบ", "leaf-outline"],
              ] as const).map(([type, label, icon]) => {
                const selected = itemType === type;
                return (
                  <Pressable
                    key={type}
                    onPress={() => setItemType(type)}
                    style={[styles.typeButton, selected && styles.typeButtonActive]}
                  >
                    <Ionicons name={icon} size={17} color={selected ? "#9A5A00" : "#7A857D"} />
                    <Text style={[styles.typeButtonText, selected && styles.typeButtonTextActive]}>{label}</Text>
                  </Pressable>
                );
              })}
            </View>

            <ScrollView
              style={styles.scroll}
              contentContainerStyle={styles.scrollContent}
              keyboardShouldPersistTaps="handled"
              showsVerticalScrollIndicator={false}
            >
              {renderTextField(
                itemType === "menu" ? "ชื่อเมนูอาหาร (TH) *" : "ชื่อวัตถุดิบ (TH) *",
                name,
                setName,
                itemType === "menu" ? "เช่น ข้าวผัดกะเพรา" : "เช่น ใบกะเพรา"
              )}

              <View style={styles.field}>
                <Text style={styles.label}>{itemType === "menu" ? "หมวดหมู่เมนู" : "หมวดหมู่หลัก"}</Text>
                <View style={styles.chipWrap}>
                  {itemType === "menu"
                    ? menuCategories.map((category) => {
                        const selected = menuCategory === category.type;
                        return (
                          <Pressable
                            key={category.type}
                            onPress={() => setMenuCategory(selected ? "" : category.type)}
                            style={[styles.chip, selected && styles.chipSelected]}
                          >
                            <Text style={[styles.chipText, selected && styles.chipTextSelected]}>{category.label}</Text>
                          </Pressable>
                        );
                      })
                    : Object.entries(ingredientCategories).map(([key, category]) => {
                        const selected = ingredientCategory === key;
                        return (
                          <Pressable
                            key={key}
                            onPress={() => {
                              setIngredientCategory(selected ? "" : key);
                              setIngredientSubCategory("");
                            }}
                            style={[styles.chip, selected && styles.chipSelected]}
                          >
                            <Text style={[styles.chipText, selected && styles.chipTextSelected]}>{category.label}</Text>
                          </Pressable>
                        );
                      })}
                </View>
              </View>

              {itemType === "ingredient" && Object.keys(ingredientSubcategories).length > 0 ? (
                <View style={styles.field}>
                  <Text style={styles.label}>หมวดหมู่ย่อย</Text>
                  <View style={styles.chipWrap}>
                    {Object.entries(ingredientSubcategories).map(([key, label]) => {
                      const selected = ingredientSubCategory === key;
                      return (
                        <Pressable
                          key={key}
                          onPress={() => setIngredientSubCategory(selected ? "" : key)}
                          style={[styles.chip, selected && styles.chipSelected]}
                        >
                          <Text style={[styles.chipText, selected && styles.chipTextSelected]}>{label}</Text>
                        </Pressable>
                      );
                    })}
                  </View>
                </View>
              ) : null}

              {itemType === "menu" ? (
                <View style={styles.field}>
                  <Text style={styles.label}>วัตถุดิบในเมนู</Text>
                  <TextInput
                    value={ingredientsText}
                    onChangeText={setIngredientsText}
                    placeholder="พิมพ์ชื่อวัตถุดิบ คั่นแต่ละรายการด้วยลูกน้ำ"
                    placeholderTextColor="#9BA49C"
                    style={[styles.input, styles.multilineInput]}
                    multiline
                    textAlignVertical="top"
                  />
                  <Text style={styles.helper}>ตัวอย่าง: ข้าว, ไข่, น้ำปลา</Text>
                </View>
              ) : null}

              {itemType === "menu" ? (
                <View style={styles.field}>
                  <Text style={styles.label}>รูปภาพเมนู</Text>
                  <View style={styles.imageRow}>
                    {pickedImages.length === 0 ? (
                      <View style={styles.imagePlaceholder}>
                        <Ionicons name="image-outline" size={25} color="#9CA69D" />
                      </View>
                    ) : (
                      <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.previewList}>
                        {pickedImages.map((pickedImage, index) => (
                          <View key={`${pickedImage.uri}-${index}`} style={styles.previewWrap}>
                            <Image source={{ uri: pickedImage.uri }} style={styles.previewImage} />
                            <Pressable
                              accessibilityLabel={`นำรูปที่ ${index + 1} ออก`}
                              onPress={() => setPickedImages((current) => current.filter((_, currentIndex) => currentIndex !== index))}
                              style={styles.removePreview}
                            >
                              <Ionicons name="close" size={13} color="#fff" />
                            </Pressable>
                          </View>
                        ))}
                      </ScrollView>
                    )}
                    <View style={styles.imageActions}>
                      <Pressable onPress={chooseImage} style={styles.secondaryButton}>
                        <Ionicons name="images-outline" size={17} color="#9A5A00" />
                        <Text style={styles.secondaryButtonText}>{pickedImages.length ? "เพิ่มรูป" : "เลือกรูป"}</Text>
                      </Pressable>
                      <Text style={styles.imageCount}>{pickedImages.length}/3 รูป</Text>
                    </View>
                  </View>
                  <Text style={styles.helper}>ไม่จำเป็นต้องแนบรูปเพื่อส่งคำร้อง</Text>
                </View>
              ) : null}

              <Pressable
                onPress={() => setShowOptional((open) => !open)}
                style={styles.accordionButton}
              >
                <View style={styles.accordionTitleWrap}>
                  <Text style={styles.accordionTitle}>รายละเอียดเพิ่มเติม</Text>
                  <Text style={styles.optionalBadge}>ไม่บังคับ</Text>
                </View>
                <Ionicons name={showOptional ? "chevron-up" : "chevron-down"} size={19} color="#67736A" />
              </Pressable>

              {showOptional ? (
                <View style={styles.optionalSection}>
                  {renderTextField("ชื่อภาษาอังกฤษ (EN)", nameEn, setNameEn, "Optional")}
                  {renderTextField("รายละเอียดเพิ่มเติม", description, setDescription, "รายละเอียดของรายการ", { multiline: true })}

                  <View style={styles.field}>
                    <Text style={styles.label}>โภชนาการต่อ 100 กรัม (ไม่บังคับ)</Text>
                    <View style={styles.numberGrid}>
                      {renderTextField("พลังงาน (kcal)", kcal, setKcal, "0", { keyboardType: "numeric", compact: true })}
                      {renderTextField("โปรตีน (g)", protein, setProtein, "0", { keyboardType: "numeric", compact: true })}
                      {renderTextField("คาร์โบไฮเดรต (g)", carbs, setCarbs, "0", { keyboardType: "numeric", compact: true })}
                      {renderTextField("ไขมัน (g)", fat, setFat, "0", { keyboardType: "numeric", compact: true })}
                      {renderTextField("ใยอาหาร (g)", fiber, setFiber, "0", { keyboardType: "numeric", compact: true })}
                      {renderTextField("โซเดียม (mg)", sodium, setSodium, "0", { keyboardType: "numeric", compact: true })}
                    </View>
                  </View>

                  {itemType === "ingredient" ? (
                    <>
                      <View style={styles.field}>
                        <Text style={styles.label}>น้ำหนักต่อเสิร์ฟ (ไม่บังคับ)</Text>
                        <View style={styles.numberGrid}>
                          {renderTextField("ปริมาณ", servingQty, setServingQty, "เช่น 100", { keyboardType: "numeric", compact: true })}
                          {renderTextField("หน่วย", servingUnit, setServingUnit, "เช่น g, ช้อนโต๊ะ", { compact: true })}
                        </View>
                      </View>
                      {renderTextField("Keywords (คั่นด้วยลูกน้ำ)", keywordsText, setKeywordsText, "เช่น กะเพรา, holy basil")}
                    </>
                  ) : (
                    <View style={styles.field}>
                      <Text style={styles.label}>สารก่อภูมิแพ้ (ไม่บังคับ)</Text>
                      <View style={styles.chipWrap}>
                        {allergenRules.map((rule) => {
                          const selected = allergens.some((item) => item.parent_category === rule.parent_category);
                          return (
                            <Pressable
                              key={rule.parent_category}
                              onPress={() => toggleAllergen(rule)}
                              style={[styles.allergenChip, selected && styles.allergenChipSelected]}
                            >
                              <Ionicons
                                name={selected ? "checkbox" : "square-outline"}
                                size={17}
                                color={selected ? "#A55E00" : "#8B958D"}
                              />
                              <View style={styles.allergenLabelWrap}>
                                <Text style={[styles.chipText, selected && styles.chipTextSelected]}>{rule.parent_label}</Text>
                                <Text style={styles.allergenSubLabel}>{rule.specific_label}</Text>
                              </View>
                            </Pressable>
                          );
                        })}
                      </View>
                      {allergenRules.length === 0 ? (
                        <Text style={styles.helper}>โหลดตัวเลือกสารก่อภูมิแพ้ไม่สำเร็จ สามารถส่งคำร้องโดยเว้นส่วนนี้ได้</Text>
                      ) : null}
                    </View>
                  )}
                </View>
              ) : null}

              {error ? (
                <View style={styles.errorBox}>
                  <Ionicons name="alert-circle-outline" size={18} color="#B42318" />
                  <Text style={styles.errorText}>{error}</Text>
                </View>
              ) : null}
            </ScrollView>

            <View style={styles.footer}>
              <Text style={styles.requiredHint}>* กรอกเฉพาะชื่อรายการก็ส่งได้</Text>
              <Pressable
                accessibilityRole="button"
                onPress={submit}
                disabled={loading}
                style={({ pressed }) => [styles.submitButton, (pressed || loading) && styles.submitButtonPressed]}
              >
                {loading ? (
                  <>
                    <ActivityIndicator color="#fff" />
                    <Text style={styles.submitButtonText}>
                      {uploadingImage ? "กำลังอัปโหลดรูป..." : "กำลังส่งคำร้อง..."}
                    </Text>
                  </>
                ) : (
                  <>
                    <Ionicons name="send-outline" size={17} color="#fff" />
                    <Text style={styles.submitButtonText}>ส่งคำร้อง</Text>
                  </>
                )}
              </Pressable>
            </View>
          </View>
        </KeyboardAvoidingView>
      </View>
    </Modal>
  );
}

const styles = StyleSheet.create({
  overlay: { flex: 1, justifyContent: "flex-end", backgroundColor: "rgba(18, 24, 20, 0.5)" },
  backdrop: { ...StyleSheet.absoluteFillObject },
  keyboardWrap: { width: "100%", maxHeight: "96%", justifyContent: "flex-end" },
  sheet: {
    width: "100%",
    maxWidth: 620,
    maxHeight: "96%",
    alignSelf: "center",
    backgroundColor: "#F8FAF7",
    borderTopLeftRadius: 28,
    borderTopRightRadius: 28,
    paddingTop: 10,
    paddingBottom: Platform.OS === "ios" ? 22 : 14,
    overflow: "hidden",
  },
  handle: { width: 42, height: 4, borderRadius: 2, alignSelf: "center", backgroundColor: "#D6DDD7", marginBottom: 8 },
  header: { flexDirection: "row", alignItems: "center", justifyContent: "space-between", paddingHorizontal: 20, paddingTop: 8, paddingBottom: 14 },
  headerTextWrap: { gap: 2 },
  eyebrow: { color: "#8A958C", fontSize: 11, fontWeight: "700", letterSpacing: 0.4 },
  title: { color: "#222D25", fontSize: 21, fontWeight: "900" },
  closeButton: { width: 38, height: 38, borderRadius: 19, backgroundColor: "#EAF0EA", alignItems: "center", justifyContent: "center" },
  typeSwitch: { flexDirection: "row", marginHorizontal: 18, marginBottom: 4, padding: 4, borderRadius: 15, backgroundColor: "#E9EEE9" },
  typeButton: { flex: 1, minHeight: 43, flexDirection: "row", gap: 7, alignItems: "center", justifyContent: "center", borderRadius: 12 },
  typeButtonActive: { backgroundColor: "#FFF", shadowColor: "#344238", shadowOffset: { width: 0, height: 2 }, shadowOpacity: 0.08, shadowRadius: 5, elevation: 2 },
  typeButtonText: { color: "#7A857D", fontSize: 13, fontWeight: "700" },
  typeButtonTextActive: { color: "#9A5A00" },
  scroll: { flexShrink: 1 },
  scrollContent: { paddingHorizontal: 20, paddingTop: 14, paddingBottom: 12 },
  field: { marginBottom: 16 },
  label: { color: "#3C493F", fontSize: 13, fontWeight: "800", marginBottom: 7 },
  input: { minHeight: 48, borderWidth: 1, borderColor: "#DEE5DE", borderRadius: 13, backgroundColor: "#FFF", paddingHorizontal: 13, color: "#253129", fontSize: 14 },
  multilineInput: { minHeight: 82, paddingTop: 12, paddingBottom: 12 },
  helper: { color: "#8A958C", fontSize: 11, lineHeight: 16, marginTop: 5 },
  chipWrap: { flexDirection: "row", flexWrap: "wrap", gap: 8 },
  chip: { maxWidth: "100%", paddingHorizontal: 12, paddingVertical: 9, borderRadius: 12, borderWidth: 1, borderColor: "#E0E6E0", backgroundColor: "#FFF" },
  chipSelected: { backgroundColor: "#FFF2D8", borderColor: "#EFC36D" },
  chipText: { color: "#657168", fontSize: 12, fontWeight: "600" },
  chipTextSelected: { color: "#945500", fontWeight: "800" },
  imageRow: { flexDirection: "row", alignItems: "center", gap: 12 },
  imagePlaceholder: { width: 76, height: 76, borderRadius: 14, alignItems: "center", justifyContent: "center", backgroundColor: "#EEF2EE", borderWidth: 1, borderColor: "#DFE6DF", borderStyle: "dashed" },
  previewImage: { width: 76, height: 76, borderRadius: 14, backgroundColor: "#EEF2EE" },
  previewList: { gap: 8 },
  previewWrap: { position: "relative" },
  removePreview: { position: "absolute", top: -5, right: -5, width: 21, height: 21, borderRadius: 11, backgroundColor: "#A54E43", alignItems: "center", justifyContent: "center" },
  imageActions: { gap: 8 },
  secondaryButton: { flexDirection: "row", alignItems: "center", gap: 7, backgroundColor: "#FFF2D8", paddingVertical: 10, paddingHorizontal: 13, borderRadius: 12 },
  secondaryButtonText: { color: "#945500", fontSize: 13, fontWeight: "800" },
  imageCount: { color: "#8A958C", fontSize: 11, textAlign: "center" },
  accordionButton: { minHeight: 52, flexDirection: "row", alignItems: "center", justifyContent: "space-between", paddingHorizontal: 13, borderRadius: 14, borderWidth: 1, borderColor: "#E1E7E1", backgroundColor: "#F0F4EF", marginBottom: 12 },
  accordionTitleWrap: { flexDirection: "row", alignItems: "center", gap: 9 },
  accordionTitle: { color: "#354239", fontSize: 13, fontWeight: "800" },
  optionalBadge: { color: "#657168", backgroundColor: "#E1E8E1", overflow: "hidden", borderRadius: 8, paddingHorizontal: 7, paddingVertical: 3, fontSize: 10, fontWeight: "700" },
  optionalSection: { paddingTop: 5 },
  numberGrid: { flexDirection: "row", flexWrap: "wrap", columnGap: "4%" },
  numberField: { width: "48%" },
  allergenChip: { flexDirection: "row", alignItems: "center", gap: 8, width: "48%", minHeight: 54, paddingHorizontal: 9, paddingVertical: 7, borderWidth: 1, borderColor: "#E2E6E0", borderRadius: 12, backgroundColor: "#FFF" },
  allergenChipSelected: { borderColor: "#E6B75B", backgroundColor: "#FFF8E9" },
  allergenLabelWrap: { flex: 1 },
  allergenSubLabel: { color: "#929B93", fontSize: 9, marginTop: 2 },
  errorBox: { flexDirection: "row", alignItems: "flex-start", gap: 8, backgroundColor: "#FFF0EF", borderWidth: 1, borderColor: "#F1CECA", padding: 11, borderRadius: 12, marginBottom: 12 },
  errorText: { flex: 1, color: "#A12A21", fontSize: 12, lineHeight: 18 },
  footer: { paddingHorizontal: 20, paddingTop: 10, borderTopWidth: 1, borderTopColor: "#E7ECE7", backgroundColor: "#F8FAF7" },
  requiredHint: { textAlign: "center", color: "#79847B", fontSize: 11, marginBottom: 8 },
  submitButton: { minHeight: 52, flexDirection: "row", alignItems: "center", justifyContent: "center", gap: 9, borderRadius: 15, backgroundColor: "#F5A400" },
  submitButtonText: { color: "#fff", fontSize: 14, fontWeight: "800" },
  submitButtonPressed: { opacity: 0.78 },
});
