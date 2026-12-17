<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Concerns\HasUlids;
use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\HasMany;

class Gym extends Model
{
    use HasUlids;

    protected $guarded = [];

    protected function casts(): array
    {
        return [
            'equipment' => 'array',
            'amenities' => 'array',
            'beginner_induction' => 'boolean',
            'is_verified' => 'boolean',
            'is_closed' => 'boolean',
            'verified_at' => 'datetime',
        ];
    }

    public function plans(): HasMany
    {
        return $this->hasMany(MembershipPlan::class);
    }

    public function visitRequests(): HasMany
    {
        return $this->hasMany(VisitRequest::class);
    }

    public function entitlements(): HasMany
    {
        return $this->hasMany(Entitlement::class);
    }

    public function crews(): HasMany
    {
        return $this->hasMany(Crew::class);
    }

    public function orders(): HasMany
    {
        return $this->hasMany(Order::class);
    }
}
