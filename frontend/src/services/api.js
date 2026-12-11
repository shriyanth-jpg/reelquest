import axios from "axios";

const API_BASE_URL = import.meta.env.VITE_API_BASE_URL || "/api";
export const TOKEN_STORAGE_KEY = "reelquest_token";

export const api = axios.create({
  baseURL: API_BASE_URL,
  timeout: 12000,
  headers: {
    "Content-Type": "application/json",
  },
});

api.interceptors.request.use((config) => {
  const token = localStorage.getItem(TOKEN_STORAGE_KEY);
  if (token) {
    config.headers.Authorization = `Bearer ${token}`;
  }
  return config;
});

export async function fetchHealth() {
  const { data } = await api.get("/health");
  return data;
}

// Authentication
export async function registerUser(payload) {
  const { data } = await api.post("/auth/register", payload);
  return data;
}

export async function loginUser(payload) {
  const { data } = await api.post("/auth/login", payload);
  return data;
}

export async function fetchMe() {
  const { data } = await api.get("/auth/me");
  return data;
}

// User Profiles
export async function fetchUserProfile(username) {
  const { data } = await api.get(`/users/${encodeURIComponent(username)}`);
  return data;
}

export async function updateUserProfile(payload) {
  const { data } = await api.put("/users/profile", payload);
  return data;
}

// Titles & Discovery
export async function fetchTitles(params = {}) {
  const { data } = await api.get("/titles", { params });
  return data;
}

export async function searchTitles(q, mediaType = "all", page = 1) {
  const { data } = await api.get("/titles/search", {
    params: { q, media_type: mediaType, page },
  });
  return data;
}

export async function fetchTitleDetail(id) {
  const { data } = await api.get(`/titles/${id}`);
  return data;
}

export async function fetchTrendingMovies(page = 1) {
  const { data } = await api.get("/movies/trending", { params: { page } });
  return data;
}

export async function fetchTrendingSeries(page = 1) {
  const { data } = await api.get("/series/trending", { params: { page } });
  return data;
}

export async function fetchCommunitySeries(mine = false) {
  const { data } = await api.get("/series-submissions", { params: mine ? { mine: true } : {} });
  return data;
}

export async function createCommunitySeries(payload) {
  const { data } = await api.post("/series-submissions", payload);
  return data;
}

export async function deleteCommunitySeries(id) {
  await api.delete(`/series-submissions/${id}`);
}

// Ratings
export async function fetchRatings(titleId) {
  const { data } = await api.get(`/ratings/${titleId}`);
  return data;
}

export async function upsertRating(titleId, rating) {
  const { data } = await api.post("/ratings", { title_id: titleId, rating });
  return data;
}

// Reviews
export async function fetchReviews(titleId, sortBy = "newest") {
  const { data } = await api.get(`/reviews/${titleId}`, { params: { sort_by: sortBy } });
  return data;
}

export async function createReview(titleId, reviewText) {
  const { data } = await api.post("/reviews", { title_id: titleId, review_text: reviewText });
  return data;
}

export async function updateReview(reviewId, reviewText) {
  const { data } = await api.put(`/reviews/${reviewId}`, { review_text: reviewText });
  return data;
}

export async function deleteReview(reviewId) {
  await api.delete(`/reviews/${reviewId}`);
}

export async function toggleReviewLike(reviewId) {
  const { data } = await api.post(`/reviews/${reviewId}/like`);
  return data;
}

// Personal movie and TV series watchlist
export async function fetchLibrary(params = {}) {
  const { data } = await api.get("/library", { params });
  return data;
}

export async function addToLibrary(titleId, status) {
  const { data } = await api.post("/library", { title_id: titleId, status });
  return data;
}

export async function updateLibraryEntry(entryId, status) {
  const { data } = await api.put(`/library/${entryId}`, { status });
  return data;
}

export async function removeFromLibrary(entryId) {
  await api.delete(`/library/${entryId}`);
}

// ML and mood-based recommendations
export async function fetchMoodRecommendations(prompt, mediaType = "all") {
  const { data } = await api.post("/recommendations/mood", { prompt, media_type: mediaType });
  return data;
}

export async function fetchForYouRecommendations(limit = 10) {
  const { data } = await api.get("/recommendations/for-you", { params: { limit } });
  return data;
}

export async function fetchSimilarTitles(titleId, limit = 5) {
  const { data } = await api.get(`/recommendations/similar/${titleId}`, { params: { limit } });
  return data;
}

export async function fetchTrendingRecommendations(limit = 10) {
  const { data } = await api.get("/recommendations/trending", { params: { limit } });
  return data;
}
