<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Support\Facades\DB;

return new class extends Migration
{
    public function up(): void
    {
        DB::unprepared(<<<'SQL'
CREATE TABLE listing_questions (
 id char(26) PRIMARY KEY,
 listing varchar(40) NOT NULL REFERENCES hub_items(id) ON DELETE CASCADE,
 buyer varchar(40) NOT NULL REFERENCES hub_members(id) ON DELETE CASCADE,
 seller varchar(40) NOT NULL REFERENCES hub_members(id) ON DELETE CASCADE,
 question varchar(400) NOT NULL,
 answer varchar(400),
 sent timestamp NOT NULL,
 answered timestamp,
 CHECK (buyer <> seller)
);
CREATE INDEX questions_seller ON listing_questions(seller, sent);
CREATE INDEX questions_buyer ON listing_questions(buyer, sent);
CREATE UNIQUE INDEX one_open_question ON listing_questions(buyer,listing) WHERE answer IS NULL;
CREATE TABLE beta_counters (
 day date NOT NULL,
 platform varchar(12) NOT NULL,
 metric varchar(24) NOT NULL,
 total integer NOT NULL DEFAULT 0,
 PRIMARY KEY(day,platform,metric)
);
SQL);
    }
    public function down(): void
    {
        DB::statement('DROP TABLE beta_counters');
        DB::statement('DROP TABLE listing_questions');
    }
};
