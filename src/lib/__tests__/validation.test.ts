import { describe, expect, it } from 'vitest';
import { validateLogin } from '../validation';

describe('validateLogin', () => {
  it('passes a well-formed login', () => {
    expect(validateLogin('student@school.com', 'hunter2', false, '')).toEqual({});
  });

  it('flags an empty email', () => {
    expect(validateLogin('   ', 'pw', false, '')).toMatchObject({
      email: expect.stringContaining('email'),
    });
  });

  it('flags a malformed email', () => {
    expect(validateLogin('not-an-email', 'pw', false, '')).toMatchObject({
      email: expect.any(String),
    });
    expect(validateLogin('a@b', 'pw', false, '')).toMatchObject({
      email: expect.any(String),
    });
    expect(validateLogin('a b@c.com', 'pw', false, '')).toMatchObject({
      email: expect.any(String),
    });
  });

  it('flags an empty password but not a short one (server owns strength rules)', () => {
    expect(validateLogin('a@b.com', '', false, '')).toMatchObject({
      password: expect.any(String),
    });
    expect(validateLogin('a@b.com', 'x', false, '')).toEqual({});
  });

  it('only demands a 6-digit OTP when the backend asked for one', () => {
    expect(validateLogin('a@b.com', 'pw', true, '12345')).toMatchObject({
      otp: expect.any(String),
    });
    expect(validateLogin('a@b.com', 'pw', true, '12345a')).toMatchObject({
      otp: expect.any(String),
    });
    expect(validateLogin('a@b.com', 'pw', true, '123456')).toEqual({});
    expect(validateLogin('a@b.com', 'pw', false, 'partial')).toEqual({});
  });
});
