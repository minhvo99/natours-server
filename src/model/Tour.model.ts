import { Query } from 'mongoose';
import { Document } from 'mongoose';
import mongoose, { Schema } from 'mongoose';
import slugify from 'slugify';
import { ITour } from '../constans/Tour';
import { tourImagesToUrls } from '../middlewares/tour.middleware';

const tourSchemas = new Schema<ITour>(
   {
      name: {
         type: String,
         required: [true, 'A tour must have a name'],
         unique: true,
         trim: true,
         maxlength: [40, 'A tour name must have less or equal than 40 characters'],
         minlength: [10, 'A tour name must have more or equal than 10 characters'],
      },
      duration: {
         type: Number,
         required: [true, 'A tour must have a duration'],
         validate: {
            validator: (value: number) => Number.isFinite(value) && value > 0,
            message: 'Duration must be finite and positive',
         },
      },
      slug: String,
      maxGroupSize: {
         type: Number,
         required: [true, 'A tour must have a group size'],
         validate: {
            validator: (value: number) => Number.isSafeInteger(value) && value > 0,
            message: 'Group size must be a positive integer',
         },
      },
      difficulty: {
         type: String,
         required: [true, 'A tour must have a difficulty'],
         enum: {
            values: ['easy', 'medium', 'difficult'],
            message: 'Difficulty  is either: easy, medium, or difficult',
         },
      },
      ratingsQuantity: {
         type: Number,
         default: 0,
      },
      ratingsAverage: {
         type: Number,
         default: 4.5,
         min: [0, 'Rating cannot be negative'],
         validate: {
            validator: function (this: ITour, value: number) {
               return (
                  Number.isFinite(value) &&
                  (value >= 1 || (value === 0 && this.ratingsQuantity === 0))
               );
            },
            message: 'A zero average is only valid for a tour without reviews',
         },
         max: [5, 'Rating must be above 5.0'],
         set: (val: number) => Math.round(val * 10) / 10,
      },
      price: {
         type: Number,
         required: [true, 'A tour must have a price'],
         min: [0, 'Price cannot be negative'],
         validate: [Number.isFinite, 'Price must be finite'],
      },
      priceDiscount: {
         type: Number,
         min: [0, 'Discount price cannot be negative'],
         validate: {
            validator: function (this: Document, val: number) {
               return val == null || (Number.isFinite(val) && val < this.get('price'));
            },
            message: 'Discount price should be below the regular price',
         },
      },
      summary: {
         type: String,
         trim: true,
         required: [true, 'A tour must have a summary'],
      },
      description: {
         type: String,
         trim: true,
         required: [true, 'A tour must have a description'],
      },
      imageCover: {
         type: String,
         required: [true, 'A tour must have a cover image'],
      },
      images: [String],
      createdAt: {
         type: Date,
         default: Date.now,
      },
      startDates: [Date],
      secretTour: {
         type: Boolean,
         default: false,
      },
      startLocation: {
         //GeoJson
         type: {
            type: String,
            default: 'Point',
            enum: ['Point'],
         },
         coordinates: [Number],
         address: String,
         desciption: String,
      },
      location: [
         {
            type: {
               type: String,
               default: 'Point',
               enum: ['Point'],
            },
            coordinates: [Number],
            address: String,
            desciption: String,
            day: Number,
         },
      ],
      guides: [
         {
            type: mongoose.Schema.ObjectId,
            ref: 'User',
         },
      ],
   },
   {
      toJSON: { virtuals: true, transform: tourImagesToUrls },
      optimisticConcurrency: true,
      toObject: { virtuals: true },
   },
);
// set Indexes for improving read performance docs. 1 is asc, -1 is desc
tourSchemas.index({ price: 1, ratingsAverage: -1 });
// tourSchemas.index({ slug: 1 });
tourSchemas.index({ startLocation: '2dsphere' });

// VIRTUAL PROPERTIES
tourSchemas.virtual('durationWeeks').get(function () {
   if (!this.duration) {
      return undefined;
   }
   return (this.duration / 7).toFixed(1);
});

// Vitural populated
tourSchemas.virtual('reviews', {
   ref: 'Review',
   foreignField: 'tour',
   localField: '_id',
});

// DOCUMENT MIDDLEWARE: runs before .save() and  .create()
tourSchemas.pre('save', function (next) {
   this.slug = slugify(this.name, { lower: true });
   next();
});

tourSchemas.pre(/^find/, function (this: Query<unknown, unknown>, next) {
   this.populate({
      path: 'guides',
      select: 'name photo',
   });
   next();
});

// Public reads hide secret tours; the staff update controller needs their stored fields and version.
tourSchemas.pre(['find', 'findOne'], function (this: Query<unknown, unknown>, next) {
   const options = this.getOptions();
   const includeSecretTours = options.includeSecretTours;
   delete options.includeSecretTours;
   if (!includeSecretTours) {
      this.find({ secretTour: { $ne: true } });
      this.select('-__v');
   }
   next();
});

const Tour = mongoose.model<ITour>('Tour', tourSchemas);

export default Tour;
