import { beforeEach, describe, expect, it, vi } from 'vitest';
const mocks = vi.hoisted(() => ({
   signToken: vi.fn(),
   verify: vi.fn(),
   verifyIdToken: vi.fn(),
   welcome: vi.fn(),
   reset: vi.fn(),
   email: vi.fn(),
   compare: vi.fn(),
}));
vi.mock('../../utils/auth', () => ({ signToken: mocks.signToken }));
vi.mock('jsonwebtoken', () => ({ default: { verify: mocks.verify } }));
vi.mock('bcryptjs', () => ({ default: { compare: mocks.compare } }));
vi.mock('google-auth-library', () => ({
   OAuth2Client: class {
      verifyIdToken = mocks.verifyIdToken;
   },
}));
vi.mock('../../utils/email', () => ({
   default: class {
      constructor(...args: any[]) {
         mocks.email(...args);
      }
      sendWelcome = mocks.welcome;
      sendPassWordReset = mocks.reset;
   },
}));
import AuthService from './Auth.service';
import crypto from 'crypto';
const model = { create: vi.fn(), findOne: vi.fn(), findById: vi.fn() };
let service: AuthService;
let user: any;
beforeEach(() => {
   vi.resetAllMocks();
   service = new AuthService(model as any);
   user = {
      id: '1',
      password: 'hash',
      active: true,
      role: 'guest',
      save: vi.fn().mockResolvedValue(undefined),
      correctPassword: vi.fn().mockResolvedValue(true),
      changePasswordAfter: vi.fn().mockReturnValue(false),
      createPasswordResetToken: vi.fn().mockReturnValue('reset'),
   };
   mocks.signToken.mockReturnValue({ accessToken: 'access', refreshToken: 'refresh' });
});
describe('AuthService', () => {
   it('defaults to the application model', () => {
      expect(new AuthService()).toBeInstanceOf(AuthService);
   });
   it.each([undefined, new Date(0)])(
      'signs up with allowed fields and welcome mail (%s)',
      async (changed) => {
         model.create.mockResolvedValue(user);
         expect(
            await service.signUp(
               {
                  name: 'n',
                  email: 'e',
                  password: 'p',
                  passWordConfirm: 'p',
                  passWordChangeAt: changed,
                  role: 'admin',
               },
               'https://host/api/v1/user/me',
            ),
         ).toEqual({ accessToken: 'access', refreshToken: 'refresh' });
         expect(model.create).toHaveBeenCalledWith({
            name: 'n',
            email: 'e',
            password: 'p',
            passWordConfirm: 'p',
            passWordChangeAt: changed || null,
         });
         expect(mocks.email).toHaveBeenCalledWith(user, 'https://host/api/v1/user/me');
         expect(mocks.welcome).toHaveBeenCalled();
         expect(user.password).toBeUndefined();
      },
   );
   it('propagates signup welcome delivery failures', async () => {
      model.create.mockResolvedValue(user);
      mocks.welcome.mockRejectedValue(new Error('mail'));
      await expect(service.signUp({}, 'url')).rejects.toThrow('mail');
      expect(mocks.signToken).not.toHaveBeenCalled();
   });
   it.each([
      ['', 'p'],
      ['e', ''],
   ])('rejects missing credentials', async (email, password) => {
      await expect(service.logIn(email, password)).rejects.toMatchObject({ statusCode: 400 });
      expect(model.findOne).not.toHaveBeenCalled();
   });
   it.each([null, false])(
      'rejects nonexistent users or incorrect passwords (%s)',
      async (exists) => {
         user.correctPassword.mockResolvedValue(false);
         model.findOne.mockReturnValue({
            select: vi.fn().mockResolvedValue(exists === null ? null : user),
         });
         await expect(service.logIn('e', 'p')).rejects.toMatchObject({ statusCode: 401 });
      },
   );
   it('rejects inactive login after dummy password comparison', async () => {
      user.active = false;
      model.findOne.mockReturnValue({ select: vi.fn().mockResolvedValue(user) });
      await expect(service.logIn('e', 'p')).rejects.toMatchObject({ statusCode: 404 });
      expect(mocks.compare).toHaveBeenCalled();
   });
   it('logs in and selects password and active status', async () => {
      const select = vi.fn().mockResolvedValue(user);
      model.findOne.mockReturnValue({ select });
      expect(await service.logIn('e', 'p')).toEqual({
         accessToken: 'access',
         refreshToken: 'refresh',
      });
      expect(select).toHaveBeenCalledWith('+password +active');
   });
   it.each([true, false])('logs in with Google (existing user %s)', async (exists) => {
      mocks.verifyIdToken.mockResolvedValue({
         getPayload: () => ({ name: 'n', email: 'e', picture: 'pic', exp: Date.now() / 1000 + 10 }),
      });
      model.findOne.mockResolvedValue(exists ? user : null);
      model.create.mockResolvedValue(user);
      expect(await service.loginWithGoogle('id')).toEqual({
         accessToken: 'access',
         refreshToken: 'refresh',
      });
      if (!exists)
         expect(model.create).toHaveBeenCalledWith({
            name: 'n',
            email: 'e',
            password: 'google-auth',
            passWordConfirm: 'google-auth',
            passWordChangeAt: null,
            photo: 'pic',
         });
   });
   it('rejects an empty Google payload', async () => {
      mocks.verifyIdToken.mockResolvedValue({ getPayload: () => undefined });
      await expect(service.loginWithGoogle('id')).rejects.toMatchObject({
         message: 'Invalid Google token',
         statusCode: 401,
      });
   });
   it('rejects an expired Google token', async () => {
      mocks.verifyIdToken.mockResolvedValue({ getPayload: () => ({ exp: 0 }) });
      await expect(service.loginWithGoogle('id')).rejects.toMatchObject({
         message: 'Google token has expired',
         statusCode: 401,
      });
   });
   it('normalizes Google verification errors', async () => {
      const cause = new Error('bad signature');
      mocks.verifyIdToken.mockRejectedValue(cause);
      await expect(service.loginWithGoogle('id')).rejects.toMatchObject({
         message: 'Google authentication failed',
         statusCode: 401,
         cause,
      });
   });
   it('normalizes Google persistence errors', async () => {
      mocks.verifyIdToken.mockResolvedValue({
         getPayload: () => ({ exp: Date.now() / 1000 + 10 }),
      });
      const cause = new Error('database');
      model.findOne.mockRejectedValue(cause);
      await expect(service.loginWithGoogle('id')).rejects.toMatchObject({
         message: 'Google authentication failed',
         statusCode: 401,
         cause,
      });
   });
   it('requires a token', async () => {
      await expect(service.authorize('')).rejects.toMatchObject({
         message: 'You are not logged in!',
         statusCode: 401,
      });
   });
   it('rejects invalid tokens', async () => {
      const cause = new Error('expired');
      mocks.verify.mockImplementation(() => {
         throw cause;
      });
      await expect(service.authorize('token')).rejects.toMatchObject({
         message: 'Invalid or expired token',
         statusCode: 401,
         cause,
      });
   });
   it.each(['missing', 'inactive', 'changed', 'valid'])(
      'checks token ownership and password age (%s)',
      async (kind) => {
         mocks.verify.mockReturnValue({ id: '1', iat: 100 });
         user.active = kind !== 'inactive';
         user.changePasswordAfter.mockReturnValue(kind === 'changed');
         const select = vi.fn().mockResolvedValue(kind === 'missing' ? null : user);
         model.findById.mockReturnValue({ select });
         if (kind === 'valid') {
            expect(await service.authorize('token')).toBe(user);
            expect(user.changePasswordAfter).toHaveBeenCalledWith(100);
         } else
            await expect(service.authorize('token')).rejects.toMatchObject({
               statusCode: kind === 'inactive' ? 403 : 401,
            });
         expect(select).toHaveBeenCalledWith('+active');
      },
   );
   it('checks role permissions', () => {
      expect(() => service.restrictTo('admin', ['admin'])).not.toThrow();
      expect(() => service.restrictTo('guest', ['admin'])).toThrow('You do not have permission.');
   });
   it('rejects reset email for an unknown user', async () => {
      model.findOne.mockResolvedValue(null);
      await expect(service.forgotPassWord('e', 'https://host')).rejects.toMatchObject({
         statusCode: 404,
      });
   });
   it('saves the reset token and emails its URL', async () => {
      model.findOne.mockResolvedValue(user);
      await service.forgotPassWord('e', 'https://host/api/v1/reset-password');
      expect(user.save).toHaveBeenCalledWith({ validateBeforeSave: false });
      expect(mocks.email).toHaveBeenCalledWith(user, 'https://host/api/v1/reset-password/reset');
      expect(mocks.reset).toHaveBeenCalled();
   });
   it('retains reset-email failure cleanup behavior', async () => {
      model.findOne.mockResolvedValue(user);
      mocks.reset.mockRejectedValue(Error('mail'));
      user.passWordResetToken = 'hashed';
      user.passWordResetExpires = new Date();
      await expect(service.forgotPassWord('e', 'url')).rejects.toMatchObject({ statusCode: 500 });
      expect(user.save).toHaveBeenCalledTimes(2);
      expect(user.passWordResetToken).toBeUndefined();
      expect(user.passWordResetExpires).toBeUndefined();
   });
   it('rejects invalid reset tokens', async () => {
      model.findOne.mockResolvedValue(null);
      await expect(service.resetPassWord('invalid', 'p', 'p')).rejects.toMatchObject({
         statusCode: 400,
      });
   });
   it('hashes reset tokens, saves password changes, clears reset state and returns tokens', async () => {
      model.findOne.mockResolvedValue(user);
      await service.resetPassWord('reset', 'new', 'new');
      expect(model.findOne).toHaveBeenCalledWith({
         passWordResetToken: crypto.createHash('sha256').update('reset').digest('hex'),
         passWordResetExpires: { $gt: expect.any(Number) },
      });
      expect(user.save).toHaveBeenCalledWith({ validateBeforeSave: false });
      expect(user.passWordConfirm).toBe('new');
      expect(user.passWordResetToken).toBeUndefined();
      expect(user.passWordResetExpires).toBeUndefined();
   });
   it('rejects an incorrect current password', async () => {
      model.findById.mockReturnValue({ select: vi.fn().mockResolvedValue(user) });
      user.correctPassword.mockResolvedValue(false);
      await expect(service.updatePassword('1', 'wrong', 'new', 'new')).rejects.toMatchObject({
         statusCode: 401,
      });
      expect(user.save).not.toHaveBeenCalled();
   });
   it('updates passwords through save hooks', async () => {
      model.findById.mockReturnValue({ select: vi.fn().mockResolvedValue(user) });
      expect(await service.updatePassword('1', 'old', 'new', 'new')).toEqual({
         accessToken: 'access',
         refreshToken: 'refresh',
      });
      expect(user.correctPassword).toHaveBeenCalledWith('old', 'hash');
      expect(user.save).toHaveBeenCalledWith();
      expect(user.passWordConfirm).toBe('new');
   });
});
