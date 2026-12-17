<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Concerns\HasUlids;
use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;
use Illuminate\Database\Eloquent\Relations\HasMany;

class CrewPost extends Model
{
    use HasUlids;

    protected $guarded = [];

    protected function casts(): array
    {
        return [
            'encouragement_count' => 'integer',
            'is_pinned' => 'boolean',
            'is_hidden' => 'boolean',
        ];
    }

    public function crew(): BelongsTo
    {
        return $this->belongsTo(Crew::class);
    }

    public function author(): BelongsTo
    {
        return $this->belongsTo(User::class, 'author_id');
    }

    public function workout(): BelongsTo
    {
        return $this->belongsTo(WorkoutSession::class, 'workout_id');
    }

    public function comments(): HasMany
    {
        return $this->hasMany(CrewComment::class, 'post_id');
    }
}
