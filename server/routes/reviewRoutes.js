import express from "express";
import { isAdminRoute, protectRoute } from "../middlewares/authMiddleware.js";
import { requireTrustedOrigin } from "../middlewares/originMiddleware.js";
import { getMyReview, getPublicReviews, getReviews, moderateReview, saveMyReview } from "../controllers/reviewController.js";

const router = express.Router();

router.get("/public", getPublicReviews);

router.get("/me", protectRoute, getMyReview);
router.put("/me", requireTrustedOrigin, protectRoute, saveMyReview);

router.get("/", protectRoute, isAdminRoute, getReviews);
router.put("/:id/status", requireTrustedOrigin, protectRoute, isAdminRoute, moderateReview);

export default router;
