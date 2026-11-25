import type { ValidationError } from '@nestjs/common';
import { flattenValidationErrors } from './create-validation-pipe.js';

describe('flattenValidationErrors', () => {
  it('returns one detail per constraint, with nested field paths', () => {
    const errors: ValidationError[] = [
      { property: 'email', constraints: { isEmail: 'email must be an email' } },
      {
        property: 'address',
        children: [
          {
            property: 'city',
            constraints: { isNotEmpty: 'city should not be empty' },
          },
        ],
      },
    ];

    expect(flattenValidationErrors(errors)).toEqual([
      { field: 'email', message: 'email must be an email' },
      { field: 'address.city', message: 'city should not be empty' },
    ]);
  });
});
