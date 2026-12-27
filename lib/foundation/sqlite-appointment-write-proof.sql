-- Synthetic extension only. Apply after sqlite-proof.sql; delimit statements at -- statement-break.
-- No migration on a real or legacy database. Audit and idempotency are scoped to an actual committed event.
ALTER TABLE erp_operational_records ADD COLUMN revision INTEGER NOT NULL DEFAULT 0 CHECK(revision BETWEEN 0 AND 9007199254740991);
-- statement-break
CREATE TABLE erp_appointment_status_events (
  tenant_id TEXT NOT NULL, branch_id TEXT NOT NULL, actor_id TEXT NOT NULL,
  module_id TEXT NOT NULL DEFAULT 'patient-book' CHECK(module_id='patient-book'),
  resource TEXT NOT NULL DEFAULT 'appointments' CHECK(resource='appointments'),
  object_id TEXT NOT NULL, patient_id TEXT NOT NULL, idempotency_key TEXT NOT NULL,
  old_status TEXT NOT NULL, new_status TEXT NOT NULL, old_revision INTEGER NOT NULL CHECK(old_revision BETWEEN 0 AND 9007199254740990),
  new_revision INTEGER NOT NULL CHECK(new_revision=old_revision+1), occurred_at INTEGER NOT NULL CHECK(occurred_at>0),
  PRIMARY KEY(tenant_id,branch_id,actor_id,idempotency_key),
  UNIQUE(tenant_id,branch_id,module_id,resource,object_id,new_revision),
  FOREIGN KEY(tenant_id,branch_id,actor_id) REFERENCES erp_branch_members(tenant_id,branch_id,user_id),
  FOREIGN KEY(tenant_id,branch_id,patient_id) REFERENCES erp_branch_patients(tenant_id,branch_id,patient_id),
  FOREIGN KEY(tenant_id,branch_id,module_id,resource,object_id) REFERENCES erp_operational_records(tenant_id,branch_id,module_id,resource,object_id),
  CHECK(length(idempotency_key) BETWEEN 12 AND 128),
  CHECK((old_status='scheduled' AND new_status IN ('confirmed','cancelled')) OR (old_status='confirmed' AND new_status='cancelled'))
);
-- statement-break
-- Reject a direct event insert unless both grants, entitlement and exact stored patient/branch/version are still valid.
CREATE TRIGGER erp_appointment_event_guard BEFORE INSERT ON erp_appointment_status_events
BEGIN
 SELECT CASE WHEN NOT EXISTS (
  SELECT 1 FROM erp_memberships m
  JOIN erp_branch_members bm ON bm.tenant_id=m.tenant_id AND bm.user_id=m.user_id AND bm.branch_id=NEW.branch_id
  JOIN erp_entitlements e ON e.tenant_id=m.tenant_id AND e.branch_id=bm.branch_id AND e.module_id='patient-book' AND e.state IN ('trial','active','grace')
  JOIN erp_object_index o ON o.tenant_id=m.tenant_id AND o.branch_id=bm.branch_id AND o.module_id='patient-book' AND o.resource='appointments' AND o.object_id=NEW.object_id AND o.patient_id=NEW.patient_id
  JOIN erp_operational_records p ON p.tenant_id=o.tenant_id AND p.branch_id=o.branch_id AND p.module_id=o.module_id AND p.resource=o.resource AND p.object_id=o.object_id
  WHERE m.tenant_id=NEW.tenant_id AND m.user_id=NEW.actor_id AND m.active=1 AND m.kind='staff'
    AND p.revision=NEW.old_revision AND p.appointment_status=NEW.old_status
    AND 2=(SELECT count(*) FROM erp_grants g WHERE g.tenant_id=m.tenant_id AND g.branch_id=bm.branch_id AND g.user_id=m.user_id AND g.module_id='patient-book' AND g.resource='appointments' AND g.action IN ('read','update') AND (g.patient_scope='branch' OR (g.patient_scope='assigned' AND EXISTS (SELECT 1 FROM erp_operational_assignments a WHERE a.tenant_id=o.tenant_id AND a.branch_id=o.branch_id AND a.user_id=m.user_id AND a.patient_id=o.patient_id AND a.resource='appointments'))))
 ) THEN RAISE(ABORT,'appointment-event-denied') END;
END;
-- statement-break
-- Prevent status/version updates that bypass the event path once the extension has been installed.
CREATE TRIGGER erp_appointment_projection_guard BEFORE UPDATE OF appointment_status,revision ON erp_operational_records
WHEN OLD.resource='appointments' AND (NEW.appointment_status<>OLD.appointment_status OR NEW.revision<>OLD.revision)
BEGIN
 SELECT CASE WHEN NEW.revision<>OLD.revision+1 OR NOT EXISTS(
   SELECT 1 FROM erp_appointment_status_events a WHERE a.tenant_id=OLD.tenant_id AND a.branch_id=OLD.branch_id AND a.module_id=OLD.module_id AND a.resource=OLD.resource AND a.object_id=OLD.object_id AND a.old_revision=OLD.revision AND a.new_revision=NEW.revision AND a.old_status=OLD.appointment_status AND a.new_status=NEW.appointment_status
 ) THEN RAISE(ABORT,'appointment-event-required') END;
END;
-- statement-break
-- One SQLite statement transaction: accepted event and projection change are inseparable.
CREATE TRIGGER erp_appointment_event_apply AFTER INSERT ON erp_appointment_status_events
BEGIN
 UPDATE erp_operational_records SET appointment_status=NEW.new_status,revision=NEW.new_revision
 WHERE tenant_id=NEW.tenant_id AND branch_id=NEW.branch_id AND module_id=NEW.module_id AND resource=NEW.resource AND object_id=NEW.object_id AND revision=NEW.old_revision AND appointment_status=NEW.old_status;
 SELECT CASE WHEN changes()<>1 THEN RAISE(ABORT,'appointment-event-not-applied') END;
END;
-- statement-break
CREATE TRIGGER erp_appointment_event_no_update BEFORE UPDATE ON erp_appointment_status_events BEGIN SELECT RAISE(ABORT,'append-only-appointment-event'); END;
-- statement-break
CREATE TRIGGER erp_appointment_event_no_delete BEFORE DELETE ON erp_appointment_status_events BEGIN SELECT RAISE(ABORT,'append-only-appointment-event'); END;
