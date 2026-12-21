<?php

namespace App\Services;

use Illuminate\Support\Facades\Http;
use Throwable;

final class GeminiClient
{
    public static function generate(string $key, string $model, array $payload): ?array
    {
        // Vertex Express and AI Studio can both issue keys beginning with AQ.
        $path = rawurlencode($model).':generateContent';
        $urls = ['https://generativelanguage.googleapis.com/v1beta/models/'.$path];
        if (str_starts_with($key, 'AQ.')) {
            array_unshift($urls, 'https://aiplatform.googleapis.com/v1/publishers/google/models/'.$path);
        }
        foreach ($urls as $url) {
            try {
                $response = Http::connectTimeout(4)->timeout(14)->acceptJson()
                    ->withHeaders(['x-goog-api-key'=>$key])->post($url, $payload);
                if ($response->successful()) {
                    $body = $response->json();
                    return is_array($body) ? $body : null;
                }
                // Only retry a provider mismatch. Never log inputs, keys or response bodies.
                $status = $response->status();
                $reason = $response->json('error.details.0.reason');
                $reason = is_string($reason) && preg_match('/^[A-Z_]{2,60}$/D',$reason) ? $reason : null;
                if (in_array($status, [400,401,403,404], true) && $url !== end($urls)) continue;
                logger()->warning('Gemini request failed', ['endpoint'=>$url,'status'=>$status,'reason'=>$reason]);
                return null;
            } catch (Throwable $e) {
                logger()->warning('Gemini connection failed', ['type'=>get_class($e)]);
                return null;
            }
        }
        return null;
    }
}
