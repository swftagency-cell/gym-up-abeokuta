<?php

namespace App\Http\Controllers\Api;

use Illuminate\Http\Request;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Str;
use Illuminate\Validation\Rule;

trait TrainingProgrammes
{
    private const MOVEMENTS = ['Dumbbell row', 'Bench press', 'Shoulder press', 'Lat pulldown', 'Biceps curl', 'Triceps extension', 'Push-up', 'Reverse fly', 'Goblet squat', 'Reverse lunge', 'Hip thrust', 'Romanian deadlift', 'Calf raise', 'Step-up', 'Warm-up walk', 'Easy jog', 'Brisk walk', 'Steady run', 'Cool-down walk', 'Chair squat', 'Wall push-up', 'Glute bridge', 'Bird dog', 'Standing calf raise', 'Shoulder rolls', 'Cat-cow', 'Seated rotations', 'Hip circles', 'Ankle circles'];

    private function programmes($user, $owner,$refs=[]): array
    {
        $joins = $user ? DB::table('programme_members')->where('user_id', $user->id)->get()->keyBy('programme_id') : collect();
        $ids = DB::table('training_programmes')->whereNotNull('published')->latest('updated_at')->limit(60)->pluck('id');
        $blocked=$this->excludedMembers($owner);
        $ids=$ids->merge(collect($refs)->map(fn($ref)=>explode(':',$ref)[0]));
        $rows = DB::table('training_programmes')->whereNotIn('owner',$blocked)->whereIn('id', $ids->merge($joins->keys()))
            ->when($owner, fn ($q) => $q->orWhere('owner', $owner))->latest('updated_at')->get();
        $stats = $owner ? DB::table('programme_members')->whereIn('programme_id', $rows->where('owner', $owner)->pluck('id'))
            ->selectRaw("programme_id, count(snapshot) as total, sum(case when status='saved' then 1 else 0 end) as saves, sum(case when status='active' then 1 else 0 end) as active, sum(case when status='finished' then 1 else 0 end) as finished, sum(case when status='paused' then 1 else 0 end) as paused, sum(completed) as sessions, count(rating) as ratings, avg(rating) as rating")
            ->groupBy('programme_id')->get()->keyBy('programme_id') : collect();
        return $rows->map(function ($p) use ($owner, $stats, $joins) {
            $j = $joins->get($p->id);
            $item = ['id'=>$p->id, 'owner'=>$p->owner, 'version'=>$p->version,
                'live'=>json_decode($p->published ?? 'null')];
            if ($owner === $p->owner) {
                $item += ['draft'=>json_decode($p->draft ?? 'null'), 'revision'=>$p->revision, 'stats'=>$stats->get($p->id)];
            }
            if ($j) {
                $item['mine'] = ['status'=>$j->status, 'version'=>$j->version, 'plan'=>json_decode($j->snapshot ?? 'null'),
                    'done'=>$j->completed, 'date'=>$j->next_date, 'rating'=>$j->rating];
            }
            return $item;
        })->all();
    }

    private function changeProgramme(Request $request, $user, $member)
    {
        $v = $request->validate([
            'intent'=>'required|in:draft,publish,withdraw,save,unsave,join,pause,resume,schedule,rate',
            'id'=>'nullable|ulid', 'revision'=>'nullable|integer|min:0',
            'date'=>'required_if:intent,schedule|date_format:Y-m-d', 'rating'=>'required_if:intent,rate|integer|between:1,5',
        ]);
        return DB::transaction(function () use ($v, $request, $user, $member) {
            $action = $v['intent'];
            $id = $v['id'] ?? null;
            $row = $id ? DB::table('training_programmes')->where('id', $id)->lockForUpdate()->first() : null;
            if ($row && $this->excludedMembers($member?->id)->contains($row->owner)) abort(404);
            if ($id && !$row) abort(404, 'Programme unavailable.');
            if (in_array($action, ['draft','publish','withdraw'], true)) {
                if (!$member || ($row && $member->id !== $row->owner)) abort(403, 'A creator profile is required.');
                if ($row && $row->revision !== ($v['revision'] ?? null)) abort(409, 'This programme changed. Reopen it before editing.');
                $data = ['updated_at'=>now(), 'revision'=>($row->revision ?? 0)+1];
                if ($action === 'withdraw') {
                    if (!$row?->published) abort(409);
                    $data += ['draft'=>$row->draft ?? $row->published, 'published'=>null];
                } else {
                    $plan = $this->validateProgramme($request, $user, $row);
                    if ($action === 'publish') {
                        $data += ['draft'=>null, 'published'=>json_encode($plan), 'version'=>($row->version ?? 0)+1];
                    } else {
                        $data['draft'] = json_encode($plan);
                    }
                }
                if ($row) {
                    DB::table('training_programmes')->where('id', $id)->update($data);
                } else {
                    $id = strtolower((string) Str::ulid());
                    DB::table('training_programmes')->insert($data+['id'=>$id, 'owner'=>$member->id]);
                }
            } else {
                if (!$row) abort(404);
                $keys = ['user_id'=>$user->id, 'programme_id'=>$id];
                $query = DB::table('programme_members')->where($keys);
                $join = (clone $query)->lockForUpdate()->first();
                if ($action === 'unsave') {
                    $query->where('status','saved')->delete();
                } elseif ($action === 'join' || $action === 'save') {
                    if (!$row->published || $join?->snapshot) abort(409, 'Reopen the current programme.');
                    $joinNow = $action === 'join';
                    DB::table('programme_members')->updateOrInsert($keys, [
                        'status'=>$joinNow?'active':'saved', 'version'=>$row->version,
                        'snapshot'=>$joinNow?$row->published:null,
                    ]);
                } elseif ($action === 'rate' && $join?->status === 'finished') {
                    $query->update(['rating'=>$v['rating']]);
                } elseif (in_array($join?->status, ['active','paused'], true)) {
                    $query->update($action === 'schedule' ? ['next_date'=>$v['date']] : ['status'=>$action === 'pause'?'paused':'active']);
                } else abort(409, 'Check your enrolment and try again.');
            }
            return response()->json(['id'=>$id]);
        });
    }

    private function validateProgramme($request, $user, $row): array
    {
        $data = $request->validate([
            'plan'=>'required|array:title,summary,level,cover,photo,days',
            'plan.title'=>'required|string|max:52', 'plan.summary'=>'nullable|string|max:360',
            'plan.level'=>'required|in:Beginner,Intermediate,Advanced',
            'plan.cover'=>'required|in:upper,lower,warm,run,flex',
            'plan.photo'=>'nullable|string|max:40',
            'image'=>'nullable|string|max:180000',
            'plan.days'=>'required|array|list|max:48',
            'plan.days.*'=>'array:week,title,mins,moves,recovery',
            'plan.days.*.recovery'=>'nullable|integer|between:0,6',
            'plan.days.*.week'=>'required|integer|between:1,12',
            'plan.days.*.title'=>'required|string|max:44',
            'plan.days.*.mins'=>'required|integer|between:1,240',
            'plan.days.*.moves'=>'required|array|list|max:8',
            'plan.days.*.moves.*'=>'array:name,sets,amount,kg,rest,cue,alternative',
            'plan.days.*.moves.*.alternative'=>['nullable',Rule::in(self::MOVEMENTS)],
            'plan.days.*.moves.*.name'=>['required',Rule::in(self::MOVEMENTS)],
            'plan.days.*.moves.*.sets'=>'required|integer|between:1,12',
            'plan.days.*.moves.*.amount'=>'required|integer|between:1,3600',
            'plan.days.*.moves.*.kg'=>'nullable|numeric|between:0,1500',
            'plan.days.*.moves.*.rest'=>'required|integer|between:0,600',
            'plan.days.*.moves.*.cue'=>'nullable|string|max:140',
        ]);
        $plan = $data['plan'];
        $week = 0;
        foreach ($plan['days'] as $day) {
            if ($day['week'] < $week || $day['week'] > $week+1) abort(422, 'Keep weeks in order.');
            $week = $day['week'];
        }
        $existing = json_decode($row?->draft ?? $row?->published ?? 'null');
        if (($plan['photo'] ?? null) !== ($existing->photo ?? null)) unset($plan['photo']);
        if ($image = $data['image'] ?? null) {
            $plan['photo'] = $this->programmeCover($user,$image);
        }
        return $plan;
    }

    private function programmeCover($user,$image) {
        $bytes = base64_decode(explode(',', $image, 2)[1] ?? '', true);
        $details = $bytes ? @getimagesizefromstring($bytes) : false;
        if (!$details || !in_array($details['mime'], ['image/webp','image/jpeg'], true)
            || !str_starts_with($image, 'data:'.$details['mime'].';base64,') || max($details[0],$details[1])>1000) abort(422, 'Invalid cover.');
        return $this->storePictureIfPresent($user->id, $image);
    }
}
