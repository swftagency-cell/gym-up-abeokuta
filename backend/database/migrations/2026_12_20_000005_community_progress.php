<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    public function up(): void
    {
        Schema::table('hub_members', fn (Blueprint $table) => $table->string('specialty', 32)->nullable());
        Schema::table('hub_posts', fn (Blueprint $table) => $table->json('progress')->nullable());
    }

    public function down(): void
    {
        Schema::table('hub_members', fn (Blueprint $table) => $table->dropColumn('specialty'));
        Schema::table('hub_posts', fn (Blueprint $table) => $table->dropColumn('progress'));
    }
};
