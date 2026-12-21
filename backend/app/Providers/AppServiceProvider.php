<?php

namespace App\Providers;

use Illuminate\Support\Facades\Http;
use Illuminate\Support\Facades\Mail;
use Illuminate\Support\ServiceProvider;
use Symfony\Component\Mailer\Exception\TransportException;
use Symfony\Component\Mailer\SentMessage;
use Symfony\Component\Mailer\Transport\AbstractTransport;
use Symfony\Component\Mime\Email;

class AppServiceProvider extends ServiceProvider
{
    public function boot(): void
    {
        // Account notifications use Laravel's mailer for both plain text codes
        // and HTML reset links. Only configured Resend installations use HTTPS.
        Mail::extend('resend', fn () => new class extends AbstractTransport {
            public function __toString(): string
            {
                return 'resend';
            }

            protected function doSend(SentMessage $message): void
            {
                $email = $message->getOriginalMessage();
                if (!$email instanceof Email) {
                    throw new TransportException('Unsupported email format.');
                }
                $payload = array_filter([
                    'from' => $email->getFrom()[0]->toString(),
                    'to' => array_map(fn ($a) => $a->getAddress(), $email->getTo()),
                    'subject' => $email->getSubject(),
                    'text' => $email->getTextBody(),
                    'html' => $email->getHtmlBody(),
                ], fn ($v) => $v !== null);
                try {
                    $response = Http::withToken(config('services.resend.key'))->acceptJson()
                        ->withoutRedirecting()->connectTimeout(4)->timeout(12)
                        ->post('https://api.resend.com/emails', $payload);
                    if ($response->successful() && $response->json('id')) return;
                } catch (\Throwable) {
                    // Never put delivery credentials, message contents or reset links in logs.
                }
                throw new TransportException('Delivery unavailable. Please retry later.');
            }
        });
    }
}
