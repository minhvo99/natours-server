import { expect, test, vi } from 'vitest';
import type { Document, Model } from 'mongoose';
import BaseRepository from './Base.repository';

interface Item extends Document {
   name: string;
}

const fixture = (result: unknown = { _id: 'item-id', name: 'Original' }) => {
   const query = {
      find: vi.fn().mockReturnThis(),
      populate: vi.fn().mockReturnThis(),
      sort: vi.fn().mockReturnThis(),
      select: vi.fn().mockReturnThis(),
      skip: vi.fn().mockReturnThis(),
      limit: vi.fn().mockReturnThis(),
      then: (resolve: (value: unknown) => unknown) => Promise.resolve(result).then(resolve),
   };
   const model = {
      create: vi.fn().mockResolvedValue(result),
      findById: vi.fn().mockReturnValue(query),
      findByIdAndUpdate: vi.fn().mockResolvedValue(result),
      findByIdAndDelete: vi.fn().mockResolvedValue(result),
      find: vi.fn().mockReturnValue(query),
   };
   return { repository: new BaseRepository(model as unknown as Model<Item>, 'Item'), model, query };
};

test('creates and returns the stored document', async () => {
   const { repository, model } = fixture();
   expect(await repository.createOne({ name: 'Original' })).toEqual({
      _id: 'item-id',
      name: 'Original',
   });
   expect(model.create).toHaveBeenCalledWith({ name: 'Original' });
});

test.each(['', 'reviews'])('finds a document with population %j', async (populate) => {
   const { repository, model, query } = fixture();
   expect((await repository.getOne('item-id', populate)).name).toBe('Original');
   expect(model.findById).toHaveBeenCalledWith('item-id');
   if (populate) expect(query.populate).toHaveBeenCalledWith('reviews');
   else expect(query.populate).not.toHaveBeenCalled();
});

test('missing reads return 404', async () => {
   const { repository } = fixture(null);
   await expect(repository.getOne('missing')).rejects.toMatchObject({ statusCode: 404 });
});

test('updates validate input and return the updated document', async () => {
   const { repository, model } = fixture({ name: 'Updated' });
   expect((await repository.updateOne('item-id', { name: 'Updated' })).name).toBe('Updated');
   expect(model.findByIdAndUpdate).toHaveBeenCalledWith(
      'item-id',
      { name: 'Updated' },
      { returnDocument: 'after', runValidators: true },
   );
});

test('empty updates fail before writing and missing updates return 404', async () => {
   const { repository, model } = fixture(null);
   await expect(repository.updateOne('item-id', {})).rejects.toMatchObject({ statusCode: 400 });
   expect(model.findByIdAndUpdate).not.toHaveBeenCalled();
   await expect(repository.updateOne('missing', { name: 'Updated' })).rejects.toMatchObject({
      statusCode: 404,
   });
});

test('deletes and returns the deleted document; missing documents return 404', async () => {
   const { repository, model } = fixture();
   expect((await repository.deleteOne('item-id')).name).toBe('Original');
   expect(model.findByIdAndDelete).toHaveBeenCalledWith('item-id');
   model.findByIdAndDelete.mockResolvedValueOnce(null);
   await expect(repository.deleteOne('missing')).rejects.toMatchObject({ statusCode: 404 });
});

test('lists use the existing filters, sorting, projection and pagination', async () => {
   const { repository, model, query } = fixture([{ name: 'Original' }]);
   const rows = await repository.getAll(
      { price: { gte: '100' }, sort: '-price,name', fields: 'name,price', page: '2', limit: '3' },
      { name: 'Original' },
   );
   expect(rows).toEqual([{ name: 'Original' }]);
   expect(model.find).toHaveBeenCalledWith({ name: 'Original' });
   expect(query.find).toHaveBeenCalledWith({ price: { $gte: '100' } });
   expect(query.sort).toHaveBeenCalledWith('-price name');
   expect(query.select).toHaveBeenCalledWith('name price');
   expect(query.skip).toHaveBeenCalledWith(3);
   expect(query.limit).toHaveBeenCalledWith(3);
});

test('lists default to an unfiltered first page and reject invalid pagination', async () => {
   const { repository, model, query } = fixture([]);
   expect(await repository.getAll()).toEqual([]);
   expect(model.find).toHaveBeenCalledWith({});
   expect(query.skip).toHaveBeenCalledWith(0);
   expect(query.limit).toHaveBeenCalledWith(100);
   await expect(repository.getAll({ page: '0' })).rejects.toMatchObject({ statusCode: 400 });
});

test('database errors propagate without being converted into missing-document errors', async () => {
   const { repository, model } = fixture();
   const error = new Error('Database unavailable');
   model.create.mockRejectedValueOnce(error);
   await expect(repository.createOne({ name: 'Original' })).rejects.toBe(error);
   model.findById.mockImplementationOnce(() => {
      throw error;
   });
   await expect(repository.getOne('item-id')).rejects.toBe(error);
   model.findByIdAndUpdate.mockRejectedValueOnce(error);
   await expect(repository.updateOne('item-id', { name: 'Updated' })).rejects.toBe(error);
   model.findByIdAndDelete.mockRejectedValueOnce(error);
   await expect(repository.deleteOne('item-id')).rejects.toBe(error);
   model.find.mockImplementationOnce(() => {
      throw error;
   });
   await expect(repository.getAll()).rejects.toBe(error);
});
