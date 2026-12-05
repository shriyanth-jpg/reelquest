import { useState } from "react";
import { Link, useNavigate } from "react-router-dom";
import { UserPlus } from "lucide-react";
import { useAuth } from "../context/AuthContext";

export default function RegisterPage() {
  const { register } = useAuth();
  const navigate = useNavigate();

  const [username, setUsername] = useState("");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [error, setError] = useState("");
  const [submitting, setSubmitting] = useState(false);

  const handleSubmit = async (e) => {
    e.preventDefault();
    setError("");
    setSubmitting(true);
    try {
      await register({ username, email, password });
      navigate("/profile", { replace: true });
    } catch (err) {
      const detail = err.response?.data?.detail;
      setError(
        typeof detail === "string"
          ? detail
          : "Registration failed. Ensure username is 3+ chars and password is 8+ chars."
      );
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="mx-auto max-w-md px-4 py-16 sm:px-6">
      <div className="rounded-3xl border border-white/10 bg-[#14141B] p-8 shadow-2xl">
        <div className="mb-6 flex items-center gap-3">
          <div className="flex h-11 w-11 items-center justify-center rounded-xl bg-[#38BDF8]/15 ring-1 ring-[#38BDF8]/40">
            <UserPlus className="h-5 w-5 text-[#38BDF8]" />
          </div>
          <div>
            <h1 className="text-2xl font-bold text-white">Create account</h1>
            <p className="text-xs text-[#A1A1AA]">Start tracking movies, series &amp; games</p>
          </div>
        </div>

        {error && (
          <div className="mb-4 rounded-xl border border-red-500/30 bg-red-500/10 px-4 py-3 text-xs text-red-300">
            {error}
          </div>
        )}

        <form onSubmit={handleSubmit} className="space-y-4">
          <div>
            <label className="mb-1.5 block text-xs font-medium text-[#A1A1AA]">Username</label>
            <input
              type="text"
              required
              minLength={3}
              value={username}
              onChange={(e) => setUsername(e.target.value)}
              placeholder="cinephile_42"
              className="w-full rounded-xl border border-white/10 bg-[#0B0B0F] px-3.5 py-2.5 text-sm text-white outline-none focus:border-[#8B5CF6]"
            />
          </div>

          <div>
            <label className="mb-1.5 block text-xs font-medium text-[#A1A1AA]">Email</label>
            <input
              type="email"
              required
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              placeholder="you@example.com"
              className="w-full rounded-xl border border-white/10 bg-[#0B0B0F] px-3.5 py-2.5 text-sm text-white outline-none focus:border-[#8B5CF6]"
            />
          </div>

          <div>
            <label className="mb-1.5 block text-xs font-medium text-[#A1A1AA]">Password (8+ characters)</label>
            <input
              type="password"
              required
              minLength={8}
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              placeholder="••••••••"
              className="w-full rounded-xl border border-white/10 bg-[#0B0B0F] px-3.5 py-2.5 text-sm text-white outline-none focus:border-[#8B5CF6]"
            />
          </div>

          <button
            type="submit"
            disabled={submitting}
            className="w-full rounded-xl bg-[#8B5CF6] py-2.5 text-sm font-semibold text-white transition hover:bg-[#7C3AED] disabled:opacity-50"
          >
            {submitting ? "Creating account..." : "Create Account"}
          </button>
        </form>

        <p className="mt-6 text-center text-xs text-[#A1A1AA]">
          Already have an account?{" "}
          <Link to="/login" className="font-medium text-[#38BDF8] hover:underline">
            Sign in
          </Link>
        </p>
      </div>
    </div>
  );
}
