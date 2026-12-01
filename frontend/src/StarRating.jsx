export default function StarRating({ average, count }) {
  if (average === null || average === undefined || !count) {
    return <p className="star-rating no-rating">No ratings yet</p>;
  }

  const percent = Math.max(0, Math.min(100, (average / 5) * 100));

  return (
    <p
      className="star-rating"
      aria-label={`Average rating ${average.toFixed(1)} out of 5 from ${count} review${count === 1 ? "" : "s"}`}
    >
      <span className="stars" aria-hidden="true">
        <span className="stars-empty">★★★★★</span>
        <span className="stars-filled" style={{ width: `${percent}%` }}>★★★★★</span>
      </span>
      <span className="rating-text">
        {average.toFixed(1)} ({count})
      </span>
    </p>
  );
}