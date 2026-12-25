import { ChevronLeft, ChevronRight } from "lucide-react";
import "./focused-pagination.css";

type PaginationProps = {
  page: number;
  hasNextPage: boolean;
  onPageChange: (page: number) => void;
  label: string;
  locale?: string;
};

/** Replaces the current page; never appends results or loads on scroll. */
export function Pagination({
  page,
  hasNextPage,
  onPageChange,
  label,
  locale = "de",
}: PaginationProps) {
  return (
    <nav className="focused-pagination" aria-label={label}>
      <button
        type="button"
        className="secondary-action"
        disabled={page === 0}
        onClick={() => onPageChange(page - 1)}
      >
        <ChevronLeft size={16} aria-hidden="true" />
        {locale === "de" ? "Zurück" : "Previous"}
      </button>
      <button
        type="button"
        className="secondary-action"
        disabled={!hasNextPage}
        onClick={() => onPageChange(page + 1)}
      >
        {locale === "de" ? "Weiter" : "Next"}
        <ChevronRight size={16} aria-hidden="true" />
      </button>
    </nav>
  );
}
