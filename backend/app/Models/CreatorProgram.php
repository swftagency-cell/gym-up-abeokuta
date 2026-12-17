<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Concerns\HasUlids;
use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;
use Illuminate\Database\Eloquent\Relations\HasMany;

class CreatorProgram extends Model
{
    use HasUlids;

    protected $guarded = [];

    protected function casts(): array
    {
        return [
            'duration_weeks' => 'integer',
            'price_kobo' => 'integer',
            'is_nutrition_related' => 'boolean',
            'sample_preview' => 'array',
            'is_approved' => 'boolean',
            'is_published' => 'boolean',
        ];
    }

    public function creator(): BelongsTo
    {
        return $this->belongsTo(CreatorProfile::class, 'creator_id');
    }

    public function orders(): HasMany
    {
        return $this->hasMany(Order::class, 'program_id');
    }
}
