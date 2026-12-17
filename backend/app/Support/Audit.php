<?php

namespace App\Support;

use App\Models\AuditEvent;
use Throwable;

class Audit
{
    public static function log(?string $actorId, string $action, string $targetType, string $targetId, array $metadata = []): void
    {
        try {
            AuditEvent::create([
                'actor_id' => $actorId,
                'action' => $action,
                'target_type' => $targetType,
                'target_id' => $targetId,
                'metadata' => $metadata,
            ]);
        } catch (Throwable) {
            // Audit logging must never block the member-facing request.
        }
    }
}
