import { act, fireEvent, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, describe, expect, it, vi } from "vitest";
import { renderWithApp } from "../test/render";
import { DataTable, type Column } from "./DataTable";
import { SearchBox } from "./SearchBox";
import { useListParams } from "./useListParams";

type Row = { id: number; name: string; city: string };
const COLUMNS: Column<Row>[] = [
  { id: "name", header: "Name", sort: "name", cell: (r) => r.name },
  { id: "city", header: "City", cell: (r) => r.city },
];
const ROWS: Row[] = [
  { id: 1, name: "Acme", city: "Leeds" },
  { id: 2, name: "Bluebird", city: "York" },
];

function Harness({ onEdit = vi.fn(), onDelete = vi.fn(), onRowClick = vi.fn(), onSearch = vi.fn() }) {
  const { params, setQuery, toggleSort, setPage, setFilter } = useListParams({ sort: "name", dir: "asc" }, ["status"]);
  return (
    <>
      <SearchBox
        value={params.q}
        onChange={(q) => {
          onSearch(q);
          setQuery(q);
        }}
        placeholder="Search things"
      />
      <button onClick={() => setFilter("status", "lead")}>Leads</button>
      <DataTable
        label="Things"
        columns={COLUMNS}
        rows={ROWS}
        total={120}
        page={params.page}
        sort={params.sort}
        dir={params.dir}
        onSort={toggleSort}
        onPage={setPage}
        rowLabel={(r) => r.name}
        onRowClick={onRowClick}
        onEdit={onEdit}
        onDelete={onDelete}
        empty={<p>Nothing</p>}
      />
    </>
  );
}
const location = () => screen.getByTestId("location").textContent;

afterEach(() => vi.useRealTimers());

describe("DataTable", () => {
  it("waits 250 ms after typing before searching, and keeps the search in the URL", () => {
    vi.useFakeTimers();
    const onSearch = vi.fn();
    renderWithApp(<Harness onSearch={onSearch} />, { route: "/things?page=3" });
    fireEvent.change(screen.getByPlaceholderText("Search things"), { target: { value: "ac" } });
    act(() => vi.advanceTimersByTime(100));
    fireEvent.change(screen.getByPlaceholderText("Search things"), { target: { value: "acme" } });
    act(() => vi.advanceTimersByTime(249));
    expect(onSearch).not.toHaveBeenCalled();
    act(() => vi.advanceTimersByTime(1));
    expect(onSearch).toHaveBeenCalledTimes(1);
    expect(onSearch).toHaveBeenCalledWith("acme");
    expect(location()).toBe("/things?q=acme"); // a new search starts at page 1
  });

  it("sorts by a heading and flips direction on the next click", async () => {
    const user = userEvent.setup();
    renderWithApp(<Harness />, { route: "/things" });
    const heading = screen.getByRole("columnheader", { name: /Name/ });
    expect(heading).toHaveAttribute("aria-sort", "ascending");
    await user.click(screen.getByRole("button", { name: /Name/ }));
    expect(location()).toBe("/things?sort=name&dir=desc");
    expect(screen.getByRole("columnheader", { name: /Name/ })).toHaveAttribute("aria-sort", "descending");
    await user.click(screen.getByRole("button", { name: /Name/ }));
    expect(location()).toBe("/things?sort=name&dir=asc");
    // City can't be sorted: no button.
    expect(screen.queryByRole("button", { name: "City" })).toBeNull();
  });

  it("reads search, sort, filter and page back from the URL", () => {
    renderWithApp(<Harness />, { route: "/things?q=york&sort=name&dir=desc&status=lead&page=2" });
    expect(screen.getByPlaceholderText("Search things")).toHaveValue("york");
    expect(screen.getByRole("columnheader", { name: /Name/ })).toHaveAttribute("aria-sort", "descending");
    expect(screen.getByText("Page 2 of 3")).toBeInTheDocument();
  });

  it("keeps a filter in the URL", async () => {
    const user = userEvent.setup();
    renderWithApp(<Harness />, { route: "/things?q=a" });
    await user.click(screen.getByRole("button", { name: "Leads" }));
    expect(location()).toBe("/things?q=a&status=lead");
  });

  it("has Edit and Delete on each row, and clicking a row opens it", async () => {
    const user = userEvent.setup();
    const onEdit = vi.fn(),
      onDelete = vi.fn(),
      onRowClick = vi.fn();
    renderWithApp(<Harness onEdit={onEdit} onDelete={onDelete} onRowClick={onRowClick} />);
    await user.click(screen.getByRole("button", { name: "Actions for Bluebird" }));
    await user.click(await screen.findByRole("menuitem", { name: "Edit" }));
    expect(onEdit).toHaveBeenCalledWith(ROWS[1]);
    await user.click(screen.getByRole("button", { name: "Actions for Acme" }));
    await user.click(await screen.findByRole("menuitem", { name: "Delete" }));
    expect(onDelete).toHaveBeenCalledWith(ROWS[0]);
    expect(onRowClick).not.toHaveBeenCalled();
    await user.click(screen.getByText("York"));
    expect(onRowClick).toHaveBeenCalledWith(ROWS[1]);
  });

  it("pages through server results", async () => {
    const user = userEvent.setup();
    renderWithApp(<Harness />, { route: "/things" });
    expect(screen.getByText(/Showing/)).toHaveTextContent("Showing 1–50 of 120");
    await user.click(screen.getByRole("button", { name: "Next page" }));
    expect(location()).toBe("/things?page=2");
  });
});
