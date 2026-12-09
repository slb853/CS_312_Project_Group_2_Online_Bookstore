require("dotenv").config();
const express = require("express");
const { Pool } = require("pg");

const app = express();

const cors = require('cors');
app.use(cors());
const { seed, clearBooks } = require('./from-api');



const PORT = Number(process.env.PORT || 3001);
const pool = new Pool({
  host: process.env.PGHOST || process.env.MYSQL_HOST || "localhost",
  port: Number(process.env.PGPORT || process.env.MYSQL_PORT || 5432),
  user: process.env.PGUSER || process.env.MYSQL_USER,
  password: process.env.PGPASSWORD || process.env.MYSQL_PASSWORD,
  database: process.env.PGDATABASE || process.env.MYSQL_DATABASE,
  max: 10,
});

app.use(express.json());
app.use(express.urlencoded({ extended: false }));
app.set("view engine", "ejs");
app.set("views", __dirname);

async function bookAlreadyExists(isbn, title, author) {
  const query = isbn
    ? "SELECT 1 FROM book_library WHERE UPPER(REGEXP_REPLACE(COALESCE(book_isbn, ''), '[^[:alnum:]]', '', 'g')) = $1 LIMIT 1"
    : "SELECT 1 FROM book_library WHERE LOWER(BTRIM(book_title)) = LOWER($1) AND LOWER(BTRIM(COALESCE(author, ''))) = LOWER($2) LIMIT 1";
  const values = isbn ? [isbn] : [title, author || ""];
  const { rows } = await pool.query(query, values);
  return rows.length > 0;
}

      //add book_id and make primary search now since using isbn caused issues


const BOOK_SELECT = `
  SELECT b.book_id, b.book_title, b.author, b.book_genre, b.publication_date,
         b.book_description, b.book_isbn,
         r.average_rating,
         COALESCE(r.review_count, 0) AS review_count
  FROM book_library b
  LEFT JOIN (
    SELECT book_id,
           ROUND(AVG(rating), 1)::float AS average_rating,
           COUNT(*)::int AS review_count
    FROM book_reviews
    GROUP BY book_id
  ) r ON r.book_id = b.book_id`;


const SEARCH_COLUMNS = {
  title: ["book_title"],
  author: ["author"],
  genre: ["book_genre"],
  all: ["book_title", "author", "book_genre"],
};
const COLUMN_LABELS = { book_title: "title", author: "author", book_genre: "genre" };

function getField(value) {
  return typeof value === "string" && Object.hasOwn(SEARCH_COLUMNS, value) ? value : "all";
}

app.get("/api/books", async (req, res) => {
  try {
    const { rows } = await pool.query(`${BOOK_SELECT} ORDER BY b.book_title`);
    res.json(rows);
  } catch (error) {
    console.error("Could not retrieve books:", error);
    res.status(500).json({ error: "Could not retrieve books." });
  }
});

app.get("/api/books/search", async (req, res) => {
  const q = typeof req.query.q === "string" ? req.query.q.trim().slice(0, 100) : "";
  const field = getField(req.query.field);

  try {
    let sql = BOOK_SELECT;
    const values = [];


    if (q) {
      sql += " WHERE " + SEARCH_COLUMNS[field].map((col) => `b.${col} ILIKE $1`).join(" OR ");
      values.push(`%${q}%`);
    }


    sql += " ORDER BY b.book_title";
    const { rows } = await pool.query(sql, values);
    res.json(rows);
  } catch (error) {
    console.error("Could not search books:", error);
    res.status(500).json({ error: "Could not complete the search." });
  }
});

app.get("/api/books/suggestions", async (req, res) => {
  const q = typeof req.query.q === "string" ? req.query.q.trim().slice(0, 100) : "";
  if (!q) return res.json([]);
  const field = getField(req.query.field);

  try {
    const selects = SEARCH_COLUMNS[field].map(
      (col) =>
        `SELECT DISTINCT ${col} AS value, '${COLUMN_LABELS[col]}' AS type FROM book_library WHERE ${col} ILIKE $1`
    );


    const sql = `SELECT value, type FROM (${selects.join(" UNION ALL ")}) AS s
                 ORDER BY (value ILIKE $2) DESC, value LIMIT 8`;


                 
const { rows } = await pool.query(sql, [`%${q}%`, `${q}%`]);
    res.json(rows);
  } catch (error) {
    console.error("Could not load suggestions:", error);
    res.status(500).json({ error: "Could not load suggestions." });
  }
});


//keep after search and suggest
app.get("/api/books/:id", async (req, res) => {
  try {
    const id = Number(req.params.id);
    const { rows } = await pool.query(`${BOOK_SELECT} WHERE b.book_id = $1`, [id]);

    if (rows.length === 0) {
      return res.status(404).json({ error: "Book not found." });
    }
    res.json(rows[0]);
  } catch (error) {
    console.error("Could not retrieve book", error);
    res.status(500).json({ error: "Could not retrieve the book " });
  }
});

app.post("/api/books", async (req, res) => {
  const body =
    req.body && typeof req.body === "object" && !Array.isArray(req.body) ? req.body : {};
  const title = typeof body.book_title === "string" ? body.book_title.trim() : "";
  const author = typeof body.author === "string" ? body.author.trim() : "";
  const genre = typeof body.book_genre === "string" ? body.book_genre.trim() : "";
  const publicationDate =
    typeof body.publication_date === "string" ? body.publication_date.trim() : "";
  const description =
    typeof body.book_description === "string" ? body.book_description.trim() : "";
  const rawIsbn = typeof body.book_isbn === "string" ? body.book_isbn.trim() : "";
  const normalizedIsbn = rawIsbn.replace(/[^a-z0-9]/gi, "").toUpperCase();
  const isbn = normalizedIsbn || null;

  if (
    !title ||
    title.length > 200 ||
    author.length > 200 ||
    genre.length > 50 ||
    publicationDate.length > 10 ||
    description.length > 800 ||
    (isbn && isbn.length > 15) ||
    (publicationDate && !/^\d{4}-\d{2}-\d{2}$/.test(publicationDate))
  ) {
    return res.status(400).json({ error: "Enter valid book details and try again." });
  }

  try {
    if (await bookAlreadyExists(isbn, title, author)) {
      return res.status(409).json({
        error: isbn
          ? "A book with this ISBN already exists."
          : "A book with this title and author already exists.",
      });
    }

    const { rows } = await pool.query(
      "INSERT INTO book_library (book_title, author, book_genre, publication_date, book_description, book_isbn) VALUES ($1, $2, $3, $4, $5, $6) RETURNING book_title, author, book_genre, publication_date, book_description, book_isbn",
      [
        title,
        author || null,
        genre || null,
        publicationDate || null,
        description || null,
        isbn,
      ]
    );
    res.status(201).json(rows[0]);
  } catch (error) {
    console.error("Could not save book:", error);
    res.status(500).json({ error: "Could not save the book to the database." });
  }
});

app.get("/", (req, res) => {
  res.redirect("/books");
});

app.get("/books", async (req, res) => {
  try {
    const { rows: books } = await pool.query(
      "SELECT book_title AS title, author, book_genre AS genre, publication_date, book_description AS description, book_isbn AS isbn FROM book_library ORDER BY book_title"
    );
    res.render("express", { books });
  } catch (error) {
    console.error("Could not retrieve books:", error);
    res.status(500).send("Could not retrieve books. Check the server logs.");
  }
});

app.post("/books", async (req, res) => {
  const body =
    req.body && typeof req.body === "object" && !Array.isArray(req.body) ? req.body : {};
  const title = typeof body.book_title === "string" ? body.book_title.trim() : "";
  const author = typeof body.author === "string" ? body.author.trim() : "";
  const genre = typeof body.book_genre === "string" ? body.book_genre.trim() : "";
  const publicationDate =
    typeof body.publication_date === "string" ? body.publication_date.trim() : "";
  const description =
    typeof body.book_description === "string" ? body.book_description.trim() : "";
  const rawIsbn = typeof body.book_isbn === "string" ? body.book_isbn.trim() : "";
  const isbn = rawIsbn.replace(/[^a-z0-9]/gi, "").toUpperCase() || null;

  if (!title) {
    return res.status(400).send("A book title is required.");
  }

  try {
    if (await bookAlreadyExists(isbn, title, author)) {
      return res.status(409).send("That book is already in the database.");
    }

    await pool.query(
      "INSERT INTO book_library (book_title, author, book_genre, publication_date, book_description, book_isbn) VALUES ($1, $2, $3, $4, $5, $6)",
      [title, author || null, genre || null, publicationDate || null, description || null, isbn]
    );
    res.redirect("/books");
  } catch (error) {
    console.error("Could not save book:", error);
    res.status(500).send("Could not save the book. Check the server logs.");
  }
});


//load books and clear database. clear mostly for testing purposes but load is so that everyone can just click a button to run what was in
//from-api.js
app.post('/api/admin/load-books', async (req, res) => {
  try {
    const added = await seed();
    res.json({ added });
  } catch (err) {
    res.status(500).json({ error: 'Books couldnt be loaded' });
  }
});

app.delete('/api/admin/books', async (req, res) => {
  try {
    await clearBooks();
    res.json({ cleared: true });
  } catch (err) {
    res.status(500).json({ error: 'Failed' });
  }
});

app.get("/api/reviews", async (req, res) => {
  try {
    const { rows } = await pool.query(
      `SELECT r.review_id, r.book_id, b.book_title, b.author,
              r.reviewer_name, r.rating, r.feedback, r.created_at
       FROM book_reviews r
       JOIN book_library b ON b.book_id = r.book_id
       ORDER BY r.created_at DESC, r.review_id DESC`
    );
    res.json(rows);
  } catch (error) {
    console.error("Could not retrieve book reviews:", error);
    res.status(500).json({ error: "Could not retrieve reviews from the database." });
  }
});

app.post("/api/books/:id/reviews", async (req, res) => {
  const bookId = Number(req.params.id);
  const body =
    req.body && typeof req.body === "object" && !Array.isArray(req.body) ? req.body : {};
  const reviewerName =
    typeof body.reviewer_name === "string" ? body.reviewer_name.trim() : "";
  const feedback = typeof body.feedback === "string" ? body.feedback.trim() : "";
  const rating = body.rating;

  if (
    !Number.isInteger(bookId) ||
    bookId < 1 ||
    !Number.isInteger(rating) ||
    rating < 1 ||
    rating > 5 ||
    reviewerName.length > 100 ||
    !feedback ||
    feedback.length > 1000
  ) {
    return res.status(400).json({ error: "Enter a rating and feedback to submit your review." });
  }

  try {
    const book = await pool.query("SELECT 1 FROM book_library WHERE book_id = $1", [bookId]);
    if (book.rows.length === 0) {
      return res.status(404).json({ error: "Book not found." });
    }

    const { rows } = await pool.query(
      "INSERT INTO book_reviews (book_id, reviewer_name, rating, feedback) VALUES ($1, $2, $3, $4) RETURNING review_id, book_id, reviewer_name, rating, feedback, created_at",
      [bookId, reviewerName || null, rating, feedback]
    );
    res.status(201).json(rows[0]);
  } catch (error) {
    console.error("Could not save book review:", error);
    res.status(500).json({ error: "Could not save your review to the database." });
  }
});


async function startServer() {
  try {
    const connection = await pool.connect();
    connection.release();
    app.listen(PORT, () => {
      console.log(`Server running on http://localhost:${PORT}`);
    });
  } catch (error) {
    console.error("Could not connect to PostgreSQL. Check your .env settings:", error);
    process.exitCode = 1;
  }
}

startServer();