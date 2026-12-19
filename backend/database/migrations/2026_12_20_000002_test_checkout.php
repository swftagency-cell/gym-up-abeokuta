<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    public function up(): void
    {
        Schema::table('hub_orders', function (Blueprint $table) {
            $table->string('checkout_ref')->nullable()->unique();
            $table->string('checkout_url', 500)->nullable();
            $table->timestamp('test_paid_at')->nullable();
        });
    }

    public function down(): void
    {
        Schema::table('hub_orders', function (Blueprint $table) {
            $table->dropUnique(['checkout_ref']);
            $table->dropColumn(['checkout_ref', 'checkout_url', 'test_paid_at']);
        });
    }
};
