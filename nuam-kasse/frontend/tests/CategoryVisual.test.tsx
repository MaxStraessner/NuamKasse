import { fireEvent, render, screen } from "@testing-library/react";
import { describe, expect, test } from "vitest";

import { Fuel, Gift } from "lucide-react";
import { getCategoryIcon } from "../src/components/categoryIconMap";
import { CategoryTile } from "../src/components/CategoryTile";

const rootCategory = {
  name: "Gesundheit",
  icon_key: "heart-pulse",
  color_key: "red",
  image_url: "/api/v1/categories/1/image?v=1",
  category_type: "income" as const,
};

const subcategory = {
  name: "Apotheke",
  icon_key: "pill",
  color_key: "red",
  image_url: null,
  category_type: "expense" as const,
};

describe("CategoryTile custom images", () => {
  test("distinguishes starter subcategories while retaining a different chosen icon", () => {
    expect(getCategoryIcon("car", "Tanken")).toBe(Fuel);
    expect(getCategoryIcon("gift", "Tanken")).toBe(Gift);
    expect(getCategoryIcon("car", "Taxi")).not.toBe(getCategoryIcon("car", "Tanken"));
  });
  test("shows a plus sign for income independently of the photo and color", () => {
    render(<CategoryTile category={rootCategory} variant="selection" />);

    const badge = screen.getByLabelText("Kategorieart: Einnahme");
    expect(badge).toHaveTextContent("+");
    expect(badge).toHaveClass("category-type-badge--income");
    expect(badge).toHaveClass("category-type-badge--dot-only");
    expect(screen.queryByText("Einnahme")).not.toBeInTheDocument();
    expect(screen.getByText("Gesundheit")).toBeInTheDocument();
    expect(screen.getByText("สุขภาพ")).toHaveAttribute("lang", "th");
    expect(screen.getByRole("group", { name: "Kategorie Gesundheit" })).toHaveAccessibleDescription("สุขภาพ");
  });
  test("shows the standard icon when no image is present", () => {
    render(<CategoryTile category={subcategory} />);

    expect(screen.queryByRole("img")).not.toBeInTheDocument();
    expect(screen.getByLabelText("Kategorieart: Ausgabe")).toHaveTextContent("−");
    expect(screen.getByLabelText("Kategorie Apotheke")).toHaveAttribute("data-has-custom-image", "false");
  });

  test("uses a saved Thai name independently of the icon and the default translation", () => {
    render(<CategoryTile category={{ ...subcategory, name_thai: "ร้านยาประจำ" }} onSelect={() => {}} />);

    expect(screen.getByRole("button", { name: "Kategorie Apotheke" })).toHaveAccessibleDescription("ร้านยาประจำ");
    expect(screen.queryByText("ร้านขายยา")).not.toBeInTheDocument();
  });

  test("shows a custom image for the concrete category", () => {
    render(<CategoryTile category={rootCategory} variant="selection" />);

    const image = screen.getByRole("img", { name: "Bild der Kategorie Gesundheit" });
    expect(image).toHaveAttribute("src", rootCategory.image_url);
    expect(screen.getByLabelText("Kategorie Gesundheit")).toHaveAttribute("data-has-custom-image", "true");
    expect(screen.getByLabelText("Kategorie Gesundheit")).toHaveClass("category-tile--selection");
  });

  test("falls back to the icon when the image cannot be loaded", () => {
    render(<CategoryTile category={rootCategory} />);

    fireEvent.error(screen.getByRole("img"));

    expect(screen.queryByRole("img")).not.toBeInTheDocument();
    expect(screen.getByLabelText("Kategorie Gesundheit")).toHaveAttribute("data-has-custom-image", "true");
  });

  test("does not inherit a root image for subcategories", () => {
    render(
      <>
        <CategoryTile category={rootCategory} />
        <CategoryTile category={subcategory} />
      </>,
    );

    expect(screen.getByRole("img", { name: "Bild der Kategorie Gesundheit" })).toBeInTheDocument();
    expect(screen.queryByRole("img", { name: "Bild der Kategorie Apotheke" })).not.toBeInTheDocument();
  });
});
