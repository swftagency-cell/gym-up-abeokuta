<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Support\Facades\DB;

return new class extends Migration
{
    public function up(): void
    {
        DB::unprepared(<<<'SQL'
CREATE TABLE branch_claims (
 id char(26) PRIMARY KEY,
 user_id char(26) NOT NULL REFERENCES users(id) ON DELETE CASCADE,
 gym_id char(26) REFERENCES gyms(id) ON DELETE CASCADE,
 name varchar(100) NOT NULL, area varchar(120) NOT NULL, address varchar(210) NOT NULL,
 contact varchar(120) NOT NULL, evidence varchar(400) NOT NULL,
 status varchar(16) NOT NULL, updated_at timestamp NOT NULL
);
CREATE INDEX branch_claim_user ON branch_claims(user_id);
CREATE INDEX branch_claim_gym ON branch_claims(gym_id);
CREATE TABLE branch_settings (
 gym_id char(26) PRIMARY KEY REFERENCES gyms(id) ON DELETE CASCADE,
 photo char(26), trainers varchar(240), products varchar(240),
 challenge varchar(80), target integer DEFAULT 12,
 desk_code varchar(12), expires bigint
);
CREATE TABLE branch_members (
 user_id char(26) NOT NULL REFERENCES users(id) ON DELETE CASCADE,
 gym_id char(26) NOT NULL REFERENCES gyms(id) ON DELETE CASCADE,
 goal integer DEFAULT 12, joined integer NOT NULL DEFAULT 0, ranked integer NOT NULL DEFAULT 0,
 stars integer, review varchar(280), reviewed_at timestamp,
 PRIMARY KEY(user_id,gym_id)
);
CREATE INDEX branch_gym_members ON branch_members(gym_id);
CREATE TABLE branch_visits (
 user_id char(26) NOT NULL REFERENCES users(id) ON DELETE CASCADE,
 gym_id char(26) NOT NULL REFERENCES gyms(id) ON DELETE CASCADE,
 day date NOT NULL,
 PRIMARY KEY(user_id,gym_id,day)
);
CREATE INDEX branch_month ON branch_visits(gym_id,day);
CREATE TABLE branch_posts (
 id char(26) PRIMARY KEY, gym_id char(26) NOT NULL REFERENCES gyms(id) ON DELETE CASCADE,
 user_id char(26) NOT NULL REFERENCES users(id) ON DELETE CASCADE,
 announcement integer NOT NULL, body varchar(500) NOT NULL, created_at timestamp NOT NULL
);
CREATE INDEX branch_post_gym ON branch_posts(gym_id,created_at);
CREATE INDEX branch_post_author ON branch_posts(user_id);
SQL);
    }
    public function down(): void
    {
        foreach (['branch_posts','branch_visits','branch_members','branch_settings','branch_claims'] as $table) {
            DB::statement('DROP TABLE '.$table);
        }
    }
};
