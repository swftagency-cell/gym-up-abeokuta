<?php

namespace App\Support;

use App\Models\User;
use Illuminate\Http\Request;
use Symfony\Component\HttpFoundation\Cookie;

class CurrentUser
{
    /**
     * Resolves ONLY an explicitly signed-in user from the `gymup_session` cookie
     * (returns null for guests so Guest mode works properly in the UI).
     */
    public static function resolveExplicit(Request $request): ?User
    {
        $cookieName = (string) config('gymup.session_cookie', 'gymup_session');
        $raw = $request->cookie($cookieName) ?? self::extractRawCookie($request, $cookieName);
        $payload = SessionToken::verify(is_string($raw) ? $raw : null);

        if (isset($payload['userId']) && is_string($payload['userId'])) {
            return User::with([
                'staffGym:id,name,slug,area',
                'creatorProfile:id,user_id,display_name',
            ])->find($payload['userId']);
        }

        return null;
    }

    public static function resolve(Request $request): ?User
    {
        $explicit = self::resolveExplicit($request);
        if ($explicit) {
            return $explicit;
        }

        if (config('gymup.demo_fallback', true)) {
            return User::with([
                'staffGym:id,name,slug,area',
                'creatorProfile:id,user_id,display_name',
            ])->where('email', config('gymup.demo_email', 'femi@gymup.ng'))->first();
        }

        return null;
    }

    public static function makeCookie(User $user): Cookie
    {
        $token = SessionToken::sign([
            'userId' => $user->id,
            'role' => $user->role,
        ]);

        $days = (int) config('gymup.session_days', 14);

        $isSecure = app()->bound('request') && request()->isSecure();

        return Cookie::create(
            name: (string) config('gymup.session_cookie', 'gymup_session'),
            value: $token,
            expire: time() + ($days * 86400),
            path: '/',
            secure: $isSecure,
            httpOnly: true,
            raw: false,
            sameSite: Cookie::SAMESITE_LAX,
        );
    }

    public static function expireCookie(): Cookie
    {
        $isSecure = app()->bound('request') && request()->isSecure();

        return Cookie::create(
            name: (string) config('gymup.session_cookie', 'gymup_session'),
            value: '',
            expire: time() - 3600,
            path: '/',
            secure: $isSecure,
            httpOnly: true,
            raw: false,
            sameSite: Cookie::SAMESITE_LAX,
        );
    }

    private static function extractRawCookie(Request $request, string $name): ?string
    {
        $header = (string) $request->header('Cookie', '');
        foreach (explode(';', $header) as $pair) {
            $parts = explode('=', trim($pair), 2);
            if (count($parts) === 2 && $parts[0] === $name) {
                return urldecode($parts[1]);
            }
        }

        return null;
    }
}
