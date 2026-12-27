<?php

namespace App\Http\Controllers\Api;

use App\Http\Controllers\Controller;
use App\Models\AuditEvent;
use App\Models\CrewPost;
use App\Models\Gym;
use App\Models\MealLog;
use App\Models\ModerationReport;
use App\Models\Order;
use App\Models\User;
use App\Models\WorkoutSession;
use App\Support\Audit;
use App\Support\Camel;
use App\Support\CurrentUser;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Validation\Rule;

class OpsController extends Controller
{
    public function index(Request $request): JsonResponse
    {
        $user = CurrentUser::resolve($request);
        if (! $user || $user->role !== 'OPERATOR') {
            return response()->json(['error' => 'Operator role required.'], 403);
        }

        $reports = ModerationReport::with('reporter:id,display_name')
            ->orderByDesc('created_at')
            ->limit(30)
            ->get();

        $orders = Order::with([
            'user:id,display_name,email',
            'program:id,title',
            'gym:id,name',
        ])->orderByDesc('created_at')->limit(30)->get();

        $auditEvents = AuditEvent::with('actor:id,display_name,role')->where('action','<>','BETA_REPORT')
            ->orderByDesc('created_at')
            ->limit(40)
            ->get();

        return response()->json(Camel::keys([
            'feature_flags' => config('gymup.features'),
            'metrics' => [
                'total_users' => User::count(),
                'verified_gyms' => Gym::where('is_verified', true)->count(),
                'logged_workouts' => WorkoutSession::count(),
                'logged_meals' => MealLog::count(),
            ],
            'reports' => $reports->toArray(),
            'orders' => $orders->toArray(),
            'audit_events' => $auditEvents->toArray(),
        ]));
    }

    public function update(Request $request): JsonResponse
    {
        $user = CurrentUser::resolve($request);
        if (! $user || $user->role !== 'OPERATOR') {
            return response()->json(['error' => 'Operator role required.'], 403);
        }

        $action = (string) $request->input('action', '');

        if ($action === 'RESOLVE_REPORT') {
            $validated = $request->validate([
                'reportId' => ['required', 'string'],
                'status' => ['required', Rule::in(['TRIAGED', 'RESOLVED', 'DISMISSED'])],
                'resolutionNote' => ['required', 'string', 'max:400'],
                'hidePost' => ['nullable', 'boolean'],
            ]);

            $report = ModerationReport::findOrFail($validated['reportId']);
            $report->update([
                'status' => $validated['status'],
                'resolution_note' => $validated['resolutionNote'],
            ]);

            if (! empty($validated['hidePost']) && $report->target_type === 'POST') {
                CrewPost::where('id', $report->target_id)->update(['is_hidden' => true]);
            }

            Audit::log($user->id, 'OPS_REPORT_UPDATED', 'MODERATION_REPORT', $report->id, [
                'status' => $report->status,
            ]);

            return response()->json(Camel::keys(['ok' => true, 'report' => $report->toArray()]));
        }

        if ($action === 'UPDATE_ORDER_STATUS') {
            $validated = $request->validate([
                'orderId' => ['required', 'string'],
                'status' => ['required', Rule::in(['PAID', 'FAILED', 'REFUND_REQUESTED', 'REFUNDED'])],
            ]);

            $order = Order::findOrFail($validated['orderId']);
            $order->update(['status' => $validated['status']]);

            Audit::log($user->id, 'OPS_ORDER_RECONCILED', 'ORDER', $order->id, [
                'status' => $order->status,
            ]);

            return response()->json(Camel::keys(['ok' => true, 'order' => $order->toArray()]));
        }

        return response()->json(['error' => 'Invalid operator action.'], 400);
    }
}
