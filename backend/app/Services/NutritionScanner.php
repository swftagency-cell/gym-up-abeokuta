<?php

namespace App\Services;

use App\Models\FoodItem;
use Illuminate\Support\Facades\Http;
use Throwable;

/**
 * Scan & Track My Calories engine for the Laravel backend:
 * 1. Google Gemini Vision (live when GEMINI_API_KEY is set)
 * 2. Smart Local Nigerian Food Library estimator fallback (phrase-scored)
 * 3. Barcode lookup (local Nigerian packaged catalog -> Open Food Facts API)
 */
class NutritionScanner
{
    public const DISCLAIMER = 'AI & database values are estimates only—not clinical or medical nutrition advice. Review and adjust local portion sizes before saving.';

    private const GENERIC_WORDS = [
        'with', 'and', 'the', 'for', 'plate', 'bowl', 'meal', 'food',
        'grilled', 'fried', 'boiled', 'roasted', 'cooked', 'fresh',
        'hot', 'small', 'large', 'medium',
    ];

    public function scanPhoto(?string $imageBase64, ?string $mimeType, ?string $mealHint): array
    {
        $apiKey = trim((string) config('gymup.gemini_api_key', ''));
        $model = trim((string) config('gymup.gemini_model', 'gemini-2.5-flash')) ?: 'gemini-2.5-flash';
        $trimmedHint = trim((string) $mealHint);

        if ($apiKey !== '' && ($imageBase64 || $trimmedHint !== '')) {
            $liveResult = $this->callGeminiVision($apiKey, $model, $imageBase64, $mimeType, $trimmedHint);
            if ($liveResult !== null) {
                return $liveResult;
            }
        }

        // Smart Local Fallback
        $allFoods = FoodItem::all();
        $hint = strtolower(trim((string) $mealHint));
        $matched = collect();

        if ($hint !== '') {
            $phrases = array_values(array_filter(
                array_map('trim', preg_split('/[,+&]+/', $hint) ?: []),
                fn ($p) => strlen($p) >= 3
            ));

            $scored = [];
            foreach ($allFoods as $food) {
                $hay = strtolower($food->name.' '.$food->local_aliases);
                $score = 0;
                foreach ($phrases as $phrase) {
                    if (str_contains($hay, $phrase)) {
                        $score += 5;
                    } else {
                        $words = preg_split('/\s+/', $phrase) ?: [];
                        foreach ($words as $word) {
                            if (strlen($word) >= 3 && ! in_array($word, self::GENERIC_WORDS, true) && str_contains($hay, $word)) {
                                $score += 2;
                            }
                        }
                    }
                }
                if ($score > 0) {
                    $scored[] = ['food' => $food, 'score' => $score];
                }
            }

            usort($scored, fn ($a, $b) => $b['score'] <=> $a['score']);
            $matched = collect(array_column($scored, 'food'));
        }

        if ($matched->isEmpty()) {
            $defaults = [
                'Jollof Rice (Party Style)',
                'Grilled Chicken Thigh / Drumstick',
                'Fried Plantain (Dodo)',
            ];
            $matched = $allFoods->filter(fn (FoodItem $f) => in_array($f->name, $defaults, true))->values();
        }

        return [
            'mode' => 'LOCAL_FALLBACK',
            'confidence' => 'ESTIMATE',
            'disclaimer' => 'PHP Smart Estimator active (add GEMINI_API_KEY in backend/.env for live AI photo vision). Please review and adjust items & local portions below before saving.',
            'detectedSummary' => $hint !== ''
                ? "Matched \"{$mealHint}\" against Gym Up's reviewed Nigerian Food Library."
                : 'Prepared an editable Nigerian meal draft from your photo — tap items or portions to customize.',
            'items' => $matched->take(5)->map(fn (FoodItem $f) => [
                'foodItemId' => $f->id,
                'name' => $f->name,
                'quantity' => 1,
                'unitLabel' => $f->serving_label,
                'caloriesKcal' => $f->calories_kcal,
                'proteinG' => $f->protein_g,
                'carbsG' => $f->carbs_g,
                'fatG' => $f->fat_g,
            ])->values()->all(),
        ];
    }

    public function lookupBarcode(string $barcode): array
    {
        $clean = trim((string) preg_replace('/[^0-9A-Za-z-]/', '', $barcode));
        if ($clean === '') {
            return ['found' => false, 'source' => 'NOT_FOUND'];
        }

        $local = FoodItem::where('barcode', $clean)->first();
        if ($local) {
            return [
                'found' => true,
                'source' => 'LOCAL_LIBRARY',
                'item' => [
                    'foodItemId' => $local->id,
                    'barcode' => $clean,
                    'name' => $local->name,
                    'quantity' => 1,
                    'unitLabel' => $local->serving_label,
                    'caloriesKcal' => $local->calories_kcal,
                    'proteinG' => $local->protein_g,
                    'carbsG' => $local->carbs_g,
                    'fatG' => $local->fat_g,
                ],
            ];
        }

        try {
            $res = Http::timeout(5)->get('https://world.openfoodfacts.org/api/v2/product/'.urlencode($clean).'.json');
            if ($res->successful()) {
                $json = $res->json();
                if (($json['status'] ?? 0) === 1 && isset($json['product'])) {
                    $p = $json['product'];
                    $n = $p['nutriments'] ?? [];

                    return [
                        'found' => true,
                        'source' => 'OPEN_FOOD_FACTS',
                        'item' => [
                            'barcode' => $clean,
                            'brand' => $p['brands'] ?? null,
                            'name' => $p['product_name'] ?? "Packaged Item ({$clean})",
                            'quantity' => 1,
                            'unitLabel' => $p['serving_size'] ?? '100g',
                            'caloriesKcal' => (int) round((float) ($n['energy-kcal_serving'] ?? $n['energy-kcal_100g'] ?? 0)),
                            'proteinG' => round((float) ($n['proteins_serving'] ?? $n['proteins_100g'] ?? 0), 1),
                            'carbsG' => round((float) ($n['carbohydrates_serving'] ?? $n['carbohydrates_100g'] ?? 0), 1),
                            'fatG' => round((float) ($n['fat_serving'] ?? $n['fat_100g'] ?? 0), 1),
                        ],
                    ];
                }
            }
        } catch (Throwable) {
            // Offline or timeout; return NOT_FOUND cleanly
        }

        return ['found' => false, 'source' => 'NOT_FOUND'];
    }

    private function callGeminiVision(
        string $apiKey,
        string $model,
        ?string $imageBase64,
        ?string $mimeType,
        string $trimmedHint
    ): ?array {
        $promptLines = [
            'You are a nutrition estimation assistant for Gym Up in Abeokuta, Nigeria.',
            $imageBase64
                ? 'Analyze the meal photo (and optional user hint) and identify each distinct food item on the plate.'
                : 'Estimate the nutritional breakdown for the described meal and split it into distinct food items on the plate.',
            'Be especially accurate with West African & Nigerian dishes (Jollof rice, fried rice, eba, amala, pounded yam, egusi, efo riro, ewedu/gbegiri, moi-moi, akara, suya, dodo/fried plantain, boli, beans, boiled yam, grilled fish/chicken, eggs, oats, indomie).',
            "Use familiar practical portion labels (e.g. '1 cooking spoon (~150g)', '1 medium wrap (~250g)', '1 piece (~130g)', '6 slices (~90g)').",
            'Return ONLY valid JSON matching this schema:',
            '{"detectedSummary": string, "confidence": "HIGH" | "MEDIUM" | "ESTIMATE", "items": [{"name": string, "quantity": number, "unitLabel": string, "caloriesKcal": integer, "proteinG": number, "carbsG": number, "fatG": number}]}',
        ];
        if ($trimmedHint !== '') {
            $promptLines[] = 'User hint: "'.$trimmedHint.'"';
        }

        $parts = [
            ['text' => implode("\n", $promptLines)],
        ];

        if ($imageBase64) {
            $detectedMime = $mimeType;
            if (preg_match('/^data:(image\/[a-zA-Z0-9.+-]+);base64,/', $imageBase64, $matches)) {
                $detectedMime = $detectedMime ?: $matches[1];
            }
            $cleanBase64 = (string) preg_replace('/^data:image\/[a-zA-Z0-9.+-]+;base64,/', '', $imageBase64);
            $cleanBase64 = (string) preg_replace('/\s+/', '', $cleanBase64);

            if ($cleanBase64 !== '') {
                $parts[] = [
                    'inlineData' => [
                        'mimeType' => $detectedMime ?: 'image/jpeg',
                        'data' => $cleanBase64,
                    ],
                ];
            }
        }

        $payload = [
            'contents' => [[
                'role' => 'user',
                'parts' => $parts,
            ]],
            'generationConfig' => [
                'temperature' => 0.2,
                'responseMimeType' => 'application/json',
            ],
        ];

        foreach ($this->buildCandidateUrls($apiKey, $model) as $url) {
            $safeEndpoint = (string) strtok($url, '?');
            try {
                $response = Http::timeout(20)->acceptJson()->post($url, $payload);
                if (! $response->successful()) {
                    logger()->warning('Gemini endpoint returned non-2xx', [
                        'endpoint' => $safeEndpoint,
                        'status' => $response->status(),
                        'message' => data_get($response->json(), 'error.message'),
                    ]);
                    continue;
                }

                $parsed = $this->extractJsonPayload($response->json());
                if (is_array($parsed) && ! empty($parsed['items']) && is_array($parsed['items'])) {
                    $conf = in_array($parsed['confidence'] ?? '', ['HIGH', 'MEDIUM'], true)
                        ? $parsed['confidence']
                        : 'ESTIMATE';

                    return [
                        'mode' => 'GEMINI_LIVE',
                        'confidence' => $conf,
                        'disclaimer' => self::DISCLAIMER,
                        'detectedSummary' => (string) ($parsed['detectedSummary'] ?? 'Detected meal items from your photo.'),
                        'items' => array_map(fn ($item) => [
                            'name' => (string) ($item['name'] ?? 'Food item'),
                            'quantity' => max(0.5, (float) ($item['quantity'] ?? 1)),
                            'unitLabel' => (string) ($item['unitLabel'] ?? '1 serving'),
                            'caloriesKcal' => max(0, (int) round((float) ($item['caloriesKcal'] ?? 0))),
                            'proteinG' => max(0.0, round((float) ($item['proteinG'] ?? 0), 1)),
                            'carbsG' => max(0.0, round((float) ($item['carbsG'] ?? 0), 1)),
                            'fatG' => max(0.0, round((float) ($item['fatG'] ?? 0), 1)),
                        ], $parsed['items']),
                    ];
                }
            } catch (Throwable $e) {
                logger()->warning('Gemini endpoint request exception', [
                    'endpoint' => $safeEndpoint,
                    'error' => $e->getMessage(),
                ]);
            }
        }

        return null;
    }

    /**
     * Supports both Vertex AI Express Mode keys ("AQ.*") on aiplatform.googleapis.com
     * and Google AI Studio keys ("AIza*") on generativelanguage.googleapis.com.
     *
     * @return list<string>
     */
    private function buildCandidateUrls(string $apiKey, string $model): array
    {
        $encodedKey = urlencode($apiKey);
        $models = array_values(array_unique([$model, 'gemini-2.0-flash']));
        $urls = [];

        if (str_starts_with($apiKey, 'AQ.')) {
            foreach ($models as $m) {
                $urls[] = "https://aiplatform.googleapis.com/v1/publishers/google/models/{$m}:generateContent?key={$encodedKey}";
            }
            $urls[] = "https://aiplatform.googleapis.com/v1beta1/publishers/google/models/{$model}:generateContent?key={$encodedKey}";
            $urls[] = "https://generativelanguage.googleapis.com/v1beta/models/{$model}:generateContent?key={$encodedKey}";
        } else {
            foreach ($models as $m) {
                $urls[] = "https://generativelanguage.googleapis.com/v1beta/models/{$m}:generateContent?key={$encodedKey}";
            }
            $urls[] = "https://aiplatform.googleapis.com/v1/publishers/google/models/{$model}:generateContent?key={$encodedKey}";
        }

        return array_values(array_unique($urls));
    }

    private function extractJsonPayload(?array $body): ?array
    {
        if (! is_array($body)) {
            return null;
        }

        $parts = data_get($body, 'candidates.0.content.parts', []);
        if (! is_array($parts)) {
            return null;
        }

        $candidates = [];
        foreach ($parts as $part) {
            if (is_array($part) && empty($part['thought']) && isset($part['text']) && is_string($part['text'])) {
                $candidates[] = $part['text'];
            }
        }

        foreach (array_reverse($candidates) as $rawText) {
            $cleaned = trim($rawText);
            $cleaned = (string) preg_replace('/^```(?:json)?\s*/i', '', $cleaned);
            $cleaned = (string) preg_replace('/\s*```$/', '', $cleaned);
            $decoded = json_decode(trim($cleaned), true);
            if (is_array($decoded)) {
                return $decoded;
            }
        }

        return null;
    }
}
