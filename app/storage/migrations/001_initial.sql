CREATE TABLE users (
  id TEXT PRIMARY KEY,
  display_name TEXT NOT NULL,
  created_at TEXT NOT NULL,
  updated_at TEXT NOT NULL
);

CREATE TABLE clients (
  id TEXT PRIMARY KEY,
  legal_name TEXT NOT NULL,
  trade_name TEXT,
  jurisdiction TEXT,
  created_at TEXT NOT NULL,
  updated_at TEXT NOT NULL
);

CREATE TABLE carriers (
  id TEXT PRIMARY KEY,
  name TEXT NOT NULL UNIQUE,
  verification_status TEXT NOT NULL CHECK (verification_status IN ('example_unverified', 'broker_confirmed', 'inactive')),
  contact_channel TEXT,
  created_at TEXT NOT NULL,
  updated_at TEXT NOT NULL
);

CREATE TABLE carrier_lines (
  carrier_id TEXT NOT NULL REFERENCES carriers(id) ON DELETE CASCADE,
  line_code TEXT NOT NULL,
  verification_status TEXT NOT NULL CHECK (verification_status IN ('example_unverified', 'broker_confirmed', 'inactive')),
  PRIMARY KEY (carrier_id, line_code)
);

CREATE TABLE submissions (
  id TEXT PRIMARY KEY,
  client_id TEXT NOT NULL REFERENCES clients(id) ON DELETE RESTRICT,
  line_code TEXT NOT NULL CHECK (line_code IN ('property', 'commercial_auto')),
  business_type TEXT NOT NULL CHECK (business_type IN ('new_business', 'renewal')),
  owner_user_id TEXT REFERENCES users(id) ON DELETE SET NULL,
  workflow_status TEXT NOT NULL DEFAULT 'draft' CHECK (workflow_status IN ('draft', 'in_review', 'closed')),
  deletion_status TEXT NOT NULL DEFAULT 'active' CHECK (deletion_status IN ('active', 'deletion_pending', 'deletion_failed')),
  effective_date TEXT,
  active_pack_version_id TEXT,
  created_at TEXT NOT NULL,
  updated_at TEXT NOT NULL,
  FOREIGN KEY (active_pack_version_id) REFERENCES pack_versions(id) ON DELETE SET NULL DEFERRABLE INITIALLY DEFERRED
);

CREATE TABLE submission_carriers (
  submission_id TEXT NOT NULL REFERENCES submissions(id) ON DELETE CASCADE,
  carrier_id TEXT NOT NULL REFERENCES carriers(id) ON DELETE RESTRICT,
  created_at TEXT NOT NULL,
  PRIMARY KEY (submission_id, carrier_id)
);

CREATE TABLE pack_versions (
  id TEXT PRIMARY KEY,
  submission_id TEXT NOT NULL REFERENCES submissions(id) ON DELETE CASCADE,
  version_number INTEGER NOT NULL CHECK (version_number > 0),
  created_reason TEXT NOT NULL CHECK (created_reason IN ('initial_pack', 'broker_revision', 'send_snapshot')),
  created_by_user_id TEXT NOT NULL REFERENCES users(id) ON DELETE RESTRICT,
  created_at TEXT NOT NULL,
  supersedes_pack_version_id TEXT REFERENCES pack_versions(id) ON DELETE SET NULL,
  summary_text TEXT,
  UNIQUE (submission_id, version_number)
);

CREATE TABLE documents (
  id TEXT PRIMARY KEY,
  original_file_name TEXT NOT NULL,
  managed_file_key TEXT NOT NULL UNIQUE,
  media_type TEXT NOT NULL,
  file_size_bytes INTEGER NOT NULL CHECK (file_size_bytes >= 0),
  content_digest TEXT,
  processing_status TEXT NOT NULL CHECK (processing_status IN ('queued', 'extracting', 'readable', 'unreadable', 'unsupported', 'failed')),
  extraction_method TEXT NOT NULL CHECK (extraction_method IN ('native_text', 'ocr', 'manual_only', 'not_processed')),
  created_at TEXT NOT NULL
);

CREATE TABLE pack_version_documents (
  pack_version_id TEXT NOT NULL REFERENCES pack_versions(id) ON DELETE CASCADE,
  document_id TEXT NOT NULL REFERENCES documents(id) ON DELETE CASCADE,
  document_type TEXT NOT NULL,
  sort_order INTEGER NOT NULL DEFAULT 0,
  attached_at TEXT NOT NULL,
  PRIMARY KEY (pack_version_id, document_id)
);

CREATE TABLE extracted_fields (
  id TEXT PRIMARY KEY,
  pack_version_id TEXT NOT NULL REFERENCES pack_versions(id) ON DELETE CASCADE,
  field_key TEXT NOT NULL,
  value_json TEXT,
  display_value TEXT,
  review_state TEXT NOT NULL CHECK (review_state IN ('suggested', 'confirmed', 'corrected', 'conflicting', 'unavailable')),
  source_document_id TEXT REFERENCES documents(id) ON DELETE SET NULL,
  source_page INTEGER CHECK (source_page IS NULL OR source_page > 0),
  extraction_method TEXT NOT NULL,
  created_at TEXT NOT NULL,
  reviewed_by_user_id TEXT REFERENCES users(id) ON DELETE SET NULL,
  reviewed_at TEXT,
  supersedes_field_id TEXT REFERENCES extracted_fields(id) ON DELETE SET NULL,
  CHECK (review_state NOT IN ('confirmed', 'corrected') OR (reviewed_by_user_id IS NOT NULL AND reviewed_at IS NOT NULL))
);

CREATE TABLE rules (
  id TEXT PRIMARY KEY,
  rule_key TEXT NOT NULL UNIQUE,
  active_version_id TEXT,
  created_at TEXT NOT NULL,
  created_by_user_id TEXT REFERENCES users(id) ON DELETE SET NULL
);

CREATE TABLE rule_versions (
  id TEXT PRIMARY KEY,
  rule_id TEXT NOT NULL REFERENCES rules(id) ON DELETE CASCADE,
  version_number INTEGER NOT NULL CHECK (version_number > 0),
  name TEXT NOT NULL,
  description TEXT NOT NULL,
  scope_json TEXT NOT NULL,
  required_evidence_type TEXT,
  applicability_definition TEXT NOT NULL,
  severity TEXT NOT NULL CHECK (severity IN ('required', 'advisory')),
  source_type TEXT NOT NULL,
  source_reference TEXT NOT NULL,
  approval_status TEXT NOT NULL CHECK (approval_status IN ('proposed', 'approved', 'rejected', 'retired')),
  approved_by_user_id TEXT REFERENCES users(id) ON DELETE SET NULL,
  approved_at TEXT,
  created_at TEXT NOT NULL,
  created_by_user_id TEXT REFERENCES users(id) ON DELETE SET NULL,
  supersedes_rule_version_id TEXT REFERENCES rule_versions(id) ON DELETE SET NULL,
  UNIQUE (rule_id, version_number),
  CHECK (approval_status != 'approved' OR (approved_by_user_id IS NOT NULL AND approved_at IS NOT NULL))
);

CREATE TABLE completeness_evaluations (
  id TEXT PRIMARY KEY,
  pack_version_id TEXT NOT NULL REFERENCES pack_versions(id) ON DELETE CASCADE,
  trigger TEXT NOT NULL CHECK (trigger IN ('initial_review', 'broker_rerun', 'document_change', 'fact_change', 'rule_change')),
  status TEXT NOT NULL CHECK (status IN ('needs_follow_up', 'ready_with_warning', 'ready', 'unable_to_evaluate')),
  satisfied_applicable_count INTEGER NOT NULL CHECK (satisfied_applicable_count >= 0),
  total_applicable_count INTEGER NOT NULL CHECK (total_applicable_count >= satisfied_applicable_count),
  evaluated_at TEXT NOT NULL,
  evaluated_by_user_id TEXT NOT NULL REFERENCES users(id) ON DELETE RESTRICT
);

CREATE TABLE evaluation_check_results (
  id TEXT PRIMARY KEY,
  evaluation_id TEXT NOT NULL REFERENCES completeness_evaluations(id) ON DELETE CASCADE,
  rule_version_id TEXT NOT NULL REFERENCES rule_versions(id) ON DELETE RESTRICT,
  applicability_result INTEGER CHECK (applicability_result IS NULL OR applicability_result IN (0, 1)),
  outcome TEXT NOT NULL CHECK (outcome IN ('satisfied', 'missing', 'conflict', 'advisory', 'not_applicable', 'unable_to_evaluate')),
  reason TEXT NOT NULL,
  human_applicability_reason TEXT,
  supporting_document_id TEXT REFERENCES documents(id) ON DELETE SET NULL,
  extracted_field_id TEXT REFERENCES extracted_fields(id) ON DELETE SET NULL,
  CHECK (outcome != 'not_applicable' OR (applicability_result = 0 AND length(trim(human_applicability_reason)) > 0))
);

CREATE TABLE feedback_entries (
  id TEXT PRIMARY KEY,
  submission_id TEXT NOT NULL REFERENCES submissions(id) ON DELETE CASCADE,
  carrier_id TEXT REFERENCES carriers(id) ON DELETE SET NULL,
  pack_version_id TEXT REFERENCES pack_versions(id) ON DELETE SET NULL,
  channel TEXT NOT NULL CHECK (channel IN ('email_manual', 'phone', 'portal_manual', 'meeting', 'synthetic_example')),
  received_at TEXT,
  summary TEXT NOT NULL,
  missing_or_conflicting_items_json TEXT NOT NULL DEFAULT '[]',
  created_by_user_id TEXT NOT NULL REFERENCES users(id) ON DELETE RESTRICT,
  created_at TEXT NOT NULL
);

CREATE TABLE messages (
  id TEXT PRIMARY KEY,
  submission_id TEXT NOT NULL REFERENCES submissions(id) ON DELETE CASCADE,
  pack_version_id TEXT REFERENCES pack_versions(id) ON DELETE SET NULL,
  message_type TEXT NOT NULL CHECK (message_type IN ('client_follow_up', 'carrier_clarification')),
  recipient_label TEXT,
  subject TEXT NOT NULL,
  body TEXT NOT NULL,
  status TEXT NOT NULL DEFAULT 'draft' CHECK (status = 'draft'),
  created_by_user_id TEXT NOT NULL REFERENCES users(id) ON DELETE RESTRICT,
  created_at TEXT NOT NULL,
  updated_at TEXT NOT NULL
);

CREATE TABLE timeline_events (
  id TEXT PRIMARY KEY,
  submission_id TEXT NOT NULL REFERENCES submissions(id) ON DELETE CASCADE,
  pack_version_id TEXT REFERENCES pack_versions(id) ON DELETE SET NULL,
  actor_user_id TEXT REFERENCES users(id) ON DELETE SET NULL,
  event_type TEXT NOT NULL,
  occurred_at TEXT NOT NULL,
  related_entity_type TEXT,
  related_entity_id TEXT,
  summary TEXT NOT NULL
);

CREATE INDEX idx_submissions_workflow ON submissions(workflow_status);
CREATE INDEX idx_submissions_client ON submissions(client_id);
CREATE INDEX idx_submissions_effective_date ON submissions(effective_date);
CREATE INDEX idx_pack_versions_submission ON pack_versions(submission_id, version_number);
CREATE INDEX idx_documents_status ON documents(processing_status);
CREATE INDEX idx_extracted_fields_pack_key ON extracted_fields(pack_version_id, field_key);
CREATE INDEX idx_evaluations_pack_time ON completeness_evaluations(pack_version_id, evaluated_at);
CREATE INDEX idx_timeline_submission_time ON timeline_events(submission_id, occurred_at);

CREATE TRIGGER submissions_workflow_transition
BEFORE UPDATE OF workflow_status ON submissions
WHEN NOT (
  OLD.workflow_status = NEW.workflow_status OR
  (OLD.workflow_status = 'draft' AND NEW.workflow_status IN ('in_review', 'closed')) OR
  (OLD.workflow_status = 'in_review' AND NEW.workflow_status = 'closed') OR
  (OLD.workflow_status = 'closed' AND NEW.workflow_status = 'draft')
)
BEGIN
  SELECT RAISE(ABORT, 'invalid workflow status transition');
END;

CREATE TRIGGER pack_versions_immutable
BEFORE UPDATE ON pack_versions
BEGIN
  SELECT RAISE(ABORT, 'pack versions are immutable');
END;

CREATE TRIGGER extracted_fields_immutable
BEFORE UPDATE ON extracted_fields
BEGIN
  SELECT RAISE(ABORT, 'extracted fields are immutable');
END;

CREATE TRIGGER rule_versions_immutable
BEFORE UPDATE ON rule_versions
BEGIN
  SELECT RAISE(ABORT, 'rule versions are immutable');
END;

CREATE TRIGGER completeness_evaluations_immutable
BEFORE UPDATE ON completeness_evaluations
BEGIN
  SELECT RAISE(ABORT, 'completeness evaluations are immutable');
END;

CREATE TRIGGER evaluation_check_results_immutable
BEFORE UPDATE ON evaluation_check_results
BEGIN
  SELECT RAISE(ABORT, 'evaluation check results are immutable');
END;