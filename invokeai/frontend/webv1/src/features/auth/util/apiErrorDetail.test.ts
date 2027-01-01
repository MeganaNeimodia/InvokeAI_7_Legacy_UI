import { describe, expect, it } from 'vitest';

import { getApiErrorDetail } from './apiErrorDetail';

describe('getApiErrorDetail', () => {
  it('returns the message a route sends', () => {
    expect(getApiErrorDetail({ status: 400, data: { detail: 'Incorrect password' } }, 'Failed')).toBe(
      'Incorrect password'
    );
  });

  it('turns a validation error list into text', () => {
    const error = {
      status: 422,
      data: {
        detail: [
          { type: 'value_error', loc: ['body', 'username'], msg: 'Username cannot contain @' },
          { type: 'missing', loc: ['body', 'password'], msg: 'Field required' },
        ],
      },
    };
    expect(getApiErrorDetail(error, 'Failed')).toBe('Username cannot contain @\nField required');
  });

  it.each([undefined, { status: 'FETCH_ERROR', error: 'offline' }, { data: '<html>' }, { data: { detail: [] } }])(
    'falls back when the server sent no explanation',
    (error) => {
      expect(getApiErrorDetail(error, 'Failed')).toBe('Failed');
    }
  );
});
