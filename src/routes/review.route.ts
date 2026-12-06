import express from 'express';
import AuthController from '../controllers/Auth.controller';
import ReviewController from '../controllers/Review.controller';

export default class ReviewRoute {
   readonly router = express.Router({ mergeParams: true });

   constructor(
      private readonly controller: ReviewController,
      private readonly auth: AuthController,
   ) {
      /**
       * @openapi
       * /review:
       *   get:
       *     tags:
       *       - Reviews
       *     summary: List reviews
       *     description: >-
       *       Authentication required. Supports field filters such as rating[gte]=4, sorting, field
       *       selection, and pagination. total is the number of results on the current page.
       *     security:
       *       - bearerAuth: []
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
       *           example: tour,user,createdAt
       *     responses:
       *       '200':
       *         description: Review list.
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
       *                     $ref: '#/components/schemas/Review'
       *       '400':
       *         $ref: '#/components/responses/BadRequest'
       *       '401':
       *         $ref: '#/components/responses/Unauthorized'
       *       '403':
       *         $ref: '#/components/responses/Forbidden'
       *       '404':
       *         $ref: '#/components/responses/NotFound'
       *   post:
       *     tags:
       *       - Reviews
       *     summary: Create a review
       *     description: >-
       *       guest only. user is always taken from the authenticated account; each tour/user pair can have
       *       only one review.
       *     security:
       *       - bearerAuth: []
       *     requestBody:
       *       required: true
       *       content:
       *         application/json:
       *           schema:
       *             $ref: '#/components/schemas/ReviewInput'
       *     responses:
       *       '201':
       *         description: Review details.
       *         content:
       *           application/json:
       *             schema:
       *               type: object
       *               properties:
       *                 message:
       *                   type: string
       *                 data:
       *                   $ref: '#/components/schemas/Review'
       *       '400':
       *         $ref: '#/components/responses/BadRequest'
       *       '401':
       *         $ref: '#/components/responses/Unauthorized'
       *       '403':
       *         $ref: '#/components/responses/Forbidden'
       *       '404':
       *         $ref: '#/components/responses/NotFound'
       * /tour/{id}/reviews:
       *   parameters:
       *     - name: id
       *       in: path
       *       required: true
       *       description: Tour ID used to filter or create reviews.
       *       schema:
       *         type: string
       *         pattern: ^[a-fA-F0-9]{24}$
       *   get:
       *     tags:
       *       - Reviews
       *     summary: List reviews for a tour
       *     description: >-
       *       Authentication required. Supports field filters such as rating[gte]=4, sorting, field
       *       selection, and pagination. total is the number of results on the current page. The list is
       *       filtered by the tour ID in the URL.
       *     security:
       *       - bearerAuth: []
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
       *           example: tour,user,createdAt
       *     responses:
       *       '200':
       *         description: Review list.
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
       *                     $ref: '#/components/schemas/Review'
       *       '400':
       *         $ref: '#/components/responses/BadRequest'
       *       '401':
       *         $ref: '#/components/responses/Unauthorized'
       *       '403':
       *         $ref: '#/components/responses/Forbidden'
       *       '404':
       *         $ref: '#/components/responses/NotFound'
       *   post:
       *     tags:
       *       - Reviews
       *     summary: Create a review through a tour URL
       *     description: >-
       *       guest only. user is always taken from the authenticated account; each tour/user pair can have
       *       only one review. If the body omits tour, the tour ID is taken from the URL; otherwise, the
       *       body takes precedence.
       *     security:
       *       - bearerAuth: []
       *     requestBody:
       *       required: true
       *       content:
       *         application/json:
       *           schema:
       *             $ref: '#/components/schemas/NestedReviewInput'
       *     responses:
       *       '201':
       *         description: Review details.
       *         content:
       *           application/json:
       *             schema:
       *               type: object
       *               properties:
       *                 message:
       *                   type: string
       *                 data:
       *                   $ref: '#/components/schemas/Review'
       *       '400':
       *         $ref: '#/components/responses/BadRequest'
       *       '401':
       *         $ref: '#/components/responses/Unauthorized'
       *       '403':
       *         $ref: '#/components/responses/Forbidden'
       *       '404':
       *         $ref: '#/components/responses/NotFound'
       */
      this.router
         .route('/')
         .get(this.auth.authorization, this.controller.getAllReviews)
         .post(
            this.auth.authorization,
            this.auth.restrictTo('guest'),
            this.controller.setUserandIdUser,
            this.controller.createReview,
         );

      /**
       * @openapi
       * /review/{id}:
       *   parameters:
       *     - name: id
       *       in: path
       *       required: true
       *       description: MongoDB ID of the resource.
       *       schema:
       *         type: string
       *         pattern: ^[a-fA-F0-9]{24}$
       *   get:
       *     tags:
       *       - Reviews
       *     summary: Get a review by ID
       *     security:
       *       - bearerAuth: []
       *     responses:
       *       '200':
       *         description: Review details.
       *         content:
       *           application/json:
       *             schema:
       *               type: object
       *               properties:
       *                 message:
       *                   type: string
       *                 data:
       *                   $ref: '#/components/schemas/Review'
       *       '400':
       *         $ref: '#/components/responses/BadRequest'
       *       '401':
       *         $ref: '#/components/responses/Unauthorized'
       *       '403':
       *         $ref: '#/components/responses/Forbidden'
       *       '404':
       *         $ref: '#/components/responses/NotFound'
       *   patch:
       *     tags:
       *       - Reviews
       *     summary: Update a review
       *     description: >-
       *       guest authors only. Only review and rating can be updated; at least one field is required.
       *       Returns 404 for missing reviews or reviews belonging to another user.
       *       The response places the review in data.tour.
       *     security:
       *       - bearerAuth: []
       *     requestBody:
       *       required: true
       *       content:
       *         application/json:
       *           schema:
       *             $ref: '#/components/schemas/ReviewUpdate'
       *     responses:
       *       '200':
       *         description: Updated review.
       *         content:
       *           application/json:
       *             schema:
       *               type: object
       *               properties:
       *                 message:
       *                   type: string
       *                 data:
       *                   type: object
       *                   properties:
       *                     tour:
       *                       $ref: '#/components/schemas/Review'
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
       *       - Reviews
       *     summary: Delete a review
       *     description: guest authors only. Returns 404 for missing reviews or reviews belonging to another user.
       *     security:
       *       - bearerAuth: []
       *     responses:
       *       '204':
       *         description: Deleted; no response body.
       *       '400':
       *         $ref: '#/components/responses/BadRequest'
       *       '401':
       *         $ref: '#/components/responses/Unauthorized'
       *       '403':
       *         $ref: '#/components/responses/Forbidden'
       *       '404':
       *         $ref: '#/components/responses/NotFound'
       * /tour/{id}/reviews/{reviewId}:
       *   parameters:
       *     - name: id
       *       in: path
       *       required: true
       *       description: >-
       *         Tour ID in the URL. The child router currently overwrites it with its own id parameter;
       *         review membership in this tour is not checked.
       *       schema:
       *         type: string
       *         pattern: ^[a-fA-F0-9]{24}$
       *     - name: reviewId
       *       in: path
       *       required: true
       *       description: Review ID; the router actually reads req.params.id.
       *       schema:
       *         type: string
       *         pattern: ^[a-fA-F0-9]{24}$
       *   get:
       *     tags:
       *       - Reviews
       *     summary: Get a review by ID
       *     security:
       *       - bearerAuth: []
       *     responses:
       *       '200':
       *         description: Review details.
       *         content:
       *           application/json:
       *             schema:
       *               type: object
       *               properties:
       *                 message:
       *                   type: string
       *                 data:
       *                   $ref: '#/components/schemas/Review'
       *       '400':
       *         $ref: '#/components/responses/BadRequest'
       *       '401':
       *         $ref: '#/components/responses/Unauthorized'
       *       '403':
       *         $ref: '#/components/responses/Forbidden'
       *       '404':
       *         $ref: '#/components/responses/NotFound'
       *   patch:
       *     tags:
       *       - Reviews
       *     summary: Update a review
       *     description: >-
       *       guest authors only. Only review and rating can be updated; at least one field is required.
       *       Returns 404 for missing reviews or reviews belonging to another user.
       *       The response places the review in data.tour.
       *     security:
       *       - bearerAuth: []
       *     requestBody:
       *       required: true
       *       content:
       *         application/json:
       *           schema:
       *             $ref: '#/components/schemas/ReviewUpdate'
       *     responses:
       *       '200':
       *         description: Updated review.
       *         content:
       *           application/json:
       *             schema:
       *               type: object
       *               properties:
       *                 message:
       *                   type: string
       *                 data:
       *                   type: object
       *                   properties:
       *                     tour:
       *                       $ref: '#/components/schemas/Review'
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
       *       - Reviews
       *     summary: Delete a review
       *     description: guest authors only. Returns 404 for missing reviews or reviews belonging to another user.
       *     security:
       *       - bearerAuth: []
       *     responses:
       *       '204':
       *         description: Deleted; no response body.
       *       '400':
       *         $ref: '#/components/responses/BadRequest'
       *       '401':
       *         $ref: '#/components/responses/Unauthorized'
       *       '403':
       *         $ref: '#/components/responses/Forbidden'
       *       '404':
       *         $ref: '#/components/responses/NotFound'
       */
      this.router
         .route('/:id')
         .get(this.auth.authorization, this.controller.getReviewById)
         .patch(
            this.auth.authorization,
            this.auth.restrictTo('guest'),
            this.controller.updateReview,
         )
         .delete(
            this.auth.authorization,
            this.auth.restrictTo('guest'),
            this.controller.deleteReview,
         );
   }
}
