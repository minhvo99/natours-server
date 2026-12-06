import { describe, expect, it, vi } from 'vitest';
import { Request, Response } from 'express';
import AuthController from './Auth.controller';

const setup = () => {
   const service = {
      signUp: vi.fn(),
      logIn: vi.fn(),
      loginWithGoogle: vi.fn(),
      authorize: vi.fn(),
      restrictTo: vi.fn(),
      forgotPassWord: vi.fn(),
      resetPassWord: vi.fn(),
      updatePassword: vi.fn(),
      activeAccount: vi.fn(),
   };
   const controller = new AuthController(service);
   const req = {
      body: {
         email: 'user@example.com',
         password: 'new-password',
         passWordConfirm: 'new-password',
         passWordCurrent: 'old-password',
         idToken: 'google-token',
      },
      params: { token: 'reset-token' },
      headers: { authorization: 'Bearer access-token' },
      protocol: 'https',
      get: vi.fn().mockReturnValue('example.com'),
      user: { id: 'user-id', role: 'admin' },
   } as unknown as Request;
   const res = { status: vi.fn().mockReturnThis(), json: vi.fn() } as unknown as Response;
   return { controller, service, req, res, next: vi.fn() };
};

describe('AuthController dependency injection', () => {
   it.each([
      ['signUp', 201],
      ['logIn', 200],
      ['loginWithGoogle', 200],
      ['resetPassWord', 200],
      ['updatePassword', 200],
   ] as const)('%s uses its injected service as a detached handler', async (name, status) => {
      const { controller, service, req, res, next } = setup();
      const tokens = { accessToken: 'access', refreshToken: 'refresh' };
      service[name].mockResolvedValue(tokens);
      const handler = controller[name];
      await handler(req as Request<{ token: string }>, res, next);
      const expectedArgs = {
         signUp: [req.body, 'https://example.com/api/v1/user/me'],
         logIn: [req.body.email, req.body.password],
         loginWithGoogle: ['google-token'],
         resetPassWord: ['reset-token', req.body.password, req.body.passWordConfirm],
         updatePassword: [
            'user-id',
            req.body.passWordCurrent,
            req.body.password,
            req.body.passWordConfirm,
         ],
      };
      expect(service[name]).toHaveBeenCalledWith(...expectedArgs[name]);
      expect(res.status).toHaveBeenCalledWith(status);
      expect(res.json).toHaveBeenCalledWith(tokens);
      expect(next).not.toHaveBeenCalled();
   });

   it('authorizes the Bearer token, stores the user and applies injected role checks', async () => {
      const { controller, service, req, res, next } = setup();
      const user = { id: 'authorized-user', role: 'guide' };
      service.authorize.mockResolvedValue(user);
      const { authorization, restrictTo } = controller;
      await authorization(req, res, next);
      expect(service.authorize).toHaveBeenCalledWith('access-token');
      expect((req as any).user).toBe(user);
      restrictTo('admin', 'guide')(req, res, next);
      expect(service.restrictTo).toHaveBeenCalledWith('guide', ['admin', 'guide']);
      expect(next).toHaveBeenCalledTimes(2);
   });

   it('keeps the reset URL and activation response', async () => {
      const { controller, service, req, res, next } = setup();
      await controller.forgotPassWord(req, res, next);
      expect(service.forgotPassWord).toHaveBeenCalledWith(
         req.body.email,
         'https://example.com/api/v1/reset-password',
      );
      expect(res.json).toHaveBeenCalledWith({ status: 'success', message: 'Token sent to mail!' });
      const user = { id: 'activated-user' };
      service.activeAccount.mockResolvedValue(user);
      await controller.activeAccount(req, res, next);
      expect(service.activeAccount).toHaveBeenCalledWith(req.body.email);
      expect(res.json).toHaveBeenCalledWith({
         message: `User with email ${req.body.email} activated successfully!`,
         data: user,
      });
   });

   it('forwards rejected authentication and thrown permission errors', async () => {
      const { controller, service, req, res, next } = setup();
      const error = new Error('denied');
      service.authorize.mockRejectedValue(error);
      await controller.authorization(req, res, next);
      expect(next).toHaveBeenCalledWith(error);
      next.mockClear();
      service.restrictTo.mockImplementation(() => {
         throw error;
      });
      controller.restrictTo('admin')(req, res, next);
      expect(next).toHaveBeenCalledWith(error);
      expect(res.json).not.toHaveBeenCalled();
   });
});
