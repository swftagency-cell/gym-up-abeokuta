<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

/**
 * Tables backing the ChatGPT UI's Community, Marketplace, Seller Studio,
 * Pictures, Order Messages, and Cross-Device Personal State Sync.
 */
return new class extends Migration
{
    public function up(): void
    {
        Schema::create('hub_pictures', function (Blueprint $table) {
            $table->ulid('id')->primary();
            $table->foreignUlid('user_id')->nullable()->constrained('users')->nullOnDelete();
            $table->string('mime_type', 60)->default('image/webp');
            $table->longText('data_base64');
            $table->timestamps();
        });

        Schema::create('hub_members', function (Blueprint $table) {
            $table->string('id', 40)->primary(); // e.g. 'ada', 'wale', 'forge', or ulid
            $table->foreignUlid('user_id')->nullable()->unique()->constrained('users')->cascadeOnDelete();
            $table->string('name', 80);
            $table->string('role', 40)->default('Member'); // Member | Coach | Gym owner | Creator
            $table->text('bio')->nullable();
            $table->string('pic', 40)->nullable();   // built-in static asset name e.g. 'ada'
            $table->string('photo', 40)->nullable(); // hub_pictures.id
            $table->timestamps();
        });

        Schema::create('hub_items', function (Blueprint $table) {
            $table->string('id', 40)->primary();
            $table->string('owner', 40)->index(); // hub_members.id
            $table->string('title', 120);
            $table->string('category', 40); // Plans | Equipment | Accessories | Apparel | Supplements
            $table->unsignedBigInteger('price'); // Whole NGN (matches UI `cash(n)`)
            $table->string('pic', 40)->nullable();
            $table->string('photo', 40)->nullable();
            $table->text('description');
            $table->text('terms');
            $table->longText('content')->nullable(); // Private training plan steps (only sent to owner or Released buyer)
            $table->unsignedInteger('stock')->nullable();
            $table->string('status', 30)->default('Listed'); // Listed | Review | Archived
            $table->timestamps();
        });

        Schema::create('hub_posts', function (Blueprint $table) {
            $table->string('id', 40)->primary();
            $table->string('owner', 40)->index(); // hub_members.id
            $table->text('body');
            $table->string('listing', 40)->nullable(); // hub_items.id
            $table->string('pic', 40)->nullable();
            $table->string('photo', 40)->nullable();
            $table->boolean('is_hidden')->default(false);
            $table->timestamps();
        });

        Schema::create('hub_comments', function (Blueprint $table) {
            $table->ulid('id')->primary();
            $table->string('post_id', 40)->index();
            $table->string('owner', 40);
            $table->text('body');
            $table->timestamps();
        });

        Schema::create('hub_links', function (Blueprint $table) {
            $table->ulid('id')->primary();
            $table->string('owner', 40)->index();  // hub_members.id
            $table->string('target', 40)->index(); // post_id or member_id or item_id
            $table->string('kind', 20);            // follow | heart | mute | hide
            $table->timestamps();
            $table->unique(['owner', 'target', 'kind']);
        });

        Schema::create('hub_orders', function (Blueprint $table) {
            $table->ulid('id')->primary();
            $table->string('listing_id', 40)->index();
            $table->string('buyer', 40)->index();
            $table->string('seller', 40)->index();
            $table->string('category', 40);
            $table->unsignedBigInteger('price'); // unit price snapshot in NGN
            $table->unsignedInteger('qty')->default(1);
            $table->string('title', 120);
            $table->text('terms');
            $table->longText('content')->nullable();
            $table->string('status', 30)->default('Requested'); // Requested | Accepted | Ready | Released | Collected | Cancelled | Declined
            $table->string('payment_ref', 60)->nullable();
            $table->timestamps();
        });

        Schema::create('hub_messages', function (Blueprint $table) {
            $table->ulid('id')->primary();
            $table->string('order_id', 40)->index();
            $table->string('owner', 40);
            $table->text('body');
            $table->timestamps();
        });

        Schema::create('user_app_states', function (Blueprint $table) {
            $table->ulid('id')->primary();
            $table->foreignUlid('user_id')->unique()->constrained('users')->cascadeOnDelete();
            $table->json('state_json');
            $table->timestamps();
        });
    }

    public function down(): void
    {
        foreach ([
            'user_app_states',
            'hub_messages',
            'hub_orders',
            'hub_links',
            'hub_comments',
            'hub_posts',
            'hub_items',
            'hub_members',
            'hub_pictures',
        ] as $t) {
            Schema::dropIfExists($t);
        }
    }
};
