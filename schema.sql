CREATE TABLE IF NOT EXISTS book_library (
    book_title VARCHAR(200) NOT NULL,
    author VARCHAR(200),
    book_genre VARCHAR(50),
    publication_date VARCHAR(10),
    book_description VARCHAR(800),
    book_isbn VARCHAR(15),
    book_id SERIAL PRIMARY KEY
);

CREATE TABLE IF NOT EXISTS reviews (
  review_id   SERIAL PRIMARY KEY,
  book_id     INTEGER NOT NULL REFERENCES book_library(book_id) ON DELETE CASCADE,
  rating      SMALLINT NOT NULL CHECK (rating BETWEEN 1 AND 5),
  review_text TEXT,
  created_at  TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_reviews_book_id ON reviews (book_id);

CREATE TABLE IF NOT EXISTS book_reviews (
    review_id SERIAL PRIMARY KEY,
    book_id INTEGER NOT NULL
        REFERENCES book_library(book_id)
        ON DELETE CASCADE,
    reviewer_name VARCHAR(100),
    rating INTEGER NOT NULL
        CHECK (rating BETWEEN 1 AND 5),
    feedback VARCHAR(1000) NOT NULL,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);