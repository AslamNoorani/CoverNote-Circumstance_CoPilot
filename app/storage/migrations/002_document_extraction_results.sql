CREATE TABLE document_extraction_results (
  id TEXT PRIMARY KEY,
  document_id TEXT NOT NULL REFERENCES documents(id) ON DELETE CASCADE,
  pack_version_id TEXT NOT NULL REFERENCES pack_versions(id) ON DELETE CASCADE,
  status TEXT NOT NULL CHECK (status IN ('readable', 'unreadable', 'unsupported')),
  extraction_method TEXT NOT NULL CHECK (extraction_method IN ('native_text', 'ocr', 'manual_only', 'not_processed')),
  result_json TEXT NOT NULL CHECK (json_valid(result_json)),
  created_at TEXT NOT NULL
);

CREATE INDEX idx_document_extraction_latest
  ON document_extraction_results(pack_version_id, document_id, created_at DESC, id DESC);