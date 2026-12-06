import { Inject, Injectable } from '@nestjs/common';
import { BACKEND_RUNTIME, type BackendRuntime } from '../../bootstrap/runtime.ts';
import type { WorkflowInput, WorkflowResponse } from '../../core/workflow/workflow.types.ts';
@Injectable()
export class NotificationsService {
  constructor(
    @Inject(BACKEND_RUNTIME) private readonly runtime: BackendRuntime,
  ) {}
  get apks() {
    if (!this.runtime.apkLibrary) throw new Error('APK library unavailable.');
    return this.runtime.apkLibrary;
  }
  async overview(input: WorkflowInput): Promise<WorkflowResponse> {
    const action = this.runtime.features?.['notifications']?.overview;
    if (!action) throw new Error('Notifications workflow unavailable.');
    const result = await action(input);
    if (result.kind === 'view')
      result.data.apkFiles = this.runtime.apkLibrary ? await this.apks.list(input.session.user.id) : [];
    return result;
  }
  list(input: WorkflowInput): Promise<WorkflowResponse> {
    const action = this.runtime.features?.['notifications']?.list;
    if (!action) throw new Error('Notifications workflow unavailable.');
    return action(input);
  }
  readAll(input: WorkflowInput): Promise<WorkflowResponse> {
    const action = this.runtime.features?.['notifications']?.readAll;
    if (!action) throw new Error('Notifications workflow unavailable.');
    return action(input);
  }
  read(input: WorkflowInput): Promise<WorkflowResponse> {
    const action = this.runtime.features?.['notifications']?.read;
    if (!action) throw new Error('Notifications workflow unavailable.');
    return action(input);
  }
  remove(input: WorkflowInput): Promise<WorkflowResponse> {
    const action = this.runtime.features?.['notifications']?.remove;
    if (!action) throw new Error('Notifications workflow unavailable.');
    return action(input);
  }
  clear(input: WorkflowInput): Promise<WorkflowResponse> {
    const action = this.runtime.features?.['notifications']?.clear;
    if (!action) throw new Error('Notifications workflow unavailable.');
    return action(input);
  }
}
