<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    public function up(): void
    {
        Schema::table('gyms', function (Blueprint $table) {
            $table->string('locality', 120)->nullable();
        });
        Schema::table('hub_items', function (Blueprint $table) {
            $table->string('pickup_area', 120)->nullable();
            $table->boolean('ships_nationwide')->default(false);
        });
    }

    public function down(): void
    {
        Schema::table('hub_items', fn (Blueprint $t) => $t->dropColumn(['pickup_area', 'ships_nationwide']));
        Schema::table('gyms', fn (Blueprint $t) => $t->dropColumn('locality'));
    }
};
