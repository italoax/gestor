import {
  Inject,
  Injectable,
  type CanActivate,
  type ExecutionContext,
} from '@nestjs/common';
import type { Request, Response } from 'express';
import { BACKEND_RUNTIME, type BackendRuntime } from '../../bootstrap/runtime.ts';
import { callFeatureWorkflow, workflowInput, sendWorkflowResponse } from '../../core/workflow/workflow.http.ts';

@Injectable()
export class PortalAuthGuard implements CanActivate {
  constructor(@Inject(BACKEND_RUNTIME) private readonly runtime: BackendRuntime) {}
  async canActivate(context: ExecutionContext) {
    const http = context.switchToHttp();
    const request = http.getRequest<Request>();
    const response = http.getResponse<Response>();
    const result = await callFeatureWorkflow(
      this.runtime, 'portal', 'authorize', workflowInput(request, response),
    );
    if (result.kind === 'continue') return true;
    sendWorkflowResponse(response, result);
    return false;
  }
}
