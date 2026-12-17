<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Model;

class HubItem extends Model
{
    public $incrementing = false;

    protected $keyType = 'string';

    protected $guarded = [];

    protected function casts(): array
    {
        return [
            'price' => 'integer',
            'stock' => 'integer',
        ];
    }
}
