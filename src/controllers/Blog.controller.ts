import { Request } from 'express';
import type BlogService from '../services/Blog/Blog.service';
import { catchAsync } from '../utils/catchAsync';
import type { IUser } from '../constans/User';

export default class BlogController {
   constructor(
      private readonly service: Pick<
         BlogService,
         'getPublished' | 'getPublishedBySlug' | 'getAll' | 'createOne' | 'updateOne' | 'deleteOne'
      >,
   ) {}

   getPublishedBlogs = catchAsync(async (req, res) => {
      const blogs = await this.service.getPublished(req.query);
      res.status(200).json({
         message: 'Get all blog successfully!',
         total: blogs.length,
         data: blogs,
      });
   });

   getAllBlogs = catchAsync(async (req, res) => {
      const blogs = await this.service.getAll(req.query);
      res.status(200).json({
         message: 'Get all blog successfully!',
         total: blogs.length,
         data: blogs,
      });
   });

   getBlogBySlug = catchAsync(async (req, res) => {
      const blog = await this.service.getPublishedBySlug(req.params.slug as string);
      res.status(200).json({ message: 'Get blog successfully!', data: blog });
   });

   createBlog = catchAsync(async (req, res) => {
      const blog = await this.service.createOne({
         ...req.body,
         author: (req as Request & { user: IUser }).user.id,
      });
      res.status(201).json({ message: 'Create a new Blog successfully!', data: blog });
   });

   updateBlog = catchAsync(async (req, res) => {
      const data = { ...req.body };
      delete data.author;
      const blog = await this.service.updateOne(req.params.id as string, data);
      res.status(200).json({ message: 'Update Blog successfully!', data: blog });
   });

   deleteBlog = catchAsync(async (req, res) => {
      await this.service.deleteOne(req.params.id as string);
      res.status(204).json({
         message: `Delete blog id: ${req.params.id} successfully!`,
         data: null,
      });
   });
}
