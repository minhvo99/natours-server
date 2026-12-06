import express from 'express';
import AuthController from '../controllers/Auth.controller';
import BookingController from '../controllers/Booking.controller';

export default class BookingRoute {
   readonly router = express.Router();

   constructor(
      private readonly controller: BookingController,
      private readonly auth: AuthController,
   ) {
      this.router.use(this.auth.authorization);
      /**
       * @openapi
       * /bookings:
       *   get:
       *     tags:
       *       - Bookings
       *     summary: List bookings
       *     description: >-
       *       admin and lead-guide can view all bookings; other users can only view their own. Supports
       *       field filters such as paid=true or price[gte]=100. total is the number of results on the
       *       current page.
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
       *         description: Booking list.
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
       *                     $ref: '#/components/schemas/Booking'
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
       *       - Bookings
       *     summary: Reserve one seat for a departure
       *     description: >-
       *       tour and startDate are required. startDate must be in the future and exactly match a date in
       *       the tour's startDates. admin/lead-guide must provide the user ID of an active account; other
       *       users are assigned their own account and must not send user. The price uses priceDiscount when
       *       present, otherwise price; paid starts as false. Other fields are rejected. Secret tours cannot
       *       be booked. Each booking holds one seat, even before payment, and does not expire
       *       automatically. Transactions require a MongoDB replica set or sharded cluster.
       *     security:
       *       - bearerAuth: []
       *     requestBody:
       *       required: true
       *       content:
       *         application/json:
       *           schema:
       *             $ref: '#/components/schemas/BookingInput'
       *     responses:
       *       '201':
       *         description: Booking details.
       *         content:
       *           application/json:
       *             schema:
       *               type: object
       *               properties:
       *                 message:
       *                   type: string
       *                 data:
       *                   $ref: '#/components/schemas/Booking'
       *       '400':
       *         $ref: '#/components/responses/BadRequest'
       *       '401':
       *         $ref: '#/components/responses/Unauthorized'
       *       '403':
       *         $ref: '#/components/responses/Forbidden'
       *       '404':
       *         $ref: '#/components/responses/NotFound'
       *       '409':
       *         description: The departure is fully booked, or legacy bookings exist without a departure date.
       *         content:
       *           application/json:
       *             schema:
       *               $ref: '#/components/schemas/Error'
       */
      this.router
         .route('/')
         .get(this.controller.getAllBookings)
         .post(this.controller.createBooking);

      /**
       * @openapi
       * /bookings/{id}:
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
       *       - Bookings
       *     summary: Get a booking by ID
       *     description: >-
       *       admin/lead-guide can view any booking; other users can only view their own. Returns 404 for
       *       bookings owned by another user.
       *     security:
       *       - bearerAuth: []
       *     responses:
       *       '200':
       *         description: Booking details.
       *         content:
       *           application/json:
       *             schema:
       *               type: object
       *               properties:
       *                 message:
       *                   type: string
       *                 data:
       *                   $ref: '#/components/schemas/Booking'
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
       *       - Bookings
       *     summary: Update payment status
       *     description: admin/lead-guide only. The body must contain exactly one boolean field named paid.
       *     security:
       *       - bearerAuth: []
       *     requestBody:
       *       required: true
       *       content:
       *         application/json:
       *           schema:
       *             $ref: '#/components/schemas/BookingUpdate'
       *     responses:
       *       '200':
       *         description: Updated booking.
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
       *                     booking:
       *                       $ref: '#/components/schemas/Booking'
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
       *       - Bookings
       *     summary: Delete a booking
       *     description: admin/lead-guide only. Deleting releases the seat; it does not issue a refund.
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
         .get(this.controller.getBooking)
         .patch(this.auth.restrictTo('admin', 'lead-guide'), this.controller.updateBooking)
         .delete(this.auth.restrictTo('admin', 'lead-guide'), this.controller.deleteBooking);
   }
}
