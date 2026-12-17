<?php

namespace App\Support;

use Illuminate\Support\Str;

/**
 * Converts snake_case array keys (Eloquent default) into camelCase so the
 * PHP API returns exactly the JSON shape the React frontend expects.
 */
class Camel
{
    public static function keys(mixed $value): mixed
    {
        if (! is_array($value)) {
            return $value;
        }

        $out = [];
        foreach ($value as $key => $item) {
            $newKey = is_string($key) ? Str::camel($key) : $key;
            $out[$newKey] = self::keys($item);
        }

        return $out;
    }
}
