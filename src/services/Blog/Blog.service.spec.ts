import { beforeEach, describe, expect, it, vi } from 'vitest';
import BlogService from './Blog.service';

const model = {
   find: vi.fn(),
   findOne: vi.fn(),
};
let service: BlogService;
beforeEach(() => {
   vi.resetAllMocks();
   service = new BlogService(model as any);
});

const chainable = (result: unknown) => ({
   find: vi.fn().mockReturnThis(),
   sort: vi.fn().mockReturnThis(),
   select: vi.fn().mockReturnThis(),
   skip: vi.fn().mockReturnThis(),
   limit: vi.fn().mockResolvedValue(result),
});

describe('BlogService', () => {
   it('lists only published posts and keeps list features working', async () => {
      const query = chainable([{ title: 'Alps' }]);
      model.find.mockReturnValue(query);
      expect(await service.getPublished({ sort: 'title' })).toEqual([{ title: 'Alps' }]);
      expect(model.find).toHaveBeenCalledWith({ status: 'published' });
      expect(query.sort).toHaveBeenCalledWith('title');
   });

   it('ignores client status filters so drafts cannot leak', async () => {
      const query = chainable([]);
      model.find.mockReturnValue(query);
      await service.getPublished({ status: 'draft', title: 'Alps' });
      expect(model.find).toHaveBeenCalledWith({ status: 'published' });
      expect(query.find).toHaveBeenCalledWith({ title: 'Alps' });
   });

   it('returns a published post by slug', async () => {
      model.findOne.mockResolvedValue({ title: 'Alps' });
      expect(await service.getPublishedBySlug('alps')).toEqual({ title: 'Alps' });
      expect(model.findOne).toHaveBeenCalledWith({ slug: 'alps', status: 'published' });
   });

   it('hides drafts and unknown slugs behind 404', async () => {
      model.findOne.mockResolvedValue(null);
      await expect(service.getPublishedBySlug('nope')).rejects.toMatchObject({ statusCode: 404 });
   });

   it('propagates database failures', async () => {
      model.findOne.mockRejectedValue(new Error('offline'));
      await expect(service.getPublishedBySlug('alps')).rejects.toThrow('offline');
   });

   it('uses the production model by default', () =>
      expect(new BlogService()).toBeInstanceOf(BlogService));
});
