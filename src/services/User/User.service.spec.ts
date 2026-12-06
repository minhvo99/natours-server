import { beforeEach, describe, expect, it, vi } from 'vitest';
import UserService from './User.service';

const model = { find: vi.fn(), findByIdAndUpdate: vi.fn(), findOneAndUpdate: vi.fn() };
let service: UserService;
beforeEach(() => {
   vi.resetAllMocks();
   service = new UserService(model as any);
});
describe('UserService', () => {
   it('uses the production model by default', () => {
      expect(new UserService()).toBeInstanceOf(UserService);
   });
   it('lists only active users', async () => {
      model.find.mockResolvedValue([{ id: '1' }]);
      expect(await service.getAllUsers()).toEqual([{ id: '1' }]);
      expect(model.find).toHaveBeenCalledWith({ active: { $ne: false } });
   });
   it.each([{ password: 'x' }, { passWordConfirm: 'x' }])(
      'rejects profile password changes %o',
      async (body) => {
         await expect(service.updateMyProfile('1', body)).rejects.toMatchObject({
            statusCode: 400,
         });
         expect(model.findByIdAndUpdate).not.toHaveBeenCalled();
      },
   );
   it('filters profile fields and accepts an uploaded photo', async () => {
      model.findByIdAndUpdate.mockResolvedValue({ name: 'next' });
      expect(
         await service.updateMyProfile(
            '1',
            { name: 'next', email: 'e', role: 'admin', active: false },
            'p.jpeg',
         ),
      ).toEqual({ name: 'next' });
      expect(model.findByIdAndUpdate).toHaveBeenCalledWith(
         '1',
         { name: 'next', email: 'e', photo: 'p.jpeg' },
         { returnDocument: 'after', runValidators: true },
      );
   });
   it('preserves empty-profile update behavior and a missing result', async () => {
      model.findByIdAndUpdate.mockResolvedValue(null);
      expect(await service.updateMyProfile('1', {})).toBeNull();
   });
   it.each([
      { name: { $ne: null } },
      { email: { $regex: '.*' } },
      { name: ['injected'] },
      { email: null },
      { name: 123 },
      { email: false },
   ])('rejects non-string profile fields before querying %o', async (body) => {
      await expect(service.updateMyProfile('1', body)).rejects.toMatchObject({
         statusCode: 400,
      });
      expect(model.findByIdAndUpdate).not.toHaveBeenCalled();
   });
   it('rejects a non-string photo filename before querying', async () => {
      await expect(
         service.updateMyProfile('1', {}, { $ne: null } as unknown as string),
      ).rejects.toMatchObject({ statusCode: 400 });
      expect(model.findByIdAndUpdate).not.toHaveBeenCalled();
   });
   it('does not clear the stored photo for an empty filename', async () => {
      model.findByIdAndUpdate.mockResolvedValue({ photo: 'existing.jpeg' });
      expect(await service.updateMyProfile('1', {}, '')).toEqual({ photo: 'existing.jpeg' });
      expect(model.findByIdAndUpdate).toHaveBeenCalledWith(
         '1',
         {},
         { returnDocument: 'after', runValidators: true },
      );
   });
   it('deactivates without deleting', async () => {
      model.findByIdAndUpdate.mockResolvedValue({ active: true });
      await service.deactivateAccount('1');
      expect(model.findByIdAndUpdate).toHaveBeenCalledWith('1', { active: false });
   });
   it('rejects deactivation of a missing user', async () => {
      model.findByIdAndUpdate.mockResolvedValue(null);
      await expect(service.deactivateAccount('1')).rejects.toMatchObject({
         statusCode: 404,
         message: 'User with id 1 does not exist',
      });
   });
   it('reactivates an account by email', async () => {
      model.findOneAndUpdate.mockResolvedValue({ email: 'e' });
      expect(await service.activeAccount('e')).toEqual({ email: 'e' });
      expect(model.findOneAndUpdate).toHaveBeenCalledWith({ email: 'e' }, { active: true });
   });
   it('rejects reactivation of a missing account', async () => {
      model.findOneAndUpdate.mockResolvedValue(null);
      await expect(service.activeAccount('e')).rejects.toMatchObject({
         statusCode: 404,
         message: 'User with email e does not exist',
      });
   });
   it('propagates database failures', async () => {
      model.find.mockRejectedValue(new Error('database unavailable'));
      await expect(service.getAllUsers()).rejects.toThrow('database unavailable');
   });
});
