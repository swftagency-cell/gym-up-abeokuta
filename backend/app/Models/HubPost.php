<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Model;

class HubPost extends Model
{
    public $incrementing = false;

    protected $keyType = 'string';

    protected $guarded = [];

    protected function casts(): array
    {
        return [
            'is_hidden' => 'boolean',
            'progress' => 'array',
        ];
    }
}
