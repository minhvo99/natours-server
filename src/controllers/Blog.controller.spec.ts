import { describe, expect, it, vi } from 'vitest';
import type { NextFunction, Request, Response } from 'express';
import BlogController from './Blog.controller';

const cases = [
   [
      'getPublishedBlogs',
      'getPublished',
      [{ limit: '3' }],
      ['blog'],
      200,
      { message: 'Get all blog successfully!', total: 1, data: ['blog'] },
   ],
   [
      'getAllBlogs',
      'getAll',
      [{ limit: '3' }],
      ['blog'],
      200,
      { message: 'Get all blog successfully!', total: 1, data: ['blog'] },
   ],
   [
      'getBlogBySlug',
      'getPublishedBySlug',
      ['my-post'],
      'blog',
      200,
      { message: 'Get blog successfully!', data: 'blog' },
   ],
   [
      'createBlog',
      'createOne',
      [{ title: 'Alps', author: 'user-id' }],
      'blog',
      201,
      { message: 'Create a new Blog successfully!', data: 'blog' },
   ],
   [
      'updateBlog',
      'updateOne',
      ['blog-id', { title: 'Alps' }],
      'blog',
      200,
      { message: 'Update Blog successfully!', data: 'blog' },
   ],
   [
      'deleteBlog',
      'deleteOne',
      ['blog-id'],
      'blog',
      204,
      { message: 'Delete blog id: blog-id successfully!', data: null },
   ],
] as const;

const request = () =>
   ({
      params: { id: 'blog-id', slug: 'my-post' },
      query: { limit: '3' },
      body: { title: 'Alps', author: 'forged' },
      user: { id: 'user-id' },
   }) as unknown as Request;

const fakeService = () => ({
   getPublished: vi.fn(),
   getPublishedBySlug: vi.fn(),
   getAll: vi.fn(),
   createOne: vi.fn(),
   updateOne: vi.fn(),
   deleteOne: vi.fn(),
});

describe('BlogController dependency injection', () => {
   it.each(cases)(
      '%s uses its injected service when detached',
      async (handlerName, method, args, result, status, body) => {
         const service = fakeService();
         service[method].mockResolvedValue(result);
         const handler = new BlogController(service)[handlerName];
         const json = vi.fn();
         const response = { status: vi.fn().mockReturnValue({ json }) };
         const next = vi.fn();
         handler(request(), response as unknown as Response, next);
         await vi.waitFor(() => expect(json).toHaveBeenCalledWith(body));
         expect(service[method]).toHaveBeenCalledWith(...args);
         expect(response.status).toHaveBeenCalledWith(status);
         expect(next).not.toHaveBeenCalled();
      },
   );

   it.each(cases)('%s forwards service failures to next', async (handlerName, method) => {
      const service = fakeService();
      const error = new Error('service failure');
      service[method].mockRejectedValue(error);
      const handler = new BlogController(service)[handlerName];
      const next = vi.fn<NextFunction>();
      const status = vi.fn();
      handler(request(), { status } as unknown as Response, next);
      await vi.waitFor(() => expect(next).toHaveBeenCalledWith(error));
      expect(status).not.toHaveBeenCalled();
   });

   it('always takes the author from the authenticated account, never the body', async () => {
      const service = fakeService();
      service.createOne.mockResolvedValue('blog');
      service.updateOne.mockResolvedValue('blog');
      const controller = new BlogController(service);
      const json = vi.fn();
      const response = { status: vi.fn().mockReturnValue({ json }) } as unknown as Response;
      controller.createBlog(request(), response, vi.fn());
      await vi.waitFor(() =>
         expect(service.createOne).toHaveBeenCalledWith({ title: 'Alps', author: 'user-id' }),
      );
      controller.updateBlog(request(), response, vi.fn());
      await vi.waitFor(() =>
         expect(service.updateOne).toHaveBeenCalledWith('blog-id', { title: 'Alps' }),
      );
   });
});
