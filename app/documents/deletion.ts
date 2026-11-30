export interface SubmissionDeletionStore {
  markPending(): void;
  listManagedFileKeys(): string[];
  markFailed(): void;
  finalize(): void;
}

export interface SubmissionDeletionResult {
  status: 'deleted' | 'deletion_failed';
  errorCode?: string;
}

export async function deleteSubmissionData(
  store: SubmissionDeletionStore,
  removeManagedFile: (managedFileKey: string) => Promise<void>,
): Promise<SubmissionDeletionResult> {
  store.markPending();
  try {
    for (const managedFileKey of store.listManagedFileKeys()) {
      await removeManagedFile(managedFileKey);
    }
    store.finalize();
    return { status: 'deleted' };
  } catch (error) {
    store.markFailed();
    const code = error && typeof error === 'object' && 'code' in error && typeof error.code === 'string'
      ? error.code
      : 'RESET_FAILED';
    return { status: 'deletion_failed', errorCode: /^[A-Z0-9_]{1,48}$/.test(code) ? code : 'RESET_FAILED' };
  }
}
