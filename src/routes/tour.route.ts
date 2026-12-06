import express from 'express';
import type { Router } from 'express';
import type TourController from '../controllers/Tour.controller';
import type AuthController from '../controllers/Auth.controller';

export default class TourRoute {
   readonly router = express.Router();

   constructor(controller: TourController, auth: AuthController, reviews: Router) {
      this.router.use('/:id/reviews', reviews);
      /**
       * @openapi
       * /tour/top-5-cheap:
       *   get:
       *     tags:
       *       - Tours
       *     summary: Get the top five affordable tours
       *     description: >-
       *       Overrides limit=5, sort=-ratingsAverage,price, and
       *       fields=name,price,ratingsAverage,summary,difficulty; filters and page still apply. Hides
       *       secret tours.
       *     parameters:
       *       - name: page
       *         in: query
       *         schema:
       *           type: integer
       *           minimum: 1
       *           default: 1
       *       - name: difficulty
       *         in: query
       *         schema:
       *           type: string
       *           enum:
       *             - easy
       *             - medium
       *             - difficult
       *       - name: price
       *         in: query
       *         schema:
       *           type: number
       *           minimum: 0
       *       - name: price[gte]
       *         in: query
       *         description: Advanced filter example; gte, gt, lte, and lt also work with other numeric fields.
       *         schema:
       *           type: number
       *       - name: price[lte]
       *         in: query
       *         schema:
       *           type: number
       *       - name: duration
       *         in: query
       *         schema:
       *           type: number
       *     responses:
       *       '200':
       *         description: Tour list.
       *         content:
       *           application/json:
       *             schema:
       *               $ref: '#/components/schemas/TourListResponse'
       *       '400':
       *         $ref: '#/components/responses/BadRequest'
       */
      this.router.get('/top-5-cheap', controller.aliasTopTours, controller.getAllTour);
      /**
       * @openapi
       * /tour/tour-stast:
       *   get:
       *     tags:
       *       - Tours
       *     summary: Get tour statistics by difficulty
       *     description: >-
       *       Uses the existing tour-stast path. Selects ratingsAverage >= 4.5, groups by uppercase
       *       difficulty, and sorts by avgPrice ascending. This aggregation includes secret tours.
       *     responses:
       *       '200':
       *         description: Tour statistics.
       *         content:
       *           application/json:
       *             schema:
       *               type: object
       *               properties:
       *                 message:
       *                   type: string
       *                   example: Get tour stast successfully!
       *                 data:
       *                   type: array
       *                   items:
       *                     type: object
       *                     properties:
       *                       _id:
       *                         type: string
       *                         example: EASY
       *                       numTours:
       *                         type: integer
       *                       numRatings:
       *                         type: number
       *                       avgRating:
       *                         type: number
       *                       avgPrice:
       *                         type: number
       *                       minPrice:
       *                         type: number
       *                       maxPrice:
       *                         type: number
       */
      this.router.get('/tour-stast', controller.getTourStast);
      /**
       * @openapi
       * /tour/monthly-plan/{year}:
       *   get:
       *     tags:
       *       - Tours
       *     summary: Get the monthly departure plan
       *     security:
       *       - bearerAuth: []
       *     description: >-
       *       Admin, lead-guide, and guide only. Groups startDates from January 1 through December 31 at
       *       00:00 of the given year; sorts by departure count descending and returns up to 12 months. This
       *       aggregation includes secret tours.
       *     parameters:
       *       - name: year
       *         in: path
       *         required: true
       *         schema:
       *           type: integer
       *         example: 2026
       *     responses:
       *       '200':
       *         description: Monthly departure plan.
       *         content:
       *           application/json:
       *             schema:
       *               type: object
       *               properties:
       *                 message:
       *                   type: string
       *                   example: Get monthly plan successfully!
       *                 total:
       *                   type: integer
       *                 data:
       *                   type: array
       *                   items:
       *                     type: object
       *                     properties:
       *                       month:
       *                         type: integer
       *                         minimum: 1
       *                         maximum: 12
       *                       numTourStarts:
       *                         type: integer
       *                       tours:
       *                         type: array
       *                         items:
       *                           type: string
       *       '401':
       *         $ref: '#/components/responses/Unauthorized'
       *       '403':
       *         $ref: '#/components/responses/Forbidden'
       */
      this.router.get(
         '/monthly-plan/:year',
         auth.authorization,
         auth.restrictTo('admin', 'lead-guide', 'guide'),
         controller.getMonthlyPlan,
      );
      /**
       * @openapi
       * /tour/tours-within/{distance}/center/{latlng}/unit/{unit}:
       *   get:
       *     tags:
       *       - Tours
       *     summary: Find tours within a radius
       *     description: Searches startLocation; hides secret tours.
       *     parameters:
       *       - name: distance
       *         in: path
       *         required: true
       *         schema:
       *           type: number
       *         description: Search radius in the specified unit.
       *         example: 100
       *       - name: latlng
       *         in: path
       *         required: true
       *         description: Latitude,longitude (the reverse of GeoJSON coordinate order).
       *         schema:
       *           type: string
       *         example: 25.774772,-80.185942
       *       - name: unit
       *         in: path
       *         required: true
       *         description: Use mi for miles; all other values are treated as kilometers.
       *         schema:
       *           type: string
       *           example: km
       *     responses:
       *       '200':
       *         description: Tours within the radius.
       *         content:
       *           application/json:
       *             schema:
       *               type: object
       *               properties:
       *                 message:
       *                   type: string
       *                   example: success
       *                 data:
       *                   type: object
       *                   properties:
       *                     tours:
       *                       type: array
       *                       items:
       *                         $ref: '#/components/schemas/Tour'
       *       '400':
       *         $ref: '#/components/responses/BadRequest'
       */
      this.router.get(
         '/tours-within/:distance/center/:latlng/unit/:unit',
         controller.getTourWithin,
      );
      /**
       * @openapi
       * /tour/distances/{latlng}/unit/{unit}:
       *   get:
       *     tags:
       *       - Tours
       *     summary: Get distances to tours
       *     parameters:
       *       - name: latlng
       *         in: path
       *         required: true
       *         description: Latitude,longitude (the reverse of GeoJSON coordinate order).
       *         schema:
       *           type: string
       *         example: 25.774772,-80.185942
       *       - name: unit
       *         in: path
       *         required: true
       *         description: Use mi for miles; all other values are treated as kilometers.
       *         schema:
       *           type: string
       *           example: km
       *     description: >-
       *       Calculates distance from the coordinates to startLocation, sorted by distance ascending. This
       *       aggregation includes secret tours.
       *     responses:
       *       '200':
       *         description: Distances in kilometers or miles.
       *         content:
       *           application/json:
       *             schema:
       *               type: object
       *               properties:
       *                 message:
       *                   type: string
       *                   example: success
       *                 data:
       *                   type: object
       *                   properties:
       *                     distance:
       *                       type: array
       *                       items:
       *                         type: object
       *                         properties:
       *                           _id:
       *                             type: string
       *                           name:
       *                             type: string
       *                           distance:
       *                             type: number
       *       '400':
       *         $ref: '#/components/responses/BadRequest'
       */
      this.router.get('/distances/:latlng/unit/:unit', controller.getDistances);
      /**
       * @openapi
       * /tour:
       *   get:
       *     tags:
       *       - Tours
       *     summary: List tours
       *     description: >-
       *       Hides secretTour=true. Supports filtering model fields with gte/gt/lte/lt operators, sorting,
       *       field selection, and pagination.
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
       *         description: Comma-separated fields; prefix with - for descending order. Defaults to -__v,-createdAt.
       *         schema:
       *           type: string
       *         example: '-ratingsAverage,price'
       *       - name: fields
       *         in: query
       *         description: >-
       *           Comma-separated fields to select; prefix with - to exclude a field. Excludes __v by
       *           default.
       *         schema:
       *           type: string
       *         example: name,price,ratingsAverage
       *       - name: difficulty
       *         in: query
       *         schema:
       *           type: string
       *           enum:
       *             - easy
       *             - medium
       *             - difficult
       *       - name: price
       *         in: query
       *         schema:
       *           type: number
       *           minimum: 0
       *       - name: price[gte]
       *         in: query
       *         description: Advanced filter example; gte, gt, lte, and lt also work with other numeric fields.
       *         schema:
       *           type: number
       *       - name: price[lte]
       *         in: query
       *         schema:
       *           type: number
       *       - name: duration
       *         in: query
       *         schema:
       *           type: number
       *     responses:
       *       '200':
       *         description: Tour list.
       *         content:
       *           application/json:
       *             schema:
       *               $ref: '#/components/schemas/TourListResponse'
       *       '400':
       *         $ref: '#/components/responses/BadRequest'
       *   post:
       *     tags:
       *       - Tours
       *     summary: Create a tour
       *     security:
       *       - bearerAuth: []
       *     description: >-
       *       Admin and lead-guide only. Accepts JSON; imageCover/images are filenames. This endpoint does
       *       not accept image uploads. The slug is generated from name.
       *     requestBody:
       *       required: true
       *       content:
       *         application/json:
       *           schema:
       *             $ref: '#/components/schemas/TourInput'
       *     responses:
       *       '201':
       *         description: Tour created.
       *         content:
       *           application/json:
       *             schema:
       *               type: object
       *               properties:
       *                 message:
       *                   type: string
       *                   example: Create a new Tour successfully!
       *                 data:
       *                   $ref: '#/components/schemas/Tour'
       *       '400':
       *         $ref: '#/components/responses/BadRequest'
       *       '401':
       *         $ref: '#/components/responses/Unauthorized'
       *       '403':
       *         $ref: '#/components/responses/Forbidden'
       */
      this.router
         .route('/')
         .get(controller.getAllTour)
         .post(auth.authorization, auth.restrictTo('admin', 'lead-guide'), controller.createTour);
      /**
       * @openapi
       * /tour/{id}:
       *   get:
       *     tags:
       *       - Tours
       *     summary: Get a tour by ID
       *     description: Hides secret tours; populates reviews and guides.
       *     parameters:
       *       - name: id
       *         in: path
       *         required: true
       *         description: Tour ObjectId.
       *         schema:
       *           type: string
       *         example: 5c88fa8cf4afda39709c2955
       *     responses:
       *       '200':
       *         description: Tour details.
       *         content:
       *           application/json:
       *             schema:
       *               type: object
       *               properties:
       *                 message:
       *                   type: string
       *                   example: Get Tour successfully!
       *                 data:
       *                   $ref: '#/components/schemas/Tour'
       *       '400':
       *         $ref: '#/components/responses/BadRequest'
       *       '404':
       *         $ref: '#/components/responses/NotFound'
       *   patch:
       *     tags:
       *       - Tours
       *     summary: Update a tour and its images
       *     security:
       *       - bearerAuth: []
       *     parameters:
       *       - name: id
       *         in: path
       *         required: true
       *         description: Tour ObjectId.
       *         schema:
       *           type: string
       *         example: 5c88fa8cf4afda39709c2955
       *     description: >-
       *       Admin and lead-guide only; secret tours can also be updated. Accepts JSON or
       *       multipart/form-data. Each image is limited to 5 MiB: one imageCover and up to three images,
       *       four files total. Images must have an image/* MIME type and be decodable; they are converted
       *       to 2000x1333 JPEG. Use application/json to update startLocation or location;
       *       these nested fields are not exposed in the multipart form. Concurrent update conflicts return 409.
       *     requestBody:
       *       required: true
       *       content:
       *         application/json:
       *           schema:
       *             $ref: '#/components/schemas/TourUpdateInput'
       *         multipart/form-data:
       *           schema:
       *             type: object
       *             minProperties: 1
       *             additionalProperties: false
       *             properties:
       *               name:
       *                 type: string
       *                 minLength: 10
       *                 maxLength: 40
       *                 example: The Forest Hiker
       *               duration:
       *                 type: number
       *                 minimum: 0
       *                 exclusiveMinimum: true
       *                 example: 7
       *               maxGroupSize:
       *                 type: integer
       *                 minimum: 1
       *                 example: 12
       *               difficulty:
       *                 type: string
       *                 enum:
       *                   - easy
       *                   - medium
       *                   - difficult
       *               price:
       *                 type: number
       *                 minimum: 0
       *                 example: 497
       *               priceDiscount:
       *                 type: number
       *                 minimum: 0
       *                 nullable: true
       *                 description: Discount price must be less than price.
       *               summary:
       *                 type: string
       *                 example: Explore forests and mountains over seven days.
       *               description:
       *                 type: string
       *                 example: A guided hiking adventure.
       *               imageCover:
       *                 type: string
       *                 format: binary
       *                 description: Cover image, up to 5 MiB.
       *               images:
       *                 type: array
       *                 maxItems: 3
       *                 items:
       *                   type: string
       *                   format: binary
       *                 description: Up to three images, each up to 5 MiB.
       *               ratingsQuantity:
       *                 type: number
       *                 default: 0
       *               ratingsAverage:
       *                 type: number
       *                 minimum: 0
       *                 maximum: 5
       *                 default: 4.5
       *                 description: >-
       *                   Rounded to one decimal place. Zero is allowed only when ratingsQuantity is zero;
       *                   other values must be between 1 and 5.
       *               startDates:
       *                 type: array
       *                 items:
       *                   type: string
       *                   format: date-time
       *               secretTour:
       *                 type: boolean
       *                 default: false
       *               guides:
       *                 type: array
       *                 items:
       *                   type: string
       *                 description: User ObjectIds for the tour guides.
       *     responses:
       *       '200':
       *         description: Tour updated.
       *         content:
       *           application/json:
       *             schema:
       *               type: object
       *               properties:
       *                 message:
       *                   type: string
       *                   example: Update Tour successfully!
       *                 data:
       *                   type: object
       *                   properties:
       *                     tour:
       *                       $ref: '#/components/schemas/Tour'
       *       '400':
       *         $ref: '#/components/responses/BadRequest'
       *       '401':
       *         $ref: '#/components/responses/Unauthorized'
       *       '403':
       *         $ref: '#/components/responses/Forbidden'
       *       '404':
       *         $ref: '#/components/responses/NotFound'
       *       '409':
       *         description: The tour changed during this update; reload and try again.
       *         content:
       *           application/json:
       *             schema:
       *               $ref: '#/components/schemas/Error'
       *       '413':
       *         description: An image exceeds the 5 MiB per-file limit.
       *         content:
       *           application/json:
       *             schema:
       *               $ref: '#/components/schemas/Error'
       *   delete:
       *     tags:
       *       - Tours
       *     summary: Delete a tour
       *     security:
       *       - bearerAuth: []
       *     description: Admin and lead-guide only.
       *     parameters:
       *       - name: id
       *         in: path
       *         required: true
       *         description: Tour ObjectId.
       *         schema:
       *           type: string
       *         example: 5c88fa8cf4afda39709c2955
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
         .get(controller.getTourbyId)
         .patch(
            auth.authorization,
            auth.restrictTo('admin', 'lead-guide'),
            controller.uploadTourImage,
            controller.updateTour,
         )
         .delete(auth.authorization, auth.restrictTo('admin', 'lead-guide'), controller.deleteTour);
   }
}
