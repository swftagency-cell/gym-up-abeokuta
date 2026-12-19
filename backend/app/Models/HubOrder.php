<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Concerns\HasUlids;
use Illuminate\Database\Eloquent\Model;

class HubOrder extends Model
{
    use HasUlids;

    protected $hidden = ['checkout_url'];

    protected $guarded = [];

    protected function casts(): array
    {
        return [
            'price' => 'integer',
            'qty' => 'integer',
        ];
    }
}
