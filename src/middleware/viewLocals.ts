import { renderClientPage } from '../services/clients/clientPage.ts';
import { themeBootstrapSource } from '../shared/theme.ts';
import { messageVariables } from '../shared/messageVariables.ts';
import { describeNoticeError } from '../browser/assets/js/ui/panel-feedback.ts';
import {
  badgeStatusByVencimento,
  formatDateBr,
  formatDateInput,
  formatMoney,
  messagePreview,
  statusByVencimento,
  statusUrgency,
} from '../services/shared/format.ts';

export function exposeFormatLocals(_req, res, next) {
  res.locals.themeBootstrapSource = themeBootstrapSource;
  res.locals.messageVariables = messageVariables;
  res.locals.describeNoticeError = describeNoticeError;
  res.locals.renderClientPage = renderClientPage;
  res.locals.formatMoney = formatMoney;
  res.locals.messagePreview = messagePreview;
  res.locals.formatDateBr = formatDateBr;
  res.locals.formatDateInput = formatDateInput;
  res.locals.badgeStatusByVencimento = badgeStatusByVencimento;
  res.locals.statusByVencimento = statusByVencimento;
  res.locals.statusUrgency = statusUrgency;
  next();
}
