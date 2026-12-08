import mongoose, { Schema } from "mongoose";

export const REVIEW_STATUSES = ["pending", "approved", "rejected"];

const reviewSchema = new Schema(
  {
    user: { type: Schema.Types.ObjectId, ref: "User", required: true, unique: true },
    authorName: { type: String, required: true },
    authorTitle: { type: String },
    rating: {
      type: Number,
      required: true,
      min: 1,
      max: 5,
      validate: Number.isInteger,
    },
    comment: {
      type: String,
      required: true,
      trim: true,
      minlength: 10,
      maxlength: 1000,
    },
    status: { type: String, default: "pending", enum: REVIEW_STATUSES },
    moderatedBy: { type: Schema.Types.ObjectId, ref: "User" },
    moderatedAt: { type: Date },
  },
  { timestamps: true }
);

reviewSchema.index({ status: 1, moderatedAt: -1 });

const Review = mongoose.model("Review", reviewSchema);

export default Review;
