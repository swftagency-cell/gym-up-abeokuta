<?php

namespace App\Support;

use Carbon\CarbonImmutable;
use Carbon\CarbonInterface;

/**
 * Africa/Lagos (UTC+1, no DST) day & week helpers — Blueprint Sections 06 & 13.
 * All returned bounds are converted to UTC for querying stored timestamps.
 */
class Lagos
{
    public const TZ = 'Africa/Lagos';

    /** @return array{start: CarbonImmutable, end: CarbonImmutable, dateKey: string} */
    public static function dayBounds(?CarbonInterface $at = null): array
    {
        $local = CarbonImmutable::instance($at ?? now())->setTimezone(self::TZ);
        $start = $local->startOfDay();
        $end = $local->endOfDay();

        return [
            'start' => $start->utc(),
            'end' => $end->utc(),
            'dateKey' => $start->format('Y-m-d'),
        ];
    }

    /** @return array{start: CarbonImmutable, end: CarbonImmutable, weekKey: string} */
    public static function weekBounds(?CarbonInterface $at = null): array
    {
        $local = CarbonImmutable::instance($at ?? now())->setTimezone(self::TZ);
        $start = $local->startOfWeek(CarbonInterface::MONDAY);
        $end = $local->endOfWeek(CarbonInterface::SUNDAY);

        return [
            'start' => $start->utc(),
            'end' => $end->utc(),
            'weekKey' => $start->format('Y-m-d'),
        ];
    }

    public static function formatNgn(int $kobo): string
    {
        return 'NGN '.number_format((int) round($kobo / 100));
    }
}
