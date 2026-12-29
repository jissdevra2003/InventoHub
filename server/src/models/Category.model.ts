import mongoose, { Document, Schema, Types } from "mongoose";

export interface ICategory extends Document {
  market_id: Types.ObjectId;
  name: string;
  description?: string;
  isActive: boolean;
  createdAt?: Date;
  updatedAt?: Date;
}

const categorySchema = new Schema<ICategory>(
  {
    market_id: {
      type: Schema.Types.ObjectId,
      ref: "Market",
      required: true,
      index: true,
    },
    name: {
      type: String,
      required: true,
      trim: true,
    },
    description: {
      type: String,
      trim: true,
    },
    isActive: {
      type: Boolean,
      default: true,
    },
  },
  { timestamps: true }
);

categorySchema.index({ market_id: 1, name: 1 }, { unique: true });

export const Category =
  mongoose.models.Category || mongoose.model<ICategory>("Category", categorySchema);
