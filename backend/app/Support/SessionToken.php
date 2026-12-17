<?php

namespace App\Support;

/**
 * HMAC-signed session token, byte-compatible with the Next.js implementation
 * (base64url(JSON payload) + "." + base64url(HMAC-SHA256)).
 */
class SessionToken
{
    public static function sign(array $payload): string
    {
        $encoded = self::b64(json_encode($payload, JSON_UNESCAPED_SLASHES));
        $signature = self::b64(hash_hmac('sha256', $encoded, self::secret(), true));

        return $encoded.'.'.$signature;
    }

    public static function verify(?string $token): ?array
    {
        if (! $token || ! str_contains($token, '.')) {
            return null;
        }

        [$encoded, $signature] = explode('.', $token, 2);
        $expected = self::b64(hash_hmac('sha256', $encoded, self::secret(), true));

        if (! hash_equals($expected, $signature)) {
            return null;
        }

        $decoded = json_decode((string) base64_decode(strtr($encoded, '-_', '+/')), true);

        return is_array($decoded) ? $decoded : null;
    }

    public static function shortToken(string $prefix = 'GYM'): string
    {
        return $prefix.'-'.strtoupper(bin2hex(random_bytes(4)));
    }

    private static function b64(string $raw): string
    {
        return rtrim(strtr(base64_encode($raw), '+/', '-_'), '=');
    }

    private static function secret(): string
    {
        return (string) config('gymup.session_secret');
    }
}
