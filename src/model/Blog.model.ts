import mongoose, { Schema, Query } from 'mongoose';
import slugify from 'slugify';
import { IBlog } from '../constans/Blog';

const blogSchemas = new Schema<IBlog>(
   {
      title: {
         type: String,
         required: [true, 'A blog post must have a title'],
         unique: true,
         trim: true,
         maxlength: [100, 'A blog title must have less or equal than 100 characters'],
      },
      slug: String,
      content: {
         type: String,
         required: [true, 'A blog post must have content'],
      },
      summary: {
         type: String,
         trim: true,
         maxlength: [300, 'A blog summary must have less or equal than 300 characters'],
      },
      author: {
         type: mongoose.Schema.ObjectId,
         ref: 'User',
         required: [true, 'A blog post must have an author'],
      },
      status: {
         type: String,
         enum: ['draft', 'published'],
         default: 'draft',
      },
      // ponytail: no publishedAt; published lists sort by createdAt — add when editorial dates matter
      createdAt: {
         type: Date,
         default: Date.now,
      },
   },
   {
      toJSON: { virtuals: true },
      toObject: { virtuals: true },
   },
);

blogSchemas.pre('save', function () {
   this.slug = slugify(this.title, { lower: true });
});

blogSchemas.pre(/^find/, function (this: Query<unknown, unknown>) {
   this.populate({
      path: 'author',
      select: 'name photo',
   });
});

const Blog = mongoose.model<IBlog>('Blog', blogSchemas);

export default Blog;
