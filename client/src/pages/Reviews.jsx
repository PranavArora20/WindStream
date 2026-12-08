import clsx from "clsx";
import moment from "moment";
import PropTypes from "prop-types";
import { useEffect, useState } from "react";
import { Controller, useForm } from "react-hook-form";
import { MdFactCheck, MdOutlineRateReview } from "react-icons/md";
import { useSelector } from "react-redux";
import { toast } from "sonner";
import Button from "../components/Button";
import Loading from "../components/Loader";
import StarRating from "../components/StarRating";
import Tabs from "../components/Tabs";
import Title from "../components/Title";
import {
  useGetMyReviewQuery,
  useGetReviewsQuery,
  useModerateReviewMutation,
  useSaveMyReviewMutation,
} from "../redux/slices/api/reviewApiSlice";

const TABS = [
  { title: "My Review", icon: <MdOutlineRateReview /> },
  { title: "Moderation", icon: <MdFactCheck /> },
];

const STATUS_STYLES = {
  pending: "bg-yellow-100",
  approved: "bg-blue-200",
  rejected: "bg-red-200",
};

const FILTERS = ["pending", "approved", "rejected", "all"];

const userShape = PropTypes.shape({
  _id: PropTypes.string.isRequired,
  name: PropTypes.string.isRequired,
  title: PropTypes.string,
});

const StatusBadge = ({ status }) => (
  <span
    className={clsx(
      "w-fit px-4 py-1 rounded-full text-sm capitalize",
      STATUS_STYLES[status]
    )}
  >
    {status}
  </span>
);

StatusBadge.propTypes = {
  status: PropTypes.oneOf(Object.keys(STATUS_STYLES)).isRequired,
};

const LoadError = ({ message, onRetry }) => (
  <div className='py-10 flex flex-col items-center gap-3'>
    <p className='text-red-500'>{message}</p>
    <Button
      type='button'
      label='Retry'
      onClick={onRetry}
      className='bg-blue-600 text-white rounded'
    />
  </div>
);

LoadError.propTypes = {
  message: PropTypes.string.isRequired,
  onRetry: PropTypes.func.isRequired,
};

const toFields = (review) => ({
  rating: review?.rating ?? 0,
  comment: review?.comment ?? "",
});

const ReviewForm = ({ review, user }) => {
  const {
    control,
    register,
    handleSubmit,
    reset,
    formState: { errors, isDirty },
  } = useForm({ defaultValues: toFields(review) });
  const [saveReview, { isLoading }] = useSaveMyReviewMutation();
  const [draftVersion, setDraftVersion] = useState(review?.__v);
  const [conflict, setConflict] = useState("");

  // An untouched form follows the saved review; a draft is never overwritten.
  useEffect(() => {
    if (!isDirty && !conflict && review?.__v !== draftVersion) {
      reset(toFields(review));
      setDraftVersion(review?.__v);
    }
  }, [review, draftVersion, isDirty, conflict, reset]);

  const submitHandler = async (fields) => {
    // After a conflict the latest saved review is on screen, so submitting replaces that one.
    const version = conflict ? review?.__v : draftVersion;

    try {
      const result = await saveReview({ ...fields, version }).unwrap();
      setDraftVersion(version);
      setConflict("");
      reset(fields);
      toast.success(result.message);
    } catch (error) {
      if (error?.status === 409) {
        setConflict(error.data?.message);
      } else {
        toast.error(error?.data?.message || "Something went wrong.");
      }
    }
  };

  return (
    <form
      onSubmit={handleSubmit(submitHandler)}
      className='bg-white shadow-md rounded p-4 md:p-6 w-full max-w-2xl flex flex-col gap-4'
    >
      {review && (
        <div className='flex items-center gap-2'>
          <span className='text-gray-600'>Status:</span>
          <StatusBadge status={review.status} />
        </div>
      )}

      <div className='flex flex-col gap-1'>
        <span className='text-slate-800'>Rating</span>
        <Controller
          name='rating'
          control={control}
          rules={{ validate: (value) => value > 0 || "Please choose a rating!" }}
          render={({ field }) => (
            <StarRating value={field.value} onChange={field.onChange} className='text-2xl' />
          )}
        />
        {errors.rating && (
          <span className='text-xs text-[#f64949fe]'>{errors.rating.message}</span>
        )}
      </div>

      <div className='flex flex-col gap-1'>
        <label htmlFor='comment' className='text-slate-800'>
          Your feedback
        </label>
        <textarea
          id='comment'
          rows={6}
          maxLength={1000}
          placeholder='What has your experience with WindStream been like?'
          className='w-full bg-transparent px-3 py-2.5 border border-gray-300 rounded placeholder-gray-400 text-gray-900 outline-none focus:ring-2 ring-blue-300'
          aria-invalid={errors.comment ? "true" : "false"}
          {...register("comment", {
            validate: (value) =>
              value.trim().length >= 10 ||
              "Please write at least 10 characters",
          })}
        />
        {errors.comment && (
          <span className='text-xs text-[#f64949fe]'>{errors.comment.message}</span>
        )}
      </div>

      <p className='text-sm text-gray-500'>
        Once approved, your review appears on the public homepage with your name (
        {user.name}) and job title ({user.title}).
        {review && " Saving changes sends it back for approval."}
      </p>

      {conflict && (
        <div role='alert' className='border border-yellow-300 bg-yellow-100 rounded p-3 flex flex-col gap-2'>
          <p className='text-sm text-gray-900'>{conflict}</p>
          {review && (
            <>
              <p className='text-sm font-semibold text-gray-900'>Latest saved version</p>
              <StarRating value={review.rating} />
              <p className='text-sm text-gray-700 whitespace-pre-line break-words'>
                {review.comment}
              </p>
            </>
          )}
        </div>
      )}

      {isLoading ? (
        <Loading />
      ) : (
        <Button
          type='submit'
          label={review ? "Update Review" : "Submit Review"}
          className='w-full sm:w-fit bg-blue-600 text-white rounded'
        />
      )}
    </form>
  );
};

ReviewForm.propTypes = {
  review: PropTypes.shape({
    rating: PropTypes.number.isRequired,
    comment: PropTypes.string.isRequired,
    status: PropTypes.string.isRequired,
    __v: PropTypes.number.isRequired,
  }),
  user: userShape.isRequired,
};

const MyReview = ({ user }) => {
  const { data, isLoading, error, refetch } = useGetMyReviewQuery(user._id, {
    refetchOnMountOrArgChange: true,
  });

  if (isLoading) {
    return (
      <div className='py-10'>
        <Loading />
      </div>
    );
  }

  if (!data) {
    return (
      <LoadError
        message={error?.data?.message || "Your review could not be loaded."}
        onRetry={refetch}
      />
    );
  }

  return <ReviewForm review={data.review} user={user} />;
};

MyReview.propTypes = {
  user: userShape.isRequired,
};

const Moderation = ({ user }) => {
  const [filter, setFilter] = useState("pending");
  const { currentData, isFetching, error, refetch } = useGetReviewsQuery(filter, {
    refetchOnMountOrArgChange: true,
  });
  const [moderateReview, { isLoading }] = useModerateReviewMutation();

  const moderate = async (review, status) => {
    try {
      const result = await moderateReview({
        id: review._id,
        status,
        version: review.__v,
      }).unwrap();
      toast.success(result.message);
    } catch (err) {
      toast.error(err?.data?.message || "Something went wrong.");
    }
  };

  const renderList = () => {
    if (!currentData) {
      if (isFetching) {
        return (
          <div className='py-10'>
            <Loading />
          </div>
        );
      }
      return (
        <LoadError
          message={error?.data?.message || "Reviews could not be loaded."}
          onRetry={refetch}
        />
      );
    }

    if (!currentData.reviews.length) {
      return (
        <p className='py-10 text-center text-gray-500'>
          No {filter === "all" ? "" : filter} reviews.
        </p>
      );
    }

    return (
      <ul className='flex flex-col gap-3'>
        {currentData.reviews.map((review) => {
          const isOwn = review.user?._id === user._id;

          return (
            <li key={review._id} className='bg-white shadow-md rounded p-4 flex flex-col gap-2'>
              <div className='flex flex-wrap items-start justify-between gap-2'>
                <div className='min-w-0'>
                  <p className='font-semibold text-gray-900 break-words'>
                    {review.authorName}
                  </p>
                  <p className='text-sm text-gray-500 break-all'>
                    {[review.authorTitle, review.user?.email].filter(Boolean).join(" · ")}
                  </p>
                </div>
                <StatusBadge status={review.status} />
              </div>

              <div className='flex items-center gap-3'>
                <StarRating value={review.rating} />
                <span className='text-sm text-gray-500'>
                  {moment(review.updatedAt).fromNow()}
                </span>
              </div>

              <p className='text-gray-700 whitespace-pre-line break-words'>
                {review.comment}
              </p>

              {!review.user?.isActive && (
                <p className='text-sm text-yellow-600'>
                  This account is disabled or deleted, so the review is not shown publicly.
                </p>
              )}

              <div className='flex flex-wrap items-center gap-3'>
                {review.status !== "approved" && !isOwn && (
                  <Button
                    type='button'
                    label='Approve'
                    onClick={() => !isLoading && moderate(review, "approved")}
                    className='bg-blue-600 text-white rounded text-sm'
                  />
                )}
                {review.status !== "rejected" && (
                  <Button
                    type='button'
                    label='Reject'
                    onClick={() => !isLoading && moderate(review, "rejected")}
                    className='bg-white border border-gray-300 text-red-700 rounded text-sm'
                  />
                )}
                {isOwn && review.status !== "approved" && (
                  <span className='text-sm text-gray-500'>
                    Another admin has to approve your own review.
                  </span>
                )}
              </div>
            </li>
          );
        })}
      </ul>
    );
  };

  return (
    <div className='w-full flex flex-col gap-4'>
      <div className='flex flex-wrap gap-2'>
        {FILTERS.map((value) => (
          <button
            key={value}
            type='button'
            onClick={() => setFilter(value)}
            aria-pressed={filter === value}
            className={clsx(
              "px-3 py-1.5 rounded-full text-sm capitalize",
              filter === value ? "bg-blue-700 text-white" : "bg-white text-gray-800"
            )}
          >
            {value}
          </button>
        ))}
      </div>

      {renderList()}
    </div>
  );
};

Moderation.propTypes = {
  user: userShape.isRequired,
};

const Reviews = () => {
  const { user } = useSelector((state) => state.auth);
  const [selected, setSelected] = useState(0);

  return (
    <div className='w-full flex flex-col gap-4 mb-6'>
      <Title title='Reviews' />

      {user.isAdmin ? (
        <Tabs tabs={TABS} setSelected={setSelected}>
          {selected === 0 ? <MyReview user={user} /> : <Moderation user={user} />}
        </Tabs>
      ) : (
        <MyReview user={user} />
      )}
    </div>
  );
};

export default Reviews;
