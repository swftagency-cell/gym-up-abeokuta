<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Support\Facades\DB;

return new class extends Migration
{
    public function up(): void
    {
        DB::unprepared(<<<'SQL'
CREATE TABLE training_rooms (
 id char(26) PRIMARY KEY, owner varchar(40) NOT NULL REFERENCES hub_members(id) ON DELETE CASCADE,
 title varchar(55) NOT NULL, pair_key varchar(85) UNIQUE, goal integer NOT NULL CHECK(goal BETWEEN 1 AND 7),
 meeting varchar(16), created bigint NOT NULL
);
CREATE INDEX training_host ON training_rooms(owner);
CREATE TABLE room_members (
 room char(26) REFERENCES training_rooms(id) ON DELETE CASCADE, member varchar(40) REFERENCES hub_members(id) ON DELETE CASCADE,
 joined bigint, ranked integer NOT NULL DEFAULT 0, attending integer NOT NULL DEFAULT 0,
 PRIMARY KEY(room,member)
);
CREATE INDEX room_person ON room_members(member);
CREATE TABLE room_notes (
 id char(26) PRIMARY KEY, room char(26) NOT NULL REFERENCES training_rooms(id) ON DELETE CASCADE,
 sender varchar(40) NOT NULL REFERENCES hub_members(id) ON DELETE CASCADE,
 body varchar(600) NOT NULL, created bigint NOT NULL, hidden integer NOT NULL DEFAULT 0
);
CREATE INDEX room_recent ON room_notes(room,created);
CREATE TABLE branch_buddies (
 member varchar(40) REFERENCES hub_members(id) ON DELETE CASCADE, gym_id char(26) REFERENCES gyms(id) ON DELETE CASCADE,
 PRIMARY KEY(member,gym_id)
);
CREATE INDEX buddy_gym ON branch_buddies(gym_id);
CREATE TABLE reminder_identity (id integer PRIMARY KEY, credentials text NOT NULL);
CREATE TABLE reminder_devices (
 device varchar(255) PRIMARY KEY REFERENCES sessions(id) ON DELETE CASCADE,
 user_id char(26) NOT NULL REFERENCES users(id) ON DELETE CASCADE,
 fingerprint char(64) UNIQUE NOT NULL, subscription text NOT NULL, settings text NOT NULL,
 last_tick bigint NOT NULL, expires bigint NOT NULL
);
CREATE INDEX reminder_user ON reminder_devices(user_id);
SQL);
    }

    public function down(): void
    {
        foreach (['reminder_devices','reminder_identity','branch_buddies','room_notes','room_members','training_rooms'] as $table) {
            DB::statement("DROP TABLE $table");
        }
    }
};
