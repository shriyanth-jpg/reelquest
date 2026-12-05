import { render, screen } from "@testing-library/react";
import { MemoryRouter } from "react-router-dom";
import TitleCard from "../components/TitleCard";

describe("TitleCard", () => {
  it("renders title, release year, media badge, genre, and rating", () => {
    const sample = {
      id: 42,
      media_type: "movie",
      title: "Interstellar",
      release_year: "2014",
      genres: ["Sci-Fi", "Drama"],
      metadata_rating: 8.6,
      community_rating: 9.2,
      poster_url: null,
    };

    render(
      <MemoryRouter>
        <TitleCard item={sample} />
      </MemoryRouter>
    );

    expect(screen.getByRole("heading", { name: "Interstellar" })).toBeInTheDocument();
    expect(screen.getByText("Movie")).toBeInTheDocument();
    expect(screen.getByText("2014")).toBeInTheDocument();
    expect(screen.getByText("Sci-Fi")).toBeInTheDocument();
    expect(screen.getByText("9.2")).toBeInTheDocument();
    expect(screen.getByRole("link")).toHaveAttribute("href", "/title/42");
  });
});
