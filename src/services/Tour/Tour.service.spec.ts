import { beforeEach, describe, expect, it, vi } from 'vitest';
import mongoose from 'mongoose';
import Tour from '../../model/Tour.model';
import TourService from './Tour.service';
import { mkdir, unlink, writeFile } from 'node:fs/promises';
import sharp from 'sharp';
import logger from '../../logger/winston';

vi.mock('node:fs/promises', () => ({ mkdir: vi.fn(), unlink: vi.fn(), writeFile: vi.fn() }));
vi.mock('sharp', () => ({ default: vi.fn() }));
vi.mock('../../logger/winston', () => ({ default: { error: vi.fn() } }));

const image = { buffer: Buffer.from('image') };
const validTour = {
   name: 'The Forest Hiker',
   duration: 5,
   maxGroupSize: 10,
   difficulty: 'easy',
   price: 100,
   summary: 'summary',
   description: 'description',
   imageCover: 'cover.jpeg',
};

describe('TourService', () => {
   let model: any;
   let service: TourService;
   let doc: any;
   beforeEach(() => {
      vi.resetAllMocks();
      doc = { set: vi.fn(), save: vi.fn() };
      model = {
         schema: Tour.schema,
         findById: vi.fn().mockReturnValue({ setOptions: vi.fn().mockResolvedValue(doc) }),
         aggregate: vi.fn().mockResolvedValue(['result']),
         find: vi.fn().mockResolvedValue(['tour']),
      };
      service = new TourService(model);
      const transform: any = {
         resize: vi.fn().mockReturnThis(),
         jpeg: vi.fn().mockReturnThis(),
         toBuffer: vi.fn().mockResolvedValue(Buffer.from('jpeg')),
      };
      vi.mocked(sharp).mockReturnValue(transform);
   });
   it('defaults to the real model and populates reviews', async () => {
      const query: any = Promise.resolve(doc);
      query.populate = vi.fn();
      const find = vi.spyOn(Tour, 'findById').mockReturnValue(query);
      expect(await new TourService().getOne('id')).toBe(doc);
      expect(query.populate).toHaveBeenCalledWith('reviews');
      find.mockRestore();
   });
   it.each([
      {},
      { unknown: 1 },
      { _id: 'id' },
      { __v: 1 },
      { slug: 'slug' },
      { createdAt: new Date() },
   ])('rejects noneditable updates %j', async (data) => {
      await expect(service.updateOne('id', data)).rejects.toMatchObject({ statusCode: 400 });
      expect(model.findById).not.toHaveBeenCalled();
   });
   it('returns 404 without writing images', async () => {
      model.findById.mockReturnValue({ setOptions: vi.fn().mockResolvedValue(null) });
      await expect(
         service.updateOne('missing', { price: 10 }, { imageCover: [image] }),
      ).rejects.toMatchObject({ statusCode: 404 });
      expect(writeFile).not.toHaveBeenCalled();
   });
   it('updates a complete document with secret visibility and save validation', async () => {
      expect(await service.updateOne('id', { price: 25 })).toBe(doc);
      expect(model.findById().setOptions).toHaveBeenCalledWith({ includeSecretTours: true });
      expect(doc.set).toHaveBeenCalledWith({ price: 25 });
      expect(doc.save).toHaveBeenCalledOnce();
      expect(mkdir).not.toHaveBeenCalled();
   });
   it.each([
      { imageCover: [image] },
      { images: [image, image] },
      { imageCover: [image], images: [image] },
   ])('supports independent image uploads %j', async (files) => {
      await service.updateOne('id', {}, files);
      expect(writeFile).toHaveBeenCalledTimes(
         (files.imageCover?.length || 0) + (files.images?.length || 0),
      );
      const changes = doc.set.mock.calls[0][0];
      if (files.imageCover) expect(changes.imageCover).toMatch(/^tour-id-.*-cover.jpeg$/);
      if (files.images) expect(changes.images).toHaveLength(files.images.length);
      expect(unlink).not.toHaveBeenCalled();
   });
   it('cleans every attempted image on save failure and reports version conflicts', async () => {
      doc.save.mockRejectedValue(
         new mongoose.Error.VersionError(new Tour(validTour), 1, ['price']),
      );
      await expect(
         service.updateOne('id', {}, { imageCover: [image], images: [image, image] }),
      ).rejects.toMatchObject({ statusCode: 409 });
      expect(unlink).toHaveBeenCalledTimes(3);
   });
   it('cleans attempted writes after image decoding fails and tolerates missing files', async () => {
      vi.mocked(sharp).mockImplementation(() => {
         throw new Error('decode');
      });
      vi.mocked(unlink).mockRejectedValue(Object.assign(new Error('missing'), { code: 'ENOENT' }));
      await expect(service.updateOne('id', {}, { imageCover: [image] })).rejects.toMatchObject({
         statusCode: 400,
      });
      expect(unlink).toHaveBeenCalledOnce();
      expect(logger.error).not.toHaveBeenCalled();
   });
   it('finishes earlier writes and logs cleanup failures while preserving the original failure', async () => {
      const error = new Error('disk full');
      vi.mocked(writeFile).mockResolvedValueOnce().mockRejectedValueOnce(error);
      vi.mocked(unlink).mockRejectedValue(new Error('permission'));
      await expect(service.updateOne('id', {}, { images: [image, image, image] })).rejects.toBe(
         error,
      );
      expect(unlink).toHaveBeenCalledTimes(2);
      expect(logger.error).toHaveBeenCalledTimes(2);
   });
   it('propagates mkdir and validation failures', async () => {
      const error = new Error('failure');
      vi.mocked(mkdir).mockRejectedValueOnce(error);
      await expect(service.updateOne('id', {}, { imageCover: [image] })).rejects.toBe(error);
      doc.save.mockRejectedValueOnce(error);
      await expect(service.updateOne('id', { price: 10 })).rejects.toBe(error);
   });
   it.each([
      { price: -1 },
      { price: Infinity },
      { duration: 0 },
      { duration: Infinity },
      { maxGroupSize: 1.5 },
      { priceDiscount: 150 },
   ])('retains schema numeric validation %j', async (changes) => {
      const tour = new Tour(validTour);
      model.findById.mockReturnValue({ setOptions: vi.fn().mockResolvedValue(tour) });
      await expect(service.updateOne('id', changes)).rejects.toBeInstanceOf(
         mongoose.Error.ValidationError,
      );
   });
   it('builds stats and monthly pipelines', async () => {
      expect(await service.getTourStats()).toEqual(['result']);
      expect(model.aggregate.mock.calls[0][0]).toEqual(
         expect.arrayContaining([
            { $match: { ratingsAverage: { $gte: 4.5 } } },
            { $sort: { avgPrice: 1 } },
         ]),
      );
      expect(await service.getMonthlyPlan('2026')).toEqual(['result']);
      expect(model.aggregate.mock.calls[1][0][1].$match.$expr.$and[0].$gte[1]).toEqual(
         new Date('2026-01-01'),
      );
   });
   it.each(['mi', 'km'])('builds geo queries in %s', async (unit) => {
      expect(await service.getTourWithin('10', '12,34', unit)).toEqual(['tour']);
      expect(model.find).toHaveBeenCalledWith({
         startLocation: {
            $geoWithin: { $centerSphere: [['34', '12'], 10 / (unit === 'mi' ? 3963.2 : 6378.1)] },
         },
      });
      expect(await service.getDistances('12,34', unit)).toEqual(['result']);
      expect(model.aggregate.mock.calls[0][0][0].$geoNear).toMatchObject({
         near: { coordinates: [34, 12] },
         distanceMultiplier: unit === 'mi' ? 0.000621371 : 0.001,
      });
   });
   it.each(['', '12', ',34', '12,'])('rejects missing coordinates %j', async (latlng) => {
      await expect(service.getTourWithin('10', latlng, 'km')).rejects.toMatchObject({
         statusCode: 400,
      });
      await expect(service.getDistances(latlng, 'km')).rejects.toMatchObject({ statusCode: 400 });
   });
   it('propagates query failures', async () => {
      const error = new Error('database');
      model.aggregate.mockRejectedValue(error);
      model.find.mockRejectedValue(error);
      await expect(service.getTourStats()).rejects.toBe(error);
      await expect(service.getMonthlyPlan('2026')).rejects.toBe(error);
      await expect(service.getDistances('1,2', 'mi')).rejects.toBe(error);
      await expect(service.getTourWithin('10', '1,2', 'km')).rejects.toBe(error);
   });
});
