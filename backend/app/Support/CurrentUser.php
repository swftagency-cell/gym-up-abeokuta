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
            $member = User::with([
                'staffGym:id,name,slug,area',
                'creatorProfile:id,user_id,display_name',
            ])->find($payload['userId']);
            if (! $member || (int) ($payload['version'] ?? -1) !== (int) $member->session_version || ($payload['expires'] ?? 0) <= time()) {
                return null;
            }
            if (self::reserved($member->email) && ! app()->environment('testing')) {
                return null;
            }
            if ($request->hasHeader('X-Gym-Profile') && $request->header('X-Gym-Profile') !== 'user_'.$member->id) {
                return null;
            }

            return $member;
        }

        return null;
    }

    public static function resolve(Request $request): ?User
    {
        return self::resolveExplicit($request);
    }

    public static function reserved(string $email): bool
    {
        return ! config('gymup.show_demo_roster') && in_array(strtolower($email), config('gymup.demo_accounts'), true);
    }

    public static function makeCookie(User $user, bool $remember = false): Cookie
    {
        $expires = $remember ? now()->addDays((int) config('gymup.session_days', 14)) : now()->addHours(12);
        $token = SessionToken::sign([
            'userId' => $user->id,
            'version' => (int) $user->session_version,
            'expires' => $expires->timestamp,
            'role' => $user->role,
        ]);

        $isSecure = app()->environment('production') || (app()->bound('request') && request()->isSecure());

        return Cookie::create(
            name: (string) config('gymup.session_cookie', 'gymup_session'),
            value: $token,
            expire: $remember ? $expires->timestamp : 0,
            path: '/',
            secure: $isSecure,
            httpOnly: true,
            raw: false,
            sameSite: Cookie::SAMESITE_LAX,
        );
    }

    public static function expireCookie(): Cookie
    {
        $isSecure = app()->environment('production') || (app()->bound('request') && request()->isSecure());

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
