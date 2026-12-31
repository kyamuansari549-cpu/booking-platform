"use client";
export function Roster({ rows }: { rows: string[][] }) {
  function download() {
    const text = [["Name", "Email", "Seats", "Checked in"], ...rows]
      .map((row) =>
        row
          .map(
            (cell) =>
              '"' +
              (/^[\s]*[=+@-]/.test(cell) ? "'" : "") +
              cell.replaceAll('"', '""') +
              '"',
          )
          .join(","),
      )
      .join("\r\n");
    const a = document.createElement("a");
    a.href = URL.createObjectURL(new Blob([text], { type: "text/csv" }));
    a.download = "attendees.csv";
    a.click();
    setTimeout(() => URL.revokeObjectURL(a.href), 1000);
  }
  return (
    <div className="my-5 flex flex-wrap gap-4">
      <input
        placeholder="Search attendees"
        aria-label="Search attendees"
        className="rounded-lg border p-2"
        onChange={(e) =>
          document
            .querySelectorAll<HTMLElement>("[data-attendee]")
            .forEach(
              (el) =>
                (el.hidden = !el.textContent
                  ?.toLowerCase()
                  .includes(e.target.value.toLowerCase())),
            )
        }
      />
      <button onClick={download}>Export CSV</button>
    </div>
  );
}
