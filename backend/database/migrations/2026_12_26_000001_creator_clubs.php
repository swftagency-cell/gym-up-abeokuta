<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Support\Facades\DB;

return new class extends Migration
{
    public function up(): void
    {
        DB::unprepared(<<<'SQL'
CREATE TABLE creator_pages (
 owner varchar(40) PRIMARY KEY REFERENCES hub_members(id) ON DELETE CASCADE,
 cover varchar(40), credentials varchar(180), social varchar(30),
 featured char(26) REFERENCES training_programmes(id) ON DELETE SET NULL,
 status varchar(12) NOT NULL DEFAULT 'none'
);
CREATE TABLE creator_clips (
 id char(26) PRIMARY KEY,
 owner varchar(40) NOT NULL REFERENCES creator_pages(owner) ON DELETE CASCADE,
 exercise varchar(60) NOT NULL, video text NOT NULL,
 UNIQUE(owner,exercise)
);
CREATE TABLE creator_events (
 owner varchar(40) REFERENCES hub_members(id) ON DELETE CASCADE,
 visitor char(26) REFERENCES users(id) ON DELETE CASCADE,
 subject varchar(40), day date,
 PRIMARY KEY(owner, visitor, subject, day)
);
CREATE INDEX event_retention ON creator_events(visitor,day);
CREATE TABLE training_circles (
 id char(26) PRIMARY KEY,
 owner varchar(40) NOT NULL REFERENCES hub_members(id) ON DELETE CASCADE,
 title varchar(55) NOT NULL, goal integer NOT NULL,
 starts date NOT NULL, ends date NOT NULL,
 partner varchar(40) REFERENCES hub_members(id) ON DELETE CASCADE,
 gym_id char(26) REFERENCES gyms(id) ON DELETE CASCADE,
 programme char(26) REFERENCES training_programmes(id) ON DELETE SET NULL
);
CREATE INDEX circles_owner ON training_circles(owner);
CREATE INDEX circles_end ON training_circles(ends);
CREATE TABLE circle_entries (
 circle_id char(26) REFERENCES training_circles(id) ON DELETE CASCADE,
 member varchar(40) REFERENCES hub_members(id) ON DELETE CASCADE,
 joined date NOT NULL, ranked integer NOT NULL DEFAULT 0,
 PRIMARY KEY(circle_id,member)
);
CREATE INDEX entries_member ON circle_entries(member);
SQL);
    }

    public function down(): void
    {
        foreach (['circle_entries', 'training_circles', 'creator_events', 'creator_clips', 'creator_pages'] as $table) {
            DB::statement("DROP TABLE $table");
        }
    }
};
