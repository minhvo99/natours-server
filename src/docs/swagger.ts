import path from 'node:path';
import swaggerJsdoc from 'swagger-jsdoc';

const authUserSchemas = {
   User: {
      type: 'object',
      description: 'User returned from the database; profile queries exclude the password.',
      properties: {
         _id: { type: 'string', example: '507f1f77bcf86cd799439011' },
         id: { type: 'string', description: 'Mongoose virtual ID.' },
         name: { type: 'string', example: 'John Doe' },
         email: { type: 'string', format: 'email', example: 'minh@example.com' },
         photo: { type: 'string', description: 'Photo filename or Google profile photo URL.' },
         role: {
            type: 'string',
            enum: ['guest', 'guide', 'lead-guide', 'admin'],
            default: 'guest',
         },
         passWordChangeAt: { type: 'string', format: 'date-time', nullable: true },
         passWordResetToken: {
            type: 'string',
            description:
               'SHA-256 reset token hash; may be present while a password reset is pending.',
         },
         passWordResetExpires: { type: 'string', format: 'date-time' },
      },
   },
   AuthTokens: {
      type: 'object',
      required: ['accessToken', 'refreshToken'],
      properties: {
         accessToken: {
            type: 'string',
            description: 'JWT sent as Authorization: Bearer <accessToken>.',
         },
         refreshToken: {
            type: 'string',
            description: 'Refresh JWT; there is currently no endpoint to exchange refresh tokens.',
         },
      },
   },
   SignUpInput: {
      type: 'object',
      required: ['name', 'email', 'password', 'passWordConfirm'],
      properties: {
         name: { type: 'string', example: 'John Doe' },
         email: { type: 'string', format: 'email', example: 'minh@example.com' },
         password: { type: 'string', format: 'password', minLength: 8, writeOnly: true },
         passWordConfirm: {
            type: 'string',
            format: 'password',
            writeOnly: true,
            description: 'Must match password; use the exact field name passWordConfirm.',
         },
         passWordChangeAt: {
            type: 'string',
            format: 'date-time',
            nullable: true,
            description: 'Optional field currently accepted during sign-up; defaults to null.',
         },
      },
   },
   LoginInput: {
      type: 'object',
      required: ['email', 'password'],
      properties: {
         email: { type: 'string', format: 'email' },
         password: { type: 'string', format: 'password', writeOnly: true },
      },
   },
   EmailInput: {
      type: 'object',
      required: ['email'],
      properties: { email: { type: 'string', format: 'email', example: 'minh@example.com' } },
   },
   GoogleLoginInput: {
      type: 'object',
      required: ['idToken'],
      properties: {
         idToken: {
            type: 'string',
            description: 'Google ID token with an audience matching GOOGLE_CLIENT_ID.',
         },
      },
   },
   ResetPasswordInput: {
      type: 'object',
      required: ['password', 'passWordConfirm'],
      description:
         'Send the new password and a matching confirmation. The reset handler currently skips model validation, including password length and confirmation checks.',
      properties: {
         password: { type: 'string', format: 'password', writeOnly: true },
         passWordConfirm: { type: 'string', format: 'password', writeOnly: true },
      },
   },
   ChangePasswordInput: {
      type: 'object',
      required: ['passWordCurrent', 'password', 'passWordConfirm'],
      properties: {
         passWordCurrent: {
            type: 'string',
            format: 'password',
            writeOnly: true,
            description: 'Current password; use the exact field name passWordCurrent.',
         },
         password: { type: 'string', format: 'password', minLength: 8, writeOnly: true },
         passWordConfirm: {
            type: 'string',
            format: 'password',
            writeOnly: true,
            description: 'Must match password.',
         },
      },
   },
   UpdateProfileInput: {
      type: 'object',
      properties: {
         name: { type: 'string' },
         email: { type: 'string', format: 'email' },
      },
   },
};

const tourProperties = {
   name: { type: 'string', minLength: 10, maxLength: 40, example: 'The Forest Hiker' },
   duration: { type: 'number', minimum: 0, exclusiveMinimum: true, example: 7 },
   maxGroupSize: { type: 'integer', minimum: 1, example: 12 },
   difficulty: { type: 'string', enum: ['easy', 'medium', 'difficult'] },
   price: { type: 'number', minimum: 0, example: 497 },
   priceDiscount: {
      type: 'number',
      minimum: 0,
      nullable: true,
      description: 'Discounted price must be lower than price.',
   },
   summary: { type: 'string', example: 'Explore forests and mountains over seven days.' },
   description: { type: 'string', example: 'A guided hiking adventure.' },
   imageCover: {
      type: 'string',
      description: 'Stored cover image filename.',
      example: 'tour-1-cover.jpg',
   },
   images: {
      type: 'array',
      items: { type: 'string' },
      description: 'List of stored image filenames.',
   },
   ratingsQuantity: { type: 'number', default: 0 },
   ratingsAverage: {
      type: 'number',
      minimum: 0,
      maximum: 5,
      default: 4.5,
      description:
         'Rounded to one decimal place. Zero is only allowed when ratingsQuantity is zero; other values must be between 1 and 5.',
   },
   startDates: { type: 'array', items: { type: 'string', format: 'date-time' } },
   secretTour: { type: 'boolean', default: false },
   startLocation: { $ref: '#/components/schemas/TourLocation' },
   location: {
      type: 'array',
      description: 'The API field name is location (singular).',
      items: {
         allOf: [
            { $ref: '#/components/schemas/TourLocation' },
            {
               type: 'object',
               properties: { day: { type: 'number' }, _id: { type: 'string', readOnly: true } },
            },
         ],
      },
   },
   guides: {
      type: 'array',
      items: { type: 'string' },
      description: 'List of guide user ObjectIds.',
   },
};

const tourSchemas = {
   TourLocation: {
      type: 'object',
      properties: {
         type: { type: 'string', enum: ['Point'], default: 'Point' },
         coordinates: {
            type: 'array',
            items: { type: 'number' },
            example: [-80.185942, 25.774772],
            description: 'GeoJSON coordinates in [longitude, latitude] order.',
         },
         address: { type: 'string' },
         desciption: {
            type: 'string',
            description:
               'The model field is named desciption; this spelling is intentional in the API.',
         },
      },
   },
   TourInput: {
      type: 'object',
      required: [
         'name',
         'duration',
         'maxGroupSize',
         'difficulty',
         'price',
         'summary',
         'description',
         'imageCover',
      ],
      properties: {
         ...tourProperties,
         createdAt: {
            type: 'string',
            format: 'date-time',
            description: 'Optional; defaults to the creation time.',
         },
      },
   },
   TourUpdateInput: {
      type: 'object',
      minProperties: 1,
      additionalProperties: false,
      description:
         'Update one or more fields. Do not send _id, __v, createdAt or slug. Saving a changed name regenerates the slug.',
      properties: tourProperties,
   },
   Tour: {
      type: 'object',
      properties: {
         ...tourProperties,
         _id: { type: 'string', example: '5c88fa8cf4afda39709c2955' },
         id: { type: 'string', readOnly: true },
         slug: { type: 'string', readOnly: true, example: 'the-forest-hiker' },
         createdAt: { type: 'string', format: 'date-time' },
         durationWeeks: {
            type: 'string',
            readOnly: true,
            example: '1.0',
            description: 'duration / 7, formatted to one decimal place.',
         },
         imageCover: { type: 'string', example: '/img/tours/tour-1-cover.jpg' },
         images: { type: 'array', items: { type: 'string' }, example: ['/img/tours/tour-1-1.jpg'] },
         guides: {
            type: 'array',
            description:
               'Read queries populate guide names and photos; creation responses may contain ObjectIds.',
            items: {
               oneOf: [
                  { type: 'string' },
                  {
                     type: 'object',
                     properties: {
                        _id: { type: 'string' },
                        name: { type: 'string' },
                        photo: { type: 'string' },
                     },
                  },
               ],
            },
         },
         reviews: {
            type: 'array',
            readOnly: true,
            description: 'Populated when retrieving a tour by ID.',
            items: { type: 'object', additionalProperties: true },
         },
      },
   },
   TourListResponse: {
      type: 'object',
      properties: {
         message: { type: 'string', example: 'Get all tour successfully!' },
         total: { type: 'integer', description: 'Number of tours in the current page.' },
         data: { type: 'array', items: { $ref: '#/components/schemas/Tour' } },
      },
   },
};

const objectId = { type: 'string', pattern: '^[a-fA-F0-9]{24}$' };
const reviewInputProperties = {
   review: { type: 'string', minLength: 1, example: 'An amazing tour!' },
   rating: { type: 'number', minimum: 1, maximum: 5, example: 4.5 },
   tour: objectId,
};

const bookingReviewSchemas = {
   Booking: {
      type: 'object',
      properties: {
         _id: objectId,
         tour: {
            description: 'ID on creation; populated with _id and name on reads.',
            nullable: true,
            oneOf: [
               objectId,
               { type: 'object', properties: { _id: objectId, name: { type: 'string' } } },
            ],
         },
         user: {
            description: 'ID on creation; populated with _id, name, email and photo on reads.',
            nullable: true,
            oneOf: [
               objectId,
               {
                  type: 'object',
                  properties: {
                     _id: objectId,
                     name: { type: 'string' },
                     email: { type: 'string', format: 'email' },
                     photo: { type: 'string' },
                  },
               },
            ],
         },
         price: { type: 'number', minimum: 0 },
         startDate: { type: 'string', format: 'date-time' },
         createdAt: { type: 'string', format: 'date-time' },
         paid: { type: 'boolean', default: false },
      },
   },
   BookingInput: {
      type: 'object',
      required: ['tour', 'startDate'],
      additionalProperties: false,
      properties: {
         tour: objectId,
         user: {
            ...objectId,
            description: 'Required for admin/lead-guide; must be omitted for other roles.',
         },
         startDate: {
            type: 'string',
            format: 'date-time',
            description: 'Future date matching a tour departure exactly.',
         },
      },
   },
   BookingUpdate: {
      type: 'object',
      additionalProperties: false,
      required: ['paid'],
      properties: { paid: { type: 'boolean' } },
   },
   Review: {
      type: 'object',
      properties: {
         _id: objectId,
         id: { type: 'string', description: 'Mongoose virtual ID.' },
         ...reviewInputProperties,
         user: {
            description: 'ID on creation; populated with _id, name and photo on reads.',
            nullable: true,
            oneOf: [
               objectId,
               {
                  type: 'object',
                  properties: {
                     _id: objectId,
                     name: { type: 'string' },
                     photo: { type: 'string' },
                  },
               },
            ],
         },
         createdAt: { type: 'string', format: 'date-time' },
      },
   },
   ReviewInput: {
      type: 'object',
      required: ['review', 'tour'],
      properties: reviewInputProperties,
   },
   NestedReviewInput: {
      type: 'object',
      required: ['review'],
      properties: reviewInputProperties,
   },
   ReviewUpdate: {
      type: 'object',
      minProperties: 1,
      additionalProperties: false,
      properties: {
         review: reviewInputProperties.review,
         rating: reviewInputProperties.rating,
      },
   },
};

const blogInputProperties = {
   title: { type: 'string', maxLength: 100 },
   content: { type: 'string' },
   summary: { type: 'string', maxLength: 300 },
   status: { type: 'string', enum: ['draft', 'published'], default: 'draft' },
};

const blogSchemas = {
   Blog: {
      type: 'object',
      properties: {
         _id: objectId,
         id: { type: 'string', description: 'Mongoose virtual ID.' },
         ...blogInputProperties,
         slug: { type: 'string', description: 'Generated from the title on creation.' },
         author: {
            description: 'ID on creation; populated with _id, name and photo on reads.',
            nullable: true,
            oneOf: [
               objectId,
               {
                  type: 'object',
                  properties: {
                     _id: objectId,
                     name: { type: 'string' },
                     photo: { type: 'string' },
                  },
               },
            ],
         },
         createdAt: { type: 'string', format: 'date-time' },
      },
   },
   BlogInput: {
      type: 'object',
      required: ['title', 'content'],
      additionalProperties: false,
      properties: blogInputProperties,
   },
   BlogUpdateInput: {
      type: 'object',
      minProperties: 1,
      additionalProperties: false,
      properties: blogInputProperties,
   },
};

const errorContent = {
   'application/json': { schema: { $ref: '#/components/schemas/Error' } },
};

const swaggerDefinition = {
   openapi: '3.0.3',
   info: {
      title: 'Natours API',
      version: '1.0.0',
      description:
         'API documentation for tours, accounts, reviews and bookings. ' +
         'Log in at /log-in, copy accessToken and paste it into Authorize without the Bearer prefix. ' +
         'The /api/v1 endpoints allow 100 requests per IP per hour; exceeding the limit returns HTTP 429 as plain text. ' +
         'Try it out sends real requests and may change stored data.',
   },
   servers: [{ url: '/api/v1', description: 'API on the same server as this documentation' }],
   tags: [
      { name: 'Auth', description: 'Sign-up, login and passwords' },
      { name: 'Users', description: 'Accounts and profiles' },
      { name: 'Tours', description: 'Tours, statistics and location search' },
      { name: 'Bookings', description: 'Reservations and payment confirmation' },
      { name: 'Reviews', description: 'Tour reviews' },
      { name: 'Blogs', description: 'Staff-written travel articles' },
   ],
   security: [],
   components: {
      securitySchemes: {
         bearerAuth: {
            type: 'http',
            scheme: 'bearer',
            bearerFormat: 'JWT',
            description: 'accessToken returned by the authentication endpoints.',
         },
      },
      schemas: {
         Error: {
            type: 'object',
            properties: {
               status: { type: 'string', example: 'Fail' },
               message: { type: 'string', example: 'No document found with that ID' },
            },
            description: 'Development errors may also include error and stack fields.',
         },
         ...authUserSchemas,
         ...tourSchemas,
         ...bookingReviewSchemas,
         ...blogSchemas,
      },
      responses: {
         BadRequest: { description: 'Invalid input data', content: errorContent },
         Unauthorized: {
            description: 'Missing, invalid or expired access token',
            content: errorContent,
         },
         Forbidden: {
            description: 'Insufficient permissions or a deactivated account',
            content: errorContent,
         },
         NotFound: { description: 'Resource not found', content: errorContent },
      },
   },
};

const swaggerDocument = swaggerJsdoc({
   definition: swaggerDefinition,
   apis: [path.join(__dirname, '../routes/*.route.{ts,js}')],
   failOnErrors: true,
});

export default swaggerDocument;
