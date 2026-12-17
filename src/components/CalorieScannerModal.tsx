"use client";

import React, { useEffect, useRef, useState } from "react";
import {
  Camera,
  ScanBarcode,
  Search,
  Plus,
  Minus,
  Trash2,
  X,
  ShieldCheck,
  Sparkles,
  CheckCircle2,
  Utensils,
  AlertCircle,
  Loader2,
} from "lucide-react";

interface FoodItemRecord {
  id: string;
  name: string;
  localAliases: string;
  category: string;
  barcode: string | null;
  servingLabel: string;
  servingGrams: number;
  caloriesKcal: number;
  proteinG: number;
  carbsG: number;
  fatG: number;
  affordabilityTag: string;
  substitutions: string | null;
}

interface PlateItem {
  localId: string;
  foodItemId?: string;
  name: string;
  quantity: number;
  unitLabel: string;
  caloriesKcal: number; // per 1 unit
  proteinG: number;
  carbsG: number;
  fatG: number;
}

interface Props {
  open: boolean;
  onClose: () => void;
  onSaved: () => void;
}

const SAMPLE_BARCODES = [
  { code: "6151100001012", label: "Indomie + Egg" },
  { code: "6151100020105", label: "Gala Sausage Roll" },
  { code: "6151100050331", label: "Maltina 330ml" },
  { code: "5449000000996", label: "Coca-Cola 500ml" },
  { code: "5010029000016", label: "Rolled Oats" },
];

const CATEGORIES = [
  { key: "ALL", label: "All" },
  { key: "NIGERIAN_MAIN", label: "Mains" },
  { key: "SWALLOW", label: "Swallow" },
  { key: "SOUP_STEW", label: "Soups" },
  { key: "PROTEIN", label: "Protein" },
  { key: "SNACK", label: "Snacks" },
  { key: "PACKAGED", label: "Packaged" },
  { key: "DRINK", label: "Drinks" },
];

export default function CalorieScannerModal({ open, onClose, onSaved }: Props) {
  const [mode, setMode] = useState<"PHOTO" | "BARCODE" | "LIBRARY" | "MANUAL">("PHOTO");
  const [mealType, setMealType] = useState<"BREAKFAST" | "LUNCH" | "DINNER" | "SNACK">("LUNCH");
  const [source, setSource] = useState<"AI_PHOTO" | "BARCODE" | "LOCAL_LIBRARY" | "MANUAL">("AI_PHOTO");
  const [plate, setPlate] = useState<PlateItem[]>([]);
  const [userConfirmed, setUserConfirmed] = useState(false);
  const [note, setNote] = useState("");
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  // Photo scan state
  const [photoPreview, setPhotoPreview] = useState<string | null>(null);
  const [photoMime, setPhotoMime] = useState<string>("image/jpeg");
  const [mealHint, setMealHint] = useState("");
  const [scanningPhoto, setScanningPhoto] = useState(false);
  const [aiBanner, setAiBanner] = useState<{
    mode: string;
    confidence: string;
    summary: string;
    disclaimer: string;
  } | null>(null);

  // Barcode state
  const [barcodeInput, setBarcodeInput] = useState("");
  const [lookingUpBarcode, setLookingUpBarcode] = useState(false);
  const [barcodeMsg, setBarcodeMsg] = useState<string | null>(null);
  const [cameraActive, setCameraActive] = useState(false);
  const videoRef = useRef<HTMLVideoElement | null>(null);
  const streamRef = useRef<MediaStream | null>(null);

  // Library state
  const [foods, setFoods] = useState<FoodItemRecord[]>([]);
  const [foodQuery, setFoodQuery] = useState("");
  const [foodCategory, setFoodCategory] = useState("ALL");
  const [loadingFoods, setLoadingFoods] = useState(false);

  // Manual entry state
  const [manualName, setManualName] = useState("");
  const [manualUnit, setManualUnit] = useState("1 serving");
  const [manualKcal, setManualKcal] = useState("");
  const [manualProtein, setManualProtein] = useState("");
  const [manualCarbs, setManualCarbs] = useState("");
  const [manualFat, setManualFat] = useState("");

  useEffect(() => {
    if (!open) {
      stopCamera();
      return;
    }
    const hour = new Date().getHours();
    if (hour < 11) setMealType("BREAKFAST");
    else if (hour < 16) setMealType("LUNCH");
    else if (hour < 21) setMealType("DINNER");
    else setMealType("SNACK");
  }, [open]);

  useEffect(() => {
    if (!open || mode !== "LIBRARY") return;
    let active = true;
    setLoadingFoods(true);
    fetch(
      `/api/nutrition/foods?q=${encodeURIComponent(foodQuery)}&category=${encodeURIComponent(foodCategory)}`
    )
      .then((r) => r.json())
      .then((d) => {
        if (active) setFoods(d.foods || []);
      })
      .finally(() => {
        if (active) setLoadingFoods(false);
      });
    return () => {
      active = false;
    };
  }, [open, mode, foodQuery, foodCategory]);

  function stopCamera() {
    if (streamRef.current) {
      streamRef.current.getTracks().forEach((t) => t.stop());
      streamRef.current = null;
    }
    setCameraActive(false);
  }

  async function startBarcodeCamera() {
    setBarcodeMsg(null);
    setError(null);
    try {
      const stream = await navigator.mediaDevices.getUserMedia({
        video: { facingMode: "environment" },
      });
      streamRef.current = stream;
      setCameraActive(true);
      setTimeout(async () => {
        if (videoRef.current) {
          videoRef.current.srcObject = stream;
          await videoRef.current.play();
        }
        // Use native BarcodeDetector when available in Chrome/Android/Edge
        const Win = window as unknown as {
          BarcodeDetector?: new (opts: { formats: string[] }) => {
            detect: (el: HTMLVideoElement) => Promise<Array<{ rawValue: string }>>;
          };
        };
        if (Win.BarcodeDetector) {
          const detector = new Win.BarcodeDetector({
            formats: ["ean_13", "ean_8", "upc_a", "upc_e", "code_128"],
          });
          const interval = setInterval(async () => {
            if (!videoRef.current || !streamRef.current) {
              clearInterval(interval);
              return;
            }
            try {
              const codes = await detector.detect(videoRef.current);
              if (codes.length > 0 && codes[0].rawValue) {
                clearInterval(interval);
                stopCamera();
                setBarcodeInput(codes[0].rawValue);
                handleBarcodeLookup(codes[0].rawValue);
              }
            } catch {
              // keep scanning
            }
          }, 500);
        } else {
          setBarcodeMsg(
            "Live camera opened. Your browser doesn't expose native BarcodeDetector — enter the barcode digits below or tap a sample Nigerian product."
          );
        }
      }, 150);
    } catch {
      setBarcodeMsg(
        "Camera permission unavailable here — enter a barcode manually or tap a sample Nigerian packaged food below."
      );
    }
  }

  function handlePhotoFile(e: React.ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    if (!file) return;
    setError(null);
    setPhotoMime(file.type || "image/jpeg");

    // Compress image client-side for low-bandwidth Nigerian mobile web (Blueprint p.16)
    const reader = new FileReader();
    reader.onload = () => {
      const img = new Image();
      img.onload = () => {
        const canvas = document.createElement("canvas");
        const maxSide = 960;
        let { width, height } = img;
        if (width > maxSide || height > maxSide) {
          if (width > height) {
            height = Math.round((height * maxSide) / width);
            width = maxSide;
          } else {
            width = Math.round((width * maxSide) / height);
            height = maxSide;
          }
        }
        canvas.width = width;
        canvas.height = height;
        const ctx = canvas.getContext("2d");
        ctx?.drawImage(img, 0, 0, width, height);
        const compressed = canvas.toDataURL("image/jpeg", 0.78);
        setPhotoPreview(compressed);
      };
      img.src = String(reader.result);
    };
    reader.readAsDataURL(file);
  }

  async function handleAnalyzePhoto() {
    setScanningPhoto(true);
    setError(null);
    try {
      const res = await fetch("/api/nutrition/scan-photo", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          imageBase64: photoPreview || undefined,
          mimeType: photoMime,
          mealHint: mealHint.trim() || undefined,
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        setError(data.error || "Could not scan photo.");
        return;
      }

      setSource("AI_PHOTO");
      setAiBanner({
        mode: data.mode,
        confidence: data.confidence,
        summary: data.detectedSummary,
        disclaimer: data.disclaimer,
      });

      const incoming: PlateItem[] = (data.items || []).map(
        (item: Omit<PlateItem, "localId">, idx: number) => ({
          ...item,
          localId: `ai-${Date.now()}-${idx}`,
        })
      );
      setPlate((prev) => [...prev, ...incoming]);
      setUserConfirmed(false);
    } catch {
      setError("Network error while analyzing meal. Try the Local Food Library.");
    } finally {
      setScanningPhoto(false);
    }
  }

  async function handleBarcodeLookup(codeOverride?: string) {
    const code = (codeOverride ?? barcodeInput).trim();
    if (!code) return;
    setLookingUpBarcode(true);
    setBarcodeMsg(null);
    setError(null);
    try {
      const res = await fetch(`/api/nutrition/scan-barcode?code=${encodeURIComponent(code)}`);
      const data = await res.json();
      if (data.found && data.item) {
        setSource("BARCODE");
        setPlate((prev) => [
          ...prev,
          {
            localId: `bc-${Date.now()}`,
            foodItemId: data.item.foodItemId,
            name: data.item.name,
            quantity: 1,
            unitLabel: data.item.unitLabel,
            caloriesKcal: data.item.caloriesKcal,
            proteinG: data.item.proteinG,
            carbsG: data.item.carbsG,
            fatG: data.item.fatG,
          },
        ]);
        setBarcodeMsg(
          `Added "${data.item.name}" (${data.source === "LOCAL_LIBRARY" ? "Reviewed Nigerian Catalog" : "Open Food Facts"}). Adjust servings below.`
        );
        setUserConfirmed(true);
      } else {
        setBarcodeMsg(
          `Barcode ${code} not found yet. Switch to Manual or Local Food Library to add it.`
        );
      }
    } catch {
      setBarcodeMsg("Could not look up barcode right now.");
    } finally {
      setLookingUpBarcode(false);
    }
  }

  function addLibraryFood(food: FoodItemRecord) {
    setSource("LOCAL_LIBRARY");
    setPlate((prev) => {
      const existing = prev.find((p) => p.foodItemId === food.id);
      if (existing) {
        return prev.map((p) =>
          p.foodItemId === food.id ? { ...p, quantity: Number((p.quantity + 0.5).toFixed(2)) } : p
        );
      }
      return [
        ...prev,
        {
          localId: `lib-${food.id}-${Date.now()}`,
          foodItemId: food.id,
          name: food.name,
          quantity: 1,
          unitLabel: food.servingLabel,
          caloriesKcal: food.caloriesKcal,
          proteinG: food.proteinG,
          carbsG: food.carbsG,
          fatG: food.fatG,
        },
      ];
    });
    setUserConfirmed(true);
  }

  function addManualItem(e: React.FormEvent) {
    e.preventDefault();
    if (!manualName.trim() || !manualKcal) return;
    setSource("MANUAL");
    setPlate((prev) => [
      ...prev,
      {
        localId: `man-${Date.now()}`,
        name: manualName.trim(),
        quantity: 1,
        unitLabel: manualUnit.trim() || "1 serving",
        caloriesKcal: Math.max(0, Math.round(Number(manualKcal) || 0)),
        proteinG: Math.max(0, Number(manualProtein) || 0),
        carbsG: Math.max(0, Number(manualCarbs) || 0),
        fatG: Math.max(0, Number(manualFat) || 0),
      },
    ]);
    setManualName("");
    setManualKcal("");
    setManualProtein("");
    setManualCarbs("");
    setManualFat("");
    setUserConfirmed(true);
  }

  function updateQty(localId: string, delta: number) {
    setPlate((prev) =>
      prev
        .map((item) =>
          item.localId === localId
            ? { ...item, quantity: Math.max(0.5, Number((item.quantity + delta).toFixed(2))) }
            : item
        )
    );
  }

  function removeItem(localId: string) {
    setPlate((prev) => prev.filter((item) => item.localId !== localId));
  }

  const totals = plate.reduce(
    (acc, item) => ({
      kcal: acc.kcal + Math.round(item.caloriesKcal * item.quantity),
      protein: Number((acc.protein + item.proteinG * item.quantity).toFixed(1)),
      carbs: Number((acc.carbs + item.carbsG * item.quantity).toFixed(1)),
      fat: Number((acc.fat + item.fatG * item.quantity).toFixed(1)),
    }),
    { kcal: 0, protein: 0, carbs: 0, fat: 0 }
  );

  async function handleSaveMeal() {
    if (plate.length === 0) {
      setError("Add at least one food item to your plate first.");
      return;
    }
    if (!userConfirmed) {
      setError("Please confirm you reviewed the portion estimates before saving.");
      return;
    }

    setSaving(true);
    setError(null);
    try {
      const res = await fetch("/api/nutrition/meals", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          mealType,
          source,
          aiConfidence: aiBanner?.confidence,
          userConfirmed: true,
          note: note.trim() || undefined,
          items: plate.map((p) => ({
            foodItemId: p.foodItemId,
            name: p.name,
            quantity: p.quantity,
            unitLabel: p.unitLabel,
            caloriesKcal: p.caloriesKcal,
            proteinG: p.proteinG,
            carbsG: p.carbsG,
            fatG: p.fatG,
          })),
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        setError(data.error || "Could not save meal.");
        return;
      }

      // Reset & close
      setPlate([]);
      setPhotoPreview(null);
      setMealHint("");
      setAiBanner(null);
      setNote("");
      setUserConfirmed(false);
      stopCamera();
      onSaved();
      onClose();
    } catch {
      setError("Failed to save meal. Check your connection and retry.");
    } finally {
      setSaving(false);
    }
  }

  if (!open) return null;

  return (
    <div className="fixed inset-0 z-50 flex items-end justify-center bg-[#0f262e]/60 backdrop-blur-xs sm:items-center sm:p-4">
      <div className="flex max-h-[92vh] w-full max-w-xl flex-col overflow-hidden rounded-t-3xl bg-white shadow-2xl sm:rounded-3xl">
        {/* Header */}
        <div className="flex items-center justify-between border-b border-[#dde6e8] bg-[#0f262e] px-5 py-4 text-white">
          <div className="flex items-center gap-2.5">
            <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-[#0f8b7e]">
              <Camera className="h-5 w-5" />
            </div>
            <div>
              <h2 className="text-base font-bold leading-tight">Scan & Track My Calories</h2>
              <p className="text-xs text-teal-200">
                Private by default · Estimates confirmed by you
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={() => {
              stopCamera();
              onClose();
            }}
            className="rounded-full p-2 text-slate-300 hover:bg-white/10 hover:text-white"
            aria-label="Close scanner"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        {/* Mode Switcher */}
        <div className="grid grid-cols-4 gap-1.5 border-b border-[#dde6e8] bg-[#f4f7f7] p-2">
          {[
            { id: "PHOTO" as const, label: "AI Photo", icon: Camera },
            { id: "BARCODE" as const, label: "Barcode", icon: ScanBarcode },
            { id: "LIBRARY" as const, label: "Local Foods", icon: Search },
            { id: "MANUAL" as const, label: "Manual", icon: Utensils },
          ].map((tab) => {
            const Icon = tab.icon;
            const active = mode === tab.id;
            return (
              <button
                key={tab.id}
                type="button"
                onClick={() => {
                  if (tab.id !== "BARCODE") stopCamera();
                  setMode(tab.id);
                }}
                className={`flex flex-col items-center justify-center gap-1 rounded-xl py-2 text-xs font-semibold transition ${
                  active
                    ? "bg-[#0f8b7e] text-white shadow-xs"
                    : "bg-white text-slate-600 hover:bg-slate-100"
                }`}
              >
                <Icon className="h-4 w-4" />
                {tab.label}
              </button>
            );
          })}
        </div>

        {/* Scrollable Content */}
        <div className="flex-1 space-y-4 overflow-y-auto p-4">
          {/* Meal Type Selector */}
          <div className="flex items-center gap-2">
            {(["BREAKFAST", "LUNCH", "DINNER", "SNACK"] as const).map((t) => (
              <button
                key={t}
                type="button"
                onClick={() => setMealType(t)}
                className={`flex-1 rounded-xl border py-1.5 text-xs font-semibold transition ${
                  mealType === t
                    ? "border-[#0f8b7e] bg-[#e6f6f4] text-[#0f262e]"
                    : "border-[#dde6e8] bg-white text-slate-500"
                }`}
              >
                {t.charAt(0) + t.slice(1).toLowerCase()}
              </button>
            ))}
          </div>

          {/* MODE 1: AI PHOTO SCAN */}
          {mode === "PHOTO" && (
            <div className="space-y-3 rounded-2xl border border-[#dde6e8] bg-[#f9fbfb] p-3.5">
              <div className="flex items-start justify-between gap-2">
                <div>
                  <p className="text-sm font-semibold text-[#0f262e]">
                    Snap or upload your meal
                  </p>
                  <p className="text-xs text-slate-500">
                    Works with Nigerian dishes (Jollof, Amala, Egusi, Moi-Moi, Suya, Dodo) & everyday plates.
                  </p>
                </div>
                <span className="inline-flex items-center gap-1 rounded-full bg-teal-50 px-2 py-0.5 text-[11px] font-medium text-[#0f8b7e]">
                  <Sparkles className="h-3 w-3" /> Vision AI
                </span>
              </div>

              <label className="flex cursor-pointer flex-col items-center justify-center rounded-2xl border-2 border-dashed border-[#b9d4d1] bg-white p-4 text-center hover:border-[#0f8b7e]">
                {photoPreview ? (
                  <img
                    src={photoPreview}
                    alt="Meal preview"
                    className="max-h-44 rounded-xl object-cover"
                  />
                ) : (
                  <>
                    <Camera className="mb-1.5 h-7 w-7 text-[#0f8b7e]" />
                    <span className="text-sm font-medium text-[#0f262e]">
                      Take Meal Photo or Choose Image
                    </span>
                    <span className="mt-0.5 text-xs text-slate-500">
                      Auto-compressed for fast Nigerian mobile connections
                    </span>
                  </>
                )}
                <input
                  type="file"
                  accept="image/*"
                  capture="environment"
                  onChange={handlePhotoFile}
                  className="hidden"
                />
              </label>

              <div>
                <label className="mb-1 block text-xs font-medium text-slate-600">
                  Optional meal hint (helps with soups & stews)
                </label>
                <input
                  type="text"
                  value={mealHint}
                  onChange={(e) => setMealHint(e.target.value)}
                  placeholder="e.g. Amala, ewedu, grilled fish — or Jollof, chicken, dodo"
                  className="w-full rounded-xl border border-[#dde6e8] bg-white px-3 py-2 text-sm outline-none focus:border-[#0f8b7e]"
                />
              </div>

              <button
                type="button"
                disabled={scanningPhoto}
                onClick={handleAnalyzePhoto}
                className="flex w-full items-center justify-center gap-2 rounded-xl bg-[#0f262e] py-2.5 text-sm font-semibold text-white hover:bg-[#163844] disabled:opacity-60"
              >
                {scanningPhoto ? (
                  <>
                    <Loader2 className="h-4 w-4 animate-spin" /> Estimating Meal...
                  </>
                ) : (
                  <>
                    <Sparkles className="h-4 w-4 text-teal-300" />
                    {photoPreview ? "Analyze Photo & Build Draft" : "Estimate from Hint / Demo Plate"}
                  </>
                )}
              </button>

              {aiBanner && (
                <div className="rounded-xl border border-teal-200 bg-[#e6f6f4] p-3 text-xs text-[#0f262e]">
                  <div className="mb-1 flex items-center justify-between font-semibold">
                    <span>{aiBanner.summary}</span>
                    <span className="rounded-full bg-white px-2 py-0.5 text-[10px] text-[#0f8b7e]">
                      {aiBanner.mode === "GEMINI_LIVE" ? "Gemini Vision" : "Smart Local Draft"} ·{" "}
                      {aiBanner.confidence}
                    </span>
                  </div>
                  <p className="text-[11px] text-slate-600">{aiBanner.disclaimer}</p>
                </div>
              )}
            </div>
          )}

          {/* MODE 2: BARCODE SCAN */}
          {mode === "BARCODE" && (
            <div className="space-y-3 rounded-2xl border border-[#dde6e8] bg-[#f9fbfb] p-3.5">
              <div className="flex items-center justify-between">
                <p className="text-sm font-semibold text-[#0f262e]">Scan packaged food barcode</p>
                <button
                  type="button"
                  onClick={cameraActive ? stopCamera : startBarcodeCamera}
                  className="rounded-xl bg-[#0f8b7e] px-3 py-1.5 text-xs font-semibold text-white"
                >
                  {cameraActive ? "Stop Camera" : "Open Camera"}
                </button>
              </div>

              {cameraActive && (
                <div className="overflow-hidden rounded-xl bg-black">
                  <video ref={videoRef} className="h-44 w-full object-cover" playsInline muted />
                </div>
              )}

              <div className="flex gap-2">
                <input
                  type="text"
                  value={barcodeInput}
                  onChange={(e) => setBarcodeInput(e.target.value)}
                  placeholder="Enter barcode digits (e.g. 6151100001012)"
                  className="flex-1 rounded-xl border border-[#dde6e8] bg-white px-3 py-2 text-sm outline-none focus:border-[#0f8b7e]"
                />
                <button
                  type="button"
                  disabled={lookingUpBarcode}
                  onClick={() => handleBarcodeLookup()}
                  className="rounded-xl bg-[#0f262e] px-4 py-2 text-sm font-semibold text-white disabled:opacity-60"
                >
                  {lookingUpBarcode ? "..." : "Lookup"}
                </button>
              </div>

              <div>
                <p className="mb-1.5 text-[11px] font-medium text-slate-500">
                  Quick test Nigerian packaged items:
                </p>
                <div className="flex flex-wrap gap-1.5">
                  {SAMPLE_BARCODES.map((b) => (
                    <button
                      key={b.code}
                      type="button"
                      onClick={() => {
                        setBarcodeInput(b.code);
                        handleBarcodeLookup(b.code);
                      }}
                      className="rounded-full border border-[#dde6e8] bg-white px-2.5 py-1 text-xs font-medium text-[#0f262e] hover:border-[#0f8b7e]"
                    >
                      {b.label}
                    </button>
                  ))}
                </div>
              </div>

              {barcodeMsg && (
                <p className="rounded-xl bg-white p-2.5 text-xs text-slate-700 border border-[#dde6e8]">
                  {barcodeMsg}
                </p>
              )}
            </div>
          )}

          {/* MODE 3: NIGERIAN LOCAL FOOD LIBRARY */}
          {mode === "LIBRARY" && (
            <div className="space-y-3">
              <div className="relative">
                <Search className="pointer-events-none absolute left-3 top-2.5 h-4 w-4 text-slate-400" />
                <input
                  type="text"
                  value={foodQuery}
                  onChange={(e) => setFoodQuery(e.target.value)}
                  placeholder="Search Jollof, Amala, Egusi, Suya, Moi-Moi, Oats..."
                  className="w-full rounded-xl border border-[#dde6e8] bg-white py-2 pl-9 pr-3 text-sm outline-none focus:border-[#0f8b7e]"
                />
              </div>

              <div className="flex gap-1.5 overflow-x-auto pb-1">
                {CATEGORIES.map((c) => (
                  <button
                    key={c.key}
                    type="button"
                    onClick={() => setFoodCategory(c.key)}
                    className={`shrink-0 rounded-full px-3 py-1 text-xs font-semibold ${
                      foodCategory === c.key
                        ? "bg-[#0f262e] text-white"
                        : "bg-[#f4f7f7] text-slate-600"
                    }`}
                  >
                    {c.label}
                  </button>
                ))}
              </div>

              <div className="max-h-56 space-y-2 overflow-y-auto pr-1">
                {loadingFoods ? (
                  <p className="py-6 text-center text-xs text-slate-500">Loading local foods...</p>
                ) : foods.length === 0 ? (
                  <p className="py-6 text-center text-xs text-slate-500">
                    No matching food found. Use Manual Entry to log custom items.
                  </p>
                ) : (
                  foods.map((food) => (
                    <div
                      key={food.id}
                      className="flex items-center justify-between gap-2 rounded-xl border border-[#dde6e8] bg-white p-2.5"
                    >
                      <div className="min-w-0">
                        <p className="truncate text-sm font-semibold text-[#0f262e]">
                          {food.name}
                        </p>
                        <p className="text-xs text-slate-500">
                          {food.servingLabel} ·{" "}
                          <span className="font-semibold text-[#0f8b7e]">
                            {food.caloriesKcal} kcal
                          </span>{" "}
                          · P {food.proteinG}g · C {food.carbsG}g · F {food.fatG}g
                        </p>
                        {food.substitutions && (
                          <p className="mt-0.5 text-[11px] text-slate-400">
                            Tip: {food.substitutions}
                          </p>
                        )}
                      </div>
                      <button
                        type="button"
                        onClick={() => addLibraryFood(food)}
                        className="flex h-8 w-8 shrink-0 items-center justify-center rounded-xl bg-[#e6f6f4] text-[#0f8b7e] hover:bg-[#0f8b7e] hover:text-white"
                        aria-label={`Add ${food.name}`}
                      >
                        <Plus className="h-4 w-4" />
                      </button>
                    </div>
                  ))
                )}
              </div>
            </div>
          )}

          {/* MODE 4: MANUAL ENTRY */}
          {mode === "MANUAL" && (
            <form
              onSubmit={addManualItem}
              className="space-y-2.5 rounded-2xl border border-[#dde6e8] bg-[#f9fbfb] p-3.5"
            >
              <div className="grid grid-cols-2 gap-2">
                <input
                  type="text"
                  required
                  value={manualName}
                  onChange={(e) => setManualName(e.target.value)}
                  placeholder="Meal / item name"
                  className="col-span-2 rounded-xl border border-[#dde6e8] bg-white px-3 py-2 text-sm"
                />
                <input
                  type="text"
                  value={manualUnit}
                  onChange={(e) => setManualUnit(e.target.value)}
                  placeholder="Portion (e.g. 1 bowl)"
                  className="rounded-xl border border-[#dde6e8] bg-white px-3 py-2 text-sm"
                />
                <input
                  type="number"
                  required
                  min={0}
                  value={manualKcal}
                  onChange={(e) => setManualKcal(e.target.value)}
                  placeholder="Calories (kcal)"
                  className="rounded-xl border border-[#dde6e8] bg-white px-3 py-2 text-sm"
                />
                <input
                  type="number"
                  min={0}
                  step="0.1"
                  value={manualProtein}
                  onChange={(e) => setManualProtein(e.target.value)}
                  placeholder="Protein (g)"
                  className="rounded-xl border border-[#dde6e8] bg-white px-3 py-2 text-sm"
                />
                <input
                  type="number"
                  min={0}
                  step="0.1"
                  value={manualCarbs}
                  onChange={(e) => setManualCarbs(e.target.value)}
                  placeholder="Carbs (g)"
                  className="rounded-xl border border-[#dde6e8] bg-white px-3 py-2 text-sm"
                />
                <input
                  type="number"
                  min={0}
                  step="0.1"
                  value={manualFat}
                  onChange={(e) => setManualFat(e.target.value)}
                  placeholder="Fat (g)"
                  className="col-span-2 rounded-xl border border-[#dde6e8] bg-white px-3 py-2 text-sm"
                />
              </div>
              <button
                type="submit"
                className="w-full rounded-xl bg-[#0f262e] py-2 text-sm font-semibold text-white"
              >
                Add to Editable Plate
              </button>
            </form>
          )}

          {/* EDITABLE PLATE SUMMARY */}
          <div className="rounded-2xl border border-[#dde6e8] bg-white p-3.5">
            <div className="mb-2 flex items-center justify-between">
              <h3 className="text-sm font-bold text-[#0f262e]">
                Your Plate ({plate.length} {plate.length === 1 ? "item" : "items"})
              </h3>
              <span className="text-sm font-bold text-[#0f8b7e]">{totals.kcal} kcal</span>
            </div>

            {plate.length === 0 ? (
              <p className="py-3 text-center text-xs text-slate-400">
                Scan a meal photo, lookup a barcode, or pick foods from the Nigerian library above.
              </p>
            ) : (
              <div className="space-y-2">
                {plate.map((item) => (
                  <div
                    key={item.localId}
                    className="flex items-center justify-between gap-2 rounded-xl bg-[#f4f7f7] p-2.5"
                  >
                    <div className="min-w-0 flex-1">
                      <p className="truncate text-xs font-semibold text-[#0f262e]">{item.name}</p>
                      <p className="text-[11px] text-slate-500">
                        {item.quantity} × {item.unitLabel} ·{" "}
                        <strong>{Math.round(item.caloriesKcal * item.quantity)} kcal</strong> (P{" "}
                        {(item.proteinG * item.quantity).toFixed(1)}g)
                      </p>
                    </div>
                    <div className="flex items-center gap-1">
                      <button
                        type="button"
                        onClick={() => updateQty(item.localId, -0.5)}
                        className="rounded-lg bg-white p-1.5 text-slate-600 shadow-2xs"
                        aria-label="Decrease portion"
                      >
                        <Minus className="h-3.5 w-3.5" />
                      </button>
                      <span className="w-8 text-center text-xs font-bold">{item.quantity}</span>
                      <button
                        type="button"
                        onClick={() => updateQty(item.localId, 0.5)}
                        className="rounded-lg bg-white p-1.5 text-slate-600 shadow-2xs"
                        aria-label="Increase portion"
                      >
                        <Plus className="h-3.5 w-3.5" />
                      </button>
                      <button
                        type="button"
                        onClick={() => removeItem(item.localId)}
                        className="ml-1 rounded-lg p-1.5 text-rose-500 hover:bg-rose-50"
                        aria-label="Remove item"
                      >
                        <Trash2 className="h-3.5 w-3.5" />
                      </button>
                    </div>
                  </div>
                ))}

                <div className="grid grid-cols-3 gap-2 pt-1 text-center text-xs">
                  <div className="rounded-xl bg-teal-50 py-1.5">
                    <span className="block text-[10px] text-slate-500">Protein</span>
                    <strong className="text-[#0f262e]">{totals.protein}g</strong>
                  </div>
                  <div className="rounded-xl bg-amber-50 py-1.5">
                    <span className="block text-[10px] text-slate-500">Carbs</span>
                    <strong className="text-[#0f262e]">{totals.carbs}g</strong>
                  </div>
                  <div className="rounded-xl bg-sky-50 py-1.5">
                    <span className="block text-[10px] text-slate-500">Fat</span>
                    <strong className="text-[#0f262e]">{totals.fat}g</strong>
                  </div>
                </div>

                <input
                  type="text"
                  value={note}
                  onChange={(e) => setNote(e.target.value)}
                  placeholder="Optional private note (e.g. post-workout lunch)"
                  className="w-full rounded-xl border border-[#dde6e8] px-3 py-2 text-xs outline-none focus:border-[#0f8b7e]"
                />

                {/* Required Blueprint Confirmation Guardrail */}
                <label className="flex cursor-pointer items-start gap-2 rounded-xl border border-teal-200 bg-[#e6f6f4]/70 p-2.5 text-xs text-[#0f262e]">
                  <input
                    type="checkbox"
                    checked={userConfirmed}
                    onChange={(e) => setUserConfirmed(e.target.checked)}
                    className="mt-0.5 h-4 w-4 accent-[#0f8b7e]"
                  />
                  <span>
                    I reviewed these food items & portion estimates. I understand they are general
                    estimates (not medical advice) and stay strictly <strong>private</strong> in my
                    Journey.
                  </span>
                </label>
              </div>
            )}
          </div>

          {error && (
            <div className="flex items-center gap-2 rounded-xl border border-rose-200 bg-rose-50 p-3 text-xs text-rose-700">
              <AlertCircle className="h-4 w-4 shrink-0" />
              <span>{error}</span>
            </div>
          )}
        </div>

        {/* Footer */}
        <div className="flex items-center justify-between gap-3 border-t border-[#dde6e8] bg-white px-4 py-3">
          <div className="flex items-center gap-1.5 text-[11px] text-slate-500">
            <ShieldCheck className="h-4 w-4 text-[#0f8b7e]" />
            Private only
          </div>
          <button
            type="button"
            disabled={saving || plate.length === 0 || !userConfirmed}
            onClick={handleSaveMeal}
            className="flex items-center gap-2 rounded-xl bg-[#0f8b7e] px-5 py-2.5 text-sm font-bold text-white shadow-sm hover:bg-[#0c7469] disabled:opacity-50"
          >
            {saving ? (
              <Loader2 className="h-4 w-4 animate-spin" />
            ) : (
              <CheckCircle2 className="h-4 w-4" />
            )}
            Save {totals.kcal > 0 ? `(${totals.kcal} kcal)` : "Meal"}
          </button>
        </div>
      </div>
    </div>
  );
}
