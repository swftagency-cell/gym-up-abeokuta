<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    public function up(): void
    {
        Schema::table('meal_logs', function (Blueprint $table) {
            $table->string('client_idempotency_key', 120)->nullable();
            $table->unique(['user_id', 'client_idempotency_key']);
        });
        Schema::table('users', fn (Blueprint $table) => $table->unsignedInteger('session_version')->default(0));
    }

    public function down(): void
    {
        Schema::table('meal_logs', function (Blueprint $table) {
            $table->dropUnique(['user_id', 'client_idempotency_key']);
            $table->dropColumn('client_idempotency_key');
        });
        Schema::table('users', fn (Blueprint $table) => $table->dropColumn('session_version'));
    }
};
