import { describe, expect, it } from 'vitest';
import { deleteSubmissionData } from '../../app/documents/deletion';

describe('retryable submission deletion', () => {
  it('removes managed files before finalizing database deletion', async () => {
    const calls: string[] = [];
    const status = await deleteSubmissionData({
      markPending: () => calls.push('pending'),
      listManagedFileKeys: () => ['first.pdf', 'second.csv'],
      markFailed: () => calls.push('failed'),
      finalize: () => calls.push('finalized'),
    }, async (key) => {
      calls.push(`removed:${key}`);
    });

    expect(status).toEqual({ status: 'deleted' });
    expect(calls).toEqual(['pending', 'removed:first.pdf', 'removed:second.csv', 'finalized']);
  });

  it('keeps deletion failed and retryable when a managed-file removal fails', async () => {
    const calls: string[] = [];
    const store = {
      markPending: () => calls.push('pending'),
      listManagedFileKeys: () => ['first.pdf', 'second.csv'],
      markFailed: () => calls.push('failed'),
      finalize: () => calls.push('finalized'),
    };
    let failOnce = true;
    const firstStatus = await deleteSubmissionData(store, async (key) => {
      calls.push(`removed:${key}`);
      if (key === 'second.csv' && failOnce) {
        failOnce = false;
        throw new Error('simulated file removal failure');
      }
    });

    expect(firstStatus).toEqual({ status: 'deletion_failed', errorCode: 'RESET_FAILED' });
    expect(calls).toEqual(['pending', 'removed:first.pdf', 'removed:second.csv', 'failed']);

    const retryStatus = await deleteSubmissionData(store, async (key) => {
      calls.push(`removed:${key}`);
    });
    expect(retryStatus).toEqual({ status: 'deleted' });
    expect(calls.slice(-4)).toEqual(['pending', 'removed:first.pdf', 'removed:second.csv', 'finalized']);
  });
});
