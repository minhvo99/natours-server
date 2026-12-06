import { afterEach, expect, test, vi } from 'vitest';
import { Types } from 'mongoose';
import bcrypt from 'bcryptjs';
import User from '../src/model/User.model';

afterEach(() => vi.restoreAllMocks());

test('save and find hooks preserve password hashing, identity and token invalidation', async () => {
   const id = new Types.ObjectId();
   vi.spyOn(User.collection, 'insertOne').mockResolvedValue({
      acknowledged: true,
      insertedId: id,
   });
   vi.spyOn(User.collection, 'updateOne').mockResolvedValue({
      acknowledged: true,
      matchedCount: 1,
      modifiedCount: 1,
      upsertedCount: 0,
      upsertedId: null,
   });
   const user = new User({
      _id: id,
      name: 'Password hook test',
      email: 'password-hook@example.test',
      password: 'Original-password-123!',
      passWordConfirm: 'Original-password-123!',
   });
   await user.save();
   expect(user.id).toBe(String(id));
   expect(bcrypt.getRounds(user.password)).toBe(12);
   expect(await user.correctPassword('Original-password-123!', user.password)).toBe(true);
   expect(user.passWordConfirm).toBeUndefined();
   expect(user.passWordChangeAt).toBeUndefined();

   const originalHash = user.password;
   user.name = 'Updated profile name';
   await user.save({ validateBeforeSave: false });
   expect(user.password).toBe(originalHash);
   expect(user.passWordChangeAt).toBeUndefined();

   user.password = 'Changed-password-123!';
   user.passWordConfirm = user.password;
   await user.save();
   expect(user.password).not.toBe(originalHash);
   expect(await user.correctPassword('Changed-password-123!', user.password)).toBe(true);
   expect(user.passWordChangeAt).toBeInstanceOf(Date);
   const now = Math.floor(Date.now() / 1000);
   expect(user.changePasswordAfter(now - 120)).toBe(true);
   expect(user.changePasswordAfter(now + 120)).toBe(false);

   const find = vi.spyOn(User.collection, 'findOne').mockResolvedValue({
      _id: id,
      name: user.name,
      email: user.email,
      password: user.password,
      active: true,
   });
   const found = await User.findById(id).select('+password +active');
   expect(found?.password).toBe(user.password);
   expect(found?.active).toBe(true);
   expect(find.mock.calls[0][1]?.projection).toMatchObject({ __v: 0 });
});

test('password confirmation errors reject before the database write', async () => {
   const insert = vi.spyOn(User.collection, 'insertOne');
   const user = new User({
      name: 'Invalid confirmation',
      email: 'invalid-password@example.test',
      password: 'Valid-password-123!',
      passWordConfirm: 'Different-password-123!',
   });
   await expect(user.save()).rejects.toThrow('Passwords are not the same');
   expect(insert).not.toHaveBeenCalled();
});
