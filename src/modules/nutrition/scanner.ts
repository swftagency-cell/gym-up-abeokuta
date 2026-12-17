import { prisma } from "@/lib/db";

export interface ScannedFoodDraftItem {
  foodItemId?: string;
  name: string;
  quantity: number;
  unitLabel: string;
  caloriesKcal: number;
  proteinG: number;
  carbsG: number;
  fatG: number;
}

export interface PhotoScanResult {
  mode: "GEMINI_LIVE" | "LOCAL_FALLBACK";
  confidence: "HIGH" | "MEDIUM" | "ESTIMATE";
  disclaimer: string;
  detectedSummary: string;
  items: ScannedFoodDraftItem[];
}

const BLUEPRINT_DISCLAIMER =
  "AI & database values are estimates only—not clinical or medical nutrition advice. Review and adjust local portion sizes before saving.";

export async function scanMealPhotoWithAI(params: {
  imageBase64?: string;
  mimeType?: string;
  mealHint?: string;
}): Promise<PhotoScanResult> {
  const apiKey = process.env.GEMINI_API_KEY?.trim();

  // 1. Live Gemini Vision path when GEMINI_API_KEY is configured
  if (apiKey && params.imageBase64) {
    try {
      const cleanedBase64 = params.imageBase64.replace(/^data:image\/[a-zA-Z0-9.+-]+;base64,/, "");
      const mimeType = params.mimeType || "image/jpeg";

      const prompt = [
        "You are a nutrition estimation assistant for Gym Up in Abeokuta, Nigeria.",
        "Analyze the meal photo (and optional user hint) and identify each distinct food item on the plate.",
        "Be especially accurate with West African & Nigerian dishes (Jollof rice, fried rice, eba, amala, pounded yam, egusi, efo riro, ewedu/gbegiri, moi-moi, akara, suya, dodo/fried plantain, boli, beans, boiled yam, grilled fish/chicken, eggs, oats, indomie).",
        "Use familiar practical portion labels (e.g. '1 cooking spoon (~150g)', '1 medium wrap (~250g)', '1 piece (~130g)', '6 slices (~90g)').",
        "Return ONLY valid JSON matching this schema:",
        `{"detectedSummary": string, "confidence": "HIGH" | "MEDIUM" | "ESTIMATE", "items": [{"name": string, "quantity": number, "unitLabel": string, "caloriesKcal": integer, "proteinG": number, "carbsG": number, "fatG": number}]}`,
        params.mealHint ? `User hint: "${params.mealHint}"` : "",
      ]
        .filter(Boolean)
        .join("\n");

      const response = await fetch(
        `https://generativelanguage.googleapis.com/v1beta/models/gemini-2.5-flash:generateContent?key=${encodeURIComponent(apiKey)}`,
        {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            contents: [
              {
                parts: [
                  { text: prompt },
                  {
                    inline_data: {
                      mime_type: mimeType,
                      data: cleanedBase64,
                    },
                  },
                ],
              },
            ],
            generationConfig: {
              temperature: 0.2,
              responseMimeType: "application/json",
            },
          }),
        }
      );

      if (response.ok) {
        const data = await response.json();
        const rawText: string | undefined =
          data?.candidates?.[0]?.content?.parts?.[0]?.text;
        if (rawText) {
          const parsed = JSON.parse(rawText);
          if (Array.isArray(parsed.items) && parsed.items.length > 0) {
            return {
              mode: "GEMINI_LIVE",
              confidence:
                parsed.confidence === "HIGH" || parsed.confidence === "MEDIUM"
                  ? parsed.confidence
                  : "ESTIMATE",
              disclaimer: BLUEPRINT_DISCLAIMER,
              detectedSummary:
                parsed.detectedSummary || "Detected meal items from your photo.",
              items: parsed.items.map((item: ScannedFoodDraftItem) => ({
                name: String(item.name || "Food item"),
                quantity: Number(item.quantity) > 0 ? Number(item.quantity) : 1,
                unitLabel: String(item.unitLabel || "1 serving"),
                caloriesKcal: Math.max(0, Math.round(Number(item.caloriesKcal) || 0)),
                proteinG: Math.max(0, Number((Number(item.proteinG) || 0).toFixed(1))),
                carbsG: Math.max(0, Number((Number(item.carbsG) || 0).toFixed(1))),
                fatG: Math.max(0, Number((Number(item.fatG) || 0).toFixed(1))),
              })),
            };
          }
        }
      }
    } catch (err) {
      console.error("Gemini Vision call failed, falling back to local library:", err);
    }
  }

  // 2. Smart Local Fallback (uses user hint or curated Abeokuta meal preset when no API key is configured)
  const allFoods = await prisma.foodItem.findMany();
  const hint = (params.mealHint || "").toLowerCase().trim();

  const GENERIC_WORDS = new Set([
    "with",
    "and",
    "the",
    "for",
    "plate",
    "bowl",
    "meal",
    "food",
    "grilled",
    "fried",
    "boiled",
    "roasted",
    "cooked",
    "fresh",
    "hot",
    "small",
    "large",
    "medium",
  ]);

  let matched: typeof allFoods = [];
  if (hint) {
    // Prefer comma/plus-separated phrases first, then specific non-generic keywords
    const phrases = hint
      .split(/[,+&]+/)
      .map((p) => p.trim())
      .filter((p) => p.length >= 3);

    const scored = allFoods
      .map((f) => {
        const hay = `${f.name} ${f.localAliases}`.toLowerCase();
        let score = 0;
        for (const phrase of phrases) {
          if (hay.includes(phrase)) {
            score += 5;
          } else {
            const words = phrase
              .split(/\s+/)
              .filter((w) => w.length >= 3 && !GENERIC_WORDS.has(w));
            for (const w of words) {
              if (hay.includes(w)) score += 2;
            }
          }
        }
        return { food: f, score };
      })
      .filter((s) => s.score > 0)
      .sort((a, b) => b.score - a.score);

    matched = scored.map((s) => s.food);
  }

  if (matched.length === 0) {
    // Default realistic Nigerian plate draft so users can test full photo-to-edit-to-save workflow immediately
    const defaultNames = [
      "Jollof Rice (Party Style)",
      "Grilled Chicken Thigh / Drumstick",
      "Fried Plantain (Dodo)",
    ];
    matched = allFoods.filter((f) => defaultNames.includes(f.name));
  }

  return {
    mode: "LOCAL_FALLBACK",
    confidence: "ESTIMATE",
    disclaimer:
      "Demo Smart Estimator active (add GEMINI_API_KEY in .env for live AI photo vision). Please review and adjust items & local portions below before saving.",
    detectedSummary: hint
      ? `Matched "${params.mealHint}" against Gym Up's reviewed Nigerian Food Library.`
      : "Prepared an editable Nigerian meal draft from your photo — tap items or portions to customize.",
    items: matched.slice(0, 5).map((f) => ({
      foodItemId: f.id,
      name: f.name,
      quantity: 1,
      unitLabel: f.servingLabel,
      caloriesKcal: f.caloriesKcal,
      proteinG: f.proteinG,
      carbsG: f.carbsG,
      fatG: f.fatG,
    })),
  };
}

export async function lookupBarcodeFood(barcode: string): Promise<{
  found: boolean;
  source: "LOCAL_LIBRARY" | "OPEN_FOOD_FACTS" | "NOT_FOUND";
  item?: ScannedFoodDraftItem & { barcode: string; brand?: string };
}> {
  const cleanCode = barcode.replace(/[^0-9A-Za-z-]/g, "").trim();
  if (!cleanCode) return { found: false, source: "NOT_FOUND" };

  // 1. Check local reviewed Nigerian & packaged catalog first (instant & offline-friendly)
  const local = await prisma.foodItem.findUnique({
    where: { barcode: cleanCode },
  });
  if (local) {
    return {
      found: true,
      source: "LOCAL_LIBRARY",
      item: {
        foodItemId: local.id,
        barcode: cleanCode,
        name: local.name,
        quantity: 1,
        unitLabel: local.servingLabel,
        caloriesKcal: local.caloriesKcal,
        proteinG: local.proteinG,
        carbsG: local.carbsG,
        fatG: local.fatG,
      },
    };
  }

  // 2. Fallback to Open Food Facts public API
  try {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), 5000);
    const res = await fetch(
      `https://world.openfoodfacts.org/api/v2/product/${encodeURIComponent(cleanCode)}.json`,
      { signal: controller.signal }
    );
    clearTimeout(timer);

    if (res.ok) {
      const json = await res.json();
      if (json?.status === 1 && json?.product) {
        const p = json.product;
        const n = p.nutriments || {};
        const kcal = Math.round(
          Number(n["energy-kcal_serving"] ?? n["energy-kcal_100g"] ?? 0)
        );
        const protein = Number(
          (Number(n["proteins_serving"] ?? n["proteins_100g"] ?? 0)).toFixed(1)
        );
        const carbs = Number(
          (Number(n["carbohydrates_serving"] ?? n["carbohydrates_100g"] ?? 0)).toFixed(1)
        );
        const fat = Number(
          (Number(n["fat_serving"] ?? n["fat_100g"] ?? 0)).toFixed(1)
        );

        return {
          found: true,
          source: "OPEN_FOOD_FACTS",
          item: {
            barcode: cleanCode,
            brand: p.brands || undefined,
            name: p.product_name || `Packaged Item (${cleanCode})`,
            quantity: 1,
            unitLabel: p.serving_size || "100g",
            caloriesKcal: kcal,
            proteinG: protein,
            carbsG: carbs,
            fatG: fat,
          },
        };
      }
    }
  } catch {
    // Offline or network timeout; fall through cleanly
  }

  return { found: false, source: "NOT_FOUND" };
}
