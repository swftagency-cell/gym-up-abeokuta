<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Support\Facades\DB;

return new class extends Migration
{
    public function up(): void
    {
        DB::unprepared(<<<'SQL'
CREATE TABLE training_programmes (
 id char(26) PRIMARY KEY,
 owner varchar(40) NOT NULL REFERENCES hub_members(id) ON DELETE CASCADE,
 draft text,
 published text,
 version integer NOT NULL DEFAULT 0,
 revision integer NOT NULL DEFAULT 0,
 updated_at timestamp NOT NULL
);
CREATE INDEX programme_owner ON training_programmes(owner);
CREATE TABLE programme_members (
 user_id char(26) NOT NULL REFERENCES users(id) ON DELETE CASCADE,
 programme_id char(26) NOT NULL REFERENCES training_programmes(id) ON DELETE CASCADE,
 snapshot text,
 version integer NOT NULL,
 completed integer NOT NULL DEFAULT 0,
 next_date date,
 status varchar(12) NOT NULL,
 rating integer,
 PRIMARY KEY(user_id, programme_id)
);
CREATE INDEX programme_members_plan ON programme_members(programme_id);
SQL);
    }

    public function down(): void
    {
        DB::statement('DROP TABLE programme_members');
        DB::statement('DROP TABLE training_programmes');
    }
};
