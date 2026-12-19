<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Concerns\HasUlids;
use Illuminate\Database\Eloquent\Relations\BelongsTo;
use Illuminate\Database\Eloquent\Relations\HasMany;
use Illuminate\Database\Eloquent\Relations\HasOne;
use Illuminate\Foundation\Auth\User as Authenticatable;

class User extends Authenticatable
{
    use HasUlids, \Illuminate\Notifications\Notifiable;

    protected $guarded = [];

    protected $hidden = ['password','session_version'];

    protected function casts(): array
    {
        return [
            'password' => 'hashed',
            'weekly_session_goal' => 'integer',
            'daily_calorie_goal' => 'integer',
            'daily_protein_goal_g' => 'integer',
            'workout_reminders' => 'boolean',
            'crew_digests' => 'boolean',
            'is_adult_confirmed' => 'boolean',
            'marketing_consent' => 'boolean',
            'research_consent' => 'boolean',
            'comeback_mode_active' => 'boolean',
            'deletion_requested_at' => 'datetime',
        ];
    }

    public function staffGym(): BelongsTo
    {
        return $this->belongsTo(Gym::class, 'staff_gym_id');
    }

    public function consents(): HasMany
    {
        return $this->hasMany(ConsentRecord::class);
    }

    public function workouts(): HasMany
    {
        return $this->hasMany(WorkoutSession::class);
    }

    public function mealLogs(): HasMany
    {
        return $this->hasMany(MealLog::class);
    }

    public function milestones(): HasMany
    {
        return $this->hasMany(Milestone::class);
    }

    public function visitRequests(): HasMany
    {
        return $this->hasMany(VisitRequest::class);
    }

    public function entitlements(): HasMany
    {
        return $this->hasMany(Entitlement::class);
    }

    public function crewMemberships(): HasMany
    {
        return $this->hasMany(CrewMembership::class);
    }

    public function xpEntries(): HasMany
    {
        return $this->hasMany(XpEntry::class);
    }

    public function offerClaims(): HasMany
    {
        return $this->hasMany(OfferClaim::class);
    }

    public function creatorProfile(): HasOne
    {
        return $this->hasOne(CreatorProfile::class);
    }

    public function orders(): HasMany
    {
        return $this->hasMany(Order::class);
    }
}
