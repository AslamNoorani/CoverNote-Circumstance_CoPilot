/// <reference types="vite/client" />

export {};

declare global {
  type DemoPackId = 'pack-complete' | 'pack-missing-documents' | 'pack-conflicting-facts';
  type DemoDocumentType = 'completed_application' | 'loss_runs' | 'property_schedule' | 'vehicle_schedule' | 'other';
  type CompletenessRuleKey = 'completed-application' | 'requested-loss-runs' | 'property-schedule' | 'vehicle-schedule';

  interface Window {
    covernote: {
      getAppVersion: () => Promise<string>;
      listPackDocuments: (packId: DemoPackId) => Promise<Array<{
        id: string;
        originalFileName: string;
        mediaType: string;
        fileSizeBytes: number;
        processingStatus: string;
        extractionMethod: string;
        documentType: string;
        syntheticFixture: boolean;
      }>>;
      selectAndImportDocuments: (packId: DemoPackId) => Promise<Array<{
        id?: string;
        originalFileName: string;
        mediaType: string;
        fileSizeBytes: number;
        processingStatus: 'queued' | 'unsupported' | 'failed';
        extractionMethod: 'not_processed';
        evidenceEligible: false;
        errorCode?: string;
      }>>;
      setDocumentType: (packId: DemoPackId, documentId: string, documentType: DemoDocumentType) => Promise<{
        documentId: string;
        documentType: DemoDocumentType;
      }>;
      addSyntheticEvidence: (packId: DemoPackId, documentType: 'loss_runs' | 'property_schedule') => Promise<{
        id: string;
        originalFileName: string;
        mediaType: string;
        fileSizeBytes: number;
        processingStatus: string;
        extractionMethod: string;
        documentType: string;
        syntheticFixture: true;
      }>;
      extractDocument: (packId: DemoPackId, documentId: string) => Promise<{
        extractionId: string;
        status: 'readable' | 'unreadable' | 'unsupported';
        method: 'native_text' | 'ocr' | 'manual_only' | 'not_processed';
        syntheticSuggestion: true;
        pages: Array<{ pageNumber: number | null; sourceUnit: 'page' | 'row' | 'document'; text: string }>;
        errorCode?: string;
      }>;
      getLatestExtraction: (packId: DemoPackId, documentId: string) => Promise<{
        extractionId: string;
        status: 'readable' | 'unreadable' | 'unsupported';
        method: 'native_text' | 'ocr' | 'manual_only' | 'not_processed';
        syntheticSuggestion: true;
        pages: Array<{ pageNumber: number | null; sourceUnit: 'page' | 'row' | 'document'; text: string }>;
        errorCode?: string;
      } | null>;
      listFactReviewHistory: (packId: DemoPackId) => Promise<Array<{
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
      }>>;
      reviewFact: (packId: DemoPackId, request: {
        fieldKey: string;
        value: string;
        action: 'confirm' | 'correct' | 'resolve';
        candidates: Array<{ value: string; documentId: string; page: number }>;
      }) => Promise<Array<{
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
      }>>;
      runCompleteness: (
        packId: DemoPackId,
        syntheticEvidenceTypes: Array<'loss_runs' | 'property_schedule'>,
        notApplicableReasons?: Partial<Record<CompletenessRuleKey, string>>,
      ) => Promise<{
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
      }>;
      listCompletenessEvaluations: (packId: DemoPackId) => Promise<Array<{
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
      }>>;
      listDrafts: (packId: DemoPackId) => Promise<Array<{
        id: string;
        messageType: 'client_follow_up' | 'carrier_clarification';
        subject: string;
        body: string;
        status: 'draft';
        createdAt: string;
        updatedAt: string;
      }>>;
      saveDrafts: (packId: DemoPackId, input: { clientBody: string; carrierBody: string }) => Promise<Array<{
        id: string;
        messageType: 'client_follow_up' | 'carrier_clarification';
        subject: string;
        body: string;
        status: 'draft';
        createdAt: string;
        updatedAt: string;
      }>>;
      listTimeline: (packId: DemoPackId) => Promise<Array<{
        id: string;
        packVersionId: string | null;
        packVersionNumber: number | null;
        actorUserId: string | null;
        eventType: string;
        occurredAt: string;
        relatedEntityType: string | null;
        summary: string;
      }>>;
      resetPackData: (packId: DemoPackId) => Promise<{ status: 'deleted' | 'deletion_failed'; errorCode?: string }>;
    };
  }
}