import { useEffect, useState } from "react";
import AddBook from "./AddBook";
import BookDetails from "./BookDetails";
import StarRating from "./StarRating";
import BookReview from "./BookReview";
import BookReviews from "./BookReviews";



function toBook(book, index) {
  const isbn = book.book_isbn || "";

  return {
    id: book.book_id ?? (isbn || `${book.book_title}-${book.author || "unknown"}-${index}`),
    title: book.book_title,
    author: book.author || "Unknown author",
    genre: book.book_genre || "Uncategorized",
    description: book.book_description || "No description provided.",
    publicationDate: book.publication_date || "",
    isbn,
     averageRating: book.average_rating ?? null,
    reviewCount: book.review_count ?? 0,
    cover: isbn
      ? `https://covers.openlibrary.org/b/isbn/${isbn}-L.jpg`
      : "",
  };
}

async function readBooksResponse(response) {
  const text = await response.text();
  let result;

  try {
    result = text ? JSON.parse(text) : {};
  } catch {
    throw new Error("Could not reach the book API. Check that the backend is running.");
  }

  if (!response.ok) {
    throw new Error(result.error || "Could not load books from the database.");
  }

  return result;
}

function BookList() {
  const [books, setBooks] = useState([]);
  const [searchTerm, setSearchTerm] = useState("");
  const [selectedBook, setSelectedBook] = useState(null);
  const [isAddingBook, setIsAddingBook] = useState(false);
  const [showReviews, setShowReviews] = useState(false);
  const [isLoading, setIsLoading] = useState(true);
  const [error, setError] = useState("");
  const [selectedGenre, setSelectedGenre] = useState("All");
  const [sortOption, setSortOption] = useState("default");

  const [loadError, setLoadError] = useState("");

  const [refreshKey, setRefreshKey] = useState(0);
  const [adminStatus, setAdminStatus] = useState("");
  const [isAdminBusy, setIsAdminBusy] = useState(false);

  const [activeQuery, setActiveQuery] = useState("");

  const [suggestions, setSuggestions] = useState([]);
  const [showSuggestions, setShowSuggestions] = useState(false);
  const [highlightedIndex, setHighlightedIndex] = useState(-1);



  useEffect(() => {
    let isMounted = true;

    async function loadBooks() {
      try {

      setLoadError("");
        const params = new URLSearchParams({ q: activeQuery });
        const response = await fetch(`/api/books/search?${params}`);

        const result = await readBooksResponse(response);
        if (!Array.isArray(result)) {
          throw new Error("The book API returned an invalid response.");
        }
        if (isMounted) {
          setBooks(result.map(toBook));
        }
      } catch (error) {
        if (isMounted) {
          setLoadError(error.message || "Could not load books from the database.");
        }
      } finally {
        if (isMounted) {
          setIsLoading(false);
        }
      }
    }

    loadBooks();
    return () => {
      isMounted = false;
    };
    //
  }, [refreshKey, activeQuery]);
 useEffect(() => {
    const term = searchTerm.trim();
    if (!term) return;

    let isCurrent = true;
    const timer = setTimeout(async () => {
      try {
        const params = new URLSearchParams({ q: term, });
        const response = await fetch(`/api/books/suggestions?${params}`);
        const result = await readBooksResponse(response);
        if (isCurrent && Array.isArray(result)) {
          setSuggestions(result);
          setHighlightedIndex(-1);
        }
      } catch {
        if (isCurrent) setSuggestions([]);
      }
    }, 250);

    return () => {
      isCurrent = false;
      clearTimeout(timer);
    };
  }, [searchTerm, ]);

  const suggestionsOpen =
    showSuggestions && searchTerm.trim() !== "" && suggestions.length > 0;

  function runSearch(term) {
    setActiveQuery(term.trim());
    setShowSuggestions(false);
    setHighlightedIndex(-1);
  }

  function chooseSuggestion(suggestion) {
    setSearchTerm(suggestion.value);
    runSearch(suggestion.value);
  }

  function handleSearchSubmit(event) {
    event.preventDefault();
    if (suggestionsOpen && suggestions[highlightedIndex]) {
      chooseSuggestion(suggestions[highlightedIndex]);
    } else {
      runSearch(searchTerm);
    }
  }

  function handleSearchChange(event) {
    const value = event.target.value;
    setSearchTerm(value);
    setShowSuggestions(true);
    if (!value.trim()) {
      setActiveQuery("");
    }
  }

  //
  function handleSearchKeyDown(event) {
    if (!suggestionsOpen) return;
    if (event.key === "ArrowDown") {
      event.preventDefault();
      setHighlightedIndex((index) => (index + 1) % suggestions.length);
    } else if (event.key === "ArrowUp") {
      event.preventDefault();
      setHighlightedIndex((index) => (index <= 0 ? suggestions.length - 1 : index - 1));
    } else if (event.key === "Escape") {
      setShowSuggestions(false);
    }
  }
  const currentBook = selectedBook
    ? books.find((book) => book.id === selectedBook.id) || selectedBook
    : null;

async function runAdminAction(url, method, workingMessage, confirmText) {
    if (confirmText && !window.confirm(confirmText)) return;

    setIsAdminBusy(true);
    setAdminStatus(workingMessage);
    try {
      const response = await fetch(url, { method });
      const result = await readBooksResponse(response);
      setAdminStatus(
        result.added !== undefined
          ? `Added ${result.added} new book(s).`
          : "Database cleared."
      );
      setRefreshKey((key) => key + 1);
    } catch (error) {
      setAdminStatus(error.message || "Something went wrong.");
    } finally {
      setIsAdminBusy(false);
    }
  }
const genres = [
  "All",
  ...new Set(books.map((book) => book.genre).filter(Boolean)),
];



const filteredBooks = books.filter((book) => {
  const search = searchTerm.toLowerCase();

  const matchesSearch =
    (book.book_title || "").toLowerCase().includes(search) ||
    (book.author || "").toLowerCase().includes(search) ||
    (book.book_genre || "").toLowerCase().includes(search);

  const matchesGenre =
    selectedGenre === "All" ||
    book.genre === selectedGenre;

  return matchesSearch && matchesGenre;
});

const sortedBooks = [...filteredBooks].sort((a, b) => {
  if (sortOption === "newest") {
    return new Date(b.publicationDate) - new Date(a.publicationDate);
  }

  if (sortOption === "oldest") {
    return new Date(a.publicationDate) - new Date(b.publicationDate);
  }
if (sortOption === "genre") {
  return (a.genre || "").localeCompare(b.genre || "");
}

if (sortOption === "rating") {
  return (
    Number(b.averageRating || 0) -
    Number(a.averageRating || 0)
  );
}

return 0;
});




  return (
    <div>
      <header className="book-header" id="home">
        <h1>Online Bookstore</h1>
        <nav className="book-nav" aria-label="Main navigation">
          <a href="#home">Home</a>
          <a href="#books" onClick={() => setIsAddingBook(false)}>
            Books
          </a>
          <button
            className="book-nav-add"
            type="button"
            onClick={() => {
              setSelectedBook(null);
              setIsAddingBook(true);
            }}
          >
            Add a book
          </button>
        <button
  type="button"
  onClick={() => setShowReviews(true)}
>
  Reviews
</button>
        </nav>
      </header>

{showReviews ? (
  <BookReviews onBack={() => setShowReviews(false)} />
) : isAddingBook ? (
        <AddBook
          onCancel={() => setIsAddingBook(false)}
          onBookCreated={(createdBook) => {
            setBooks((currentBooks) =>
              [...currentBooks, toBook(createdBook, currentBooks.length)].sort(
                (a, b) => a.title.localeCompare(b.title)
              )
            );
          }}
        />
      ) : selectedBook ? (

        <BookDetails
          book={currentBook}
          onBack={() => setSelectedBook(null)}
          onRatingChanged={() => setRefreshKey((key) => key + 1)}
        />

      ) : (
        <main>

   <form className="book-search" role="search" onSubmit={handleSearchSubmit}>
            <
            ></>


            <div className="search-box">
              <input
                type="search"
                placeholder="Search books by title, author, or genre..."
                aria-label="Search books"
                autoComplete="off"
                role="combobox"
                aria-expanded={suggestionsOpen}
                aria-controls="search-suggestions"
                aria-autocomplete="list"
                value={searchTerm}
                onChange={handleSearchChange}
                onFocus={() => setShowSuggestions(true)}
                onBlur={() => setShowSuggestions(false)}
                onKeyDown={handleSearchKeyDown}
              />


              {suggestionsOpen && (
                <ul className="search-suggestions" id="search-suggestions" role="listbox">
                  {suggestions.map((suggestion, index) => (
                    <li
                      key={`${suggestion.type}-${suggestion.value}`}
                      role="option"
                      aria-selected={index === highlightedIndex}
                      className={index === highlightedIndex ? "highlighted" : ""}
                      onMouseDown={(event) => {
                        event.preventDefault();
                        chooseSuggestion(suggestion);
                      }}
                    >
                      <span>{suggestion.value}</span>
                      <small className="suggestion-type">{suggestion.type}</small>
                    </li>
                  ))}
                </ul>
              )}
            </div>

            <button type="submit">Search</button>
          </form>

 <div className="admin-buttons">
            <button
              type="button"
              disabled={isAdminBusy}
              onClick={() =>
                runAdminAction("/api/admin/load-books", "POST", "Loading books")
              }
            >
              Load Books
            </button>
            <button
              type="button"
              disabled={isAdminBusy}
              onClick={() =>
                runAdminAction(
                  "/api/admin/books",
                  "DELETE",
                  "",
                  "Delete ALL books from the database? This cannot be undone."
                )
              }
            >
              Clear Database
            </button>
            {adminStatus && <p role="status">{adminStatus}</p>}
          </div>


<div className="book-filters">
  <label htmlFor="genre-filter">Filter by Genre: </label>
  <select
    id="genre-filter"
    value={selectedGenre}
    onChange={(e) => setSelectedGenre(e.target.value)}
  >
    {genres.map((genre) => (
      <option key={genre} value={genre}>
        {genre}
      </option>
    ))}
  </select>

<label htmlFor="sort-option">Sort Books By: </label>
<select
  id="sort-option"
  value={sortOption}
  onChange={(e) => setSortOption(e.target.value)}
>
  <option value="default">Default Order</option>
  <option value="newest">Publication Date (Newest First)</option>
  <option value="oldest">Publication Date (Oldest First)</option>
  <option value="genre">Genre (A-Z)</option>
  <option value="rating">Highest Rated</option>
</select>
</div>

          <h2 id="books">Browse Books</h2>

          {loadError && (
            <p className="add-book-message error" role="alert">
              {loadError}
            </p>
          )}

          {!loadError &&
            (isLoading ? (
              <p className="no-results">Loading books...</p>
            ) : (
              <div className="book-list">
                {books.length === 0 ? (
                  <p className="no-results">No books are in the database yet.</p>
                ) : (
                  sortedBooks.map((book) => (
                    <article className="book-card" key={book.id}>
                      {book.cover ? (
                        <img
                          src={book.cover}
                          alt={`Cover of ${book.title}`}
                          width="150"
                        />
                      ) : (
                        <div className="book-cover-placeholder">No cover available</div>
                      )}
                      <h3>{book.title}</h3>
                      <p>Author: {book.author}</p>
                      <p>Genre: {book.genre}</p>

                  <StarRating average={book.averageRating} count={book.reviewCount} />

                      <button type="button" onClick={() => setSelectedBook(book)}>
                        View Details
                      </button>
                    </article>
                  ))
                )}
              </div>
            ))}
        </main>
      )}
    </div>
  );
}

export default BookList;
