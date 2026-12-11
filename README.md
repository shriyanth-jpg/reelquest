# REELQUEST

**AI-Powered Games, Movies & TV Series Recommendation Platform**

REELQUEST unifies movie, TV series, and video game discovery with community ratings, reviews, personal watchlists/game backlogs, and a genuine Scikit-learn hybrid recommendation engine.

---

## Tech Stack

- **Frontend:** React 19, Vite 6, Tailwind CSS v4, React Router, Axios, Lucide React
- **Backend:** Python 3.13, FastAPI, SQLAlchemy 2, Alembic, Pydantic, PyJWT, bcrypt
- **Database:** PostgreSQL (Supabase in production; SQLite fallback for local development)
- **Machine Learning:** Scikit-learn (`TfidfVectorizer`, `cosine_similarity`), Pandas, NumPy
- **External APIs:** TMDB (Movies & TV Series), RAWG (Video Games)
- **Testing:** Pytest + HTTPX (`ASGITransport`), Vitest + React Testing Library

---

## Project Structure

```text
reelquest/
├── .env.example
├── .gitignore
├── render.yaml
├── README.md
├── backend/
│   ├── alembic/
│   ├── app/
│   │   ├── api/routes/      # auth, users, titles, ratings, reviews, library, recommendations
│   │   ├── core/            # config, security (JWT/bcrypt), rate_limit
│   │   ├── db/              # SQLAlchemy engine & session
│   │   ├── ml/              # content_based, collaborative, hybrid, evaluation
│   │   ├── models/          # ORM tables
│   │   ├── schemas/         # Pydantic request/response models
│   │   ├── services/        # TMDB & RAWG API clients + TTL cache
│   │   └── main.py
│   ├── tests/
│   ├── alembic.ini
│   └── requirements.txt
└── frontend/
    ├── src/
    │   ├── components/
    │   ├── context/         # AuthContext, ToastContext
    │   ├── pages/           # Home, Explore, TitleDetail, Library, Profile, Login, Register
    │   ├── services/        # Axios API client
    │   └── tests/
    ├── package.json
    ├── vercel.json
    └── vite.config.js
```

---

## Machine Learning Recommendation Engine

1. **Content-Based Filtering (`app/ml/content_based.py`):**
   Combines title, media type, weighted genres, and descriptions into a feature representation, vectorizes with `TfidfVectorizer`, and computes item-item `cosine_similarity`.
2. **Collaborative Filtering (`app/ml/collaborative.py`):**
   Constructs a user-item rating matrix in Pandas, filters to users meeting a minimum interaction threshold (`min_interactions=2`), and computes user-user cosine similarity to recommend unseen titles enjoyed by similar users.
3. **Hybrid Engine (`app/ml/hybrid.py`):**
   Combines Content-Based (`60%`) and Collaborative (`40%`) scores. When collaborative overlap is insufficient, weights dynamically shift to content-based, and new users receive a cold-start fallback using `UserPreference.favourite_genres` and top-rated titles.
4. **Evaluation (`app/ml/evaluation.py`):**
   Implements `Precision@K`, `Recall@K`, and `Mean Average Precision (MAP@K)`. Small datasets and cold-start users have high holdout variance and rely on genre/popularity fallbacks until sufficient rating history is collected.

---

## Local Development Setup

### 1. Environment Variables
Copy `.env.example` to `backend/.env` and fill in your credentials:
```env
ENVIRONMENT=development
DATABASE_URL=sqlite:///./reelquest_dev.db
JWT_SECRET_KEY=replace-with-a-32-plus-character-random-secret
TMDB_API_KEY=your_tmdb_api_key
RAWG_API_KEY=your_rawg_api_key
CORS_ORIGINS=http://localhost:5173,http://127.0.0.1:5173
SUPABASE_URL=https://YOUR_PROJECT.supabase.co
SUPABASE_SERVICE_ROLE_KEY=your_server_only_service_role_key
SUPABASE_FILM_BUCKET=short-films
```

For direct short-film uploads, create a **public** Supabase Storage bucket named `short-films`, allow MP4, WebM, MOV, and MKV video types, and set the bucket file limit to 50 MB. Keep `SUPABASE_SERVICE_ROLE_KEY` only in the backend environment; never add it to Vite variables.

### 2. Backend
```powershell
cd backend
python -m venv .venv
.\.venv\Scripts\python.exe -m pip install -r requirements.txt
.\.venv\Scripts\alembic.exe upgrade head
.\.venv\Scripts\uvicorn.exe app.main:app --reload --port 8000
```
For optional local mood-aware suggestions, install [Ollama](https://ollama.com/download), run `ollama pull llama3.2:3b`, and set `OLLAMA_BASE_URL=http://127.0.0.1:11434` in `backend/.env`. Ollama runs on your own computer, so generation has no per-request API bill (it uses your computer's memory and processing). If the backend cannot reach Ollama, ReelQuest automatically falls back to its catalogue ranking. A hosted backend needs its own reachable Ollama service; `127.0.0.1` always refers to the backend machine.

API docs: `http://localhost:8000/docs` • Health check: `http://localhost:8000/api/health`

### 3. Frontend
```powershell
cd frontend
npm.cmd install
npm.cmd run dev
```
App URL: `http://localhost:5173`

---

## Running Tests

### Backend (Pytest + HTTPX)
```powershell
cd backend
.\.venv\Scripts\python.exe -m pytest -v
```

### Frontend (Vitest + React Testing Library)
```powershell
cd frontend
npm.cmd test
```

---

## Production Deployment

### 1. Database (Supabase PostgreSQL)
1. Create a Supabase project and copy the PostgreSQL connection string (`postgresql://postgres:PASSWORD@db.PROJECT.supabase.co:5432/postgres`).
2. Run Alembic migrations against it:
   ```powershell
   $env:DATABASE_URL="postgresql://postgres:PASSWORD@db.PROJECT.supabase.co:5432/postgres"
   .\.venv\Scripts\alembic.exe upgrade head
   ```

### 2. Backend (Render)
1. Push this repository to GitHub.
2. Create a new **Blueprint** or **Web Service** on Render using `render.yaml` (root directory: `backend`).
3. Set `DATABASE_URL`, `TMDB_API_KEY`, `JWT_SECRET_KEY`, `CORS_ORIGINS` (your Vercel domain), `SUPABASE_URL`, `SUPABASE_SERVICE_ROLE_KEY`, and `SUPABASE_FILM_BUCKET` in Render.
4. Verify `https://<your-render-service>.onrender.com/api/health` returns `"status": "ok"` and `"connected": true`.

### 3. Frontend (Vercel)
1. Import the repository on Vercel with **Root Directory** set to `frontend`.
2. Add environment variable `VITE_API_BASE_URL=https://<your-render-service>.onrender.com/api`.
3. Deploy — `frontend/vercel.json` handles client-side React Router rewrites automatically.
