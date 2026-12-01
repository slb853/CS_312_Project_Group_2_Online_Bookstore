import { useEffect, useState } from "react";

async function readReviewsResponse(response) {
  const text = await response.text();
  let result;

  try {
    result = text ? JSON.parse(text) : {};
  } catch {
    throw new Error("Could not reach the review service. Check that the backend is running.");
  }

  if (!response.ok) {
    throw new Error(result.error || "Could not load reviews from the database.");
  }

  return result;
}

function BookReviews({ onBack }) {
  const [reviews, setReviews] = useState([]);
  const [isLoading, setIsLoading] = useState(true);
  const [error, setError] = useState("");

  useEffect(() => {
    let isMounted = true;

    async function loadReviews() {
      try {
        const response = await fetch("/api/reviews");
        const result = await readReviewsResponse(response);
        if (!Array.isArray(result)) {
          throw new Error("The review API returned an invalid response.");
        }
        if (isMounted) {
          setReviews(result);
        }
      } catch (requestError) {
        if (isMounted) {
          setError(requestError.message || "Could not load reviews from the database.");
        }
      } finally {
        if (isMounted) {
          setIsLoading(false);
        }
      }
    }

    loadReviews();
    return () => {
      isMounted = false;
    };
  }, []);

  return (
    <main className="reviews-page">
      <button className="book-details-back" type="button" onClick={onBack}>
        &larr; Back to books
      </button>

      <section aria-labelledby="reviews-title">
        <h2 id="reviews-title">Reviews from readers</h2>

        {error ? (
          <p className="add-book-message error" role="alert">{error}</p>
        ) : isLoading ? (
          <p className="no-results">Loading reviews...</p>
        ) : reviews.length === 0 ? (
          <p className="no-results">No reviews have been submitted yet.</p>
        ) : (
          <div className="reviews-list">
            {reviews.map((review) => (
              <article className="review-card" key={review.review_id}>
                <header className="review-card-header">
                  <div>
                    <h3>{review.book_title}</h3>
                    <p className="review-book-author">
                      By {review.author || "Unknown author"}
                    </p>
                  </div>
                  <p
                    className="review-rating"
                    aria-label={`${review.rating} out of 5 stars`}
                  >
                    {"★".repeat(review.rating)}
                    {"☆".repeat(5 - review.rating)}
                    <span>{review.rating}/5</span>
                  </p>
                </header>

                <p className="review-meta">
                  Reviewed by {review.reviewer_name || "Anonymous reader"} ·{" "}
                  <time dateTime={review.created_at}>
                    {new Date(review.created_at).toLocaleDateString()}
                  </time>
                </p>
                <p className="review-feedback">{review.feedback}</p>
              </article>
            ))}
          </div>
        )}
      </section>
    </main>
  );
}

export default BookReviews;
