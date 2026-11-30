import { HttpStatus } from '@nestjs/common';
import { AppException } from '../../common/exceptions/app.exception.js';

/** Agency settings error codes. Documented in docs/errors.md. */
export enum SettingsErrorCode {
  STALE = 'SETTINGS_STALE',
}

export const settingsErrors = {
  /** agency-settings.md §4: another admin saved first; no silent overwrite. */
  stale: () =>
    new AppException({
      code: SettingsErrorCode.STALE,
      status: HttpStatus.CONFLICT,
      message:
        'Another admin changed the settings while you were editing. Reload to see their changes.',
    }),
};
