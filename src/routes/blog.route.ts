import express from 'express';
import AuthController from '../controllers/Auth.controller';
import BlogController from '../controllers/Blog.controller';

export default class BlogRoute {
   readonly router = express.Router();

   constructor(
      private readonly controller: BlogController,
      private readonly auth: AuthController,
   ) {
      /**
       * @openapi
       * /blog:
       *   get:
       *     tags:
       *       - Blogs
       *     summary: List published blog posts
       *     description: >-
       *       Public. Returns published posts only; client status filters are ignored. Supports field
       *       filters, sorting, field selection, and pagination. total is the number of results on the
       *       current page.
       *     parameters:
       *       - name: page
       *         in: query
       *         schema:
       *           type: integer
       *           minimum: 1
       *           default: 1
       *       - name: limit
       *         in: query
       *         schema:
       *           type: integer
       *           minimum: 1
       *           maximum: 100
       *           default: 100
       *       - name: sort
       *         in: query
       *         description: Comma-separated fields; prefix a field with - for descending order.
       *         schema:
       *           type: string
       *           example: '-createdAt'
       *       - name: fields
       *         in: query
       *         description: Select fields using a comma-separated list.
       *         schema:
       *           type: string
       *           example: title,summary,slug
       *     responses:
       *       '200':
       *         description: Published blog post list.
       *         content:
       *           application/json:
       *             schema:
       *               type: object
       *               properties:
       *                 message:
       *                   type: string
       *                 total:
       *                   type: integer
       *                 data:
       *                   type: array
       *                   items:
       *                     $ref: '#/components/schemas/Blog'
       *       '400':
       *         $ref: '#/components/responses/BadRequest'
       *   post:
       *     tags:
       *       - Blogs
       *     summary: Create a blog post
       *     description: >-
       *       admin and lead-guide only. author is always taken from the authenticated account. New posts
       *       default to draft; the slug is generated from the title.
       *     security:
       *       - bearerAuth: []
       *     requestBody:
       *       required: true
       *       content:
       *         application/json:
       *           schema:
       *             $ref: '#/components/schemas/BlogInput'
       *     responses:
       *       '201':
       *         description: Blog post details.
       *         content:
       *           application/json:
       *             schema:
       *               type: object
       *               properties:
       *                 message:
       *                   type: string
       *                 data:
       *                   $ref: '#/components/schemas/Blog'
       *       '400':
       *         $ref: '#/components/responses/BadRequest'
       *       '401':
       *         $ref: '#/components/responses/Unauthorized'
       *       '403':
       *         $ref: '#/components/responses/Forbidden'
       */
      this.router
         .route('/')
         .get(this.controller.getPublishedBlogs)
         .post(
            this.auth.authorization,
            this.auth.restrictTo('admin', 'lead-guide'),
            this.controller.createBlog,
         );

      /**
       * @openapi
       * /blog/admin:
       *   get:
       *     tags:
       *       - Blogs
       *     summary: List all blog posts including drafts
       *     description: >-
       *       admin and lead-guide only. Supports the same filters, sorting, field selection, and
       *       pagination as the public list.
       *     security:
       *       - bearerAuth: []
       *     responses:
       *       '200':
       *         description: Blog post list including drafts.
       *         content:
       *           application/json:
       *             schema:
       *               type: object
       *               properties:
       *                 message:
       *                   type: string
       *                 total:
       *                   type: integer
       *                 data:
       *                   type: array
       *                   items:
       *                     $ref: '#/components/schemas/Blog'
       *       '400':
       *         $ref: '#/components/responses/BadRequest'
       *       '401':
       *         $ref: '#/components/responses/Unauthorized'
       *       '403':
       *         $ref: '#/components/responses/Forbidden'
       */
      this.router.get(
         '/admin',
         this.auth.authorization,
         this.auth.restrictTo('admin', 'lead-guide'),
         this.controller.getAllBlogs,
      );

      /**
       * @openapi
       * /blog/{slug}:
       *   parameters:
       *     - name: slug
       *       in: path
       *       required: true
       *       description: URL slug generated from the post title.
       *       schema:
       *         type: string
       *   get:
       *     tags:
       *       - Blogs
       *     summary: Get a published blog post by slug
       *     description: Public. Drafts and unknown slugs return 404.
       *     responses:
       *       '200':
       *         description: Blog post details.
       *         content:
       *           application/json:
       *             schema:
       *               type: object
       *               properties:
       *                 message:
       *                   type: string
       *                 data:
       *                   $ref: '#/components/schemas/Blog'
       *       '404':
       *         $ref: '#/components/responses/NotFound'
       */
      this.router.get('/:slug', this.controller.getBlogBySlug);

      /**
       * @openapi
       * /blog/{id}:
       *   parameters:
       *     - name: id
       *       in: path
       *       required: true
       *       description: MongoDB ID of the blog post.
       *       schema:
       *         type: string
       *         pattern: ^[a-fA-F0-9]{24}$
       *   patch:
       *     tags:
       *       - Blogs
       *     summary: Update a blog post
       *     description: >-
       *       admin and lead-guide only. Set status to published to make a post public. author cannot be
       *       changed; the slug is not regenerated on title changes.
       *     security:
       *       - bearerAuth: []
       *     requestBody:
       *       required: true
       *       content:
       *         application/json:
       *           schema:
       *             $ref: '#/components/schemas/BlogUpdateInput'
       *     responses:
       *       '200':
       *         description: Updated blog post.
       *         content:
       *           application/json:
       *             schema:
       *               type: object
       *               properties:
       *                 message:
       *                   type: string
       *                 data:
       *                   $ref: '#/components/schemas/Blog'
       *       '400':
       *         $ref: '#/components/responses/BadRequest'
       *       '401':
       *         $ref: '#/components/responses/Unauthorized'
       *       '403':
       *         $ref: '#/components/responses/Forbidden'
       *       '404':
       *         $ref: '#/components/responses/NotFound'
       *   delete:
       *     tags:
       *       - Blogs
       *     summary: Delete a blog post
       *     description: admin and lead-guide only.
       *     security:
       *       - bearerAuth: []
       *     responses:
       *       '204':
       *         description: Deleted; no response body.
       *       '401':
       *         $ref: '#/components/responses/Unauthorized'
       *       '403':
       *         $ref: '#/components/responses/Forbidden'
       *       '404':
       *         $ref: '#/components/responses/NotFound'
       */
      this.router
         .route('/:id')
         .patch(
            this.auth.authorization,
            this.auth.restrictTo('admin', 'lead-guide'),
            this.controller.updateBlog,
         )
         .delete(
            this.auth.authorization,
            this.auth.restrictTo('admin', 'lead-guide'),
            this.controller.deleteBlog,
         );
   }
}
