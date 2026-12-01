import { useState } from "react";

async function readResponse(response) {
  const text = await response.text();
  let result;

  try {
    result = text ? JSON.parse(text) : {};
  } catch {
    throw new Error("Could not reach the review service. Check that the backend is running.");
  }

  if (!response.ok) {
    throw new Error(result.error || "Could not submit your review.");
  }

  return result;
}

function BookReview({ bookId }) {
  const [reviewerName, setReviewerName] = useState("");
  const [rating, setRating] = useState("");
  const [feedback, setFeedback] = useState("");
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [error, setError] = useState("");
  const [success, setSuccess] = useState("");

  async function handleSubmit(event) {
    event.preventDefault();
    setIsSubmitting(true);
    setError("");
    setSuccess("");

    try {
      await readResponse(
        await fetch(`/api/books/${bookId}/reviews`, {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            reviewer_name: reviewerName.trim() || null,
            rating: Number(rating),
            feedback: feedback.trim(),
          }),
        })
      );
      setReviewerName("");
      setRating("");
      setFeedback("");
      setSuccess("Thanks! Your review has been submitted.");
    } catch (requestError) {
      setError(requestError.message || "Could not submit your review.");
    } finally {
      setIsSubmitting(false);
    }
  }

  return (
    <section className="book-review" aria-labelledby="book-review-title">
      <h2 id="book-review-title">Leave a review</h2>
      <p>Share your rating and thoughts about this book.</p>

      <form className="book-review-form" onSubmit={handleSubmit}>
        <label>
          Your name (optional)
          <input
            type="text"
            value={reviewerName}
            onChange={(event) => setReviewerName(event.target.value)}
            maxLength="100"
            autoComplete="name"
          />
        </label>

        <fieldset className="book-review-rating">
          <legend>Your rating</legend>
          {[1, 2, 3, 4, 5].map((value) => (
            <label key={value} className="book-review-star">
              <input
                type="radio"
                name="rating"
                value={value}
                checked={rating === String(value)}
                onChange={(event) => setRating(event.target.value)}
                required
              />
              <span aria-hidden="true">★</span>
              <span className="book-review-sr-only">
                {value} {value === 1 ? "star" : "stars"}
              </span>
            </label>
          ))}
        </fieldset>

        <label>
          Your feedback
          <textarea
            value={feedback}
            onChange={(event) => setFeedback(event.target.value)}
            maxLength="1000"
            rows="5"
            required
          />
        </label>

        <button type="submit" disabled={isSubmitting}>
          {isSubmitting ? "Submitting..." : "Submit review"}
        </button>
      </form>

      {error && <p className="book-review-message error" role="alert">{error}</p>}
      {success && <p className="book-review-message success" role="status">{success}</p>}
    </section>
  );
}

export default BookReview;