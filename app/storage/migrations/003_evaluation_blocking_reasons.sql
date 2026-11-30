ALTER TABLE completeness_evaluations
  ADD COLUMN blocking_reasons_json TEXT NOT NULL DEFAULT '[]'
  CHECK (json_valid(blocking_reasons_json));