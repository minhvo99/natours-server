import { describe, expect, it, vi } from 'vitest';
import { Request, Response } from 'express';
import UserController from './User.controller';

const setup = () => {
   const service = {
      getAllUsers: vi.fn(),
      getOne: vi.fn(),
      updateMyProfile: vi.fn(),
      deactivateAccount: vi.fn(),
   };
   const controller = new UserController(service);
   const req = {
      params: { id: 'requested-id' },
      body: { name: 'Updated name' },
      user: { id: 'current-id' },
      file: { filename: 'photo.jpeg' },
   } as unknown as Request;
   const res = { status: vi.fn().mockReturnThis(), json: vi.fn() } as unknown as Response;
   return { controller, service, req, res, next: vi.fn() };
};

describe('UserController dependency injection', () => {
   it('uses the injected user service from detached list and lookup handlers', async () => {
      const { controller, service, req, res, next } = setup();
      const users = [{ id: 'user-id' }];
      service.getAllUsers.mockResolvedValue(users);
      service.getOne.mockResolvedValue(users[0]);
      const { getAllUsers, getUserbyId, getCurrentUser } = controller;
      await getAllUsers(req, res, next);
      expect(service.getAllUsers).toHaveBeenCalledWith();
      expect(res.status).toHaveBeenCalledWith(200);
      expect(res.json).toHaveBeenCalledWith({
         message: 'Get all users successfully!',
         total: 1,
         data: users,
      });
      getCurrentUser(req, res, next);
      await getUserbyId(req, res, next);
      expect(service.getOne).toHaveBeenCalledWith('current-id');
      expect(res.json).toHaveBeenCalledWith({
         message: 'Get get user successfully!',
         data: users[0],
      });
   });

   it('passes the current user, body and uploaded filename to the profile service', async () => {
      const { controller, service, req, res, next } = setup();
      const user = { name: 'Updated name' };
      service.updateMyProfile.mockResolvedValue(user);
      const { updateMyProfile } = controller;
      await updateMyProfile(req, res, next);
      expect(service.updateMyProfile).toHaveBeenCalledWith('current-id', req.body, 'photo.jpeg');
      expect(res.status).toHaveBeenCalledWith(200);
      expect(res.json).toHaveBeenCalledWith({ status: 'success', user });
   });

   it('deactivates the current user and keeps the deletion response', async () => {
      const { controller, service, req, res, next } = setup();
      const { deleteUser } = controller;
      await deleteUser(req, res, next);
      expect(service.deactivateAccount).toHaveBeenCalledWith('current-id');
      expect(res.status).toHaveBeenCalledWith(204);
      expect(res.json).toHaveBeenCalledWith({
         message: 'User with id current-id deleted successfully!',
         data: null,
      });
   });

   it('forwards injected service rejection and skips resizing when no photo was uploaded', async () => {
      const { controller, service, req, res, next } = setup();
      const error = new Error('profile failed');
      service.updateMyProfile.mockRejectedValue(error);
      await controller.updateMyProfile(req, res, next);
      expect(next).toHaveBeenCalledWith(error);
      expect(res.json).not.toHaveBeenCalled();
      next.mockClear();
      delete req.file;
      await controller.reSizephoto(req, res, next);
      expect(next).toHaveBeenCalledWith();
   });
});
