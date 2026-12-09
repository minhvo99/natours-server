import { Document, Types } from 'mongoose';

export interface IBlog extends Document {
   title: string;
   slug: string;
   content: string;
   author: Types.ObjectId;
   status: 'draft' | 'published';
   createdAt: Date;
}
