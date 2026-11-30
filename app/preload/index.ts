import { contextBridge, ipcRenderer } from 'electron';

type DemoPackId = 'pack-complete' | 'pack-missing-documents' | 'pack-conflicting-facts';
type DocumentTypeValue = 'completed_application' | 'loss_runs' | 'property_schedule' | 'vehicle_schedule' | 'other';
type StarterRuleKey = 'completed-application' | 'requested-loss-runs' | 'property-schedule' | 'vehicle-schedule';
type FactReviewRequest = {
  fieldKey: string;
  value: string;
  action: 'confirm' | 'correct' | 'resolve';
  candidates: Array<{ value: string; documentId: string; page: number }>;
};
type FactReviewRecord = {
  id: string;
  fieldKey: string;
  valueJson: string | null;
  displayValue: string | null;
  reviewState: string;
  sourceDocumentId: string | null;
  sourcePage: number | null;
  extractionMethod: string;
  reviewedByUserId: string | null;
  reviewedAt: string | null;
  supersedesFieldId: string | null;
  createdAt: string;
};
type EvaluationHistoryRecord = {
  id: string;
  packVersionId: string;
  trigger: string;
  status: 'needs_follow_up' | 'ready' | 'ready_with_warning' | 'unable_to_evaluate';
  satisfiedApplicableCount: number;
  totalApplicableCount: number;
  evaluatedAt: string;
  evaluatedByUserId: string;
  blockingReasons: string[];
  checks: Array<{
    id: string;
    ruleVersionId: string;
    applicabilityResult: boolean | null;
    outcome: 'satisfied' | 'missing' | 'conflict' | 'advisory' | 'not_applicable' | 'unable_to_evaluate';
    reason: string;
    humanApplicabilityReason: string | null;
    supportingDocumentId: string | null;
    extractedFieldId: string | null;
  }>;
};
type DraftRecord = {
  id: string;
  messageType: 'client_follow_up' | 'carrier_clarification';
  subject: string;
  body: string;
  status: 'draft';
  createdAt: string;
  updatedAt: string;
};
type TimelineRecord = {
  id: string;
  packVersionId: string | null;
  packVersionNumber: number | null;
  actorUserId: string | null;
  eventType: string;
  occurredAt: string;
  relatedEntityType: string | null;
  summary: string;
};

contextBridge.exposeInMainWorld('covernote', Object.freeze({
  getAppVersion: (): Promise<string> => ipcRenderer.invoke('app:get-version'),
  listPackDocuments: (packId: DemoPackId): Promise<Array<{
    id: string;
    originalFileName: string;
    mediaType: string;
    fileSizeBytes: number;
    processingStatus: string;
    extractionMethod: string;
    documentType: string;
    syntheticFixture: boolean;
  }>> => ipcRenderer.invoke('documents:list', packId),
  selectAndImportDocuments: (packId: DemoPackId): Promise<Array<{
    id?: string;
    originalFileName: string;
    mediaType: string;
    fileSizeBytes: number;
    processingStatus: 'queued' | 'unsupported' | 'failed';
    extractionMethod: 'not_processed';
    evidenceEligible: false;
    errorCode?: string;
  }>> => ipcRenderer.invoke('documents:select-and-import', packId),
  setDocumentType: (packId: DemoPackId, documentId: string, documentType: DocumentTypeValue): Promise<{
    documentId: string;
    documentType: DocumentTypeValue;
  }> => ipcRenderer.invoke('documents:set-type', { packId, documentId, documentType }),
  extractDocument: (packId: DemoPackId, documentId: string): Promise<{
    extractionId: string;
    status: 'readable' | 'unreadable' | 'unsupported';
    method: 'native_text' | 'ocr' | 'manual_only' | 'not_processed';
    syntheticSuggestion: true;
    pages: Array<{ pageNumber: number | null; sourceUnit: 'page' | 'row' | 'document'; text: string }>;
    errorCode?: string;
  }> => ipcRenderer.invoke('documents:extract', { packId, documentId }),
  getLatestExtraction: (packId: DemoPackId, documentId: string): Promise<{
    extractionId: string;
    status: 'readable' | 'unreadable' | 'unsupported';
    method: 'native_text' | 'ocr' | 'manual_only' | 'not_processed';
    syntheticSuggestion: true;
    pages: Array<{ pageNumber: number | null; sourceUnit: 'page' | 'row' | 'document'; text: string }>;
    errorCode?: string;
  } | null> => ipcRenderer.invoke('documents:latest-extraction', { packId, documentId }),
  addSyntheticEvidence: (packId: DemoPackId, documentType: 'loss_runs' | 'property_schedule'): Promise<{
    id: string;
    originalFileName: string;
    mediaType: string;
    fileSizeBytes: number;
    processingStatus: string;
    extractionMethod: string;
    documentType: string;
    syntheticFixture: true;
  }> => ipcRenderer.invoke('documents:add-synthetic-evidence', { packId, documentType }),
  listFactReviewHistory: (packId: DemoPackId): Promise<FactReviewRecord[]> =>
    ipcRenderer.invoke('facts:list-review-history', packId),
  reviewFact: (packId: DemoPackId, request: FactReviewRequest): Promise<FactReviewRecord[]> =>
    ipcRenderer.invoke('facts:review', { packId, ...request }),
  runCompleteness: (
    packId: DemoPackId,
    syntheticEvidenceTypes: Array<'loss_runs' | 'property_schedule'>,
    notApplicableReasons?: Partial<Record<StarterRuleKey, string>>,
  ): Promise<EvaluationHistoryRecord> =>
    ipcRenderer.invoke('completeness:run', { packId, syntheticEvidenceTypes, notApplicableReasons }),
  listCompletenessEvaluations: (packId: DemoPackId): Promise<EvaluationHistoryRecord[]> =>
    ipcRenderer.invoke('completeness:list', packId),
  listDrafts: (packId: DemoPackId): Promise<DraftRecord[]> => ipcRenderer.invoke('drafts:list', packId),
  saveDrafts: (packId: DemoPackId, input: { clientBody: string; carrierBody: string }): Promise<DraftRecord[]> =>
    ipcRenderer.invoke('drafts:save', { packId, ...input }),
  listTimeline: (packId: DemoPackId): Promise<TimelineRecord[]> => ipcRenderer.invoke('timeline:list', packId),
  resetPackData: (packId: DemoPackId): Promise<{ status: 'deleted' | 'deletion_failed'; errorCode?: string }> =>
    ipcRenderer.invoke('packs:reset-local-data', { packId }),
}));