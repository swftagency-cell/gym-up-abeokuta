<?php

namespace App\Http\Controllers\Api;

use App\Http\Controllers\Controller;
use App\Models\Challenge;
use App\Models\ChallengeEnrollment;
use App\Models\FoodItem;
use App\Models\Gym;
use App\Models\HubComment;
use App\Models\HubItem;
use App\Models\HubLink;
use App\Models\HubMember;
use App\Models\HubMessage;
use App\Models\HubOrder;
use App\Models\HubPicture;
use App\Models\HubPost;
use App\Models\ModerationReport;
use App\Models\User;
use App\Models\VisitRequest;
use App\Support\Audit;
use App\Support\Lagos;
use Illuminate\Validation\ValidationException;
use App\Support\CurrentUser;
use App\Support\MemberProgress;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Http\Response;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Str;
use Illuminate\Validation\Rule;

/**
 * Full PHP / Laravel 12 backend implementation of the ChatGPT UI's
 * `/api/feed`, `/api/update`, and `/api/picture/{id}` endpoints, plus
 * cross-device workout/meal/goal state sync, real gym visit bookings,
 * multiplayer 4-week consistency challenge stats, and Admin/Gym Desk moderation.
 */
class ChatGptHubController extends Controller
{
    use StudioDesk, TrainingRooms, CreatorCircles, TrainingProgrammes, GymBranches, DiscoveryTools, CommunityAccess;

    public function feed(Request $request): JsonResponse
    {
        $user = CurrentUser::resolveExplicit($request);
        $signed = $user !== null;
        $myMember = $signed ? HubMember::where('user_id', $user->id)->first() : null;
        $meId = $myMember?->id;

        // Return counts, not the full graph of every member's interactions.
        $follows = HubLink::where('kind', 'follow');
        $followers = (clone $follows)->selectRaw('target, count(*) as total')->groupBy('target')->pluck('total', 'target');
        $following = (clone $follows)->selectRaw('owner, count(*) as total')->groupBy('owner')->pluck('total', 'owner');
        $privateMembers = $this->excludedMembers($meId);
        $blocked = $meId ? HubMember::whereIn('id', HubLink::where(['kind'=>'block','owner'=>$meId])->select('target'))->get(['id','name']) : [];
        $ranks = $this->sharedRanks($privateMembers);
        $members = HubMember::whereNotIn('id',$privateMembers)->orderBy('created_at')->get()->map(fn (HubMember $m) => [
            'id' => $m->id,
            'name' => $m->name,
            'role' => $m->role,
            'bio' => $m->bio ?? '',
            'specialty' => $m->specialty,
            'rank' => $ranks[$m->id] ?? null,
            'followers' => (int) ($followers[$m->id] ?? 0),
            'following' => (int) ($following[$m->id] ?? 0),
            'pic' => $m->pic,
            'photo' => $m->photo,
        ])->values()->all();

        $visible = HubPost::whereNotIn('owner',$privateMembers)->where('is_hidden', false)->orderByDesc('created_at')->orderByDesc('id');
        $rows = (clone $visible)->limit(80)->get();
        if ($meId) {
            // Keep quieter accounts visible even after the main feed fills up.
            $targets = (clone $follows)->where('owner', $meId)->pluck('target')->push($meId);
            $rows = $rows->merge((clone $visible)->whereIn('owner', $targets)->limit(80)->get());
        }
        $rows = $rows->merge((clone $visible)->whereNotNull('progress')->limit(40)->get())->sortByDesc('created_at');
        if ($meId) {
            $bookmarks = HubLink::where('owner',$meId)->where('kind','bookmark')->select('target');
            $rows = $rows->merge((clone $visible)->whereIn('id',$bookmarks)->get());
        }
        $sharedId=$request->query('post');
        if (is_string($sharedId) && preg_match('/^[a-zA-Z0-9_-]{1,40}$/D',$sharedId)) {
            $rows=$rows->merge((clone $visible)->where('id',$sharedId)->get());
        }
        $rows=$rows->sortByDesc('created_at');
        $audiences=HubLink::where('kind','audience')->whereIn('owner',$rows->modelKeys())->pluck('target','owner');
        $hearts = HubLink::where('kind', 'heart')->whereIn('target', $rows->modelKeys())
            ->selectRaw('target, count(*) as total')->groupBy('target')->pluck('total', 'target');
        $readable=$this->readableComments($meId,$privateMembers)->whereIn('post_id',$rows->modelKeys());
        $counts=(clone $readable)->selectRaw('post_id,count(*) as total')->groupBy('post_id')->pluck('total','post_id');
        $routines=HubLink::where('kind','routine')->whereIn('owner',$rows->modelKeys())->pluck('target','owner');
        $posts = $rows->map(fn (HubPost $p) => [
                'id' => $p->id,
                'owner' => $p->owner,
                'body' => $p->body,
                'progress' => $p->progress,
                'commentCount'=>(int)($counts[$p->id]??0),
                'routine'=>$routines[$p->id]??null,
                'audience' => $audiences[$p->id] ?? 'Everyone',
                'hearts' => (int) ($hearts[$p->id] ?? 0),
                'listing' => $p->listing,
                'pic' => $p->pic,
                'photo' => $p->photo,
                'created' => $p->created_at?->getTimestampMs() ?? (time() * 1000),
            ])->values()->all();

        $items = HubItem::when($user?->role !== 'OPERATOR', function ($query) use ($meId) {
            $query->where('status', 'Listed');
            if ($meId) {
                $query->orWhere('owner', $meId);
            }
        })->orderBy('created_at')
            ->get()
            ->map(function (HubItem $item) use ($meId, $user) {
                $isOwner = $meId && $item->owner === $meId;
                $isAdmin = $user && $user->role === 'OPERATOR';

                return [
                    'id' => $item->id,
                    'title' => $item->title,
                    'category' => $item->category,
                    'price' => $item->price,
                    'owner' => $item->owner,
                    'pic' => $item->pic,
                    'photo' => $item->photo,
                    'description' => $item->description,
                    'terms' => $item->terms,
                    // Protect private digital training plan content until purchased & Released!
                    'content' => ($isOwner || $isAdmin) ? $item->content : null,
                    'stock' => $item->stock,
                    'pickupArea' => $item->pickup_area,
                    'shipsNationwide' => (bool) $item->ships_nationwide,
                    'status' => $item->status,
                    'created' => $item->created_at?->getTimestampMs() ?? (time() * 1000),
                ];
            })->values()->all();

        // Only carry recent inbox events. Discussion pages are fetched on demand.
        $comments=[];
        if ($meId) {
            $mine=HubComment::where('owner',$meId)->select('id');
            $answers=HubLink::where('kind','parent')->whereIn('target',$mine)->select('owner');
            $events=(clone $readable)->where('owner','!=',$meId)->whereNotIn('post_id',HubLink::where(['owner'=>$meId,'kind'=>'hide'])->select('target'))->where(function($q)use($meId,$answers){
                $q->whereIn('post_id',HubPost::where('owner',$meId)->select('id'))->orWhereIn('id',$answers);
            })->orderByDesc('id')->limit(45)->get()->reverse();
            $comments=$this->commentCards($events,$meId,$privateMembers);
        }

        $links = $meId ? HubLink::whereIn('kind', ['follow', 'heart', 'mute', 'bookmark', 'clap','less'])
            ->where(fn ($q) => $q->where('owner', $meId)
                ->orWhere(fn ($f) => $f->where('kind', 'follow')->where('target', $meId)))
            ->get()
            ->map(fn (HubLink $l) => [
                'id' => $l->id,
                'owner' => $l->owner,
                'target' => $l->target,
                'kind' => $l->kind,
            ])->values()->all() : [];

        $hidden = $meId
            ? HubLink::where('owner', $meId)->where('kind', 'hide')->pluck('target')->values()->all()
            : [];

        $orders = [];
        $messages = [];
        if ($meId) {
            $orderRows = HubOrder::where('buyer', $meId)
                ->orWhere('seller', $meId)
                ->orderByDesc('created_at')
                ->get();

            $orderIds = $orderRows->pluck('id')->all();

            $orders = $orderRows->map(function (HubOrder $o) use ($meId) {
                $canReadPlan = ($o->seller === $meId) || ($o->buyer === $meId && $o->status === 'Released');

                return [
                    'id' => $o->id,
                    'listing' => $o->listing_id,
                    'buyer' => $o->buyer,
                    'seller' => $o->seller,
                    'category' => $o->category,
                    'price' => $o->price,
                    'qty' => $o->qty,
                    'title' => $o->title,
                    'terms' => $o->terms,
                    'content' => $canReadPlan ? $o->content : null,
                    'status' => $o->status,
                    'testPaid' => (bool) $o->test_paid_at,
                    'checkoutStarted' => (bool) $o->checkout_ref,
                    'paymentRef' => $o->payment_ref,
                    'created' => $o->created_at?->getTimestampMs() ?? (time() * 1000),
                ];
            })->values()->all();

            if (! empty($orderIds)) {
                $messages = HubMessage::whereIn('order_id', $orderIds)
                    ->orderBy('created_at')
                    ->get()
                    ->map(fn (HubMessage $m) => [
                        'id' => $m->id,
                        'order_id' => $m->order_id,
                        'owner' => $m->owner,
                        'body' => $m->body,
                        'created' => $m->created_at?->getTimestampMs() ?? (time() * 1000),
                    ])->values()->all();
            }
        }

        $managed = $this->managedBranches($user);
        $sortedGyms = Gym::with('plans')->where('is_verified', true)->orderBy('name')->orderBy('id')->get();
        $gyms = $sortedGyms->map(function (Gym $g, int $idx) {
            $active = $g->plans->where('is_active', true)->sortBy('price_kobo');
            $pass = $active->firstWhere('name','Directory pass') ?? $active->first(fn ($p) => $p->duration_days >= 28 && $p->duration_days <= 31) ?? $active->first();
            $eq = is_array($g->equipment) ? implode(', ', array_slice($g->equipment, 0, 3)) : $g->description;
            // Detect category tag matching UI filters: Strength | Classes | Cardio
            $hay = strtolower($g->name.' '.$g->description.' '.$eq);
            $type = str_contains($hay, 'class') || str_contains($hay, 'movement') || str_contains($hay, 'studio')
                ? 'Classes'
                : (str_contains($hay, 'cardio') || str_contains($hay, 'treadmill') && ! str_contains($hay, 'squat') ? 'Cardio' : 'Strength');

            return [
                'id' => $g->id,
                'slug' => $g->slug,
                'name' => $g->name,
                'area' => $g->area,
                'locality' => $g->locality,
                'address' => $g->address,
                'price' => $pass ? $pass->price_kobo / 100 : null,
                'passDays' => $pass?->duration_days,
                'equipment' => $g->equipment,
                'amenities' => $g->amenities,
                'type' => $type,
                'features' => $g->description,
                'hours' => $g->opening_hours,
                'manager' => $g->manager_name,
                'contact' => $g->manager_contact,
                'pic' => 'gym'.($idx % 3),
                'isClosed' => $g->is_closed,
            ];
        })->values()->all();

        // Reviewed Nigerian & everyday foods from PHP DB (per-100g normalized for scan.js + serving grams)
        $extraFoods = FoodItem::orderBy('name')->get()->map(function (FoodItem $f) {
            $g = max(1, $f->serving_grams);
            $factor = 100 / $g;

            return [
                'key' => 'db_'.$f->id,
                'name' => $f->name,
                'kcal100' => (int) round($f->calories_kcal * $factor),
                'p100' => round($f->protein_g * $factor, 1),
                'c100' => round($f->carbs_g * $factor, 1),
                'f100' => round($f->fat_g * $factor, 1),
                'grams' => $g,
                'servingLabel' => $f->serving_label, 'aliases'=>$f->local_aliases,
                'barcode' => $f->barcode,
                'category' => $f->category,
            ];
        })->values()->all();

        // Real 4-Week Consistency Challenge stats
        $challenge = Challenge::where('is_active', true)->first();
        $enrolledCount = $challenge ? ChallengeEnrollment::where('challenge_id', $challenge->id)->count() : 0;

        // User's server-saved state + visit bookings
        $savedState = null;
        $myVisits = [];
        $incomingVisits = [];
        $moderation = null;

        if ($user) {
            $savedState = MemberProgress::read($user);

            $myVisits = VisitRequest::with('gym:id,name,slug,area')
                ->where('user_id', $user->id)
                ->where('status', '!=', 'CANCELLED')
                ->orderByDesc('created_at')
                ->get()
                ->map(fn (VisitRequest $v) => [
                    'id' => $v->id,
                    'gymId' => $v->gym_id,
                    'gymSlug' => $v->gym?->slug,
                    'gymName' => $v->gym?->name,
                    'day' => $v->preferred_date,
                    'status' => $v->status,
                    'note' => $v->note,
                ])->values()->all();

            if ($managed->isNotEmpty()) {
                $vQuery = VisitRequest::with(['user:id,display_name,email', 'gym:id,name,area'])
                    ->orderByDesc('created_at')
                    ->limit(30);
                $vQuery->whereIn('gym_id',$managed)->whereNotIn('status',['CANCELLED','VISITED','DECLINED']);
                $incomingVisits = $vQuery->get()->map(fn (VisitRequest $v) => [
                    'id' => $v->id,
                    'gymId' => $v->gym_id,
                    'memberName' => $v->user?->display_name ?? 'Member',
                    'gymName' => $v->gym?->name ?? 'Gym',
                    'day' => $v->preferred_date,
                    'status' => $v->status,
                    'note' => $v->note,
                ])->values()->all();
            }

            if ($user->role === 'OPERATOR') {
                $moderation = [
                    'emailChecks'=>[
                        'Resend selected'=>config('mail.default')==='resend',
                        'Sending key present'=>filled(config('services.resend.key')),
                        'Sender address configured'=>(bool)filter_var(config('mail.from.address'), FILTER_VALIDATE_EMAIL),
                        'HTTPS reset links'=>str_starts_with(config('app.url'),'https://'),
                        'Recovery enabled'=>(bool)config('gymup.recovery'),
                    ],
                    'history'=>ModerationReport::whereIn('status',['RESOLVED','DISMISSED'])->latest('updated_at')->limit(20)->get(['target_type','status','updated_at']),
                    'reviewItems' => HubItem::where('status', 'Review')->get(['id', 'title', 'owner', 'price', 'category', 'terms'])->toArray(),
                    'reports' => ModerationReport::with('reporter:id,display_name')
                        ->where('status', 'OPEN')
                        ->orderByDesc('created_at')
                        ->get()
                        ->map(fn (ModerationReport $r) => [
                            'id' => $r->id,
                            'targetType' => $r->target_type,
                            'preview'=>match($r->target_type){
                                'ROOM'=>DB::table('room_notes')->where('id',$r->target_id)->value('body'),
                                'COMMENT'=>HubComment::find($r->target_id)?->body,
                                'POST'=>HubPost::find($r->target_id)?->body,
                                default=>HubItem::find($r->target_id)?->title,
                            },
                            'targetId' => $r->target_id,
                            'reason' => $r->reason,
                            'reporter' => $r->reporter?->display_name ?? 'Member',
                        ])->values()->all(),
                ];
            }
        }

        $showDemoRoster = (bool) config('gymup.show_demo_roster', false);
        $demoAccounts = $showDemoRoster
            ? User::whereIn('email', ['femi@gymup.ng', 'ada@gymup.ng', 'forge@gymup.ng', 'ops@gymup.ng'])
                ->get(['email', 'display_name', 'role'])
                ->map(fn (User $u) => [
                    'email' => $u->email,
                    'name' => $u->display_name,
                    'role' => $u->role,
                ])->values()->all()
            : [];

        return response()->json([
            'backend' => 'laravel-php',
            'branches' => $this->branchFeed($user,$managed),
            'creatorData'=>$this->creatorData($user,$meId,$privateMembers),
            'sessionUntil' => $signed ? $request->attributes->get('gymUntil') : null,
            'remembered' => $signed && $request->attributes->get('gymRemember'),
            'remindersEnabled'=>$signed && DB::table('reminder_devices')->where(['device'=>$request->attributes->get('gymDevice'),'user_id'=>$user->id])->exists(),
            'partners'=>$this->privateRooms($user,$meId,$privateMembers),
            'circles'=>$this->circleData($user,$meId,$privateMembers),
            'programmes' => $this->programmes($user, $meId,$routines->values()),
            'scope' => $signed ? 'user_'.$user->id : 'guest',
            'signed' => $signed,
            'profileHidden' => $signed && \App\Models\UserAppState::where('user_id',$user->id)->where('state_json->profileHidden',true)->exists(),
            'requiresCheckout' => config('gymup.require_test_checkout'),
            'testCheckout' => TestCheckoutController::enabled(),
            'recoveryAvailable' => config('gymup.recovery'),
            'showDemoRoster' => $showDemoRoster,
            'me' => $meId,
            'userName' => $user?->display_name,
            'userEmail' => $user?->email,
            'userRole' => $user?->role,
            'members' => $members, 'blocked'=>$blocked,
            'posts' => $posts,
            'items' => $items,
            'comments' => $comments,
            'orders' => $orders,
            'links' => $links,
            'showRank' => $meId && HubLink::where(['owner'=>$meId,'kind'=>'showRank'])->exists(),
            'messages' => $messages,
            'hidden' => $hidden,
            'gyms' => $gyms,
            'foods' => $extraFoods,
            'challengeStats' => [
                'id' => $challenge?->id,
                'enrolledCount' => $enrolledCount,
            ],
            'savedState' => $savedState,
            'myVisits' => $myVisits,
            'incomingVisits' => $incomingVisits,
            'moderation' => $moderation,
            'demoAccounts' => $demoAccounts,
        ]);
    }

    public function update(Request $request): JsonResponse
    {
        $user = CurrentUser::resolveExplicit($request);
        if (! $user) {
            return response()->json(['error' => 'Please sign in to save shared changes.'], 401);
        }

        $op = (string) $request->input('op', '');
        $myMember = HubMember::where('user_id', $user->id)->first();

        if ($op === 'desk') return $this->studioDesk($request, $user, $myMember);

        if ($op === 'control') {
            return app(MemberControl::class)->handle($request, $user, $myMember);
        }

        if ($op === 'workout_preferences') {
            $text = $request->validate(['request'=>'required|string|max:240'])['request'];
            $suggestion = \Illuminate\Support\Facades\RateLimiter::attempt(
                'week-suggest:'.$user->id, 8,
                fn () => app(\App\Services\TrainingAssistant::class)->interpret($text), 60
            ) ?: [];
            return response()->json(['preferences'=>$suggestion]);
        }

        if ($op === 'branch') {
            return $this->branchAction($request, $user, $myMember);
        }

        if ($op === 'room') return $this->roomAction($request,$user,$myMember?->id);
        if ($op === 'reminders') return app(\App\Services\ReminderService::class)->manage($request,$user);
        if ($op === 'circle') return $this->circleAction($request,$user,$myMember?->id);

        if ($op === 'programme') {
            return $this->changeProgramme($request, $user, $myMember);
        }

        // 1. Create or update public community profile
        if ($op === 'member') {
            $validated = $request->validate([
                'name' => ['required', 'string', 'min:2', 'max:42'],
                'role' => ['required', Rule::in(['Member', 'Coach', 'Gym owner', 'Creator'])],
                'bio' => ['nullable', 'string', 'max:200'],
                'specialty' => ['nullable', Rule::in(['Strength', 'Bodybuilding', 'Running', 'Mobility', 'Nutrition', 'Calisthenics', 'General fitness'])],
                'image' => ['nullable', 'string'],
            ]);

            $photoId = $this->storePictureIfPresent($user->id, $validated['image'] ?? null) ?? $myMember?->photo;
            $memberId = $myMember?->id ?? strtolower((string) Str::ulid());

            $member = HubMember::updateOrCreate(
                ['user_id' => $user->id],
                [
                    'id' => $memberId,
                    'name' => trim($validated['name']),
                    'specialty' => $request->exists('specialty') ? ($validated['specialty'] ?? null) : $myMember?->specialty,
                    'role' => $validated['role'],
                    'bio' => trim((string) ($validated['bio'] ?? '')),
                    'photo' => $photoId,
                ]
            );

            $user->update(['display_name' => $member->name]);

            return response()->json(['ok' => true, 'id' => $member->id]);
        }

        if ($op === 'sync_state') {
            return response()->json(['error' => 'Please refresh Gym Up to update the app.'], 409);
        }

        if ($op === 'preferences') {
            $stateData = $request->validate(['changes' => 'required|array'])['changes'];
            MemberProgress::patch($user, $stateData);

            // Keep 4-Week Consistency Challenge enrollment synced
            if (! empty($stateData['joined'])) {
                $challenge = Challenge::where('is_active', true)->first();
                if ($challenge) {
                    ChallengeEnrollment::firstOrCreate(
                        ['challenge_id' => $challenge->id, 'user_id' => $user->id],
                        ['weekly_goal_snapshot' => $user->weekly_session_goal, 'joined_at' => now()]
                    );
                }
            }

            return response()->json(['ok' => true, 'id' => $user->id]);
        }

        // 3. Real Gym Visit Booking
        if ($op === 'book_visit') {
            $validated = $request->validate([
                'gymId' => ['nullable', 'string'],
                'gymName' => ['nullable', 'string'],
                'day' => ['required', 'date_format:Y-m-d', 'after_or_equal:'.now('Africa/Lagos')->toDateString()],
                'note' => ['nullable', 'string', 'max:255'],
            ]);

            $gym = ! empty($validated['gymId'])
                ? Gym::find($validated['gymId'])
                : Gym::where('name', 'like', '%'.($validated['gymName'] ?? '').'%')->first();

            if (! $gym || ! $gym->is_verified || $gym->is_closed) {
                return response()->json(['error' => 'This gym is currently unavailable for visit bookings.'], 400);
            }

            $visit = VisitRequest::updateOrCreate(
                ['user_id' => $user->id, 'gym_id' => $gym->id],
                [
                    'preferred_date' => $validated['day'],
                    'note' => $validated['note'] ?? 'Booked via Gym Up Discover',
                    'status' => 'PENDING',
                ]
            );

            Audit::log($user->id, 'GYM_VISIT_BOOKED', 'GYM', $gym->id, ['date' => $validated['day']]);

            return response()->json(['ok' => true, 'id' => $visit->id, 'status' => $visit->status]);
        }

        if ($op === 'cancel_visit') {
            $gymId = (string) $request->input('gymId', '');
            VisitRequest::where('user_id', $user->id)
                ->when($gymId !== '', fn ($q) => $q->where('gym_id', $gymId))
                ->update(['status' => 'CANCELLED']);

            return response()->json(['ok' => true]);
        }

        // 4. Gym Owner / Admin Ops actions
        if ($op === 'confirm_visit') {
            if (! in_array($user->role, ['GYM_STAFF', 'OPERATOR'], true)) {
                return response()->json(['error' => 'Gym owner or operator permission required.'], 403);
            }
            $visit = VisitRequest::findOrFail((string) $request->input('id'));
            if ($user->role === 'GYM_STAFF' && (! $user->staff_gym_id || $user->staff_gym_id !== $visit->gym_id)) {
                return response()->json(['error' => 'Visit not found for your gym.'], 404);
            }
            $status = in_array($request->input('status'), ['CONFIRMED', 'VISITED', 'CANCELLED'], true)
                ? $request->input('status')
                : 'CONFIRMED';
            $visit->update(['status' => $status]);
            Audit::log($user->id, 'STAFF_CONFIRMED_VISIT', 'VISIT_REQUEST', $visit->id, ['status' => $status]);

            return response()->json(['ok' => true, 'id' => $visit->id]);
        }

        if ($op === 'moderate_item') {
            if ($user->role !== 'OPERATOR') {
                return response()->json(['error' => 'Operator permission required.'], 403);
            }
            $item = HubItem::findOrFail((string) $request->input('id'));
            $nextStatus = in_array($request->input('status'), ['Listed', 'Review', 'Archived'], true)
                ? $request->input('status')
                : 'Listed';
            $item->update(['status' => $nextStatus]);
            Audit::log($user->id, 'OPS_MODERATED_LISTING', 'HUB_ITEM', $item->id, ['status' => $nextStatus]);

            return response()->json(['ok' => true, 'id' => $item->id]);
        }

        if ($op === 'resolve_report') {
            if ($user->role !== 'OPERATOR') {
                return response()->json(['error' => 'Operator permission required.'], 403);
            }
            $report = ModerationReport::findOrFail((string) $request->input('id'));
            abort_unless($report->status==='OPEN',409,'Already reviewed.');
            $hide = (bool) $request->input('hide', false);
            $report->update([
                'status' => $hide ? 'RESOLVED' : 'DISMISSED',
                'resolution_note' => $hide ? 'Hidden by operator' : 'Reviewed and kept',
            ]);
            if ($hide && $report->target_type==='ROOM') {
                DB::table('room_notes')->where('id',$report->target_id)->update(['hidden'=>1]);
            } elseif ($hide && $report->target_type!=='COMMENT') {
                HubPost::where('id', $report->target_id)->update(['is_hidden' => true]);
                HubItem::where('id', $report->target_id)->update(['status' => 'Archived']);
            }

            return response()->json(['ok' => true, 'id' => $report->id]);
        }

        // Remaining shared community/shop actions require a public community profile (`HubMember`)
        if (! $myMember) {
            return response()->json(['error' => 'Create your community profile first.'], 422);
        }

        if ($op==='boundary') return $this->boundaries($request,$myMember->id);
        if ($op === 'post') {
            $validated = $request->validate([
                'routine'=>['nullable','string','max:40','regex:/^[a-zA-Z0-9]{26}:[0-9]{1,7}:[0-9]{1,3}$/D'],
                'audience' => ['sometimes',Rule::in(self::AUDIENCES)],
                'body' => ['required', 'string', 'min:1', 'max:1000'],
                'listing' => ['nullable', 'string', 'max:40'],
                'workoutId' => ['sometimes', 'string', 'max:40', 'required_with:progressPreview'],
                'progressPreview' => ['required_with:workoutId', 'array:title,minutes,category'],
                'weekPreview' => ['sometimes', 'array:sessions,minutes', 'missing_with:workoutId'],
                'image' => ['nullable', 'string'],
            ]);

            if (! empty($validated['listing']) && ! HubItem::whereKey($validated['listing'])
                ->where('owner', $myMember->id)->where('status', 'Listed')->exists()) {
                throw ValidationException::withMessages(['listing' => 'Select your own active listing.']);
            }
            $routine=$this->routineRef($validated,$myMember->id);
            $progress = $this->progressSnapshot($user, $validated);
            $photoId = $this->storePictureIfPresent($user->id, $validated['image'] ?? null);
            $post = HubPost::create([
                'progress' => $progress,
                'id' => strtolower((string) Str::ulid()),
                'owner' => $myMember->id,
                'body' => trim($validated['body']),
                'listing' => ! empty($validated['listing']) ? $validated['listing'] : null,
                'photo' => $photoId,
            ]);

            if ($routine) HubLink::create(['kind'=>'routine','owner'=>$post->id,'target'=>$routine]);
            if (($validated['audience']??'Everyone')!=='Everyone') {
                HubLink::create(['kind'=>'audience','owner'=>$post->id,'target'=>$validated['audience']]);
            }
            return response()->json(['ok' => true, 'id' => $post->id]);
        }

        if ($op === 'delete') {
            $post = HubPost::findOrFail((string) $request->input('id'));
            if ($post->owner !== $myMember->id && $user->role !== 'OPERATOR') {
                return response()->json(['error' => 'You can only delete your own posts.'], 403);
            }
            DB::transaction(function () use ($post) {
                self::clearDiscussion(HubComment::where('post_id',$post->id)->pluck('id'));
                HubLink::where('owner',$post->id)->whereIn('kind',['audience','routine'])->delete();
                HubComment::where('post_id', $post->id)->delete();
                HubLink::whereIn('kind',['heart','bookmark','hide','less'])->where('target', $post->id)->delete();
                $post->delete();
            });

            return response()->json(['ok' => true, 'id' => $post->id]);
        }

        if ($op === 'reply') {
            $validated = $request->validate([
                'id' => ['required', 'string'],
                'parent' => ['nullable','string','max:40'],
                'body' => ['required', 'string', 'min:1', 'max:400'],
            ]);

            $comment = $this->addComment($validated,$myMember);

            return response()->json(['ok' => true, 'id' => $comment->id]);
        }

        if ($op === 'unreply') {
            $comment = HubComment::findOrFail((string) $request->input('id'));
            if ($comment->owner !== $myMember->id && $user->role !== 'OPERATOR') {
                return response()->json(['error' => 'Cannot delete another member’s comment.'], 403);
            }
            DB::transaction(function () use ($comment) {
                self::clearDiscussion([$comment->id]);
                $comment->delete();
            });

            return response()->json(['ok' => true]);
        }

        if ($op === 'flag') {
            $targetId = (string) $request->input('id', '');
            $reason=$request->validate(['reason'=>'required|string|max:160'])['reason'];
            $comment=HubComment::find($targetId);
            if($comment){
                $this->visiblePost($comment->post_id,$myMember->id);
                $this->assertVisibleMember($comment->owner,$myMember->id);
            }else{
                abort_unless(HubPost::find($targetId)||HubItem::find($targetId),404);
            }

            HubLink::firstOrCreate([
                'owner' => $myMember->id,
                'target' => $targetId,
                'kind' => 'hide',
            ]);

            $report = ModerationReport::create([
                'reporter_id' => $user->id,
                'target_type' => $comment?'COMMENT':(HubPost::where('id', $targetId)->exists() ? 'POST' : 'PROGRAM'),
                'target_id' => substr($targetId, 0, 26),
                'reason' => $reason,
                'severity' => $reason === 'Abuse' ? 'CRITICAL' : 'ROUTINE',
                'status' => 'OPEN',
            ]);

            return response()->json(['ok' => true, 'id' => $report->id]);
        }

        if ($op === 'link') {
            $validated = $request->validate([
                'id' => ['required', 'string'],
                'kind' => ['required', Rule::in(['follow', 'heart', 'mute', 'bookmark', 'clap', 'showRank','less'])],
                'on' => ['required', 'boolean'],
            ]);

            if ($validated['kind']==='showRank') abort_unless($validated['id']===$myMember->id,403);
            if ($validated['on']) {
                if (in_array($validated['kind'],['heart','bookmark','less'],true)) {
                    $this->visiblePost($validated['id'],$myMember->id);
                } elseif ($validated['kind']==='clap') {
                    $comment=$this->readableComments($myMember->id,$this->excludedMembers($myMember->id))->findOrFail($validated['id']);
                    $this->visiblePost($comment->post_id,$myMember->id);
                    $this->assertVisibleMember($comment->owner,$myMember->id);
                } elseif ($validated['kind']!=='showRank') {
                    if ($validated['kind']==='follow') $this->assertVisibleMember($validated['id'],$myMember->id);
                    $target = HubMember::findOrFail($validated['id']);
                    if ($target->is($myMember)) {
                        throw ValidationException::withMessages(['id' => 'Choose another member.']);
                    }
                }
                HubLink::firstOrCreate([
                    'owner' => $myMember->id,
                    'target' => $validated['id'],
                    'kind' => $validated['kind'],
                ]);
            } else {
                HubLink::where([
                    'owner' => $myMember->id,
                    'target' => $validated['id'],
                    'kind' => $validated['kind'],
                ])->delete();
            }

            return response()->json(['ok' => true, 'id' => $validated['id']]);
        }

        if ($op === 'item') {
            $validated = $request->validate([
                'id' => ['nullable', 'string'],
                'category' => ['required', Rule::in(['Plans', 'Equipment', 'Accessories', 'Apparel', 'Supplements'])],
                'title' => ['required', 'string', 'min:3', 'max:60'],
                'price' => ['required', 'numeric', 'min:1', 'max:100000000'],
                'stock' => ['nullable', 'integer', 'min:0', 'max:9999'],
                'expectedStock' => ['nullable','integer','between:0,9999'],
                'pickupArea' => ['nullable', 'string', 'max:120'],
                'shipsNationwide' => ['sometimes', 'boolean'],
                'description' => ['required', 'string', 'min:12', 'max:900'],
                'terms' => ['required', 'string', 'min:5', 'max:400'],
                'content' => ['nullable', 'string', 'max:10000'],
                'image' => ['nullable', 'string'],
            ]);

            return DB::transaction(function () use ($request,$validated,$myMember,$user) {
                $existing = ! empty($validated['id']) ? HubItem::lockForUpdate()->findOrFail($validated['id']) : null;
                if ($existing && $existing->owner !== $myMember->id) {
                    return response()->json(['error' => 'Cannot edit another seller’s listing.'], 403);
                }

                if ($existing && $existing->stock !== null) {
                    // Older clients may still edit a title without sending an inventory snapshot.
                    $expected = $validated['expectedStock'] ?? $validated['stock'] ?? $existing->stock;
                    abort_if($existing->stock !== (int)$expected,409,'Stock changed. Refresh this listing before editing.');
                }
                $photoId = $this->storePictureIfPresent($user->id, $validated['image'] ?? null) ?? $existing?->photo;
                $isPlan = $validated['category'] === 'Plans';
                // Blueprint p.11 (NAFDAC): Supplements automatically held in Review!
                $status = $validated['category'] === 'Supplements' ? 'Review' : ($existing?->status === 'Archived' ? 'Archived' : 'Listed');

                $item = HubItem::updateOrCreate(
                    ['id' => $existing?->id ?? strtolower((string) Str::ulid())],
                    [
                        'owner' => $myMember->id,
                        'category' => $validated['category'],
                        'title' => trim($validated['title']),
                        'price' => (int) round((float) $validated['price']),
                        'pickup_area' => $isPlan ? null : ($request->exists('pickupArea') ? ($validated['pickupArea'] ?? null) : $existing?->pickup_area),
                        'ships_nationwide' => !$isPlan && ($validated['shipsNationwide'] ?? $existing?->ships_nationwide ?? false),
                        'stock' => $isPlan ? null : (int) ($validated['stock'] ?? $existing?->stock ?? 1),
                        'description' => trim($validated['description']),
                        'terms' => trim($validated['terms']),
                        'content' => $isPlan ? trim((string) ($validated['content'] ?? '')) : null,
                        'photo' => $photoId,
                        'pic' => $existing?->pic,
                        'status' => $status,
                    ]
                );

                return response()->json(['ok' => true, 'id' => $item->id]);
            });
        }

        if ($op === 'archive') {
            $item = HubItem::findOrFail((string) $request->input('id'));
            if ($item->owner !== $myMember->id) {
                return response()->json(['error' => 'Forbidden'], 403);
            }
            if ($item->status !== 'Review') {
                $item->update(['status' => $item->status === 'Listed' ? 'Archived' : 'Listed']);
            }

            return response()->json(['ok' => true, 'id' => $item->id]);
        }

        if ($op === 'request') {
            $validated = $request->validate([
                'id' => ['required', 'string'],
                'qty' => ['nullable', 'integer', 'min:1', 'max:99'],
            ]);

            $qty = (int) ($validated['qty'] ?? 1);

            $order = DB::transaction(function () use ($validated, $qty, $myMember, $user) {
                $listing = HubItem::lockForUpdate()->findOrFail($validated['id']);
                if (config('gymup.require_test_checkout') && ! TestCheckoutController::enabled()) {
                    abort(503, 'Test checkout is not connected yet.');
                }
                if ($listing->status !== 'Listed') {
                    abort(400, 'This listing is not currently available for ordering.');
                }
                if ($listing->owner === $myMember->id) {
                    abort(400, 'You cannot order your own listing.');
                }
                if ($listing->category !== 'Plans' && $listing->stock !== null && $listing->stock < $qty) {
                    abort(409, 'Not enough stock remaining for that quantity.');
                }

                if ($listing->category !== 'Plans' && $listing->stock !== null) {
                    $listing->decrement('stock', $qty);
                }

                $created = HubOrder::create([
                    'listing_id' => $listing->id,
                    'buyer' => $myMember->id,
                    'seller' => $listing->owner,
                    'category' => $listing->category,
                    'price' => $listing->price,
                    'qty' => $listing->category === 'Plans' ? 1 : $qty,
                    'title' => $listing->title,
                    'terms' => $listing->terms,
                    'content' => $listing->content,
                    'status' => 'Requested',
                    'payment_ref' => 'ORD-'.strtoupper(Str::random(8)),
                ]);

                Audit::log($user->id, 'MARKETPLACE_ORDER_REQUESTED', 'HUB_ORDER', $created->id, [
                    'listing' => $listing->id,
                    'totalNgn' => $created->price * $created->qty,
                ]);

                return $created;
            });

            return response()->json(['ok' => true, 'id' => $order->id], 201);
        }

        if ($op === 'status') {
            $validated = $request->validate([
                'id' => ['required', 'string'],
                'status' => ['required', Rule::in(['Accepted', 'Declined', 'Cancelled', 'Ready', 'Released', 'Collected'])],
            ]);

            return DB::transaction(function () use ($validated, $myMember, $user) {
                $order = HubOrder::lockForUpdate()->findOrFail($validated['id']);
                $isSeller = $order->seller === $myMember->id;
                $isBuyer = $order->buyer === $myMember->id;

                if (! $isSeller && ! $isBuyer) {
                    return response()->json(['error' => 'Forbidden'], 403);
                }

                $next = $validated['status'];
                // Enforce buyer vs seller transition permissions
                if (in_array($next, ['Accepted', 'Declined', 'Ready', 'Released'], true) && ! $isSeller) {
                    return response()->json(['error' => 'Only the seller can perform this status update.'], 403);
                }
                if ($next === 'Collected' && ! $isBuyer) {
                    return response()->json(['error' => 'Only the buyer can confirm collection.'], 403);
                }

                if (config('gymup.require_test_checkout') || TestCheckoutController::enabled() || $order->checkout_ref) {
                    if ($next === 'Released' || ($next === 'Ready' && ! $order->test_paid_at) || ($next === 'Cancelled' && $order->test_paid_at)) {
                        return response()->json(['error' => 'This action requires a matching test payment status.'], 409);
                    }
                }
                $allowed = match ($order->status) {
                    'Requested' => $isSeller ? ['Accepted', 'Declined'] : ['Cancelled'],
                    'Accepted' => $isSeller ? [$order->category === 'Plans' ? 'Released' : 'Ready', 'Cancelled'] : ['Cancelled'],
                    'Ready' => $isBuyer ? ['Collected'] : [],
                    default => [],
                };
                if (! in_array($next, $allowed, true)) {
                    return response()->json(['error' => 'Order changed. Refresh to see its current status.'], 409);
                }

                // Restore reserved stock on cancellation/decline of physical goods
                if (in_array($next, ['Cancelled', 'Declined'], true) && ! in_array($order->status, ['Cancelled', 'Declined'], true)) {
                    $listing = HubItem::find($order->listing_id);
                    if ($listing && $listing->category !== 'Plans' && $listing->stock !== null) {
                        $listing->increment('stock', $order->qty);
                    }
                }

                $order->update(['status' => $next]);
                Audit::log($user->id, 'ORDER_STATUS_UPDATED', 'HUB_ORDER', $order->id, ['status' => $next]);

                return response()->json(['ok' => true, 'id' => $order->id]);
            });
        }

        if ($op === 'message') {
            $validated = $request->validate([
                'id' => ['required', 'string'],
                'body' => ['required', 'string', 'min:1', 'max:500'],
            ]);

            $order = HubOrder::findOrFail($validated['id']);
            if ($order->buyer !== $myMember->id && $order->seller !== $myMember->id) {
                return response()->json(['error' => 'Private order thread.'], 403);
            }

            $msg = HubMessage::create([
                'order_id' => $order->id,
                'owner' => $myMember->id,
                'body' => trim($validated['body']),
            ]);

            return response()->json(['ok' => true, 'id' => $msg->id], 201);
        }

        return response()->json(['error' => "Unsupported operation: {$op}"], 400);
    }

    public function picture(string $id): Response|JsonResponse
    {
        $pic = HubPicture::find($id);
        if (! $pic) {
            return response()->json(['error' => 'Picture not found.'], 404);
        }

        if ($pic->user_id && \App\Models\UserAppState::where('user_id',$pic->user_id)->where('state_json->profileHidden',true)->exists()
            && !HubItem::where('photo',$id)->exists()
            && !DB::table('branch_settings')->where('photo',$id)->exists()
            && CurrentUser::resolveExplicit(request())?->id !== $pic->user_id) {
            return response()->json(['error'=>'Picture not found.'],404);
        }
        $bytes = base64_decode($pic->data_base64, true);
        if ($bytes === false) {
            return response()->json(['error' => 'Corrupt picture data.'], 500);
        }

        return response($bytes, 200, [
            'Content-Type' => $pic->mime_type,
            'Cache-Control' => 'private, no-store',
        ]);
    }

    // A post stores exactly the summary reviewed by its author. Never serialize
    // a workout model, its private ID, set log, notes or account identifiers here.
    private function progressSnapshot(User $user, array $input): ?array
    {
        $workouts = $user->workouts();
        if (isset($input['workoutId'])) {
            $row = $workouts->findOrFail($input['workoutId']);
            $summary = ['title' => $row->title, 'minutes' => $row->duration_min, 'category' => $row->category];
            if ($summary == $input['progressPreview']) {
                return ['kind' => 'workout'] + $summary;
            }
        } elseif (isset($input['weekPreview'])) {
            $today = Lagos::dayBounds();
            $recent = $workouts->whereBetween('performed_at', [$today['start']->subDays(6), $today['end']])
                ->get(['duration_min']);
            $summary = ['sessions' => $recent->count(), 'minutes' => (int) $recent->sum('duration_min')];
            if ($recent->isNotEmpty() && $summary == $input['weekPreview']) {
                return ['kind' => 'week'] + $summary;
            }
        } else {
            return null;
        }
        throw ValidationException::withMessages(['progress' => 'Your activity has changed. Refresh and review your progress before posting.']);
    }

    private function storePictureIfPresent(string $userId, ?string $dataUrl): ?string
    {
        if (! $dataUrl || ! str_starts_with($dataUrl, 'data:image/')) {
            return null;
        }

        if (! preg_match('/^data:(image\/[a-zA-Z0-9.+-]+);base64,(.+)$/', $dataUrl, $matches)) {
            return null;
        }

        $pic = HubPicture::create([
            'user_id' => $userId,
            'mime_type' => $matches[1],
            'data_base64' => $matches[2],
        ]);

        return $pic->id;
    }
}
