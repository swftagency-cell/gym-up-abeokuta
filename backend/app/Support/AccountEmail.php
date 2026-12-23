<?php

namespace App\Support;

use Illuminate\Notifications\Messages\MailMessage;

final class AccountEmail
{
    public const VIEWS = ['html' => 'mail.account', 'text' => 'mail.account-text'];

    public static function verification(string $code, bool $change): array
    {
        return [
            'heading' => $change ? 'Confirm your new email' : 'Verify your email',
            'preview' => 'Your one-time Gym Up code expires in 10 minutes.',
            'instructions' => $change
                ? 'Enter this verification code in Gym Up to finish changing the email address on your account.'
                : 'Enter this verification code in Gym Up to confirm your email address.',
            'verificationCode' => $code,
            'expiry' => 'This code expires in 10 minutes and works once.',
            'safety' => 'Keep this code private. Gym Up will never ask you to share it. If you didn’t request it, ignore this email.',
        ];
    }

    public static function reset($user, string $token): MailMessage
    {
        $minutes = (int) config('auth.passwords.'.config('auth.defaults.passwords').'.expire');
        $url = rtrim(config('app.url'), '/').'/#Recover/'.rawurlencode($token).'/'.rawurlencode($user->getEmailForPasswordReset());

        return (new MailMessage)->subject('Reset your Gym Up password')->view(self::VIEWS, [
            'heading' => 'Reset your password',
            'preview' => 'Use this private link to choose a new Gym Up password.',
            'instructions' => 'We received a request to reset your Gym Up password. Use the button below to choose a new one.',
            'resetUrl' => $url,
            'expiry' => "This link expires in $minutes minutes and works once.",
            'safety' => 'Keep this link private. If you didn’t request a reset, ignore this email. Your password will stay the same.',
        ]);
    }
}
