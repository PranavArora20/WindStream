import moment from "moment";
import PropTypes from "prop-types";
import { useState } from "react";
import { MdOutlineAddTask } from "react-icons/md";
import { useSelector } from "react-redux";
import { Link, Navigate } from "react-router-dom";
import Button from "../components/Button";
import Loading from "../components/Loader";
import StarRating from "../components/StarRating";
import { useGetPublicReviewsQuery } from "../redux/slices/api/reviewApiSlice";
import { getInitials } from "../utils";
import { SAMPLE_REVIEWS, SHOW_SAMPLE_REVIEWS } from "../utils/sampleReviews";

const PAGE_SIZE = 12;
const MAX_SHOWN = 100;

const ReviewCard = ({ review, isSample }) => (
  <li className='bg-white shadow-md rounded p-5 flex flex-col gap-3'>
    {isSample && (
      <span className='self-start py-0.5 px-2 rounded-full text-xs font-semibold bg-yellow-100 text-yellow-800'>
        Sample Review
      </span>
    )}

    <StarRating value={review.rating} />

    <p className='text-gray-700 whitespace-pre-line break-words flex-1'>
      {review.comment}
    </p>

    <div className='flex items-center gap-3 border-t border-gray-200 pt-3'>
      <div className='w-9 h-9 shrink-0 rounded-full text-white flex items-center justify-center text-sm bg-blue-700'>
        {getInitials(review.name)}
      </div>
      <div className='min-w-0'>
        <p className='font-semibold text-gray-900 break-words'>{review.name}</p>
        <p className='text-sm text-gray-500 break-words'>
          {[review.title, review.date && moment(review.date).format("MMM YYYY")]
            .filter(Boolean)
            .join(" · ")}
        </p>
      </div>
    </div>
  </li>
);

ReviewCard.propTypes = {
  review: PropTypes.shape({
    name: PropTypes.string.isRequired,
    title: PropTypes.string,
    rating: PropTypes.number.isRequired,
    comment: PropTypes.string.isRequired,
    date: PropTypes.string,
  }).isRequired,
  isSample: PropTypes.bool,
};

const ReviewSection = () => {
  const [limit, setLimit] = useState(PAGE_SIZE);
  const { data, isLoading, isFetching, refetch } = useGetPublicReviewsQuery(
    limit,
    { refetchOnMountOrArgChange: true }
  );

  if (isLoading) {
    return (
      <div className='py-10'>
        <Loading />
      </div>
    );
  }

  if (!data) {
    return (
      <div className='py-10 flex flex-col items-center gap-3'>
        <p className='text-red-500'>Reviews could not be loaded.</p>
        <Button
          type='button'
          label='Retry'
          onClick={() => refetch()}
          className='bg-blue-600 text-white rounded'
        />
      </div>
    );
  }

  if (!data.count) {
    return <p className='py-10 text-center text-gray-500'>No reviews yet.</p>;
  }

  const hasMore = data.reviews.length < data.count && limit < MAX_SHOWN;

  return (
    <>
      <div className='flex flex-col items-center gap-1 mb-8'>
        <p className='text-4xl font-black text-gray-900'>
          {data.average.toFixed(1)}
        </p>
        <StarRating value={data.average} className='text-xl' />
        <p className='text-gray-600'>
          {data.count} approved {data.count === 1 ? "review" : "reviews"}
        </p>
      </div>

      <ul className='grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4'>
        {data.reviews.map((review) => (
          <ReviewCard key={review._id} review={review} />
        ))}
      </ul>

      {hasMore && (
        <div className='flex justify-center mt-6'>
          {isFetching ? (
            <Loading />
          ) : (
            <Button
              type='button'
              label='Show more'
              onClick={() => setLimit((current) => current + PAGE_SIZE)}
              className='bg-white border border-gray-300 rounded text-gray-900'
            />
          )}
        </div>
      )}
    </>
  );
};

const Home = () => {
  const { user } = useSelector((state) => state.auth);

  if (user) {
    return <Navigate to='/dashboard' replace />;
  }

  return (
    <div className='w-full min-h-screen'>
      <header className='bg-white flex justify-between items-center gap-3 px-4 py-3 md:px-10'>
        <div className='flex gap-1 items-center'>
          <p className='bg-blue-600 p-2 rounded-full'>
            <MdOutlineAddTask className='text-white text-xl md:text-2xl' />
          </p>
          <span className='text-xl md:text-2xl font-bold text-black'>WindStream</span>
        </div>

        <nav className='flex gap-2 items-center'>
          <Link to='/log-in' className='px-3 py-1.5 text-sm text-gray-800 hover:text-blue-700'>
            Log in
          </Link>
          <Link to='/register' className='px-3 py-1.5 rounded-full text-sm bg-blue-600 text-white'>
            Register
          </Link>
        </nav>
      </header>

      <section className='flex flex-col items-center gap-5 px-4 py-12 md:py-20 text-center'>
        <span className='py-1 px-3 border rounded-full text-sm md:text-base text-gray-600'>
          Manage all your tasks in one place
        </span>
        <h1 className='text-4xl md:text-6xl font-black text-blue-700'>WindStream</h1>
        <p className='text-3xl md:text-4xl font-black'>Task Manager</p>
      </section>

      <section className='max-w-6xl mx-auto px-4 pb-16'>
        <h2 className='text-2xl font-semibold text-center mb-6'>User Reviews</h2>
        <ReviewSection />
      </section>

      {SHOW_SAMPLE_REVIEWS && (
        <section className='max-w-6xl mx-auto px-4 pb-16'>
          <h2 className='text-2xl font-semibold text-center mb-2'>Sample Reviews</h2>
          <p className='text-center text-gray-500 mb-6'>
            Fictional examples, not from real users.
          </p>
          <ul className='grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4'>
            {SAMPLE_REVIEWS.map((review) => (
              <ReviewCard key={review.name} review={review} isSample />
            ))}
          </ul>
        </section>
      )}
    </div>
  );
};

export default Home;
