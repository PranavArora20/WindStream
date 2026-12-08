import clsx from "clsx";
import PropTypes from "prop-types";
import { FaRegStar, FaStar, FaStarHalfAlt } from "react-icons/fa";

const STARS = [1, 2, 3, 4, 5];

const StarRating = ({ value = 0, onChange, className }) => {
  if (!onChange) {
    return (
      <div
        role='img'
        aria-label={`${value} out of 5 stars`}
        className={clsx("flex gap-0.5 text-yellow-500", className)}
      >
        {STARS.map((star) => {
          if (value >= star) return <FaStar key={star} />;
          if (value >= star - 0.5) return <FaStarHalfAlt key={star} />;
          return <FaRegStar key={star} />;
        })}
      </div>
    );
  }

  return (
    <div
      role='radiogroup'
      aria-label='Rating'
      className={clsx("flex gap-1 text-yellow-500", className)}
    >
      {STARS.map((star) => (
        <label key={star} className='cursor-pointer'>
          <input
            type='radio'
            name='rating'
            value={star}
            checked={value === star}
            onChange={() => onChange(star)}
            className='sr-only peer'
          />
          <span className='block p-1 rounded peer-focus-visible:ring-2 ring-blue-300'>
            {value >= star ? <FaStar /> : <FaRegStar />}
          </span>
          <span className='sr-only'>{`${star} out of 5`}</span>
        </label>
      ))}
    </div>
  );
};

StarRating.propTypes = {
  value: PropTypes.number,
  onChange: PropTypes.func,
  className: PropTypes.string,
};

export default StarRating;
