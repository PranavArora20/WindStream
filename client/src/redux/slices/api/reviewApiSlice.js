import { apiSlice } from "../apiSlice";

const REVIEW_URL = "/review";

export const reviewApiSlice = apiSlice.injectEndpoints({
    endpoints: (builder) => ({
        getPublicReviews: builder.query({
            query: (limit) => ({
                url: `${REVIEW_URL}/public?limit=${limit}`,
                method: "GET",
            }),
            providesTags: ["Review"],
        }),


        // The user id only keys the cache, so one account never sees another's cached review.
        getMyReview: builder.query({
            query: () => ({
                url: `${REVIEW_URL}/me`,
                method: "GET",
                credentials: "include",
            }),
            providesTags: ["Review"],
        }),


        saveMyReview: builder.mutation({
            query: (data) => ({
                url: `${REVIEW_URL}/me`,
                method: "PUT",
                body: data,
                credentials: "include",
            }),
            invalidatesTags: ["Review"],
        }),


        getReviews: builder.query({
            query: (status) => ({
                url: `${REVIEW_URL}?status=${status}`,
                method: "GET",
                credentials: "include",
            }),
            providesTags: ["Review"],
        }),


        moderateReview: builder.mutation({
            query: ({ id, ...data }) => ({
                url: `${REVIEW_URL}/${id}/status`,
                method: "PUT",
                body: data,
                credentials: "include",
            }),
            invalidatesTags: ["Review"],
        }),

    }),
});


export const { useGetPublicReviewsQuery, useGetMyReviewQuery, useSaveMyReviewMutation, useGetReviewsQuery, useModerateReviewMutation } = reviewApiSlice;
