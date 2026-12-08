import Review, { REVIEW_STATUSES } from "../models/review.js";
import User from "../models/user.js";

const DEFAULT_LIMIT = 12;
const MAX_LIMIT = 100;
const EDIT_CONFLICT =
  "This review changed while you were editing. Your draft has been preserved. Review the latest status and submit again.";

export const getPublicReviews = async (req, res) => {
  try {
    const limit = Math.min(
      Math.max(Number.parseInt(req.query.limit, 10) || DEFAULT_LIMIT, 1),
      MAX_LIMIT
    );

    const approved = await Review.find({ status: "approved" })
      .populate({ path: "user", select: "isActive" })
      .sort({ moderatedAt: -1 });

    const visible = approved.filter((review) => review.user?.isActive);
    const count = visible.length;
    const total = visible.reduce((sum, review) => sum + review.rating, 0);

    res.status(200).json({
      status: true,
      count,
      average: count ? Math.round((total / count) * 10) / 10 : null,
      reviews: visible.slice(0, limit).map((review) => ({
        _id: review._id,
        name: review.authorName,
        title: review.authorTitle,
        rating: review.rating,
        comment: review.comment,
        date: review.moderatedAt,
      })),
    });
  } catch (error) {
    console.log(error);
    return res.status(400).json({ status: false, message: "Unable to load reviews" });
  }
};

export const getMyReview = async (req, res) => {
  try {
    const { userId } = req.user;

    const review = await Review.findOne({ user: userId }).select("-moderatedBy");

    res.status(200).json({ status: true, review });
  } catch (error) {
    console.log(error);
    return res.status(400).json({ status: false, message: error.message });
  }
};

export const saveMyReview = async (req, res) => {
  try {
    const { userId } = req.user;
    const { rating, comment, version } = req.body;

    if (!Number.isInteger(rating) || rating < 1 || rating > 5) {
      return res
        .status(400)
        .json({ status: false, message: "Rating must be a whole number from 1 to 5" });
    }

    const text = typeof comment === "string" ? comment.trim() : "";

    if (text.length < 10 || text.length > 1000) {
      return res
        .status(400)
        .json({ status: false, message: "Feedback must be between 10 and 1000 characters" });
    }

    const author = await User.findById(userId).select("name title");
    const existing = await Review.findOne({ user: userId }).select("__v");
    const content = {
      authorName: author.name,
      authorTitle: author.title,
      rating,
      comment: text,
      status: "pending",
    };

    if (!existing) {
      await Review.create({ user: userId, ...content });
    } else {
      // New text and "pending" are written together, and only over the version the author edited.
      const saved =
        existing.__v === version &&
        (await Review.findOneAndUpdate(
          { _id: existing._id, __v: version },
          { $set: content, $unset: { moderatedBy: 1, moderatedAt: 1 }, $inc: { __v: 1 } },
          { runValidators: true }
        ));

      if (!saved) {
        return res.status(409).json({ status: false, message: EDIT_CONFLICT });
      }
    }

    res
      .status(200)
      .json({ status: true, message: "Review submitted for approval." });
  } catch (error) {
    console.log(error);
    if (error.code === 11000) {
      return res.status(409).json({ status: false, message: EDIT_CONFLICT });
    }
    return res.status(400).json({ status: false, message: error.message });
  }
};

export const getReviews = async (req, res) => {
  try {
    const { status } = req.query;
    const filter = REVIEW_STATUSES.includes(status) ? { status } : {};

    const reviews = await Review.find(filter)
      .populate({ path: "user", select: "email isActive" })
      .sort({ updatedAt: -1 });

    res.status(200).json({ status: true, reviews });
  } catch (error) {
    console.log(error);
    return res.status(400).json({ status: false, message: error.message });
  }
};

export const moderateReview = async (req, res) => {
  try {
    const { userId } = req.user;
    const { id } = req.params;
    const { status, version } = req.body;

    if (status !== "approved" && status !== "rejected") {
      return res
        .status(400)
        .json({ status: false, message: "Status must be approved or rejected" });
    }

    if (!Number.isInteger(version)) {
      return res
        .status(400)
        .json({ status: false, message: "Review version is required" });
    }

    const review = await Review.findById(id);

    if (!review) {
      return res.status(404).json({ status: false, message: "Review not found" });
    }

    if (status === "approved" && review.user.equals(userId)) {
      return res
        .status(403)
        .json({ status: false, message: "You cannot approve your own review" });
    }

    const updated = await Review.findOneAndUpdate(
      { _id: id, __v: version },
      { $set: { status, moderatedBy: userId, moderatedAt: new Date() }, $inc: { __v: 1 } }
    );

    if (!updated) {
      return res.status(409).json({
        status: false,
        message: "This review changed since you loaded it. Please check it again.",
      });
    }

    res.status(200).json({ status: true, message: `Review ${status}.` });
  } catch (error) {
    console.log(error);
    return res.status(400).json({ status: false, message: error.message });
  }
};
